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
import { SsrfGuard } from '../security/ssrfGuard';
import { PromptInjectionGuard } from '../security/promptInjectionGuard';
import { ResultVerifier } from '../verification/resultVerifier';

export interface UrlContentArgs {
  url: string;
  maxContentLength?: number;
}

export interface UrlContentReport {
  url: string;
  domain: string;
  contentSnippet: string;
  wrappedContent: string;
  title?: string;
  contentLength: number;
}

export class UrlContentAdapter implements IntegrationAdapter<UrlContentArgs, UrlContentReport> {
  public readonly integrationId = 'integration:url_reader';
  public readonly category: IntegrationCategory = 'URL_CONTENT';
  public readonly providerId = 'public_web_fetcher';
  public readonly displayNameBn = 'ওয়েব কনটেন্ট বিশ্লেষক';
  public readonly displayNameEn = 'Secure Web Content Inspector';
  public readonly authMethod: IntegrationAuthMethod = 'NONE';
  public readonly defaultTimeoutMs = 8000;
  public readonly supportedOperations = ['fetch_content', 'parse_page'];
  public readonly requiredPermissions = ['READ_ONLY'];

  public isConfigured(): boolean {
    return true; // Public web retrieval with SSRF protections
  }

  public getMissingCredentials(): string[] {
    return [];
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number }> {
    return { healthy: true, latencyMs: 1 };
  }

  /**
   * Cleans raw HTML text into clean readable text
   */
  private cleanHtml(html: string): { title?: string; text: string } {
    let text = html;

    // Extract title
    const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : undefined;

    // Remove script and style elements
    text = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ');
    text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ');
    text = text.replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ');

    // Strip HTML tags
    text = text.replace(/<[^>]+>/g, ' ');

    // Unescape common HTML entities
    text = text
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

    // Collapse whitespace
    text = text.replace(/\s+/g, ' ').trim();

    return { title, text };
  }

  public async execute(
    operation: string,
    args: UrlContentArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<UrlContentReport>> {
    const startTime = Date.now();
    const rawUrl = args?.url;

    if (!rawUrl) {
      return {
        success: false,
        error: 'কোনো URL প্রদান করা হয়নি।',
        errorClass: 'VALIDATION_ERROR',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'UrlContentAdapter', this.providerId),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    // 1. SSRF Guard verification
    let validUrl: URL;
    try {
      validUrl = SsrfGuard.validateUrl(rawUrl);
    } catch (err: any) {
      return {
        success: false,
        error: `SSRF_BLOCKED: ${err.message}`,
        errorClass: 'SSRF_BLOCKED',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'SSRF Guard', this.providerId, rawUrl, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    // 2. Fetch public page
    try {
      const resp = await fetch(validUrl.toString(), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 RUPAK-Web-Reader/2.0',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        },
        signal: AbortSignal.timeout(this.defaultTimeoutMs),
      });

      if (!resp.ok) {
        throw new Error(`ওয়েবসাইট রেসপন্স স্ট্যাটাস: ${resp.status}`);
      }

      const rawHtml = await resp.text();
      const { title, text } = this.cleanHtml(rawHtml);

      const maxLen = Math.min(args.maxContentLength || 3000, 8000);
      const truncated = text.slice(0, maxLen);

      // 3. Prompt Injection Guard wrap
      const wrapped = PromptInjectionGuard.wrapUntrusted(truncated, validUrl.hostname, Date.now());

      const report: UrlContentReport = {
        url: validUrl.toString(),
        domain: validUrl.hostname,
        title,
        contentSnippet: truncated,
        wrappedContent: wrapped,
        contentLength: text.length,
      };

      return {
        success: true,
        data: report,
        provenance: ResultVerifier.createProvenance(
          'EXTERNAL_SOURCE',
          validUrl.hostname,
          this.providerId,
          validUrl.toString(),
          { contentLength: text.length }
        ),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `ওয়েব কনটেন্ট সংগ্রহে ব্যর্থতা: ${err.message}`,
        errorClass: err.name === 'TimeoutError' ? 'TIMEOUT_ERROR' : 'PROVIDER_ERROR',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', validUrl.hostname, this.providerId, validUrl.toString(), { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }
  }
}
