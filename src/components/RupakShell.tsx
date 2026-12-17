/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Square,
  SlidersHorizontal,
  RefreshCw,
  AlertTriangle,
  X,
  CheckCircle2,
  Activity,
  Keyboard,
  Layers,
  VolumeX,
  Volume2,
  Smartphone,
  Monitor,
  Minimize2,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { RupakLogo } from './RupakLogo';
import { RupakCore } from './RupakCore';
import { RupakMiniOrb } from './RupakMiniOrb';
import { TranscriptPane } from './TranscriptPane';
import { ToolApprovalModal } from './ToolApprovalModal';
import { SystemStatusModal } from './SystemStatusModal';
import { ActionStatusWidget } from './ActionStatusWidget';
import { HolographicDisplay, HoloPresetKey } from './HolographicDisplay';
import { RupakDynamicPanel, PanelViewMode } from './RupakDynamicPanel';
import { AuthProfile } from './AuthProfile';
import { audioStreamer, AudioPermissionError } from '../services/audioStreamer';
import { LiveClient } from '../services/liveClient';
import { ClientHoloTrigger } from '../services/clientHoloTrigger';
import { VoiceStateMachine } from '../domain/voiceStateMachine';
import {
  VoiceState,
  ConnectionStatus,
  normalizeVoiceState,
  TranscriptEntry,
} from '../../shared/types/voice';
import {
  AddressHonorific,
  ExpertRoleId,
  EXPERT_ROLES,
  PersonaMode,
  PERSONA_MODES,
  VoiceName,
} from '../../shared/types/persona';
import { ToolRiskLevel } from '../../shared/types/tools';
import { ConnectedDeviceInfo } from '../../shared/types/deviceBridge';
import { ServerMessage, HolographicDisplayData } from '../../shared/contracts/events';

const STORAGE_KEY_PERSONA = 'rupak_persona_mode';
const STORAGE_KEY_HONORIFIC = 'rupak_honorific';
const STORAGE_KEY_VOICE = 'rupak_voice_name';
const STORAGE_KEY_ROLE = 'rupak_expert_role';

const ROLE_ORDER: ExpertRoleId[] = [
  'companion',
  'jarvis',
  'ultron',
  'sky',
  'researcher',
  'lecturer',
  'advisor',
  'analyst',
];

function readStoredPersona(): PersonaMode {
  try {
    const val = localStorage.getItem(STORAGE_KEY_PERSONA);
    if (val === 'JARVIS' || val === 'ULTRON' || val === 'COMPANION') return val;
  } catch {
    // ignore storage errors
  }
  return 'JARVIS';
}

function readStoredRole(): ExpertRoleId {
  try {
    const val = localStorage.getItem(STORAGE_KEY_ROLE) as ExpertRoleId | null;
    if (val && val in EXPERT_ROLES) return val;
  } catch {
    // ignore
  }
  return 'companion';
}

function readStoredHonorific(): AddressHonorific {
  try {
    const val = localStorage.getItem(STORAGE_KEY_HONORIFIC);
    if (val === 'aapni' || val === 'tumi') return val;
  } catch {
    // ignore
  }
  return 'aapni';
}

function readStoredVoice(): VoiceName {
  try {
    const val = localStorage.getItem(STORAGE_KEY_VOICE);
    if (val === 'Fenrir' || val === 'Aoede' || val === 'Kore' || val === 'Zephyr') return val;
  } catch {
    // ignore
  }
  return 'Fenrir';
}

/**
 * RUPAK HYBRID SKY + J.A.R.V.I.S. SHELL
 *
 * - Default view: Ultra-clean Obsidian (#030508) Sky-style voice centerpiece
 * - On-Demand HUD: Slides in HolographicDisplay / RupakDynamicPanel only on visual queries or tool results
 * - Multi-Device Bridge status awareness (Android + Windows agents)
 * - Selectable Persona Mode (JARVIS / ULTRON / COMPANION)
 * - All interactive touch targets >= 44px
 */
