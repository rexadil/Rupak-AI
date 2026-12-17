/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MemoryCategory,
  MemoryRecord,
  MemoryCandidate,
  MemorySource,
  MemoryBoundary,
  MemoryScope,
  MemoryStatus,
  MemorySearchFilter,
} from '../../shared/types/memory';
import { auditLogger } from '../logging/auditLogger';
import { IMemoryStorageAdapter, FileMemoryStore } from './storage/memoryStorage';
import { MemorySecurityGuard } from './memorySecurity';
import { MemoryConflictResolver } from './memoryConflictResolver';
import { MemoryRetriever, ScoredMemory } from './memoryRetriever';
import { CandidateEngine, ExplicitMemoryCommand } from './candidateEngine';

export interface SaveMemoryInput {
  key: string;
  scope?: MemoryScope;
  category: MemoryCategory | string;
  content: string;
  contentBn?: string;
  confidence?: number;
  importance?: number;
  source?: MemorySource;
  reason?: string;
  tags?: string[];
  pinned?: boolean;
  expiresAt?: number;
  status?: MemoryStatus;
  metadata?: Record<string, any>;
}

export class MemoryEngine {
  private static instance: MemoryEngine;
  // In-memory cache keyed by userId -> Map<keyOrId, MemoryRecord>
  private userMemories: Map<string, Map<string, MemoryRecord>> = new Map();
  // Working transient memory per session
  private workingContexts: Map<string, string[]> = new Map();
  // Memory candidates pending confirmation or promotion
  private memoryCandidates: Map<string, MemoryCandidate[]> = new Map();
  // Real durable persistence store
  private storageAdapter: IMemoryStorageAdapter;

  private constructor(adapter?: IMemoryStorageAdapter) {
    this.storageAdapter = adapter || new FileMemoryStore();

    // Seed initial foundational memories for default user
    this.saveMemorySync('user_default_local', {
      key: 'primary_language',
      scope: 'USER_MEMORY',
      category: 'preference',
      content: 'ব্যবহারকারীর প্রধান ভাষা বাংলা, এবং তিনি প্রযুক্তির ক্ষেত্রে স্বাভাবিক ইংরেজি শব্দের মিশ্রণ পছন্দ করেন।',
      contentBn: 'প্রধান ভাষা বাংলা',
      confidence: 1.0,
      importance: 5,
      source: 'system_default',
      reason: 'Core communication default',
      tags: ['language', 'bengali', 'preference'],
      pinned: true,
      status: 'ACTIVE',
    });
  }

  public static getInstance(): MemoryEngine {
    if (!MemoryEngine.instance) {
      MemoryEngine.instance = new MemoryEngine();
    }
    return MemoryEngine.instance;
  }

  public getStorageAdapter(): IMemoryStorageAdapter {
    return this.storageAdapter;
  }

  private getUserMap(userId: string): Map<string, MemoryRecord> {
    let userMap = this.userMemories.get(userId);
    if (!userMap) {
      userMap = new Map();
      this.userMemories.set(userId, userMap);
      // Load any pre-existing durable records into cache asynchronously
      this.hydrateFromStorage(userId, userMap).catch((err) => {
        console.error(`[MemoryEngine] Error hydrating user memories for ${userId}:`, err);
      });
    }
    return userMap;
  }

  private async hydrateFromStorage(userId: string, targetMap: Map<string, MemoryRecord>): Promise<void> {
    try {
      const persisted = await this.storageAdapter.loadMemories(userId);
      for (const record of persisted) {
        // If not already in cache or if persisted is newer
        const existing = targetMap.get(record.key) || targetMap.get(record.id);
        if (!existing || existing.updatedAt < record.updatedAt) {
          targetMap.set(record.key, record);
          targetMap.set(record.id, record);
        }
      }
    } catch (err) {
      console.error(`[MemoryEngine] Hydration failed for ${userId}:`, err);
    }
  }

  private persistUserMemoriesAsync(userId: string): void {
    const userMap = this.getUserMap(userId);
    // Deduplicate by ID
    const uniqueRecords = Array.from(new Set(userMap.values())).filter(
      (rec) => rec.scope !== 'WORKING_MEMORY' && rec.scope !== 'SESSION_MEMORY'
    );

    this.storageAdapter.saveMemories(userId, uniqueRecords).catch((err) => {
      console.error(`[MemoryEngine] Failed persisting memories for ${userId}:`, err);
    });
  }

  private inferScopeFromCategory(category: string): MemoryScope {
    if (category === 'working') return 'WORKING_MEMORY';
    if (category === 'session') return 'SESSION_MEMORY';
    if (category === 'project') return 'PROJECT_MEMORY';
    if (category === 'system_config') return 'SYSTEM_MEMORY';
    return 'USER_MEMORY';
  }

