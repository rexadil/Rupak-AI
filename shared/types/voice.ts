/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type VoiceState =
  | 'IDLE'
  | 'CONNECTING'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'TOOL_RUNNING'
  | 'WAITING_APPROVAL'
  | 'MUTED'
  | 'INTERRUPTED'
  | 'RECONNECTING'
  | 'ERROR';

export function normalizeVoiceState(state: string | null | undefined): VoiceState {
  if (!state) return 'IDLE';
  const upper = state.toUpperCase();
  switch (upper) {
    case 'IDLE':
      return 'IDLE';
    case 'CONNECTING':
      return 'CONNECTING';
    case 'LISTENING':
      return 'LISTENING';
    case 'THINKING':
      return 'THINKING';
    case 'SPEAKING':
      return 'SPEAKING';
    case 'TOOL-RUNNING':
    case 'TOOL_RUNNING':
      return 'TOOL_RUNNING';
    case 'WAITING-APPROVAL':
    case 'WAITING_APPROVAL':
      return 'WAITING_APPROVAL';
    case 'MUTED':
      return 'MUTED';
    case 'INTERRUPTED':
      return 'INTERRUPTED';
    case 'RECONNECTING':
      return 'RECONNECTING';
    case 'ERROR':
      return 'ERROR';
    default:
      return 'IDLE';
  }
}

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed';

export interface AudioStreamConfig {
  inputSampleRate: number; // default 16000
  outputSampleRate: number; // default 24000
  channels: number; // 1 (mono)
  chunkSize: number; // 2048 or 4096
}

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'model' | 'system';
  text: string;
  isFinal: boolean;
  timestamp: number;
  detectedEmotion?: string;
  language?: string;
}

export interface VoiceMetrics {
  latencyMs: number;
  inputVolume: number;
  outputVolume: number;
  packetsSent: number;
  packetsReceived: number;
  interruptionsCount: number;
}
