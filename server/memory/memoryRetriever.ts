/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MemoryRecord, MemorySearchFilter, MemoryScope } from '../../shared/types/memory';

export interface ScoredMemory {
  record: MemoryRecord;
  score: number;
  breakdown: {
    relevance: number;
    recency: number;
    importance: number;
    confidence: number;
  };
}

export class MemoryRetriever {
  private static readonly WEIGHTS = {
    relevance: 0.45,
    recency: 0.15,
    importance: 0.25,
    confidence: 0.15,
  };

  /**
   * Retrieves, filters, ranks, and bounds memories for a given user turn.
   */
  public static retrieve(
    allUserMemories: MemoryRecord[],
    filter: MemorySearchFilter
  ): ScoredMemory[] {
    const now = Date.now();
    const queryTokens = this.tokenize(filter.query || '');

    // 1. Strict filtering
    const eligible = allUserMemories.filter((record) => {
      // Tenant / User isolation
      if (record.userId !== filter.userId) return false;

      // Status filtering (only ACTIVE unless explicitly requested)
      if (filter.status) {
        if (record.status !== filter.status) return false;
      } else if (record.status !== 'ACTIVE') {
        return false;
      }

      // Auto-expiry check
      if (!filter.includeExpired && record.expiresAt && record.expiresAt < now) {
        return false;
      }

      // Scope isolation
      if (filter.scope) {
        const allowedScopes = Array.isArray(filter.scope) ? filter.scope : [filter.scope];
        if (!allowedScopes.includes(record.scope)) return false;
      }

      // Project isolation: if filtering for a project, do NOT leak other projects
      if (filter.projectId) {
        if (
          record.metadata?.projectId &&
          record.metadata.projectId !== filter.projectId &&
          record.scope === 'PROJECT_MEMORY'
        ) {
          return false;
        }
      } else if (record.scope === 'PROJECT_MEMORY' && record.metadata?.projectId) {
        // Without active project context, do not pull specific project memories
        return false;
      }

      // Category filter
      if (filter.category && filter.category !== 'all' && record.category !== filter.category) {
        return false;
      }

      return true;
    });

    // 2. Score each eligible memory
    const scored: ScoredMemory[] = eligible.map((record) => {
      const relevanceScore = this.computeRelevance(record, queryTokens);
      const recencyScore = this.computeRecency(record, now);
      const importanceScore = Math.min(Math.max(record.importance / 5, 0.2), 1.0);
      const confidenceScore = Math.min(Math.max(record.confidence, 0.1), 1.0);

      let totalScore =
        this.WEIGHTS.relevance * relevanceScore +
        this.WEIGHTS.recency * recencyScore +
        this.WEIGHTS.importance * importanceScore +
        this.WEIGHTS.confidence * confidenceScore;

      if (record.pinned) {
        totalScore += 0.35; // Pinned memory boost
      }

      return {
        record,
        score: totalScore,
        breakdown: {
          relevance: relevanceScore,
          recency: recencyScore,
          importance: importanceScore,
          confidence: confidenceScore,
        },
      };
    });

    // 3. Sort by score descending
    scored.sort((a, b) => b.score - a.score);

    // 4. Bound context: take top K (max 5-8), and limit cumulative character size to 1500 chars
    const maxItems = Math.min(filter.limit || 5, 8);
    const selected: ScoredMemory[] = [];
    let cumulativeChars = 0;
    const maxChars = 1500;

    for (const item of scored) {
      if (selected.length >= maxItems) break;

      // If query is present and relevance is zero and item is not pinned, skip
      if (queryTokens.length > 0 && item.breakdown.relevance === 0 && !item.record.pinned) {
        continue;
      }

      const itemLen = item.record.content.length;
      if (cumulativeChars + itemLen > maxChars && selected.length > 0) {
        break; // Context size bound reached
      }

      // Update lastUsedAt timestamp on retrieval
      item.record.lastUsedAt = now;
      selected.push(item);
      cumulativeChars += itemLen;
    }

    return selected;
  }

  private static tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\u0980-\u09FF\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 1);
  }

  private static computeRelevance(record: MemoryRecord, queryTokens: string[]): number {
    if (queryTokens.length === 0) return 0.5; // Neutral relevance when no search query

    const contentLower = `${record.key} ${record.content} ${(record.metadata?.tags || []).join(' ')}`.toLowerCase();

    let matches = 0;
    for (const token of queryTokens) {
      if (contentLower.includes(token)) {
        matches++;
      }
    }

    return Math.min(matches / Math.max(queryTokens.length, 1), 1.0);
  }

  private static computeRecency(record: MemoryRecord, now: number): number {
    const refTime = record.lastUsedAt || record.updatedAt || record.createdAt;
    const diffHours = (now - refTime) / (1000 * 60 * 60);

    if (diffHours <= 1) return 1.0;
    if (diffHours <= 24) return 0.8;
    if (diffHours <= 168) return 0.5; // within 1 week
    return 0.3;
  }
}
