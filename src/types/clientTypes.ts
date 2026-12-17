/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VoiceState, ConnectionStatus } from '../../shared/types/voice';
import { AddressHonorific, VoiceName } from '../../shared/types/persona';
import { ToolRiskLevel } from '../../shared/types/tools';
import { MemoryItem } from '../../shared/types/memory';
import { AuditEvent } from '../../shared/types/security';

export interface UIState {
  voiceState: VoiceState;
  connectionStatus: ConnectionStatus;
  isMicActive: boolean;
  inputVolume: number;
  outputVolume: number;
  honorific: AddressHonorific;
  voiceName: VoiceName;
  activeModel: string;
  errorMessage?: string;
  activeToolRequest?: {
    callId: string;
    toolName: string;
    args: Record<string, any>;
    riskLevel: ToolRiskLevel;
    descriptionBn: string;
  } | null;
  transcripts: Array<{
    id: string;
    role: 'user' | 'model' | 'system';
    text: string;
    timestamp: number;
  }>;
  memories: MemoryItem[];
  auditLogs: AuditEvent[];
}