  /**
   * Internal sync save for initialization
   */
  private saveMemorySync(userId: string, params: SaveMemoryInput): MemoryRecord {
    const userMap = this.getUserMap(userId);
    const existing = userMap.get(params.key);
    const now = Date.now();
    const scope = params.scope || this.inferScopeFromCategory(params.category);

    const item: MemoryRecord = {
      id: existing?.id || `mem_${scope.toLowerCase()}_${now}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      scope,
      key: params.key,
      category: params.category,
      content: params.content,
      contentBn: params.contentBn || params.content,
      confidence: params.confidence ?? 0.9,
      importance: params.importance ?? 3,
      source: params.source ?? 'user_explicit',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      status: params.status || 'ACTIVE',
      expiresAt: params.expiresAt,
      pinned: params.pinned ?? false,
      metadata: {
        ...(existing?.metadata || {}),
        ...(params.metadata || {}),
        reason: params.reason,
        tags: params.tags || [],
      },
    };

    userMap.set(item.key, item);
    userMap.set(item.id, item);
    return item;
  }

  /**
   * Primary method to save or update a memory record with security, conflict checks & persistence.
   */
  public saveMemory(userId: string, params: SaveMemoryInput, sessionId?: string): MemoryRecord {
    // 1. Security & Poisoning Check
    const sec = MemorySecurityGuard.validateContent(params.content);
    if (!sec.isSafe) {
      auditLogger.log(
        'MEMORY_SECURITY_BLOCKED',
        userId,
        `memory:${params.key}`,
        'DENIED',
        { reason: sec.reason, violationType: sec.violationType },
        sessionId
      );
      throw new Error(`Security Violation: ${sec.reason}`);
    }

    const userMap = this.getUserMap(userId);
    const existing = userMap.get(params.key) || (params.metadata?.id ? userMap.get(params.metadata.id) : undefined);
    const allRecords = Array.from(new Set(userMap.values()));
    const now = Date.now();
    const scope = params.scope || this.inferScopeFromCategory(params.category);
    const source = params.source ?? 'user_explicit';

    // 2. Conflict Evaluation
    const conflictResult = MemoryConflictResolver.evaluateConflict(allRecords, {
      key: params.key,
      content: params.content,
      source,
      confidence: params.confidence ?? 0.9,
      category: params.category,
    });

    let status: MemoryStatus = params.status || 'ACTIVE';
    const metadata: Record<string, any> = {
      ...(existing?.metadata || {}),
      ...(params.metadata || {}),
      reason: params.reason,
      tags: params.tags || [],
    };

    if (conflictResult.hasConflict && conflictResult.conflictReport) {
      if (conflictResult.conflictReport.resolution === 'OVERWRITE') {
        metadata.previousContent = conflictResult.conflictReport.existingRecord.content;
        metadata.supersededId = conflictResult.conflictReport.existingRecord.id;
        metadata.conflictResolvedAt = now;
        metadata.provenance = 'explicit_user_override';
        auditLogger.log(
          'MEMORY_CONFLICT',
          userId,
          `memory:${params.key}`,
          'SUCCESS',
          { resolution: 'OVERWRITE', explanation: conflictResult.conflictReport.explanation },
          sessionId
        );
      } else if (conflictResult.conflictReport.resolution === 'FLAG_CONFLICT') {
        status = 'CONFLICT';
        metadata.conflictWithId = conflictResult.conflictReport.existingRecord.id;
        auditLogger.log(
          'MEMORY_CONFLICT',
          userId,
          `memory:${params.key}`,
          'DENIED',
          { resolution: 'FLAG_CONFLICT', explanation: conflictResult.conflictReport.explanation },
          sessionId
        );
      }
    }

    const item: MemoryRecord = {
      id: existing?.id || `mem_${scope.toLowerCase()}_${now}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      scope,
      key: params.key,
      category: params.category,
      content: params.content,
      contentBn: params.contentBn || params.content,
      confidence: params.confidence ?? 0.9,
      importance: params.importance ?? 3,
      source,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      status,
      expiresAt: params.expiresAt,
      pinned: params.pinned ?? false,
      metadata,
    };

    userMap.set(item.key, item);
    userMap.set(item.id, item);

    // Audit safe metadata
    auditLogger.log(
      'MEMORY_SAVED',
      userId,
      `memory:${item.key}`,
      'SUCCESS',
      {
        id: item.id,
        scope: item.scope,
        category: item.category,
        importance: item.importance,
        status: item.status,
        contentSnippet: MemorySecurityGuard.sanitizeForAudit(item.content),
      },
      sessionId
    );

    // Persist durable memories
    this.persistUserMemoriesAsync(userId);

    return item;
  }