export const RupakShell: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();

  // Voice Runtime States
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [isMicActive, setIsMicActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [inputVolume, setInputVolume] = useState(0);
  const [outputVolume, setOutputVolume] = useState(0);

  // Persona & Identity Controls
  const [personaMode, setPersonaMode] = useState<PersonaMode>(() => readStoredPersona());
  const [currentRole, setCurrentRole] = useState<ExpertRoleId>(() => readStoredRole());
  const [honorific, setHonorific] = useState<AddressHonorific>(() => readStoredHonorific());
  const [voiceName, setVoiceName] = useState<VoiceName>(() => readStoredVoice());
  const [activeModel, setActiveModel] = useState('gemini-4-live');
  const [toolsCount, setToolsCount] = useState(23);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(true);

  // Connected Bridge Devices
  const [connectedDevices, setConnectedDevices] = useState<ConnectedDeviceInfo[]>([]);
  const [showDevicesPopover, setShowDevicesPopover] = useState(false);

  // Transcripts & Input Fallback
  const [textInput, setTextInput] = useState('');
  const [isTextConsoleOpen, setIsTextConsoleOpen] = useState(false);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [isTranscriptCollapsed, setIsTranscriptCollapsed] = useState(true);

  // Permissions & Diagnostic Errors
  const [permissionError, setPermissionError] = useState<AudioPermissionError | null>(null);

  // Minimize Mode + Overlay & On-Demand HUD Panels (collapsed/hidden during pure voice conversation)
  const [isShellMinimized, setIsShellMinimized] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [holographicData, setHolographicData] = useState<HolographicDisplayData | null>(null);
  const [isHolographicOpen, setIsHolographicOpen] = useState(false);
  const [isDynamicPanelHidden, setIsDynamicPanelHidden] = useState(true);
  const [dynamicPanelViewMode, setDynamicPanelViewMode] = useState<PanelViewMode>('WAVEFORM');
  const [pendingToolRequest, setPendingToolRequest] = useState<{
    callId: string;
    toolName: string;
    args: Record<string, any>;
    riskLevel: ToolRiskLevel;
    descriptionBn: string;
  } | null>(null);

  // Runtime refs for fresh state inside callbacks
  const stateMachineRef = useRef<VoiceStateMachine>(new VoiceStateMachine('IDLE'));
  const liveClientRef = useRef<LiveClient | null>(null);
  const holographicDataRef = useRef<HolographicDisplayData | null>(null);
  const transcriptsRef = useRef<Array<TranscriptEntry>>([]);
  const handleServerMessageRef = useRef<(msg: ServerMessage) => void>(() => {});
  const activeAsyncRequestIdRef = useRef<string>('');
  const isMicActiveRef = useRef(false);
  const isMutedRef = useRef(false);

  isMicActiveRef.current = isMicActive;
  isMutedRef.current = isMuted;

  const showContentPanel = (data: HolographicDisplayData, openFloatingWindow: boolean = true) => {
    holographicDataRef.current = data;
    setHolographicData(data);
    setIsDynamicPanelHidden(false);
    setDynamicPanelViewMode('CONTENT');
    if (openFloatingWindow) {
      setIsHolographicOpen(true);
    }
  };

  // Persist user preferences cleanly
  const updatePersonaPreferences = (
    nextPersona: PersonaMode,
    nextHonorific: AddressHonorific,
    nextVoice: VoiceName,
    nextRole: ExpertRoleId = currentRole
  ) => {
    try {
      localStorage.setItem(STORAGE_KEY_PERSONA, nextPersona);
      localStorage.setItem(STORAGE_KEY_HONORIFIC, nextHonorific);
      localStorage.setItem(STORAGE_KEY_VOICE, nextVoice);
      localStorage.setItem(STORAGE_KEY_ROLE, nextRole);
    } catch {
      // ignore storage quota errors
    }
    setPersonaMode(nextPersona);
    setCurrentRole(nextRole);
    setHonorific(nextHonorific);
    setVoiceName(nextVoice);
    liveClientRef.current?.connect(nextHonorific, nextVoice, nextPersona, nextRole);
  };

  const handleSelectRole = (role: ExpertRoleId) => {
    let nextPersona = personaMode;
    if (role === 'jarvis') nextPersona = 'JARVIS';
    else if (role === 'ultron') nextPersona = 'ULTRON';
    else if (role === 'sky') nextPersona = 'COMPANION';
    updatePersonaPreferences(nextPersona, honorific, voiceName, role);
  };

  // Fetch initial config, health, and connected bridge devices
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.apiKeyConfigured === 'boolean') {
          setApiKeyConfigured(data.apiKeyConfigured);
        }
        if (data.liveModel) setActiveModel(data.liveModel);
        if (typeof data.toolsRegistered === 'number') {
          setToolsCount(data.toolsRegistered);
        }
      })
      .catch(() => {});

    fetch('/api/devices')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.devices)) {
          setConnectedDevices(data.devices);
        }
      })
      .catch(() => {});

    const unsubscribe = stateMachineRef.current.subscribe((newState) => {
      setVoiceState(newState);
    });

    return () => unsubscribe();
  }, []);

  // Initialize Live Client
  useEffect(() => {
    const client = new LiveClient({
      onMessage: (msg: ServerMessage) => {
        handleServerMessageRef.current(msg);
      },
      onConnectionChange: (status) => {
        setConnStatus(status);
        if (status === 'connected') {
          stateMachineRef.current.transition({ type: 'CONNECTION_ESTABLISHED' });
        } else if (status === 'reconnecting') {
          stateMachineRef.current.transition({ type: 'CONNECTION_LOST' });
        } else if (status === 'failed') {
          stateMachineRef.current.transition({
            type: 'ERROR_OCCURRED',
            error: 'সার্ভারের সাথে সংযোগ স্থাপন করা সম্ভব হয়নি',
          });
        }
      },
      onError: (err) => {
        console.warn('[RupakShell] Client error:', err);
      },
    });

    liveClientRef.current = client;
    client.connect(honorific, voiceName, personaMode, currentRole);

    return () => {
      client.disconnect();
      audioStreamer.stopMicrophoneCapture();
      audioStreamer.stopPlayback();
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (showDevicesPopover) {
          setShowDevicesPopover(false);
        } else if (isHolographicOpen) {
          setIsHolographicOpen(false);
        } else if (voiceState === 'SPEAKING') {
          e.preventDefault();
          handleUserInterrupt();
        } else if (showSettingsDrawer) {
          setShowSettingsDrawer(false);
        } else if (showStatusModal) {
          setShowStatusModal(false);
        } else if (isTextConsoleOpen) {
          setIsTextConsoleOpen(false);
        }
      } else if (!isInput) {
        if (e.code === 'Space' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          handleToggleMic();
        } else if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          setIsTextConsoleOpen(true);
          setTimeout(() => {
            document.getElementById('input-text-message')?.focus();
          }, 50);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [voiceState, isHolographicOpen, showDevicesPopover, showSettingsDrawer, showStatusModal, isTextConsoleOpen]);

  // Server message handler
  const handleServerMessage = (msg: ServerMessage) => {
    switch (msg.type) {
      case 'server:ready':
        setActiveModel(msg.payload.model);
        if (msg.payload.personaMode) setPersonaMode(msg.payload.personaMode);
        if (msg.payload.currentRole && msg.payload.currentRole in EXPERT_ROLES) {
          setCurrentRole(msg.payload.currentRole);
          try {
            localStorage.setItem(STORAGE_KEY_ROLE, msg.payload.currentRole);
          } catch {}
        }
        stateMachineRef.current.transition({ type: 'CONNECTION_ESTABLISHED' });
        break;

      case 'server:devices_updated':
        setConnectedDevices(msg.payload.devices || []);
        break;

      case 'server:display':
        showContentPanel(
          {
            id: msg.payload.activeRequestId || `holo_${msg.payload.kind}_${Date.now()}`,
            type: msg.payload.kind,
            title: msg.payload.title,
            subtitle: msg.payload.subtitle || msg.payload.kind.toUpperCase(),
            content: msg.payload.content,
            language: msg.payload.language,
            slides: msg.payload.slides,
            events: msg.payload.events,
            previewUrl: msg.payload.previewUrl,
            previewHtml: msg.payload.previewHtml,
            status: msg.payload.status || (msg.payload.isLoading ? 'loading' : 'success'),
            errorMessageBn: msg.payload.errorMessageBn,
            isLoading: msg.payload.isLoading ?? false,
            activeRequestId: msg.payload.activeRequestId,
            isAmbiguous: msg.payload.isAmbiguous ?? false,
            metadata: msg.payload.metadata,
            timestamp: Date.now(),
          },
          true
        );
        break;

      case 'server:display_content':
        showContentPanel(msg.payload, true);
        break;

      case 'server:hide_display':
        setIsHolographicOpen(false);
        setIsDynamicPanelHidden(true);
        break;

      case 'server:state': {
        const normalized = normalizeVoiceState(msg.payload.state);
        stateMachineRef.current.setStateDirect(normalized);
        break;
      }

      case 'server:audio':
        stateMachineRef.current.transition({ type: 'MODEL_STARTED_SPEAKING' });
        audioStreamer.playChunk(msg.payload.data);
        break;

      case 'server:transcript':
        setTranscripts((prev) => {
          const existingIdx = prev.findIndex((t) => t.id === msg.payload.id);
          let next: Array<TranscriptEntry>;
          if (existingIdx !== -1) {
            next = [...prev];
            next[existingIdx] = {
              ...next[existingIdx],
              text: msg.payload.text,
              isFinal: msg.payload.isFinal,
            };
          } else {
            next = [
              ...prev,
              {
                id: msg.payload.id,
                role: msg.payload.role,
                text: msg.payload.text,
                isFinal: msg.payload.isFinal,
                timestamp: msg.payload.timestamp,
              },
            ];
          }
          transcriptsRef.current = next;
          return next;
        });

        if (msg.payload.role === 'user' && msg.payload.text) {
          const analysis = ClientHoloTrigger.analyze(msg.payload.text, {
            currentData: holographicDataRef.current,
            recentTranscripts: transcriptsRef.current,
          });
          if (analysis.shouldClose) {
            setIsHolographicOpen(false);
            setIsDynamicPanelHidden(true);
          } else if (analysis.holographicData) {
            showContentPanel(analysis.holographicData, true);
            if (analysis.isAmbiguous && analysis.clarificationPromptBn) {
              setTranscripts((prev) => {
                const next = [
                  ...prev,
                  {
                    id: `clarify_${Date.now()}`,
                    role: 'model' as const,
                    text: analysis.clarificationPromptBn!,
                    isFinal: true,
                    timestamp: Date.now(),
                  },
                ];
                transcriptsRef.current = next;
                return next;
              });
            }
          }
        }
        break;

      case 'server:interrupted':
        stateMachineRef.current.transition({ type: 'USER_INTERRUPTED' });
        audioStreamer.stopPlayback();
        setTimeout(() => {
          if (isMutedRef.current) {
            stateMachineRef.current.transition({ type: 'MIC_MUTED' });
          } else if (isMicActiveRef.current) {
            stateMachineRef.current.transition({ type: 'START_LISTENING' });
          } else {
            stateMachineRef.current.transition({ type: 'RESET_TO_IDLE' });
          }
        }, 350);
        break;

      case 'server:tool_request':
        stateMachineRef.current.transition({ type: 'WAITING_FOR_APPROVAL' });
        setPendingToolRequest(msg.payload);
        break;

      case 'server:tool_executed':
        stateMachineRef.current.transition({ type: 'MODEL_STARTED_THINKING' });
        break;

      case 'server:error':
        stateMachineRef.current.transition({
          type: 'ERROR_OCCURRED',
          error: msg.payload.messageBn || msg.payload.message,
        });
        setTranscripts((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'system',
            text: `বিজ্ঞপ্তি: ${msg.payload.messageBn || msg.payload.message}`,
            isFinal: true,
            timestamp: Date.now(),
          },
        ]);
        break;
    }
  };
  handleServerMessageRef.current = handleServerMessage;

  // Toggle Microphone Audio Stream
  const handleToggleMic = async () => {
    setPermissionError(null);

    if (isMicActive) {
      audioStreamer.stopMicrophoneCapture();
      audioStreamer.stopPlayback();
      setIsMicActive(false);
      setIsMuted(false);
      setInputVolume(0);
      setOutputVolume(0);
      stateMachineRef.current.transition({ type: 'RESET_TO_IDLE' });
    } else {
      try {
        stateMachineRef.current.transition({ type: 'START_CONNECTING' });

        if (connStatus !== 'connected') {
          liveClientRef.current?.connect(honorific, voiceName, personaMode, currentRole);
        }

        await audioStreamer.startMicrophoneCapture(
          (base64Chunk) => {
            if (isMutedRef.current) return;
            liveClientRef.current?.send({
              type: 'client:audio',
              payload: { data: base64Chunk },
            });
          },
          (inVol) => {
            setInputVolume(isMutedRef.current ? 0 : inVol);
          },
          (outVol) => {
            setOutputVolume(outVol);
          }
        );

        setIsMicActive(true);
        setIsMuted(false);
        stateMachineRef.current.transition({ type: 'START_LISTENING' });
      } catch (err: any) {
        console.error('[RupakShell] Mic start error:', err);
        setIsMicActive(false);
        stateMachineRef.current.transition({
          type: 'PERMISSION_DENIED',
          error: err?.messageBn || 'Microphone access denied',
        });
        setPermissionError(err);
      }
    }
  };

  // Toggle Mute while keeping mic session warm
  const handleToggleMute = () => {
    if (!isMicActive) {
      const nextMuted = !isMuted;
      setIsMuted(nextMuted);
      stateMachineRef.current.transition({ type: nextMuted ? 'MIC_MUTED' : 'RESET_TO_IDLE' });
      return;
    }
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nextMuted) {
      setInputVolume(0);
      stateMachineRef.current.transition({ type: 'MIC_MUTED' });
    } else {
      stateMachineRef.current.transition({ type: 'MIC_UNMUTED' });
    }
  };

  // Explicit user interruption / barge-in
  const handleUserInterrupt = () => {
    audioStreamer.stopPlayback();
    setOutputVolume(0);
    liveClientRef.current?.send({
      type: 'client:interrupt',
      payload: { timestamp: Date.now() },
    });
    stateMachineRef.current.transition({ type: 'USER_INTERRUPTED' });
    setTimeout(() => {
      if (isMutedRef.current) {
        stateMachineRef.current.transition({ type: 'MIC_MUTED' });
      } else if (isMicActiveRef.current) {
        stateMachineRef.current.transition({ type: 'START_LISTENING' });
      } else {
        stateMachineRef.current.transition({ type: 'RESET_TO_IDLE' });
      }
    }, 350);
  };

  // Send Text Query
  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const query = textInput.trim();
    if (!query) return;

    const analysis = ClientHoloTrigger.analyze(query, {
      currentData: holographicDataRef.current,
      recentTranscripts: transcriptsRef.current,
    });
    if (analysis.shouldClose) {
      setIsHolographicOpen(false);
      setIsDynamicPanelHidden(true);
    } else if (analysis.holographicData) {
      showContentPanel(analysis.holographicData, true);
      if (analysis.isAmbiguous && analysis.clarificationPromptBn) {
        setTranscripts((prev) => {
          const next = [
            ...prev,
            {
              id: `clarify_${Date.now()}`,
              role: 'model' as const,
              text: analysis.clarificationPromptBn!,
              isFinal: true,
              timestamp: Date.now(),
            },
          ];
          transcriptsRef.current = next;
          return next;
        });
      }
    }

    if (connStatus !== 'connected') {
      liveClientRef.current?.connect(honorific, voiceName, personaMode, currentRole);
    }

    liveClientRef.current?.send({
      type: 'client:text',
      payload: { text: query },
    });

    stateMachineRef.current.transition({ type: 'MODEL_STARTED_THINKING' });
    setTextInput('');
  };

  const handleManualReconnect = () => {
    stateMachineRef.current.transition({ type: 'START_CONNECTING' });
    liveClientRef.current?.retry();
  };

  const handleApproveTool = (callId: string) => {
    stateMachineRef.current.transition({ type: 'TOOL_RUNNING_STARTED' });
    liveClientRef.current?.send({
      type: 'client:tool_approval',
      payload: { callId, approved: true },
    });
    setPendingToolRequest(null);
  };

  const handleRejectTool = (callId: string, reason?: string) => {
    stateMachineRef.current.transition({
      type: isMicActiveRef.current ? 'START_LISTENING' : 'RESET_TO_IDLE',
    });
    liveClientRef.current?.send({
      type: 'client:tool_approval',
      payload: { callId, approved: false, reason },
    });
    setPendingToolRequest(null);
  };

  const handleSelectHoloPreset = (preset: HoloPresetKey) => {
    let cmd = 'কোন কিছু দেখাও';
    if (preset === 'search') cmd = 'ওয়েব সার্চ';
    else if (preset === 'email') cmd = 'ইমেইল ড্রাফট';
    else if (preset === 'whatsapp') cmd = 'হোয়াটসঅ্যাপ মেসেজ';
    else if (preset === 'code') cmd = 'কোড দেখাও';
    else if (preset === 'slides') cmd = 'প্রেজেন্টেশন স্লাইড';
    else if (preset === 'calendar') cmd = 'ক্যালেন্ডার দেখাও';
    else if (preset === 'telemetry') cmd = 'টেলিমেট্রি চার্ট';

    const analysis = ClientHoloTrigger.analyze(cmd);
    if (analysis.holographicData) {
      showContentPanel(analysis.holographicData, true);
    }
  };

  const handleDirectWebSearch = async (query: string) => {
    if (!query.trim()) return;

    const reqId = `holo_search_${Date.now()}`;
    activeAsyncRequestIdRef.current = reqId;

    showContentPanel(
      {
        id: reqId,
        type: 'website',
        status: 'loading',
        isLoading: true,
        title: `অনুসন্ধান করা হচ্ছে: ${query}...`,
        subtitle: 'ওয়েব অনুসন্ধান',
        content: `'${query}' ইন্টারনেটে অনুসন্ধান করা হচ্ছে...`,
        previewUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        timestamp: Date.now(),
      },
      true
    );

    try {
      const resp = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = await resp.json();
      const results: Array<{ title: string; snippet: string; url: string }> = data.results || [];

      if (activeAsyncRequestIdRef.current !== reqId) return;

      const resultHtml = `
        <div style="font-family: system-ui, sans-serif; padding: 16px; color: #e2e8f0; background: #030508;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(0,212,255,0.25); padding-bottom: 10px; margin-bottom: 14px;">
            <h3 style="margin: 0; color: #00f0ff; font-size: 14px;">অনুসন্ধান ফলাফল: "${query}"</h3>
            <span style="font-size: 11px; color: #00d4ff;">${results.length} টি ফলাফল</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 12px;">
            ${results
              .map(
                (r) => `
              <div style="padding: 10px 12px; background: rgba(10,14,20,0.9); border: 1px solid rgba(0,212,255,0.2); border-radius: 10px;">
                <a href="${r.url}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; font-weight: 600; text-decoration: none; font-size: 13px; display: block; margin-bottom: 4px;">
                  ${r.title} &rarr;
                </a>
                <p style="font-size: 12px; color: #94a3b8; margin: 0; line-height: 1.5;">${r.snippet}</p>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;

      showContentPanel(
        {
          id: reqId,
          type: 'website',
          status: results.length > 0 ? 'success' : 'empty',
          isLoading: false,
          title: `অনুসন্ধান: ${query}`,
          subtitle: `${results.length} টি ফলাফল`,
          content: `অনুসন্ধানের বিষয়: "${query}"\n${results
            .map((r) => `• ${r.title}\n  ${r.snippet}\n  ${r.url}`)
            .join('\n\n')}`,
          previewUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          previewHtml: resultHtml,
          metadata: {
            searchQuery: query,
            totalResults: results.length,
          },
          timestamp: Date.now(),
        },
        true
      );
    } catch {
      if (activeAsyncRequestIdRef.current !== reqId) return;

      showContentPanel(
        {
          id: reqId,
          type: 'website',
          status: 'error',
          isLoading: false,
          title: `অনুসন্ধান ত্রুটি: ${query}`,
          subtitle: 'সংযোগ বিঘ্নিত',
          content: `'${query}' সরাসরি গুগলে অনুসন্ধান করতে পারেন: https://www.google.com/search?q=${encodeURIComponent(query)}`,
          errorMessageBn: `'${query}' অনুসন্ধানের সময় সংযোগে সমস্যা হয়েছে।`,
          previewUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          timestamp: Date.now(),
        },
        true
      );
    }
  };

  const onlineDevicesCount = connectedDevices.filter((d) => d.status === 'online').length;
  const activePersonaInfo = PERSONA_MODES[personaMode];
  const activeRoleInfo = EXPERT_ROLES[currentRole] || EXPERT_ROLES.companion;

  return (
    <>
      {isShellMinimized ? (
        <div className="min-h-screen w-full bg-transparent pointer-events-none">
          <div className="pointer-events-auto">
            <RupakMiniOrb
              voiceState={voiceState}
              inputVolume={inputVolume}
              outputVolume={outputVolume}
              isMicActive={isMicActive}
              isMuted={isMuted}
              hasBufferedDisplay={Boolean(holographicData)}
              onRestore={() => setIsShellMinimized(false)}
              onToggleMic={handleToggleMic}
            />
          </div>
        </div>
      ) : (
        <div
          id="rupak-instrument-console"
          className="relative flex flex-col justify-between w-full min-h-screen bg-[#030508] text-slate-100 font-sans select-none overflow-x-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 38%, rgba(0, 212, 255, 0.07) 0%, rgba(3, 5, 8, 1) 68%)`,
          }}
        >
          {/* ====================================================================
              1. MINIMAL SKY + J.A.R.V.I.S. HEADER
              ==================================================================== */}
          <header
            id="rupak-header"
            className="w-full h-14 px-4 sm:px-6 flex items-center justify-between border-b border-[#00d4ff]/10 bg-[#030508]/85 backdrop-blur-xl z-20 shrink-0"
          >
            <div className="flex items-center gap-3 shrink-0">
              <RupakLogo size="sm" variant="default" showLabel={true} />
              <span className="hidden sm:inline text-xs text-slate-500 font-sans">·</span>
              <span className="hidden sm:inline text-xs text-slate-400 font-sans whitespace-nowrap">
                {currentRole !== 'companion' ? activeRoleInfo.shortLabelBn : activePersonaInfo.labelBn}
              </span>
            </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <AuthProfile />

          <ActionStatusWidget />

          {/* Paired Device Bridge Status Button */}
          <div className="relative">
            <button
              id="btn-devices-bridge"
              type="button"
              onClick={() => setShowDevicesPopover((prev) => !prev)}
              aria-label="যুক্ত ডিভাইসসমূহ"
              title="Android ও Windows ডিভাইস সংযোগ"
              className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border transition-colors flex items-center justify-center gap-1.5 text-xs font-sans cursor-pointer ${
                onlineDevicesCount > 0
                  ? 'bg-[#00d4ff]/10 border-[#00d4ff]/40 text-[#00f0ff]'
                  : 'bg-[#0a0e14] border-slate-800 text-slate-400 hover:text-[#00d4ff]'
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span className="tabular-nums font-medium">{onlineDevicesCount}</span>
            </button>

            {showDevicesPopover && (
              <div
                id="devices-bridge-popover"
                className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#0a0e14]/98 border border-[#00d4ff]/30 shadow-2xl p-3.5 z-50 text-xs"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#00d4ff]/15">
                  <span className="font-semibold text-slate-100">সংযুক্ত ডিভাইস (Bridge)</span>
                  <button
                    type="button"
                    onClick={() => setShowDevicesPopover(false)}
                    aria-label="বন্ধ করুন"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {connectedDevices.length === 0 ? (
                  <p className="text-slate-400 leading-relaxed py-2">
                    কোনো Android বা Windows ডিভাইস যুক্ত নেই। ডিভাইস নিয়ন্ত্রণ করতে <code className="text-[#00f0ff] font-mono">/bridge</code> এজেন্ট চালু করুন।
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {connectedDevices.map((dev) => (
                      <div
                        key={dev.deviceId}
                        className="flex items-center justify-between p-2 rounded-xl bg-[#05070b] border border-slate-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {dev.os === 'android' ? (
                            <Smartphone className="w-4 h-4 text-[#00d4ff] shrink-0" />
                          ) : (
                            <Monitor className="w-4 h-4 text-[#00d4ff] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-200 truncate">{dev.deviceName}</p>
                            <p className="text-[11px] text-slate-400 font-mono truncate">
                              {dev.os} · {dev.capabilities.length} capabilities
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-medium shrink-0 ${
                            dev.status === 'online' ? 'text-[#00f0ff]' : 'text-slate-500'
                          }`}
                        >
                          {dev.status === 'online' ? 'সক্রিয়' : 'অফলাইন'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Diagnostics & System Health Modal Trigger */}
          <button
            id="btn-status-diagnostics"
            type="button"
            onClick={() => setShowStatusModal(true)}
            aria-label="সিস্টেম স্ট্যাটাস ও ডায়াগনস্টিকস"
            title="সিস্টেম স্ট্যাটাস"
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-[#0a0e14] border border-slate-800 hover:border-[#00d4ff]/40 text-slate-300 hover:text-[#00f0ff] transition-colors flex items-center justify-center cursor-pointer"
          >
            <Activity className="w-4 h-4" />
          </button>

          {/* On-Demand Holographic Display Trigger */}
          <button
            id="btn-hologram-toggle"
            type="button"
            onClick={() => {
              if (!holographicData) {
                handleSelectHoloPreset('code');
              } else {
                setIsHolographicOpen((prev) => !prev);
              }
            }}
            aria-label="হলোগ্রাফিক ডিসপ্লে"
            title="হলোগ্রাফিক প্রজেকশন"
            className={`min-h-[44px] min-w-[44px] p-2 rounded-xl border transition-colors flex items-center justify-center cursor-pointer ${
              isHolographicOpen
                ? 'bg-[#00d4ff]/15 border-[#00f0ff] text-[#00f0ff]'
                : 'bg-[#0a0e14] border-slate-800 hover:border-[#00d4ff]/40 text-slate-300 hover:text-[#00f0ff]'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>

          {/* Settings / Persona Mode Drawer Toggle */}
          <button
            id="btn-open-settings"
            type="button"
            onClick={() => setShowSettingsDrawer(true)}
            aria-label="সেটিংস ও পারসোনা মোড"
            title="সেটিংস"
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-[#0a0e14] border border-slate-800 hover:border-[#00d4ff]/40 text-slate-300 hover:text-[#00f0ff] transition-colors flex items-center justify-center cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {/* Minimize to Floating Mini-Orb */}
          <button
            id="btn-minimize-shell"
            type="button"
            onClick={() => setIsShellMinimized(true)}
            aria-label="মিনিমাইজ করুন"
            title="মিনি-অরব মোড (Minimize)"
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-[#0a0e14] border border-slate-800 hover:border-[#00d4ff]/40 text-slate-300 hover:text-[#00f0ff] transition-colors flex items-center justify-center cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ====================================================================
          2. MAIN SKY CANVAS: FLUID ORB CENTERPIECE + ON-DEMAND HUD
          ==================================================================== */}
      <main className="flex-1 flex flex-col justify-between px-4 sm:px-6 py-4 max-w-md md:max-w-2xl lg:max-w-4xl xl:max-w-6xl w-full mx-auto relative overflow-hidden">
        {/* Permission Alert Banner */}
        {permissionError && (
          <div
            id="permission-alert-banner"
            className="w-full mb-3 p-3 rounded-xl bg-rose-950/40 border border-rose-800/70 text-rose-200 text-xs flex items-start gap-2.5 backdrop-blur-md"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-sans font-medium">{permissionError.messageBn}</p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  id="btn-retry-permission"
                  type="button"
                  onClick={handleToggleMic}
                  className="px-3 py-1.5 rounded-lg bg-rose-900/60 hover:bg-rose-800/80 border border-rose-700/60 text-xs text-rose-100 min-h-[44px] flex items-center justify-center cursor-pointer"
                >
                  আবার চেষ্টা করুন
                </button>
                <button
                  type="button"
                  onClick={() => setIsTextConsoleOpen(true)}
                  className="px-3 py-1.5 text-xs text-rose-200 hover:text-white underline min-h-[44px] flex items-center cursor-pointer"
                >
                  লিখে কথা বলুন
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPermissionError(null)}
              aria-label="বন্ধ করুন"
              className="text-rose-400 hover:text-rose-200 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!apiKeyConfigured && (
          <div className="w-full mb-3 p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/60 text-rose-200 text-xs text-center">
            GEMINI_API_KEY সেট করা নেই — ভয়েস সেশন সীমিত মোডে রয়েছে।
          </div>
        )}

        {/* Central Stage */}
        <div className="flex-1 w-full flex flex-col items-center justify-center gap-5 my-auto min-h-0">
          {/* Dominant Plasma/Glass Orb */}
          <RupakCore
            state={voiceState}
            inputVolume={inputVolume}
            outputVolume={outputVolume}
            onClick={handleToggleMic}
            onInterrupt={handleUserInterrupt}
            isMicActive={isMicActive}
            isMuted={isMuted}
          />

          {/* Sleek Compact Role Switcher */}
          <div
            id="rupak-role-pill-switcher"
            role="tablist"
            aria-label="রূপক রোল সুইচার"
            className="flex items-center gap-1 p-1 rounded-full bg-[#0a0e14]/75 border border-slate-800/80 max-w-full overflow-x-auto scrollbar-none"
          >
            {ROLE_ORDER.map((roleId) => {
              const roleInfo = EXPERT_ROLES[roleId];
              const isActive = currentRole === roleId;
              return (
                <button
                  key={roleId}
                  id={`role-chip-${roleId}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectRole(roleId)}
                  className={`min-h-[44px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#00d4ff]/15 text-[#00f0ff] border border-[#00d4ff]/45'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {roleInfo.shortLabelBn}
                </button>
              );
            })}
          </div>

          {/* Latest concise live caption during voice turns (no clutter box when idle) */}
          {transcripts.length > 0 && isTranscriptCollapsed && (
            <button
              type="button"
              onClick={() => setIsTranscriptCollapsed(false)}
              className="max-w-lg px-4 py-2 rounded-xl bg-[#0a0e14]/70 border border-slate-800/80 hover:border-[#00d4ff]/30 text-xs sm:text-sm text-slate-300 text-center line-clamp-2 transition-colors cursor-pointer min-h-[44px]"
            >
              {transcripts[transcripts.length - 1].text}
            </button>
          )}

          {/* On-Demand Dynamic Panel (Hidden by default during pure voice; slides in cleanly when visual content arrives or expanded) */}
          <AnimatePresence>
            {(holographicData !== null || !isDynamicPanelHidden) && (
              <motion.div
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
                className="w-full max-w-xl"
              >
                <RupakDynamicPanel
                  holographicData={holographicData}
                  isListening={isMicActive || voiceState === 'LISTENING'}
                  voiceState={voiceState}
                  inputVolume={inputVolume}
                  onToggleMic={handleToggleMic}
                  onExpandFullscreen={() => setIsHolographicOpen(true)}
                  onCloseContent={() => {
                    setHolographicData(null);
                    setIsDynamicPanelHidden(true);
                    setDynamicPanelViewMode('WAVEFORM');
                  }}
                  isExternallyHidden={isDynamicPanelHidden}
                  onToggleHidden={(hidden) => setIsDynamicPanelHidden(hidden)}
                  viewMode={dynamicPanelViewMode}
                  onViewModeChange={(mode) => setDynamicPanelViewMode(mode)}
                  onTriggerExample={(cmd) => {
                    const analysis = ClientHoloTrigger.analyze(cmd);
                    if (analysis.holographicData) {
                      showContentPanel(analysis.holographicData, true);
                    }
                    liveClientRef.current?.send({
                      type: 'client:text',
                      payload: { text: cmd },
                    });
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Expandable Conversation Transcript (Tucked unless opened) */}
          {!isTranscriptCollapsed && (
            <div className="w-full max-w-xl">
              <TranscriptPane
                entries={transcripts}
                isThinking={voiceState === 'THINKING'}
                isSpeaking={voiceState === 'SPEAKING'}
                isCollapsed={isTranscriptCollapsed}
                onToggleCollapse={() => setIsTranscriptCollapsed(true)}
              />
            </div>
          )}
        </div>
      </main>

      {/* ====================================================================
          3. CLEAN SKY BOTTOM VOICE BAR (>= 44px Touch Targets)
          ==================================================================== */}
      <footer
        id="rupak-bottom-controls"
        className="w-full px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom,1rem))] bg-[#030508]/90 backdrop-blur-xl max-w-md md:max-w-2xl lg:max-w-3xl mx-auto z-20 shrink-0"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-center gap-2.5">
            {/* Mute Toggle */}
            <button
              id="btn-mute-toggle"
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'মিউট বন্ধ করুন' : 'মিউট করুন'}
              title={isMuted ? 'মিউট খুলুন' : 'মিউট করুন'}
              className={`min-h-[48px] min-w-[48px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isMuted
                  ? 'bg-slate-800 border-slate-600 text-slate-200'
                  : 'bg-[#0a0e14] border-slate-800 hover:border-[#00d4ff]/40 text-slate-300 hover:text-[#00f0ff]'
              }`}
            >
              {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>

            {/* Primary Voice Orb / Mic Activator */}
            <button
              id="btn-voice-toggle"
              type="button"
              onClick={handleToggleMic}
              aria-label={isMicActive ? 'মাইক্রোফোন বন্ধ করুন' : 'কথা বলা শুরু করুন'}
              className={`flex-1 max-w-xs h-12 rounded-full font-medium text-sm flex items-center justify-center gap-2 transition-all select-none min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d4ff] cursor-pointer ${
                isMicActive
                  ? 'bg-[#ff3344]/90 hover:bg-[#ff3344] text-white border border-[#ff4d6d]/60'
                  : 'bg-[#0099cc] hover:bg-[#00b4d8] text-white border border-[#00d4ff]/50'
              }`}
            >
              {isMicActive ? (
                <>
                  <MicOff className="w-4 h-4" />
                  <span>মাইক বন্ধ করুন</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>কথা বলুন</span>
                </>
              )}
            </button>

            {/* Instant Barge-In Interruption Button */}
            {voiceState === 'SPEAKING' && (
              <button
                id="btn-interrupt"
                type="button"
                onClick={handleUserInterrupt}
                aria-label="রূপককে থামান"
                className="h-12 px-4 rounded-full bg-[#ff3344]/15 hover:bg-[#ff3344]/25 border border-[#ff3344]/60 text-[#ff4d6d] text-xs font-medium flex items-center gap-1.5 min-h-[48px] min-w-[48px] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>থামুন</span>
              </button>
            )}

            {/* Reconnect Trigger when offline */}
            {(connStatus === 'failed' || connStatus === 'disconnected') && (
              <button
                id="btn-manual-reconnect"
                type="button"
                onClick={handleManualReconnect}
                aria-label="পুনরায় সংযুক্ত করুন"
                className="min-h-[48px] min-w-[48px] rounded-full bg-[#0a0e14] border border-slate-800 text-[#00d4ff] flex items-center justify-center cursor-pointer hover:border-[#00d4ff]/40"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            {/* Text Console Toggle */}
            <button
              id="btn-toggle-text-console"
              type="button"
              onClick={() => setIsTextConsoleOpen((prev) => !prev)}
              aria-label="লিখে কথা বলুন"
              className={`min-h-[48px] min-w-[48px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isTextConsoleOpen
                  ? 'bg-[#00d4ff]/15 border-[#00f0ff] text-[#00f0ff]'
                  : 'bg-[#0a0e14] border-slate-800 text-slate-300 hover:border-[#00d4ff]/40 hover:text-[#00f0ff]'
              }`}
            >
              <Keyboard className="w-4 h-4" />
            </button>
          </div>

          {isTextConsoleOpen && (
            <form onSubmit={handleSendText} className="flex items-center gap-2 mt-1">
              <input
                id="input-text-message"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="রূপককে নির্দেশ বা প্রশ্ন লিখুন..."
                aria-label="বার্তা লিখুন"
                className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-[#0a0e14] border border-[#00d4ff]/30 text-xs sm:text-sm font-sans text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00f0ff]"
              />
              <button
                id="btn-send-text"
                type="submit"
                disabled={!textInput.trim()}
                aria-label="পাঠান"
                className="min-h-[44px] min-w-[44px] rounded-full bg-[#0099cc] hover:bg-[#00b4d8] disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </footer>

      {/* ====================================================================
          4. PERSONA, HONORIFIC & VOICE SETTINGS DRAWER
          ==================================================================== */}
      {showSettingsDrawer && (
        <div
          id="rupak-settings-drawer"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
          onClick={() => setShowSettingsDrawer(false)}
        >
          <div
            className="w-full max-w-md md:max-w-lg bg-[#0a0e14] border-t sm:border border-[#00d4ff]/25 rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 text-slate-200 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#00d4ff]" />
                <h2 className="text-sm font-semibold text-slate-100">রূপক সেটিংস</h2>
              </div>
              <button
                id="btn-close-settings"
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#00f0ff] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Persona Mode Toggle (JARVIS / ULTRON / COMPANION) */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-slate-400">পারসোনা মোড</label>
              <div className="grid grid-cols-3 gap-2">
                {(['JARVIS', 'ULTRON', 'COMPANION'] as PersonaMode[]).map((modeKey) => {
                  const info = PERSONA_MODES[modeKey];
                  const active = personaMode === modeKey;
                  return (
                    <button
                      key={modeKey}
                      id={`drawer-persona-${modeKey.toLowerCase()}`}
                      type="button"
                      onClick={() => updatePersonaPreferences(modeKey, honorific, voiceName)}
                      className={`p-2.5 rounded-xl border text-left transition-colors min-h-[48px] cursor-pointer ${
                        active
                          ? 'bg-[#00d4ff]/15 border-[#00f0ff] text-white'
                          : 'bg-[#05070b] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-semibold">{info.labelBn}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                        {info.labelEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Honorific Switch (আপনি / তুমি) */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-slate-400">সম্বোধন</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  id="drawer-honorific-aapni"
                  type="button"
                  onClick={() => updatePersonaPreferences(personaMode, 'aapni', voiceName)}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center justify-between min-h-[44px] cursor-pointer ${
                    honorific === 'aapni'
                      ? 'bg-[#00d4ff]/15 border-[#00f0ff] text-[#00f0ff]'
                      : 'bg-[#05070b] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>আপনি</span>
                  {honorific === 'aapni' && <CheckCircle2 className="w-4 h-4 text-[#00f0ff]" />}
                </button>
                <button
                  id="drawer-honorific-tumi"
                  type="button"
                  onClick={() => updatePersonaPreferences(personaMode, 'tumi', voiceName)}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center justify-between min-h-[44px] cursor-pointer ${
                    honorific === 'tumi'
                      ? 'bg-[#00d4ff]/15 border-[#00f0ff] text-[#00f0ff]'
                      : 'bg-[#05070b] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>তুমি</span>
                  {honorific === 'tumi' && <CheckCircle2 className="w-4 h-4 text-[#00f0ff]" />}
                </button>
              </div>
            </div>

            {/* Voice Profile Selector */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-slate-400">কণ্ঠস্বর</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { name: 'Fenrir', label: 'Fenrir (গম্ভীর পুরুষ)' },
                  { name: 'Aoede', label: 'Aoede (স্পষ্ট নারী)' },
                  { name: 'Kore', label: 'Kore (শান্ত নারী)' },
                  { name: 'Zephyr', label: 'Zephyr (ধীর ও সাবলীল)' },
                ].map((v) => (
                  <button
                    key={v.name}
                    type="button"
                    onClick={() =>
                      updatePersonaPreferences(personaMode, honorific, v.name as VoiceName)
                    }
                    className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center justify-between min-h-[44px] cursor-pointer ${
                      voiceName === v.name
                        ? 'bg-[#00d4ff]/15 border-[#00f0ff] text-[#00f0ff]'
                        : 'bg-[#05070b] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="truncate">{v.label}</span>
                    {voiceName === v.name && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#00f0ff] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>নির্মাতা: <strong className="text-[#f5a623]">𝐑𝐄χ</strong></span>
              <span className="font-mono text-[11px]">{activeModel}</span>
            </div>

            <button
              id="btn-reconnect-session"
              type="button"
              onClick={() => {
                liveClientRef.current?.retry();
                setShowSettingsDrawer(false);
              }}
              className="w-full py-2.5 rounded-xl bg-[#111620] hover:bg-[#1a2230] border border-[#00d4ff]/30 text-xs font-medium text-slate-200 min-h-[44px] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#00f0ff]" />
              <span>সেশন পুনরায় যুক্ত করুন</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          5. MODALS: System Status & Security Approvals
          ==================================================================== */}
      {showStatusModal && (
        <SystemStatusModal
          connectionStatus={connStatus}
          activeModel={activeModel}
          voiceName={voiceName}
          personaMode={personaMode}
          connectedDevicesCount={onlineDevicesCount}
          toolsCount={toolsCount}
          apiKeyConfigured={apiKeyConfigured}
          onClose={() => setShowStatusModal(false)}
        />
      )}

      {/* ====================================================================
          6. ON-DEMAND FLOATING HOLOGRAPHIC DISPLAY
          ==================================================================== */}
      <HolographicDisplay
        data={holographicData}
        isOpen={isHolographicOpen && Boolean(holographicData)}
        onClose={() => {
          setIsHolographicOpen(false);
        }}
        onSelectPreset={handleSelectHoloPreset}
        onDirectSearch={handleDirectWebSearch}
      />
    </div>
      )}

      {/* Keep Security Approval Modal mounted in both full HUD and Minimize Mode */}
      {pendingToolRequest && (
        <ToolApprovalModal
          request={pendingToolRequest}
          onApprove={handleApproveTool}
          onReject={handleRejectTool}
        />
      )}
    </>
  );
};
