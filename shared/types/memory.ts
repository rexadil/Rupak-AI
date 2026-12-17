/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MemoryScope =
  | 'WORKING_MEMORY'  // Current reasoning/task context (ephemeral, within active task)
  | 'SESSION_MEMORY'  // Current conversation/session (ephemeral, cleared on session end)
  | 'USER_MEMORY'     // Durable user preferences/facts explicitly worth retaining
  | 'PROJECT_MEMORY'  // Durable project-specific context (codebase, architecture facts)
  | 'SYSTEM_MEMORY';  // Immutable application configuration only (read-only system defaults)

export type MemoryCategory =
  | 'working'        // Transient context for current active task
  | 'session'        // Ephemeral summary for active session
  | 'user'           // Long-term durable user knowledge/preference
  | 'project'        // Active project details, tech stack, architecture facts
  | 'preference'     // Explicit user preferences (language, style, tools)
  | 'personal_fact'  // Verified personal details (name, timezone, role)
  | 'rule'           // Explicit operational rules
  | 'system_config'; // Immutable system-level defaults

export type MemoryBoundary = 'WORKING' | 'SESSION' | 'USER' | 'PROJECT' | 'SYSTEM';

export type MemoryStatus = 'ACTIVE' | 'ARCHIVED' | 'CONFLICT' | 'EXPIRED';

export type MemorySource =
  | 'user_explicit'      // User explicitly commanded: "Remember that..."
  | 'assistant_inferred' // Detected strong pattern worth suggesting
  | 'tool_verified'      // Verified from tool execution output
  | 'system_default'     // Built-in system baseline
  | 'user_direct'        // Direct explicit user input (backwards compatibility alias)
  | 'tool_result'        // Legacy alias for tool_verified
  | 'project_context';   // Legacy alias for project extraction

export interface MemoryRecord {
  id: string;
  userId: string;
  scope: MemoryScope;
  key: string;
  content: string;
  contentBn?: string;
  category: MemoryCategory | string;
  importance: number;      // 1 (trivial) to 5 (critical)
  confidence: number;      // 0.0 to 1.0
  source: MemorySource;
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
  status: MemoryStatus;
  expiresAt?: number;      // Optional epoch timestamp for auto-expiry
  metadata: {
    projectId?: string;
    sessionId?: string;
    tags?: string[];
    conflictWithId?: string;
    previousContent?: string;
    provenance?: string;
    verifiedBy?: string;
    reason?: string;
    [key: string]: any;
  };
  pinned?: boolean;
}

// MemoryItem is an alias of MemoryRecord for backwards compatibility
export type MemoryItem = MemoryRecord;

export interface MemoryCandidate {
  id: string;
  scope: MemoryScope;
  category: MemoryCategory | string;
  key: string;
  content: string;
  suggestedImportance: number;
  confidence: number;
  reason: string;
  source: MemorySource;
  detectedAt: number;
  metadata?: Record<string, any>;
}

export interface MemorySearchFilter {
  userId: string;
  scope?: MemoryScope | MemoryScope[];
  category?: string;
  projectId?: string;
  status?: MemoryStatus;
  query?: string;
  tags?: string[];
  includeExpired?: boolean;
  limit?: number;
}

export interface MemoryConflictReport {
  existingRecord: MemoryRecord;
  conflictingContent: string;
  source: MemorySource;
  detectedAt: number;
  resolution: 'OVERWRITE' | 'FLAG_CONFLICT' | 'IGNORED';
  explanation: string;
}
