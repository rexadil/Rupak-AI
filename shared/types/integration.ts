/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type IntegrationCategory =
  | 'WEB_SEARCH'
  | 'FILES'
  | 'CALCULATOR'
  | 'WEATHER'
  | 'URL_CONTENT'
  | 'NOTIFICATIONS'
  | 'CALENDAR'
  | 'EMAIL';

export type IntegrationHealthState =
  | 'CONNECTED'
  | 'CONNECTING'
  | 'OFFLINE'
  | 'DEGRADED'
  | 'AUTHENTICATION_REQUIRED'
  | 'ERROR';

export type IntegrationAuthMethod =
  | 'NONE'
  | 'API_KEY'
  | 'OAUTH2'
  | 'BEARER_TOKEN'
  | 'BASIC_AUTH'
  | 'LOCAL_SYSTEM';

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface RetryPolicy {
  maxRetries: number;
  backoffMs: number;
  backoffFactor: number;
  retryableStatuses?: number[];
}

export type SourceType =
  | 'USER_MEMORY'
  | 'TOOL_RESULT'
  | 'EXTERNAL_SOURCE'
  | 'MODEL_GENERATED';

export interface SourceProvenance {
  sourceType: SourceType;
  source: string;
  provider: string;
  retrievalTime: number;
  url?: string;
  isVerified: boolean;
  metadata?: Record<string, any>;
}

export interface IntegrationDefinition {
  integrationId: string;
  category: IntegrationCategory;
  provider: string;
  displayNameBn: string;
  displayNameEn: string;
  capabilities: string[];
  authMethod: IntegrationAuthMethod;
  requiredPermissions: string[];
  supportedOperations: string[];
  timeoutMs: number;
  retryPolicy: RetryPolicy;
  healthState: IntegrationHealthState;
  isConfigured: boolean;
  missingCredentials?: string[];
  lastHealthCheck?: number;
  circuitBreaker: CircuitBreakerState;
}

export interface IntegrationContext {
  userId: string;
  sessionId: string;
  userHonorific?: 'aapni' | 'tumi';
  userConfirmed?: boolean;
  ipAddress?: string;
  clientVersion?: string;
}

export interface IntegrationResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  errorClass?:
    | 'AUTHENTICATION_ERROR'
    | 'RATE_LIMIT_ERROR'
    | 'TIMEOUT_ERROR'
    | 'PROVIDER_ERROR'
    | 'SSRF_BLOCKED'
    | 'CIRCUIT_BREAKER_OPEN'
    | 'INTEGRATION_UNAVAILABLE'
    | 'PERMISSION_DENIED'
    | 'VALIDATION_ERROR';
  provenance: SourceProvenance;
  latencyMs: number;
  retryCount: number;
  cached?: boolean;
}

export interface IntegrationStatusSummary {
  overallState: IntegrationHealthState;
  activeCount: number;
  totalCount: number;
  integrations: Array<{
    integrationId: string;
    category: IntegrationCategory;
    provider: string;
    displayNameBn: string;
    displayNameEn: string;
    healthState: IntegrationHealthState;
    authMethod: IntegrationAuthMethod;
    isConfigured: boolean;
    missingCredentials?: string[];
    capabilities: string[];
  }>;
}
