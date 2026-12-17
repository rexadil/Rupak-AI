/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  IntegrationDefinition,
  IntegrationContext,
  IntegrationResult,
  IntegrationStatusSummary,
  IntegrationHealthState,
} from '../../shared/types/integration';
import { IntegrationAdapter } from './providers/adapterInterface';
import { WebSearchAdapter } from './providers/webSearchAdapter';
import { WeatherAdapter } from './providers/weatherAdapter';
import { CalculatorAdapter } from './providers/calculatorAdapter';
import { FilesAdapter } from './providers/filesAdapter';
import { UrlContentAdapter } from './providers/urlContentAdapter';
import { NotificationAdapter } from './providers/notificationAdapter';
import { CalendarAdapter } from './providers/calendarAdapter';
import { EmailAdapter } from './providers/emailAdapter';
import { ConnectionManager, connectionManager } from './connectionManager';
import { CircuitBreaker } from './resilience/circuitBreaker';
import { ProviderRateLimiter } from './resilience/rateLimiter';
import { ResultVerifier } from './verification/resultVerifier';
import { CredentialScrubber } from './security/credentialScrubber';
import { auditLogger } from '../logging/auditLogger';

export class IntegrationGateway {
  private static instance: IntegrationGateway;
  private adapters: Map<string, IntegrationAdapter> = new Map();
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();
  private rateLimiters: Map<string, ProviderRateLimiter> = new Map();

  private constructor() {
    this.registerDefaultAdapters();
  }

  public static getInstance(): IntegrationGateway {
    if (!IntegrationGateway.instance) {
      IntegrationGateway.instance = new IntegrationGateway();
    }
    return IntegrationGateway.instance;
  }

  private registerDefaultAdapters(): void {
    const defaultAdapters: IntegrationAdapter[] = [
      new WebSearchAdapter(),
      new WeatherAdapter(),
      new CalculatorAdapter(),
      new FilesAdapter(),
      new UrlContentAdapter(),
      new NotificationAdapter(),
      new CalendarAdapter(),
      new EmailAdapter(),
    ];

    for (const adapter of defaultAdapters) {
      this.registerAdapter(adapter);
    }
  }

  public registerAdapter(adapter: IntegrationAdapter): void {
    this.adapters.set(adapter.integrationId, adapter);
    connectionManager.registerAdapter(adapter);
    this.circuitBreakers.set(adapter.integrationId, new CircuitBreaker(adapter.integrationId));
    this.rateLimiters.set(adapter.integrationId, new ProviderRateLimiter(adapter.integrationId));
  }

  public getAdapter(integrationId: string): IntegrationAdapter | undefined {
    return this.adapters.get(integrationId);
  }

  public getAllIntegrations(): IntegrationDefinition[] {
    return Array.from(this.adapters.values()).map((adapter) => {
      const cb = this.circuitBreakers.get(adapter.integrationId)?.getState() || 'CLOSED';
      const isConf = adapter.isConfigured();
      let health: IntegrationHealthState = 'CONNECTED';
      if (!isConf) health = 'AUTHENTICATION_REQUIRED';
      if (cb === 'OPEN') health = 'DEGRADED';

      return {
        integrationId: adapter.integrationId,
        category: adapter.category,
        provider: adapter.providerId,
        displayNameBn: adapter.displayNameBn,
        displayNameEn: adapter.displayNameEn,
        capabilities: adapter.supportedOperations,
        authMethod: adapter.authMethod,
        requiredPermissions: adapter.requiredPermissions,
        supportedOperations: adapter.supportedOperations,
        timeoutMs: adapter.defaultTimeoutMs,
        retryPolicy: {
          maxRetries: 2,
          backoffMs: 500,
          backoffFactor: 2,
        },
        healthState: health,
        isConfigured: isConf,
        missingCredentials: adapter.getMissingCredentials(),
        circuitBreaker: cb,
      };
    });
  }

  /**
   * Tool Discovery: Informs cognitive layers which capabilities are genuinely active
   */
  public getAvailableCapabilities(): {
    configured: string[];
    requiresAuthentication: string[];
    supportedOperations: Record<string, string[]>;
  } {
    const configured: string[] = [];
    const requiresAuthentication: string[] = [];
    const supportedOperations: Record<string, string[]> = {};

    for (const [id, adapter] of this.adapters.entries()) {
      supportedOperations[id] = adapter.supportedOperations;
      if (adapter.isConfigured()) {
        configured.push(id);
      } else {
        requiresAuthentication.push(id);
      }
    }

    return { configured, requiresAuthentication, supportedOperations };
  }

