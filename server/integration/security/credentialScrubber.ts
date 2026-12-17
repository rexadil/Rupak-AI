/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Credential Scrubber
 * Ensures secrets, tokens, API keys, passwords, and private headers are purged
 * before data is logged, audited, or returned to client interfaces.
 */
export class CredentialScrubber {
  private static SECRET_KEY_NAMES = new Set([
    'password',
    'passwd',
    'secret',
    'token',
    'accesstoken',
    'access_token',
    'refreshtoken',
    'refresh_token',
    'apikey',
    'api_key',
    'authorization',
    'bearer',
    'privatekey',
    'private_key',
    'clientsecret',
    'client_secret',
  ]);

  /**
   * Recursively scrubs sensitive values from an object or array
   */
  public static scrub<T>(obj: T): T {
    if (!obj || typeof obj !== 'object') {
      if (typeof obj === 'string') {
        return this.scrubString(obj) as unknown as T;
      }
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => this.scrub(item)) as unknown as T;
    }

    const clean: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      const lower = key.toLowerCase().replace(/[-_]/g, '');
      if (this.SECRET_KEY_NAMES.has(lower)) {
        clean[key] = lower.includes('key') ? '[REDACTED_API_KEY]' : '[REDACTED_SECRET]';
      } else if (typeof value === 'object' && value !== null) {
        clean[key] = this.scrub(value);
      } else if (typeof value === 'string') {
        clean[key] = this.scrubString(value);
      } else {
        clean[key] = value;
      }
    }
    return clean as T;
  }

  /**
   * Scrubs API key patterns or bearer tokens from raw strings
   */
  public static scrubString(str: string): string {
    if (!str || typeof str !== 'string') return '';

    return str
      // Bearer tokens
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      // Google API keys (AIza...)
      .replace(/AIza[0-9A-Za-z-_]{35}/g, '[REDACTED_GEMINI_KEY]')
      // Basic auth base64
      .replace(/Basic\s+[A-Za-z0-9+/=]+/gi, 'Basic [REDACTED]')
      // Generic token parameters (?key=xyz or &token=xyz)
      .replace(/([?&](?:key|token|secret|apiKey)=)[^&\s]+/gi, '$1[REDACTED]');
  }
}
