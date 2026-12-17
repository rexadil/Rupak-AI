/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CircuitBreakerState } from '../../../shared/types/integration';

export interface CircuitBreakerConfig {
  failureThreshold: number; // consecutive failures before opening (default: 5)
  cooldownPeriodMs: number; // time to wait before trying HALF_OPEN (default: 30000ms)
  successThresholdHalfOpen: number; // successful calls in half-open before closing (default: 2)
}

export class CircuitBreaker {
  private state: CircuitBreakerState = 'CLOSED';
  private failureCount: number = 0;
  private successCountHalfOpen: number = 0;
  private lastFailureTime: number = 0;
  private readonly config: CircuitBreakerConfig;

  constructor(
    public readonly integrationId: string,
    configOrThreshold?: Partial<CircuitBreakerConfig> | number,
    cooldownPeriodMs?: number
  ) {
    if (typeof configOrThreshold === 'number') {
      this.config = {
        failureThreshold: configOrThreshold,
        cooldownPeriodMs: cooldownPeriodMs ?? 30000,
        successThresholdHalfOpen: 2,
      };
    } else {
      this.config = {
        failureThreshold: configOrThreshold?.failureThreshold ?? 5,
        cooldownPeriodMs: configOrThreshold?.cooldownPeriodMs ?? 30000,
        successThresholdHalfOpen: configOrThreshold?.successThresholdHalfOpen ?? 2,
      };
    }
  }

  public getState(): CircuitBreakerState {
    if (this.state === 'OPEN') {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed >= this.config.cooldownPeriodMs) {
        this.state = 'HALF_OPEN';
        this.successCountHalfOpen = 0;
      }
    }
    return this.state;
  }

  public canExecute(): boolean {
    const currentState = this.getState();
    return currentState === 'CLOSED' || currentState === 'HALF_OPEN';
  }

  public recordSuccess(): void {
    if (this.state === 'HALF_OPEN') {
      this.successCountHalfOpen++;
      if (this.successCountHalfOpen >= this.config.successThresholdHalfOpen) {
        this.state = 'CLOSED';
        this.failureCount = 0;
        this.successCountHalfOpen = 0;
      }
    } else if (this.state === 'CLOSED') {
      this.failureCount = 0;
    }
  }

  public recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === 'HALF_OPEN') {
      // Re-trip immediately
      this.state = 'OPEN';
    } else if (this.failureCount >= this.config.failureThreshold) {
      this.state = 'OPEN';
    }
  }

  public reset(): void {
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.successCountHalfOpen = 0;
    this.lastFailureTime = 0;
  }
}
