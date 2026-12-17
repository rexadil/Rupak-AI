/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  IntegrationCategory,
  IntegrationAuthMethod,
  IntegrationContext,
  IntegrationResult,
} from '../../../shared/types/integration';

export interface IntegrationAdapter<TArgs = any, TResult = any> {
  readonly integrationId: string;
  readonly category: IntegrationCategory;
  readonly providerId: string;
  readonly displayNameBn: string;
  readonly displayNameEn: string;
  readonly authMethod: IntegrationAuthMethod;
  readonly defaultTimeoutMs: number;
  readonly supportedOperations: string[];
  readonly requiredPermissions: string[];

  isConfigured(): boolean;
  getMissingCredentials(): string[];
  checkHealth(): Promise<{ healthy: boolean; latencyMs: number; error?: string }>;
  execute(
    operation: string,
    args: TArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<TResult>>;
}
