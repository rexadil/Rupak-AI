/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MemoryRecord, MemoryConflictReport, MemorySource } from '../../shared/types/memory';

export class MemoryConflictResolver {
  /**
   * Compares incoming memory with existing memories to detect contradictions.
   */
  public static evaluateConflict(
    existingMemories: MemoryRecord[],
    incoming: {
      key: string;
      content: string;
      source: MemorySource;
      confidence: number;
      category: string;
    }
  ): {
    hasConflict: boolean;
    conflictReport?: MemoryConflictReport;
    clarificationPromptBn?: string;
  } {
    // Find existing active memory with matching key or category subject
    const matching = existingMemories.find(
      (m) =>
        m.status === 'ACTIVE' &&
        (m.key.toLowerCase() === incoming.key.toLowerCase() ||
          (m.category === incoming.category && this.isContradictoryContent(m.content, incoming.content)))
    );

    if (!matching) {
      return { hasConflict: false };
    }

    // If contents are effectively identical, no conflict
    if (this.normalize(matching.content) === this.normalize(incoming.content)) {
      return { hasConflict: false };
    }

    // Determine resolution based on source & confidence
    const isExplicitUser = incoming.source === 'user_explicit' || incoming.source === 'user_direct';

    if (isExplicitUser && incoming.confidence >= 0.8) {
      // User explicitly updated this information: Allow update with provenance
      return {
        hasConflict: true,
        conflictReport: {
          existingRecord: matching,
          conflictingContent: incoming.content,
          source: incoming.source,
          detectedAt: Date.now(),
          resolution: 'OVERWRITE',
          explanation: `User explicitly updated existing memory '${matching.key}'. Provenance preserved.`,
        },
      };
    } else {
      // Inferred or low confidence: Flag conflict and generate clarification prompt
      const promptBn = `আমি লক্ষ করেছি আপনার আগের স্মৃতিতে ছিল: "${matching.content}"। কিন্তু এখন বলা হয়েছে: "${incoming.content}"। আপনি কি নতুন তথ্যটি আপডেট করতে চান নাকি আগেরটিই বহাল থাকবে?`;

      return {
        hasConflict: true,
        conflictReport: {
          existingRecord: matching,
          conflictingContent: incoming.content,
          source: incoming.source,
          detectedAt: Date.now(),
          resolution: 'FLAG_CONFLICT',
          explanation: `Incoming inferred memory contradicts active memory '${matching.key}'. Flagged as CONFLICT.`,
        },
        clarificationPromptBn: promptBn,
      };
    }
  }

  private static normalize(text: string): string {
    return text.toLowerCase().replace(/[।.,!?\s]+/g, ' ').trim();
  }

  private static isContradictoryContent(a: string, b: string): boolean {
    const na = this.normalize(a);
    const nb = this.normalize(b);
    if (na === nb) return false;

    // Direct negation markers
    if (
      (na.includes('ব্যবহার করি') && nb.includes('ব্যবহার করি না')) ||
      (na.includes('পছন্দ') && nb.includes('অপছন্দ')) ||
      (na.includes('like') && nb.includes('hate'))
    ) {
      return true;
    }

    return false;
  }
}
