/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RateLimitConfig {
  maxRequestsPerMinute: number;
  burstCapacity: number;
}

export class ProviderRateLimiter {
  private tokens: number;
  private lastRefillTime: number;
  private retryAfterUntil: number = 0;
  private readonly config: RateLimitConfig;

  constructor(
    public readonly integrationId: string,
    configOrBurst?: Partial<RateLimitConfig> | number,
    requestsPerMinuteOrInterval?: number
  ) {
    if (typeof configOrBurst === 'number') {
      const burst = configOrBurst;
      let maxRpm = 60;
      if (typeof requestsPerMinuteOrInterval === 'number') {
        if (requestsPerMinuteOrInterval >= 1000) {
          // Specified as interval in milliseconds (e.g. 60000ms for 1 minute)
          maxRpm = (burst / requestsPerMinuteOrInterval) * 60000;
        } else {
          maxRpm = requestsPerMinuteOrInterval;
        }
      }
      this.config = {
        burstCapacity: burst,
        maxRequestsPerMinute: maxRpm,
      };
    } else {
      this.config = {
        maxRequestsPerMinute: configOrBurst?.maxRequestsPerMinute ?? 60,
        burstCapacity: configOrBurst?.burstCapacity ?? 10,
      };
    }
    this.tokens = this.config.burstCapacity;
    this.lastRefillTime = Date.now();
  }

  /**
   * Refill token bucket based on elapsed time
   */
  private refill(): void {
    const now = Date.now();
    const elapsedMs = now - this.lastRefillTime;
    const tokensToAdd = (elapsedMs / 60000) * this.config.maxRequestsPerMinute;

    if (tokensToAdd > 0) {
      this.tokens = Math.min(this.config.burstCapacity, this.tokens + tokensToAdd);
      this.lastRefillTime = now;
    }
  }

  /**
   * Check if request can proceed or if rate-limited
   */
  public acquireToken(): { allowed: boolean; waitMs: number } {
    const now = Date.now();

    // Check if provider explicitly signaled Retry-After
    if (this.retryAfterUntil > now) {
      return { allowed: false, waitMs: this.retryAfterUntil - now };
    }

    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { allowed: true, waitMs: 0 };
    }

    // Estimate wait time until next token
    const msPerToken = 60000 / this.config.maxRequestsPerMinute;
    const waitMs = Math.ceil(msPerToken);
    return { allowed: false, waitMs };
  }

  /**
   * Inform rate limiter that provider responded with 429 and Retry-After
   */
  public setRetryAfter(seconds: number): void {
    const safeSeconds = Math.max(1, Math.min(300, seconds));
    this.retryAfterUntil = Date.now() + safeSeconds * 1000;
  }
}
