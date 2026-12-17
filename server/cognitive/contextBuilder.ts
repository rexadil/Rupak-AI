/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ResolvedContext, TurnMessage, ActiveTask, SystemStateSnapshot } from '../../shared/types/context';
import { IntentType } from '../../shared/types/intent';
import { MemoryRecord } from '../../shared/types/memory';
import { memoryEngine } from '../memory/memoryEngine';
import { toolRegistry } from '../tools/toolRegistry';
import { RUPAK_MODEL_CONFIG } from '../config/modelConfig';

export interface ContextBuilderParams {
  userId: string;
  sessionId: string;
  currentInput: string;
  userHonorific?: 'aapni' | 'tumi';
  intent?: IntentType;
  history?: TurnMessage[];
  activeTask?: ActiveTask;
  recentToolResults?: Array<{ tool: string; result: any; timestamp: number }>;
  activeProjectId?: string;
  voiceState?: string;
  activeModel?: string;
}

export interface MinimalCognitiveContext {
  userId: string;
  sessionId: string;
  currentInput: string;
  userHonorific: 'aapni' | 'tumi';
  activeTask?: ActiveTask;
  conversationTurns: TurnMessage[];
  relevantMemories: MemoryRecord[];
  verifiedToolResults: Array<{ tool: string; result: any; timestamp: number }>;
  systemState: SystemStateSnapshot;
  assembledPromptContext: string;
  charCount: number;
}

export class ContextBuilder {
  private static readonly MAX_HISTORY_TURNS = 6;
  private static readonly MAX_TOOL_RESULTS = 3;
  private static readonly MAX_MEMORIES = 5;
  private static readonly MAX_TOTAL_CHARS = 3000;

  /**
   * Constructs a bounded, deterministic, minimal cognitive context.
   *
   * CURRENT INPUT
   * + ACTIVE TASK
   * + RELEVANT SESSION CONTEXT
   * + RELEVANT DURABLE MEMORY
   * + VERIFIED TOOL RESULTS
   * → MINIMAL COGNITIVE CONTEXT
   */
  public static build(params: ContextBuilderParams): MinimalCognitiveContext {
    const {
      userId,
      sessionId,
      currentInput,
      userHonorific = 'aapni',
      history = [],
      activeTask,
      recentToolResults = [],
      activeProjectId,
      voiceState = 'idle',
      activeModel = RUPAK_MODEL_CONFIG.fallbackTextModel,
    } = params;

    // 1. SELECTIVE DURABLE MEMORY RETRIEVAL (Bounded to max 5 items)
    const scoredMemories = memoryEngine.searchMemories({
      userId,
      query: currentInput,
      projectId: activeProjectId,
      limit: this.MAX_MEMORIES,
    });

    const relevantMemories = scoredMemories.map((s) => s.record);

    // 2. BOUNDED CONVERSATION WINDOW (Last 4-6 turns)
    const conversationTurns = history.slice(-this.MAX_HISTORY_TURNS);

    // 3. RECENT VERIFIED TOOL RESULTS (Max 3)
    const verifiedToolResults = recentToolResults.slice(-this.MAX_TOOL_RESULTS);

    // 4. SYSTEM STATE SNAPSHOT
    const systemState: SystemStateSnapshot = {
      voiceState,
      isOnline: true,
      timezone: 'Asia/Dhaka',
      activeModel,
      registeredToolsCount: toolRegistry.getAllTools().length,
    };

    // 5. ASSEMBLE DETERMINISTIC CONTEXT TEXT
    const sections: string[] = [];

    // Memory section (if any relevant memories found)
    if (relevantMemories.length > 0) {
      const memoryLines = relevantMemories.map((m) => {
        const scopeLabel = m.scope === 'PROJECT_MEMORY' ? 'প্রজেক্ট তথ্য' : 'ব্যবহারকারী তথ্য';
        return `• [${scopeLabel}] ${m.content}`;
      });
      sections.push(`[প্রাসঙ্গিক স্মরণকৃত স্মৃতি]\n${memoryLines.join('\n')}`);
    }

    // Active Task section
    if (activeTask && activeTask.status !== 'COMPLETED') {
      sections.push(
        `[চলতি সক্রিয় টাস্ক]\nটাস্ক: ${activeTask.description} (অবস্থা: ${activeTask.status})`
      );
    }

    // Verified Tool Results section
    if (verifiedToolResults.length > 0) {
      const toolLines = verifiedToolResults.map(
        (t) => `• ${t.tool}: ${JSON.stringify(t.result).slice(0, 150)}`
      );
      sections.push(`[যাচাইকৃত সাম্প্রতিক টুল আউটপুট]\n${toolLines.join('\n')}`);
    }

    // Join and enforce deterministic character ceiling
    let assembledPromptContext = sections.join('\n\n');
    if (assembledPromptContext.length > this.MAX_TOTAL_CHARS) {
      assembledPromptContext = assembledPromptContext.slice(0, this.MAX_TOTAL_CHARS) + '...';
    }

    return {
      userId,
      sessionId,
      currentInput,
      userHonorific,
      activeTask,
      conversationTurns,
      relevantMemories,
      verifiedToolResults,
      systemState,
      assembledPromptContext,
      charCount: assembledPromptContext.length,
    };
  }

  /**
   * Compatibility wrapper for existing ContextResolver interface
   */
  public static toResolvedContext(params: ContextBuilderParams): ResolvedContext {
    const minimal = this.build(params);
    return {
      userId: minimal.userId,
      sessionId: minimal.sessionId,
      userHonorific: minimal.userHonorific,
      currentConversation: minimal.conversationTurns,
      activeTask: minimal.activeTask,
      recentUserIntent: params.intent,
      toolResults: minimal.verifiedToolResults,
      relevantMemories: minimal.relevantMemories,
      systemState: minimal.systemState,
      compressedSummary: minimal.assembledPromptContext,
    };
  }
}