  public getMemory(userId: string, keyOrId: string): MemoryRecord | null {
    const userMap = this.getUserMap(userId);
    const item = userMap.get(keyOrId);
    if (item && item.status !== 'ARCHIVED' && item.status !== 'EXPIRED') {
      item.lastUsedAt = Date.now();
      return item;
    }
    return null;
  }

  /**
   * Full search & scored retrieval engine
   */
  public searchMemories(filter: MemorySearchFilter): ScoredMemory[] {
    const userMap = this.getUserMap(filter.userId);
    const allRecords = Array.from(new Set(userMap.values()));
    return MemoryRetriever.retrieve(allRecords, filter);
  }

  /**
   * Scored memory query returning MemoryRecords for backwards compatibility
   */
  public queryMemories(
    userId: string,
    queryText: string,
    category?: MemoryCategory | 'all',
    scope?: MemoryScope
  ): MemoryRecord[] {
    const scored = this.searchMemories({
      userId,
      query: queryText,
      category: category && category !== 'all' ? category : undefined,
      scope,
      limit: 6,
    });
    return scored.map((s) => s.record);
  }

  public getMemoriesByBoundary(userId: string, boundary: MemoryBoundary): MemoryRecord[] {
    const userMap = this.getUserMap(userId);
    const items = Array.from(new Set(userMap.values()));

    return items.filter((item) => {
      if (boundary === 'WORKING') return item.scope === 'WORKING_MEMORY' || item.category === 'working';
      if (boundary === 'SESSION') return item.scope === 'SESSION_MEMORY' || item.category === 'session';
      if (boundary === 'PROJECT') return item.scope === 'PROJECT_MEMORY' || item.category === 'project';
      if (boundary === 'SYSTEM') return item.scope === 'SYSTEM_MEMORY' || item.category === 'system_config';
      if (boundary === 'USER') return item.scope === 'USER_MEMORY';
      return true;
    });
  }

