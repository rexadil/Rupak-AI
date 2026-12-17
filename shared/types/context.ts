/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntentType } from './intent';
import { MemoryItem } from './memory';

export interface TurnMessage {
  role: 'user' | 'model' | 'system';
  text: string;
  timestamp: number;
}

export interface ActiveTask {
  taskId: string;
  description: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  startedAt: number;
  toolsInvoked: string[];
}

export interface SystemStateSnapshot {
  voiceState: string;
  isOnline: boolean;
  timezone: string;
  batteryLevel?: number;
  activeModel: string;
  registeredToolsCount: number;
}

/**
 * Structured context object for cognitive processing.
 * Isolates and selects only relevant context to avoid dumping bloated histories.
 */
export interface ResolvedContext {
  userId: string;
  sessionId: string;
  userHonorific: 'aapni' | 'tumi';
  currentConversation: TurnMessage[];
  activeTask?: ActiveTask;
  recentUserIntent?: IntentType;
  toolResults: Array<{ tool: string; result: any; timestamp: number }>;
  relevantMemories: MemoryItem[];
  systemState: SystemStateSnapshot;
  compressedSummary?: string;
}
