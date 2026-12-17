/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

export type ToolRiskLevel =
  | 'READ_ONLY'
  | 'LOW_RISK_ACTION'
  | 'APPROVAL_REQUIRED'
  | 'RESTRICTED';

export type ToolPermissionRequirement =
  | 'NONE'
  | 'USER_CONFIRMATION'
  | 'ADMIN_ONLY'
  | 'PROHIBITED';

export type ToolFailureBehavior =
  | 'FAIL_SILENT'
  | 'FAIL_OPEN'
  | 'RETRY_ONCE'
  | 'ABORT';

export type ToolAuditRequirement =
  | 'ALWAYS'
  | 'ON_ERROR'
  | 'NEVER';

export interface ToolParameterSchema {
  type: string;
  description: string;
  required?: boolean;
  enum?: string[];
  properties?: Record<string, ToolParameterSchema>;
  items?: ToolParameterSchema;
}

export interface ToolDefinition<TArgs = any, TResult = any> {
  name: string;
  purpose?: string;
  purposeBn?: string;
  descriptionEn: string;
  descriptionBn: string;
  parameters: {
    type: 'OBJECT';
    properties: Record<string, ToolParameterSchema>;
    required: string[];
  };
  inputSchema?: z.ZodType<TArgs>;
  outputSchema?: z.ZodType<TResult>;
  riskLevel: ToolRiskLevel;
  permissionRequirement: ToolPermissionRequirement;
  timeoutMs: number;
  failureBehavior?: ToolFailureBehavior;
  auditRequirement?: ToolAuditRequirement;
  auditBehavior?: 'ALWAYS' | 'ON_ERROR' | 'NEVER'; // Backwards compatibility
  execute: (args: TArgs, context: ToolExecutionContext) => Promise<TResult>;
}

export interface ToolExecutionContext {
  userId: string;
  sessionId: string;
  userHonorific: 'aapni' | 'tumi';
  userConfirmed?: boolean;
  ipAddress?: string;
  retryCount?: number;
}

export interface ToolCallRequest {
  callId: string;
  toolName: string;
  args: Record<string, any>;
  riskLevel: ToolRiskLevel;
  requiresApproval: boolean;
  descriptionBn: string;
  requestedAt: number;
}

export interface ToolCallResult {
  callId: string;
  toolName: string;
  success: boolean;
  result?: any;
  error?: string;
  durationMs: number;
  completedAt: number;
  validated?: boolean;
}