  public getAllMemories(userId: string, includeArchived = false): MemoryRecord[] {
    const userMap = this.getUserMap(userId);
    const items = Array.from(new Set(userMap.values()));
    return items
      .filter((item) => includeArchived || (item.status !== 'ARCHIVED' && item.status !== 'EXPIRED'))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public updateMemory(
    userId: string,
    idOrKey: string,
    patch: Partial<Omit<MemoryRecord, 'id' | 'userId' | 'createdAt'>>,
    sessionId?: string
  ): MemoryRecord | null {
    const userMap = this.getUserMap(userId);
    const existing = userMap.get(idOrKey);
    if (!existing) return null;

    if (patch.content) {
      const sec = MemorySecurityGuard.validateContent(patch.content);
      if (!sec.isSafe) {
        throw new Error(`Security Violation: ${sec.reason}`);
      }
    }

    const updated: MemoryRecord = {
      ...existing,
      ...patch,
      updatedAt: Date.now(),
      metadata: {
        ...existing.metadata,
        ...(patch.metadata || {}),
      },
    };

    userMap.set(updated.key, updated);
    userMap.set(updated.id, updated);

    auditLogger.log(
      'MEMORY_UPDATED',
      userId,
      `memory:${updated.key}`,
      'SUCCESS',
      { id: updated.id, scope: updated.scope, category: updated.category },
      sessionId
    );

    this.persistUserMemoriesAsync(userId);
    return updated;
  }

  public deleteMemory(userId: string, keyOrId: string, sessionId?: string): boolean {
    const userMap = this.getUserMap(userId);
    const existing = userMap.get(keyOrId);
    if (existing) {
      userMap.delete(existing.key);
      userMap.delete(existing.id);

      auditLogger.log('MEMORY_DELETED', userId, `memory:${existing.key}`, 'SUCCESS', { id: existing.id }, sessionId);

      // Remove from durable store
      this.storageAdapter.deleteMemory(userId, existing.id).catch((err) => {
        console.error(`[MemoryEngine] Error deleting memory from store:`, err);
      });

      return true;
    }
    return false;
  }

  public forgetCategory(userId: string, category: string, sessionId?: string): number {
    const userMap = this.getUserMap(userId);
    let count = 0;
    for (const [k, item] of Array.from(userMap.entries())) {
      if (item.category === category) {
        userMap.delete(k);
        count++;
      }
    }
    if (count > 0) {
      auditLogger.log('MEMORY_FORGOT', userId, `category:${category}`, 'SUCCESS', { count }, sessionId);
      this.persistUserMemoriesAsync(userId);
    }
    return count;
  }

  public clearSessionMemory(sessionId: string, userId = 'user_default_local'): number {
    this.workingContexts.delete(sessionId);
    const userMap = this.getUserMap(userId);
    let count = 0;
    for (const [k, item] of Array.from(userMap.entries())) {
      if (item.scope === 'SESSION_MEMORY' || item.metadata?.sessionId === sessionId) {
        userMap.delete(k);
        count++;
      }
    }
    return count;
  }

  public clearProjectMemory(projectId: string, userId: string): number {
    const userMap = this.getUserMap(userId);
    let count = 0;
    for (const [k, item] of Array.from(userMap.entries())) {
      if (item.scope === 'PROJECT_MEMORY' && item.metadata?.projectId === projectId) {
        userMap.delete(k);
        count++;
      }
    }
    if (count > 0) {
      this.storageAdapter.clearScope(userId, 'PROJECT_MEMORY', projectId).catch(() => {});
    }
    return count;
  }

  public clearWorkingMemory(sessionId: string): void {
    this.workingContexts.delete(sessionId);
  }

  public appendWorkingContext(sessionId: string, note: string): void {
    let ctx = this.workingContexts.get(sessionId);
    if (!ctx) {
      ctx = [];
      this.workingContexts.set(sessionId, ctx);
    }
    ctx.push(`[${new Date().toLocaleTimeString('bn-BD')}] ${note}`);
    if (ctx.length > 20) ctx.shift();
  }

  public getWorkingContext(sessionId: string): string[] {
    return this.workingContexts.get(sessionId) || [];
  }

  /**
   * Process explicit commands ("এটা মনে রাখুন", "ভুলে যান")
   */
  public handleExplicitCommand(
    userId: string,
    userText: string,
    sessionId?: string,
    activeProjectId?: string
  ): { handled: boolean; action?: 'REMEMBER' | 'FORGET'; memory?: MemoryRecord; messageBn?: string } {
    const parsed = CandidateEngine.parseExplicitCommand(userText);

    if (parsed.type === 'FORGET') {
      const targetQuery = parsed.content || '';
      // Find candidate memory to delete
      const scored = this.searchMemories({ userId, query: targetQuery, limit: 1 });
      if (scored.length > 0) {
        const toDelete = scored[0].record;
        this.deleteMemory(userId, toDelete.id, sessionId);
        return {
          handled: true,
          action: 'FORGET',
          messageBn: `স্মৃতি থেকে "${toDelete.content}" তথ্যটি মুছে ফেলা হয়েছে।`,
        };
      }
      return {
        handled: true,
        action: 'FORGET',
        messageBn: 'মুছে ফেলার মতো কোনো মেলানো স্মৃতি পাওয়া যায়নি।',
      };
    }

    if (parsed.type === 'REMEMBER' && parsed.content) {
      const cand = CandidateEngine.evaluateCandidate(userText, activeProjectId);
      if (cand) {
        const saved = this.saveMemory(
          userId,
          {
            key: cand.key,
            scope: cand.scope,
            category: cand.category,
            content: cand.content,
            confidence: cand.confidence,
            importance: cand.suggestedImportance,
            source: 'user_explicit',
            reason: cand.reason,
            metadata: cand.metadata,
          },
          sessionId
        );
        return {
          handled: true,
          action: 'REMEMBER',
          memory: saved,
          messageBn: `তথ্যটি মনে রেখেছি: "${saved.content}"`,
        };
      }
    }

    return { handled: false };
  }

  /**
   * Memory candidate workflows
   */
  public addCandidate(userId: string, candidate: Omit<MemoryCandidate, 'id' | 'detectedAt'>): MemoryCandidate {
    const fullCandidate: MemoryCandidate = {
      ...candidate,
      id: `cand_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      detectedAt: Date.now(),
    };

    let list = this.memoryCandidates.get(userId);
    if (!list) {
      list = [];
      this.memoryCandidates.set(userId, list);
    }
    list.push(fullCandidate);
    if (list.length > 10) list.shift();

    return fullCandidate;
  }

  public getCandidates(userId: string): MemoryCandidate[] {
    return this.memoryCandidates.get(userId) || [];
  }

  public approveCandidate(userId: string, candidateId: string, sessionId?: string): MemoryRecord | null {
    const candidates = this.getCandidates(userId);
    const index = candidates.findIndex((c) => c.id === candidateId);
    if (index === -1) return null;

    const cand = candidates[index];
    candidates.splice(index, 1);

    return this.saveMemory(
      userId,
      {
        key: cand.key,
        scope: cand.scope,
        category: cand.category,
        content: cand.content,
        confidence: cand.confidence,
        importance: cand.suggestedImportance,
        source: cand.source,
        reason: cand.reason,
        metadata: cand.metadata,
      },
      sessionId
    );
  }

  public dismissCandidate(userId: string, candidateId: string): boolean {
    const candidates = this.getCandidates(userId);
    const index = candidates.findIndex((c) => c.id === candidateId);
    if (index !== -1) {
      candidates.splice(index, 1);
      return true;
    }
    return false;
  }
}

export const memoryEngine = MemoryEngine.getInstance();
