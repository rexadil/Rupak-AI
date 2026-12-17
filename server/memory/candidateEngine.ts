/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MemoryCandidate, MemoryScope, MemoryCategory } from '../../shared/types/memory';
import { MemorySecurityGuard } from './memorySecurity';

export interface ExplicitMemoryCommand {
  type: 'REMEMBER' | 'FORGET' | 'NONE';
  content?: string;
  targetKey?: string;
}

export class CandidateEngine {
  private static readonly REMEMBER_TRIGGERS = [
    /(?:এটা\s+)?মনে\s+(?:রাখুন|রাখো|রাখিস|রেখো)[:\s]*(.*)/i,
    /remember\s+(?:that|this)[:\s]*(.*)/i,
    /(?:দয়া\s+করে\s+)?নোট\s+(?:রাখুন|রাখো)[:\s]*(.*)/i,
  ];

  private static readonly FORGET_TRIGGERS = [
    /(?:এটা\s+)?ভুলে\s+(?:যান|যাও|যাস|যেও)[:\s]*(.*)/i,
    /(?:এই\s+তথ্য\s+)?মুছে\s+(?:দিন|দাও|ফেলুন)[:\s]*(.*)/i,
    /forget\s+(?:that|this|about)[:\s]*(.*)/i,
    /delete\s+(?:this\s+)?memory[:\s]*(.*)/i,
  ];

  // Casual chatter patterns that must never be saved
  private static readonly CASUAL_CHATTER = [
    /^(হুম|হ্যাঁ|না|ধন্যবাদ|থ্যাংকস|কেমন\s+আছো|কেমন\s+আছেন|শুভ\s+সকাল|শুভ\s+রাত্রি|হ্যালো|হাই|ok|bye|hi|hello|thanks)$/i,
    /^(আমি\s+এখন\s+ব্যস্ত|আমি\s+চা\s+খাচ্ছি|একটু\s+পরে\s+কথা\s+বলছি|আজকে\s+বৃষ্টি\s+হচ্ছে|ভালো\s+লাগে\s+না)$/i,
  ];

  /**
   * Checks for explicit memory commands (Remember / Forget)
   */
  public static parseExplicitCommand(userText: string): ExplicitMemoryCommand {
    const trimmed = userText.trim();

    // 1. Check Forget
    for (const regex of this.FORGET_TRIGGERS) {
      const match = trimmed.match(regex);
      if (match) {
        const target = (match[1] || '').trim();
        return {
          type: 'FORGET',
          content: target || trimmed,
          targetKey: this.extractKeyFromSnippet(target),
        };
      }
    }

    // 2. Check Remember
    for (const regex of this.REMEMBER_TRIGGERS) {
      const match = trimmed.match(regex);
      if (match) {
        const content = (match[1] || '').trim();
        if (content.length > 2) {
          return {
            type: 'REMEMBER',
            content,
            targetKey: this.extractKeyFromSnippet(content),
          };
        }
      }
    }

    return { type: 'NONE' };
  }

  /**
   * Evaluates if a turn warrants candidate memory persistence
   */
  public static evaluateCandidate(
    userText: string,
    activeProjectId?: string
  ): MemoryCandidate | null {
    const text = userText.trim();

    // Reject casual phrases
    for (const chatter of this.CASUAL_CHATTER) {
      if (chatter.test(text)) return null;
    }

    // Security validation
    const secCheck = MemorySecurityGuard.validateContent(text);
    if (!secCheck.isSafe) {
      return null;
    }

    // Check for explicit remember command
    const explicit = this.parseExplicitCommand(text);
    if (explicit.type === 'REMEMBER' && explicit.content) {
      const isProjectRelated = /(?:প্রজেক্ট|কোডবেস|স্ট্যাক|লাইব্রেরি|রেপো|project|repo|stack)/i.test(
        explicit.content
      );

      const scope: MemoryScope = isProjectRelated && activeProjectId ? 'PROJECT_MEMORY' : 'USER_MEMORY';
      const category: MemoryCategory = isProjectRelated ? 'project' : 'preference';
      const key = explicit.targetKey || `user_explicit_${Date.now()}`;

      return {
        id: `cand_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        scope,
        category,
        key,
        content: explicit.content,
        suggestedImportance: 4,
        confidence: 0.95,
        reason: 'User gave an explicit instruction to remember this fact.',
        source: 'user_explicit',
        detectedAt: Date.now(),
        metadata: {
          projectId: isProjectRelated ? activeProjectId : undefined,
          explicitCommand: true,
        },
      };
    }

    // Inferred durable preference / fact patterns
    // e.g. "আমি সবসময় ডার্ক মোড পছন্দ করি", "আমার নাম রুবেল", "আমার পছন্দের ল্যাঙ্গুয়েজ পাইথন"
    const isPreference = /(পছন্দ|অপছন্দ|ব্যবহার\s+করি|prefer|always\s+use|favorite)/i.test(text);
    const isPersonalInfo = /(আমার\s+নাম|আমি\s+থাকি|আমার\s+পেশা|my\s+name\s+is|i\s+am\s+a)/i.test(text);
    const isProjectFact = /(আমাদের\s+প্রজেক্টের|এই\s+প্রজেক্টে|ডাটাবেজ\s+হিসেবে)/i.test(text);

    if (isPreference || isPersonalInfo || isProjectFact) {
      const scope: MemoryScope = isProjectFact && activeProjectId ? 'PROJECT_MEMORY' : 'USER_MEMORY';
      const category: MemoryCategory = isProjectFact
        ? 'project'
        : isPersonalInfo
        ? 'personal_fact'
        : 'preference';

      return {
        id: `cand_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        scope,
        category,
        key: this.extractKeyFromSnippet(text),
        content: text,
        suggestedImportance: 3,
        confidence: 0.8,
        reason: 'Detected durable preference or domain fact in user dialogue.',
        source: 'assistant_inferred',
        detectedAt: Date.now(),
        metadata: {
          projectId: isProjectFact ? activeProjectId : undefined,
        },
      };
    }

    return null;
  }

  private static extractKeyFromSnippet(text: string): string {
    const clean = text
      .toLowerCase()
      .replace(/[^a-z0-9\u0980-\u09FF\s_-]/g, '')
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join('_');
    return clean || `item_${Date.now()}`;
  }
}
