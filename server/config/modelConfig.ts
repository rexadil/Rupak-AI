/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VoiceName } from '../../shared/types/persona';
import { getServerEnv } from './env';

export interface ModelConfiguration {
  liveModel: string;
  extendedThinkingLiveModel: string;
  transcribeLiveModel: string;
  fallbackTextModel: string;
  ttsModel: string;
  defaultVoice: VoiceName;
  availableVoices: VoiceName[];
  sampleRateInput: number;
  sampleRateOutput: number;
}

const serverEnv = getServerEnv();
const AVAILABLE_VOICES: VoiceName[] = ['Fenrir', 'Zephyr', 'Puck', 'Charon', 'Kore', 'Aoede'];

function resolveDefaultVoice(): VoiceName {
  const raw = (process.env.DEFAULT_VOICE || 'Fenrir').trim() as VoiceName;
  return AVAILABLE_VOICES.includes(raw) ? raw : 'Fenrir';
}

export const RUPAK_MODEL_CONFIG: ModelConfiguration = {
  // Configurable Gemini Live API real-time audio model
  liveModel: serverEnv.LIVE_MODEL,
  extendedThinkingLiveModel: process.env.EXTENDED_LIVE_MODEL || serverEnv.LIVE_MODEL,
  transcribeLiveModel: process.env.TRANSCRIBE_LIVE_MODEL || serverEnv.LIVE_MODEL,
  fallbackTextModel: serverEnv.FALLBACK_MODEL,
  ttsModel: process.env.TTS_MODEL || 'gemini-2.5-flash-preview-tts',
  defaultVoice: resolveDefaultVoice(),
  availableVoices: AVAILABLE_VOICES,
  sampleRateInput: 16000,
  sampleRateOutput: 24000,
};
