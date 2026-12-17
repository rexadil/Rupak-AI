/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ResolvedContext, TurnMessage, ActiveTask, SystemStateSnapshot } from '../../shared/types/context';
import { IntentType } from '../../shared/types/intent';
import { ContextBuilder } from './contextBuilder';

export interface ContextResolverParams {
  userId: string;
  sessionId: string;
  userHonorific: 'aapni' | 'tumi';
  userInput: string;
  intent: IntentType;
  history?: TurnMessage[];
  activeTask?: ActiveTask;
  recentToolResults?: Array<{ tool: string; result: any; timestamp: number }>;
  activeProjectId?: string;
  voiceState?: string;
  activeModel?: string;
}

export class ContextResolver {
  public static resolve(params: ContextResolverParams): ResolvedContext {
    return ContextBuilder.toResolvedContext({
      userId: params.userId,
      sessionId: params.sessionId,
      currentInput: params.userInput,
      userHonorific: params.userHonorific,
      intent: params.intent,
      history: params.history,
      activeTask: params.activeTask,
      recentToolResults: params.recentToolResults,
      activeProjectId: params.activeProjectId,
      voiceState: params.voiceState,
      activeModel: params.activeModel,
    });
  }
}

