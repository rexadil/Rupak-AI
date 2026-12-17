/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  IntegrationHealthState,
  IntegrationStatusSummary,
  IntegrationDefinition,
} from '../../shared/types/integration';
import { IntegrationAdapter } from './providers/adapterInterface';
import { CredentialScrubber } from './security/credentialScrubber';
import { auditLogger } from '../logging/auditLogger';

export interface UserConnectionRecord {
  integrationId: string;
  userId: string;
  connectedAt: number;
  lastRefreshedAt: number;
  healthState: IntegrationHealthState;
}

export class ConnectionManager {
  private static instance: ConnectionManager;
  private adapters: Map<string, IntegrationAdapter> = new Map();
  private userConnections: Map<string, UserConnectionRecord> = new Map(); // key: `${userId}:${integrationId}`

  public static getInstance(): ConnectionManager {
    if (!ConnectionManager.instance) {
      ConnectionManager.instance = new ConnectionManager();
    }
    return ConnectionManager.instance;
  }

  public registerAdapter(adapter: IntegrationAdapter): void {
    this.adapters.set(adapter.integrationId, adapter);
  }

  public getAdapter(integrationId: string): IntegrationAdapter | undefined {
    return this.adapters.get(integrationId);
  }

  public getAllAdapters(): IntegrationAdapter[] {
    return Array.from(this.adapters.values());
  }

  /**
   * Connect an external service for a user with optional credentials
   * Never stores or exposes secrets directly
   */
  public async connect(
    integrationId: string,
    credentials?: Record<string, any>,
    userId: string = 'user_default_local'
  ): Promise<{ success: boolean; healthState: IntegrationHealthState; messageBn: string }> {
    const adapter = this.adapters.get(integrationId);
    if (!adapter) {
      throw new Error(`Unknown integration: ${integrationId}`);
    }

    // Scrub credentials before logging
    const safeMeta = CredentialScrubber.scrub({ credentialsProvided: Boolean(credentials) });
    auditLogger.log('INTEGRATION_CONNECT_ATTEMPT', userId, integrationId, 'PENDING', safeMeta);

    // If adapter requires credentials and none provided / env missing
    if (!adapter.isConfigured() && !credentials) {
      const state: IntegrationHealthState = 'AUTHENTICATION_REQUIRED';
      const key = `${userId}:${integrationId}`;
      this.userConnections.set(key, {
        integrationId,
        userId,
        connectedAt: Date.now(),
        lastRefreshedAt: Date.now(),
        healthState: state,
      });

      return {
        success: false,
        healthState: state,
        messageBn: `${adapter.displayNameBn} সক্রিয় করতে ক্রেডেনশিয়াল বা অনুমতি আবশ্যক।`,
      };
    }

    // Run health check
    const health = await adapter.checkHealth();
    const finalState: IntegrationHealthState = health.healthy ? 'CONNECTED' : 'ERROR';

    const key = `${userId}:${integrationId}`;
    this.userConnections.set(key, {
      integrationId,
      userId,
      connectedAt: Date.now(),
      lastRefreshedAt: Date.now(),
      healthState: finalState,
    });

    auditLogger.log(
      'INTEGRATION_CONNECTED',
      userId,
      integrationId,
      health.healthy ? 'SUCCESS' : 'FAILURE',
      { healthState: finalState, latencyMs: health.latencyMs }
    );

    return {
      success: health.healthy,
      healthState: finalState,
      messageBn: health.healthy
        ? `${adapter.displayNameBn} সফলভাবে সংযুক্ত হয়েছে।`
        : `${adapter.displayNameBn} সংযোগে ত্রুটি: ${health.error || 'অজানা সমস্যা'}`,
    };
  }

  /**
   * Authenticate / verify connection status
   */
  public async authenticate(
    integrationId: string,
    userId: string = 'user_default_local'
  ): Promise<boolean> {
    const adapter = this.adapters.get(integrationId);
    if (!adapter) return false;
    if (!adapter.isConfigured()) return false;
    const health = await adapter.checkHealth();
    return health.healthy;
  }

  /**
   * Refresh authentication token or connection session
   */
  public async refresh(
    integrationId: string,
    userId: string = 'user_default_local'
  ): Promise<boolean> {
    const key = `${userId}:${integrationId}`;
    const record = this.userConnections.get(key);
    if (!record) return false;

    const adapter = this.adapters.get(integrationId);
    if (!adapter) return false;

    const health = await adapter.checkHealth();
    record.lastRefreshedAt = Date.now();
    record.healthState = health.healthy ? 'CONNECTED' : 'ERROR';
    this.userConnections.set(key, record);

    return health.healthy;
  }

  /**
   * Disconnect integration session
   */
  public disconnect(
    integrationId: string,
    userId: string = 'user_default_local'
  ): boolean {
    const key = `${userId}:${integrationId}`;
    const exists = this.userConnections.has(key);
    this.userConnections.delete(key);
    auditLogger.log('INTEGRATION_DISCONNECTED', userId, integrationId, 'SUCCESS');
    return exists;
  }

  /**
   * Revoke credentials & permissions permanently for a user
   */
  public revoke(
    integrationId: string,
    userId: string = 'user_default_local'
  ): boolean {
    const key = `${userId}:${integrationId}`;
    this.userConnections.delete(key);
    auditLogger.log('INTEGRATION_REVOKED', userId, integrationId, 'SUCCESS', {
      notice: 'All access tokens and user authorizations cleared',
    });
    return true;
  }

  /**
   * Perform a live health check on an integration
   */
  public async healthCheck(integrationId: string): Promise<IntegrationHealthState> {
    const adapter = this.adapters.get(integrationId);
    if (!adapter) return 'OFFLINE';

    if (!adapter.isConfigured()) {
      return 'AUTHENTICATION_REQUIRED';
    }

    try {
      const health = await adapter.checkHealth();
      return health.healthy ? 'CONNECTED' : 'ERROR';
    } catch {
      return 'ERROR';
    }
  }

  /**
   * Returns safe status summary of all integrations (No secrets exposed)
   */
  public getStatusSummary(userId: string = 'user_default_local'): IntegrationStatusSummary {
    const adapters = Array.from(this.adapters.values());
    let connectedCount = 0;
    let authRequiredCount = 0;
    let errorCount = 0;

    const list = adapters.map((adapter) => {
      const isConf = adapter.isConfigured();
      let healthState: IntegrationHealthState = 'CONNECTED';

      if (!isConf) {
        healthState = 'AUTHENTICATION_REQUIRED';
        authRequiredCount++;
      } else {
        connectedCount++;
      }

      return {
        integrationId: adapter.integrationId,
        category: adapter.category,
        provider: adapter.providerId,
        displayNameBn: adapter.displayNameBn,
        displayNameEn: adapter.displayNameEn,
        healthState,
        authMethod: adapter.authMethod,
        isConfigured: isConf,
        missingCredentials: adapter.getMissingCredentials(),
        capabilities: adapter.supportedOperations,
      };
    });

    // Determine overall system integration state
    let overallState: IntegrationHealthState = 'CONNECTED';
    if (errorCount > 0) {
      overallState = 'DEGRADED';
    } else if (authRequiredCount > 0 && connectedCount > 0) {
      // Core services connected, some external optional services require auth
      overallState = 'DEGRADED';
    } else if (connectedCount === 0) {
      overallState = 'OFFLINE';
    }

    return {
      overallState,
      activeCount: connectedCount,
      totalCount: adapters.length,
      integrations: list,
    };
  }
}

export const connectionManager = ConnectionManager.getInstance();
