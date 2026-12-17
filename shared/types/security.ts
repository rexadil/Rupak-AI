/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'guest' | 'user' | 'operator' | 'admin';

export interface AuthUser {
  uid: string;
  email?: string;
  displayName?: string;
  role: UserRole;
  tenantId?: string;
  honorificPreference?: 'aapni' | 'tumi';
}

export type AuditActionType =
  | 'AUTH_LOGIN'
  | 'VOICE_SESSION_START'
  | 'VOICE_SESSION_END'
  | 'TOOL_CALLED'
  | 'TOOL_APPROVED'
  | 'TOOL_REJECTED'
  | 'TOOL_FAILED'
  | 'INTENT_CLASSIFIED'
  | 'MEMORY_SAVED'
  | 'MEMORY_DELETED'
  | 'MEMORY_UPDATED'
  | 'MEMORY_FORGOT'
  | 'MEMORY_CONFLICT'
  | 'MEMORY_SECURITY_BLOCKED'
  | 'MEMORY_INSPECTED'
  | 'ACTION_CREATED'
  | 'ACTION_CONFIRMATION_REQUESTED'
  | 'ACTION_CONFIRMED'
  | 'ACTION_REJECTED'
  | 'ACTION_EXECUTED'
  | 'ACTION_FAILED'
  | 'ACTION_RETRY'
  | 'ACTION_CANCELLED'
  | 'SECURITY_VIOLATION'
  | 'INTEGRATION_CONNECT_ATTEMPT'
  | 'INTEGRATION_CONNECTED'
  | 'INTEGRATION_DISCONNECTED'
  | 'INTEGRATION_REVOKED'
  | 'INTEGRATION_OPERATION'
  | 'DEVICE_BRIDGE_CONNECTED'
  | 'DEVICE_BRIDGE_DISCONNECTED'
  | 'DEVICE_COMMAND_DISPATCHED'
  | 'DEVICE_COMMAND_COMPLETED'
  | 'DEVICE_COMMAND_FAILED';

export interface AuditEvent {
  id: string;
  timestamp: number;
  userId: string;
  sessionId?: string;
  action: AuditActionType;
  resource: string;
  status: 'SUCCESS' | 'FAILURE' | 'DENIED' | 'PENDING';
  details: Record<string, any>;
  ipAddress?: string;
}

export interface SecuritySessionToken {
  sessionId: string;
  userId: string;
  issuedAt: number;
  expiresAt: number;
  allowedTools: string[];
}