  /**
   * Central Gateway Execution Method
   * Enforces:
   * 1. Registration check
   * 2. Circuit breaker check (fail fast if OPEN)
   * 3. Rate limiter check (token bucket, retry-after backoff)
   * 4. Safe timeout execution
   * 5. Exponential backoff retry on transient errors
   * 6. Result verification & provenance
   * 7. Safe audit logging (no secrets)
   */
  public async executeOperation<T = any>(
    integrationId: string,
    operation: string,
    args: any,
    context: IntegrationContext
  ): Promise<IntegrationResult<T>> {
    const startTime = Date.now();
    const adapter = this.adapters.get(integrationId);

    if (!adapter) {
      return {
        success: false,
        error: `অজানা ইন্টিগ্রেশন গেটওয়ে: ${integrationId}`,
        errorClass: 'INTEGRATION_UNAVAILABLE',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Gateway', 'RUPAK_CORE', undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    const breaker = this.circuitBreakers.get(integrationId)!;
    const limiter = this.rateLimiters.get(integrationId)!;

    // 1. Circuit Breaker Check
    if (!breaker.canExecute()) {
      const errRes: IntegrationResult<T> = {
        success: false,
        error: `সার্ভিস সাময়িকভাবে অনুপলব্ধ (Circuit Breaker OPEN)। অতিরিক্ত ব্যর্থতার কারণে সেবায় অনুরোধ স্থগিত রাখা হয়েছে।`,
        errorClass: 'CIRCUIT_BREAKER_OPEN',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', adapter.providerId, adapter.integrationId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
      this.logTelemetry(integrationId, operation, context.userId, errRes, startTime);
      return errRes;
    }

    // 2. Rate Limiter Check
    const rateCheck = limiter.acquireToken();
    if (!rateCheck.allowed) {
      const errRes: IntegrationResult<T> = {
        success: false,
        error: `অনুরোধের সীমা অতিক্রম করেছে। অনুগ্রহ করে ${Math.ceil(rateCheck.waitMs / 1000)} সেকেন্ড পর আবার চেষ্টা করুন।`,
        errorClass: 'RATE_LIMIT_ERROR',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', adapter.providerId, adapter.integrationId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
      this.logTelemetry(integrationId, operation, context.userId, errRes, startTime);
      return errRes;
    }

    // 3. Execution with Retry Policy
    const maxRetries = 2;
    let attempt = 0;
    let lastResult: IntegrationResult<T> | null = null;

    while (attempt <= maxRetries) {
      try {
        const result = await Promise.race([
          adapter.execute(operation, args, context),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('TIMEOUT_ERROR')), adapter.defaultTimeoutMs)
          ),
        ]);

        if (result.success) {
          breaker.recordSuccess();
          this.logTelemetry(integrationId, operation, context.userId, result, startTime, attempt);
          return {
            ...result,
            retryCount: attempt,
            latencyMs: Date.now() - startTime,
          };
        }

        // Check if error is non-retryable (e.g. PERMISSION_DENIED, AUTHENTICATION_ERROR, SSRF_BLOCKED)
        if (
          result.errorClass === 'PERMISSION_DENIED' ||
          result.errorClass === 'AUTHENTICATION_ERROR' ||
          result.errorClass === 'SSRF_BLOCKED' ||
          result.errorClass === 'INTEGRATION_UNAVAILABLE'
        ) {
          this.logTelemetry(integrationId, operation, context.userId, result, startTime, attempt);
          return {
            ...result,
            retryCount: attempt,
            latencyMs: Date.now() - startTime,
          };
        }

        lastResult = result;
      } catch (err: any) {
        const isTimeout = err.message === 'TIMEOUT_ERROR';
        lastResult = {
          success: false,
          error: isTimeout ? `অনুরোধ সময়সীমা অতিক্রম করেছে (${adapter.defaultTimeoutMs}ms)` : err.message,
          errorClass: isTimeout ? 'TIMEOUT_ERROR' : 'PROVIDER_ERROR',
          provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', adapter.providerId, adapter.integrationId, undefined, { isVerified: false }),
          latencyMs: Date.now() - startTime,
          retryCount: attempt,
        };
      }

      attempt++;
      if (attempt <= maxRetries) {
        const backoff = 300 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoff));
      }
    }

    // Record failure in circuit breaker
    breaker.recordFailure();

    const finalResult = lastResult || {
      success: false,
      error: 'অজানা কারণে অপারেশন সম্পন্ন করা যায়নি।',
      errorClass: 'PROVIDER_ERROR',
      provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', adapter.providerId, adapter.integrationId, undefined, { isVerified: false }),
      latencyMs: Date.now() - startTime,
      retryCount: maxRetries,
    };

    this.logTelemetry(integrationId, operation, context.userId, finalResult, startTime, maxRetries);
    return finalResult;
  }

  private logTelemetry(
    integrationId: string,
    operation: string,
    userId: string,
    result: IntegrationResult,
    startTime: number,
    retryCount: number = 0
  ): void {
    const latency = Date.now() - startTime;
    const safeData = CredentialScrubber.scrub({
      integrationId,
      operation,
      latencyMs: latency,
      retryCount,
      success: result.success,
      errorClass: result.errorClass,
      provenanceSource: result.provenance?.source,
      provenanceType: result.provenance?.sourceType,
    });

    auditLogger.log(
      'INTEGRATION_OPERATION',
      userId,
      `${integrationId}:${operation}`,
      result.success ? 'SUCCESS' : 'FAILURE',
      safeData
    );
  }

  public getStatusSummary(userId: string = 'user_default_local'): IntegrationStatusSummary {
    return connectionManager.getStatusSummary(userId);
  }
}

export const integrationGateway = IntegrationGateway.getInstance();
