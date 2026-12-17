/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntegrationAdapter } from './adapterInterface';
import {
  IntegrationCategory,
  IntegrationAuthMethod,
  IntegrationContext,
  IntegrationResult,
} from '../../../shared/types/integration';
import { PromptInjectionGuard } from '../security/promptInjectionGuard';
import { ResultVerifier } from '../verification/resultVerifier';

export interface WebSearchArgs {
  query: string;
  maxResults?: number;
}

export interface SearchResultItem {
  title: string;
  snippet: string;
  url: string;
  source: string;
}

export class WebSearchAdapter implements IntegrationAdapter<WebSearchArgs, { query: string; results: SearchResultItem[]; total: number }> {
  public readonly integrationId = 'integration:web_search';
  public readonly category: IntegrationCategory = 'WEB_SEARCH';
  public readonly providerId = 'duckduckgo';
  public readonly displayNameBn = 'ওয়েব ও তথ্য অনুসন্ধান';
  public readonly displayNameEn = 'Web Search & Intelligence';
  public readonly authMethod: IntegrationAuthMethod = 'NONE';
  public readonly defaultTimeoutMs = 6000;
  public readonly supportedOperations = ['search', 'quick_answer'];
  public readonly requiredPermissions = ['READ_ONLY'];

  public isConfigured(): boolean {
    return true; // DuckDuckGo Instant API is public and does not require private keys
  }

  public getMissingCredentials(): string[] {
    return [];
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      const resp = await fetch('https://api.duckduckgo.com/?q=test&format=json&no_html=1', {
        headers: { 'User-Agent': 'RUPAK-AI-Engine/2.0' },
        signal: AbortSignal.timeout(3000),
      });
      const latencyMs = Date.now() - start;
      return { healthy: resp.ok, latencyMs };
    } catch (err: any) {
      return { healthy: false, latencyMs: Date.now() - start, error: err.message };
    }
  }

  public async execute(
    operation: string,
    args: WebSearchArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<{ query: string; results: SearchResultItem[]; total: number }>> {
    const startTime = Date.now();
    const query = args?.query?.trim();

    if (!query) {
      return {
        success: false,
        error: 'অনুসন্ধানের জন্য কোনো বিষয় বা কি-ওয়ার্ড দেওয়া হয়নি।',
        errorClass: 'VALIDATION_ERROR',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'web_search', this.providerId),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    try {
      const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'RUPAK-AI-Companion/2.0' },
        signal: AbortSignal.timeout(this.defaultTimeoutMs),
      });

      if (!resp.ok) {
        throw new Error(`DuckDuckGo API responded with status ${resp.status}`);
      }

      const data = await resp.json();
      const results: SearchResultItem[] = [];

      // Abstract / Instant Answer
      if (data.AbstractText) {
        results.push({
          title: data.Heading || query,
          snippet: PromptInjectionGuard.defang(data.AbstractText),
          url: data.AbstractURL || 'https://duckduckgo.com',
          source: data.AbstractSource || 'DuckDuckGo Instant Answer',
        });
      }

      // Related Topics
      if (Array.isArray(data.RelatedTopics)) {
        for (const topic of data.RelatedTopics) {
          if (results.length >= (args.maxResults || 5)) break;
          if (topic.Text && topic.FirstURL) {
            results.push({
              title: topic.Text.split(' - ')[0] || query,
              snippet: PromptInjectionGuard.defang(topic.Text),
              url: topic.FirstURL,
              source: 'DuckDuckGo Related Topics',
            });
          }
        }
      }

      // Wrap whole search summary within Untrusted Boundary
      const wrappedProvenance = ResultVerifier.createProvenance(
        'EXTERNAL_SOURCE',
        'DuckDuckGo Instant Search',
        this.providerId,
        url,
        { resultCount: results.length }
      );

      return {
        success: true,
        data: {
          query,
          results,
          total: results.length,
        },
        provenance: wrappedProvenance,
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `তথ্য অনুসন্ধানে ত্রুটি: ${err.message}`,
        errorClass: err.name === 'TimeoutError' ? 'TIMEOUT_ERROR' : 'PROVIDER_ERROR',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'DuckDuckGo', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }
  }
}
