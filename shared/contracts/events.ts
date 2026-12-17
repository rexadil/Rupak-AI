/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VoiceState } from '../types/voice';
import { AddressHonorific, ExpertRoleId, PersonaMode, VoiceName } from '../types/persona';
import { ToolRiskLevel } from '../types/tools';
import { MemoryItem } from '../types/memory';
import { ConnectedDeviceInfo } from '../types/deviceBridge';

// Client to Server Messages
export type ClientMessage =
  | {
      type: 'client:init';
      payload: {
        sessionId: string;
        token?: string;
        honorific?: AddressHonorific;
        voice?: VoiceName;
        personaMode?: PersonaMode;
        currentRole?: ExpertRoleId;
        userId?: string;
      };
    }
  | {
      type: 'client:audio';
      payload: {
        data: string; // Base64 PCM 16kHz audio
      };
    }
  | {
      type: 'client:text';
      payload: {
        text: string;
      };
    }
  | {
      type: 'client:interrupt';
      payload: {
        timestamp: number;
      };
    }
  | {
      type: 'client:tool_approval';
      payload: {
        callId: string;
        approved: boolean;
        reason?: string;
        token?: string;
      };
    }
  | {
      type: 'client:ping';
      payload: {
        timestamp: number;
      };
    };

export type HolographicContentType =
  | 'code'
  | 'presentation'
  | 'website'
  | 'calendar'
  | 'message'
  | 'document'
  | 'device_action'
  | 'general';

export type HolographicDisplayKind =
  | 'code'
  | 'presentation'
  | 'website'
  | 'calendar'
  | 'message'
  | 'document'
  | 'device_action';

export interface HolographicDisplayPayload {
  kind: HolographicDisplayKind;
  title: string;
  subtitle?: string;
  content: string;
  language?: string;
  slides?: HolographicSlide[];
  events?: HolographicCalendarEvent[];
  previewUrl?: string;
  previewHtml?: string;
  status?: 'idle' | 'loading' | 'success' | 'empty' | 'error' | 'clarification';
  errorMessageBn?: string;
  isLoading?: boolean;
  activeRequestId?: string;
  isAmbiguous?: boolean;
  metadata?: {
    recipient?: string;
    subject?: string;
    actionLabel?: string;
    version?: string;
    source?: string;
    [key: string]: any;
  };
}

export interface HolographicSlide {
  title: string;
  bullets: string[];
  notes?: string;
}

export interface HolographicCalendarEvent {
  id: string;
  title: string;
  time: string;
  date: string;
  location?: string;
  attendees?: string[];
  type?: 'meeting' | 'review' | 'deadline' | 'personal';
}

export interface HolographicDisplayData {
  id: string;
  type: HolographicContentType;
  title: string;
  subtitle?: string;
  content: string;
  language?: string;
  slides?: HolographicSlide[];
  events?: HolographicCalendarEvent[];
  previewUrl?: string;
  previewHtml?: string;
  status?: 'idle' | 'loading' | 'success' | 'empty' | 'error' | 'clarification';
  errorMessageBn?: string;
  isLoading?: boolean;
  activeRequestId?: string;
  isAmbiguous?: boolean;
  metadata?: {
    recipient?: string;
    subject?: string;
    actionLabel?: string;
    version?: string;
    source?: string;
    [key: string]: any;
  };
  timestamp: number;
}

// Server to Client Messages
export type ServerMessage =
  | {
      type: 'server:ready';
      payload: {
        sessionId: string;
        model: string;
        voice: VoiceName;
        honorific: AddressHonorific;
        personaMode?: PersonaMode;
        currentRole?: ExpertRoleId;
        isLiveConnected: boolean;
      };
    }
  | {
      type: 'server:display_content';
      payload: HolographicDisplayData;
    }
  | {
      type: 'server:hide_display';
      payload?: {
        reason?: string;
      };
    }
  | {
      type: 'server:display';
      payload: {
        kind: HolographicDisplayKind;
        title: string;
        subtitle?: string;
        content: string;
        language?: string;
        slides?: HolographicSlide[];
        events?: HolographicCalendarEvent[];
        previewUrl?: string;
        previewHtml?: string;
        status?: 'idle' | 'loading' | 'success' | 'empty' | 'error' | 'clarification';
        errorMessageBn?: string;
        isLoading?: boolean;
        activeRequestId?: string;
        isAmbiguous?: boolean;
        metadata?: {
          recipient?: string;
          subject?: string;
          actionLabel?: string;
          version?: string;
          source?: string;
          [key: string]: any;
        };
      };
    }
  | {
      type: 'server:state';
      payload: {
        state: VoiceState;
        details?: string;
      };
    }
  | {
      type: 'server:audio';
      payload: {
        data: string; // Base64 PCM 24kHz audio
      };
    }
  | {
      type: 'server:transcript';
      payload: {
        id: string;
        role: 'user' | 'model' | 'system';
        text: string;
        isFinal: boolean;
        timestamp: number;
      };
    }
  | {
      type: 'server:interrupted';
      payload: {
        timestamp: number;
      };
    }
  | {
      type: 'server:tool_request';
      payload: {
        callId: string;
        toolName: string;
        riskLevel: ToolRiskLevel;
        requiresApproval: boolean;
        args: Record<string, any>;
        descriptionBn: string;
        requestedAt: number;
        confirmationToken?: string;
      };
    }
  | {
      type: 'server:tool_executed';
      payload: {
        callId: string;
        toolName: string;
        success: boolean;
        result?: any;
        error?: string;
        durationMs: number;
      };
    }
  | {
      type: 'server:memory_updated';
      payload: {
        item: MemoryItem;
        action: 'created' | 'updated' | 'deleted';
      };
    }
  | {
      type: 'server:error';
      payload: {
        code: string;
        message: string;
        messageBn?: string;
        fatal: boolean;
      };
    }
  | {
      type: 'server:devices_updated';
      payload: {
        devices: ConnectedDeviceInfo[];
      };
    }
  | {
      type: 'server:pong';
      payload: {
        timestamp: number;
      };
    };
