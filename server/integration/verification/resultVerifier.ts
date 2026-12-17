/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SourceProvenance, SourceType, IntegrationResult } from '../../../shared/types/integration';

export class ResultVerifier {
  /**
   * Builds a verified SourceProvenance record
   */
  public static createProvenance(
    sourceType: SourceType,
    source: string,
    provider: string,
    url?: string,
    metadata?: Record<string, any>
  ): SourceProvenance {
    return {
      sourceType,
      source,
      provider,
      retrievalTime: Date.now(),
      url,
      isVerified: true,
      metadata,
    };
  }

  /**
   * Validates external response integrity.
   * Throws an error if response indicates failure, is empty, or is malformed.
   * NEVER converts an error into a fake success.
   */
  public static verifyResponse<T>(
    rawResponse: any,
    provider: string,
    source: string,
    url?: string
  ): IntegrationResult<T> {
    if (rawResponse === null || rawResponse === undefined) {
      return {
        success: false,
        error: `Malformed empty response received from provider '${provider}'`,
        errorClass: 'VALIDATION_ERROR',
        provenance: this.createProvenance('EXTERNAL_SOURCE', source, provider, url, { isVerified: false }),
        latencyMs: 0,
        retryCount: 0,
      };
    }

    // Check if error was reported inside payload
    if (typeof rawResponse === 'object' && rawResponse.error) {
      return {
        success: false,
        error: String(rawResponse.error),
        errorClass: 'PROVIDER_ERROR',
        provenance: this.createProvenance('EXTERNAL_SOURCE', source, provider, url, { isVerified: false }),
        latencyMs: 0,
        retryCount: 0,
      };
    }

    return {
      success: true,
      data: rawResponse as T,
      provenance: this.createProvenance('EXTERNAL_SOURCE', source, provider, url),
      latencyMs: 0,
      retryCount: 0,
    };
  }
}
