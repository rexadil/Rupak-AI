/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ActionRiskLevel =
  | 'READ_ONLY'
  | 'LOW_RISK_ACTION'
  | 'APPROVAL_REQUIRED'
  | 'RESTRICTED';

export type PermissionState =
  | 'GRANTED'
  | 'DENIED'
  | 'REQUIRES_CONFIRMATION';

export type ConfirmationState =
  | 'NONE'
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'EXPIRED';

export type ActionExecutionState =
  | 'PENDING'
  | 'AUTHORIZED'
  | 'RUNNING'
  | 'WAITING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'UNKNOWN';

export type ActionResultStatus =
  | 'SUCCESS'
  | 'PARTIAL'
  | 'FAILED'
  | 'UNKNOWN';

export interface ActionRecord {
  actionId: string;
  tool: string;
  input: Record<string, any>;
  inputHash: string;
  userId: string;
  sessionId: string;
  projectId?: string;
  riskLevel: ActionRiskLevel;
  permissionState: PermissionState;
  confirmationState: ConfirmationState;
  confirmationToken?: string;
  confirmationExpiresAt?: number;
  confirmationPromptBn?: string;
  executionState: ActionExecutionState;
  resultStatus?: ActionResultStatus;
  result?: any;
  error?: string;
  retryCount: number;
  maxRetries: number;
  isIdempotent: boolean;
  idempotencyKey?: string;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  durationMs?: number;
  auditRef?: string;
  metadata?: Record<string, any>;
}

export interface ActionPlanStep {
  stepId: string;
  actionId: string;
  tool: string;
  input: Record<string, any>;
  dependsOn?: string[];
  riskLevel: ActionRiskLevel;
  executionState: ActionExecutionState;
  resultStatus?: ActionResultStatus;
  result?: any;
  error?: string;
}

export interface ActionExecutionPlan {
  planId: string;
  goal: string;
  userId: string;
  sessionId: string;
  steps: ActionPlanStep[];
  currentStepIndex: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  createdAt: number;
  updatedAt: number;
}

export interface ActionConfirmationRequest {
  actionId: string;
  tool: string;
  riskLevel: ActionRiskLevel;
  descriptionBn: string;
  promptBn: string;
  expiresAt: number;
  token: string;
}
