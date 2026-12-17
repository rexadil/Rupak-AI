/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuditActionType, AuditEvent } from '../../shared/types/security';

export class AuditLogger {
  private static instance: AuditLogger;
  private memoryBuffer: AuditEvent[] = [];
  private readonly maxBufferSize = 500;

  private constructor() {}

  public static getInstance(): AuditLogger {
    if (!AuditLogger.instance) {
      AuditLogger.instance = new AuditLogger();
    }
    return AuditLogger.instance;
  }

  public log(
    action: AuditActionType,
    userId: string,
    resource: string,
    status: 'SUCCESS' | 'FAILURE' | 'DENIED' | 'PENDING',
    details: Record<string, any> = {},
    sessionId?: string,
    ipAddress?: string
  ): AuditEvent {
    const event: AuditEvent = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: Date.now(),
      userId,
      sessionId,
      action,
      resource,
      status,
      details,
      ipAddress,
    };

    // Store in ring buffer
    this.memoryBuffer.unshift(event);
    if (this.memoryBuffer.length > this.maxBufferSize) {
      this.memoryBuffer.pop();
    }

    // Structured server log
    const logLine = `[AUDIT] ${new Date(event.timestamp).toISOString()} | ${action} | ${status} | user=${userId} | resource=${resource}`;
    if (status === 'FAILURE' || status === 'DENIED') {
      console.warn(logLine, details);
    } else {
      console.log(logLine);
    }

    return event;
  }

  public getRecentLogs(limit = 50, filterUserId?: string): AuditEvent[] {
    let logs = this.memoryBuffer;
    if (filterUserId) {
      logs = logs.filter((log) => log.userId === filterUserId);
    }
    return logs.slice(0, limit);
  }

  public clearLogs(): void {
    this.memoryBuffer = [];
  }
}

export const auditLogger = AuditLogger.getInstance();
