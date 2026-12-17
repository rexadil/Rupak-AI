/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ClientMessage, ServerMessage } from '../../shared/contracts/events';
import { AddressHonorific, ExpertRoleId, PersonaMode, VoiceName } from '../../shared/types/persona';

export interface LiveClientCallbacks {
  onMessage: (msg: ServerMessage) => void;
  onConnectionChange: (status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed') => void;
  onError: (error: string) => void;
}

export class LiveClient {
  private ws: WebSocket | null = null;
  private callbacks: LiveClientCallbacks;
  private isExplicitlyClosed = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 3;
  private reconnectTimeoutId: any = null;
  private pingIntervalId: any = null;
  private useHttpFallback = false;
  private isProcessingHttp = false;
  private probeIntervalId: any = null;
  private onlineListener: (() => void) | null = null;
  private offlineListener: (() => void) | null = null;

  private currentSessionId: string = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  private currentHonorific: AddressHonorific = 'aapni';
  private currentVoice: VoiceName = 'Fenrir';
  private currentPersonaMode: PersonaMode = 'JARVIS';
  private currentRole: ExpertRoleId = 'companion';

  constructor(callbacks: LiveClientCallbacks) {
    this.callbacks = callbacks;
    this.setupNetworkListeners();
  }

  private setupNetworkListeners(): void {
    if (typeof window === 'undefined') return;

    this.onlineListener = () => {
      console.info('[LiveClient] Browser came online. Attempting automatic reconnection...');
      if (!this.isExplicitlyClosed) {
        this.retry();
      }
    };

    this.offlineListener = () => {
      console.warn('[LiveClient] Browser went offline.');
      this.callbacks.onError('ইন্টারনেট সংযোগ বিচ্ছিন্ন হয়েছে। অনুগ্রহ করে নেটওয়ার্ক পরীক্ষা করুন।');
    };

    window.addEventListener('online', this.onlineListener);
    window.addEventListener('offline', this.offlineListener);
  }

  public getSessionId(): string {
    return this.currentSessionId;
  }

  public isUsingHttpFallback(): boolean {
    return this.useHttpFallback;
  }

  public resetSession(): void {
    this.currentSessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  }

  public retry(): void {
    this.reconnectAttempts = 0;
    this.isExplicitlyClosed = false;
    this.useHttpFallback = false;
    this.connect(this.currentHonorific, this.currentVoice, this.currentPersonaMode, this.currentRole);
  }

  public connect(
    honorific: AddressHonorific = 'aapni',
    voice: VoiceName = 'Fenrir',
    personaMode: PersonaMode = 'JARVIS',
    currentRole: ExpertRoleId = 'companion'
  ): void {
    this.isExplicitlyClosed = false;
    this.currentHonorific = honorific;
    this.currentVoice = voice;
    this.currentPersonaMode = personaMode;
    this.currentRole = currentRole;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.send({
        type: 'client:init',
        payload: {
          sessionId: this.currentSessionId,
          honorific: this.currentHonorific,
          voice: this.currentVoice,
          personaMode: this.currentPersonaMode,
          currentRole: this.currentRole,
        },
      });
      return;
    }

    this.callbacks.onConnectionChange(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const search = window.location.search || '';
    const wsUrl = `${protocol}//${window.location.host}/live${search}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.useHttpFallback = false;
        this.stopHttpProbeLoop();
        this.callbacks.onConnectionChange('connected');
        this.startPingLoop();

        // Send init message with stable sessionId for session resumption
        this.send({
          type: 'client:init',
          payload: {
            sessionId: this.currentSessionId,
            honorific: this.currentHonorific,
            voice: this.currentVoice,
            personaMode: this.currentPersonaMode,
            currentRole: this.currentRole,
          },
        });
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          this.callbacks.onMessage(msg);
        } catch (err: any) {
          console.warn('[LiveClient] Message parse warning:', err);
        }
      };

      this.ws.onclose = () => {
        this.stopPingLoop();
        if (!this.isExplicitlyClosed) {
          if (!this.useHttpFallback) {
            this.scheduleReconnect();
          }
        } else {
          this.callbacks.onConnectionChange('disconnected');
        }
      };

      this.ws.onerror = (_event) => {
        // Handle gracefully by activating HTTP transport fallback instead of failing
        if (!this.useHttpFallback) {
          console.info('[LiveClient] WebSocket unavailable, switching to intelligent HTTP transport fallback');
          this.activateHttpFallback();
        }
      };
    } catch (_err: any) {
      this.activateHttpFallback();
    }
  }

  private activateHttpFallback(): void {
    this.useHttpFallback = true;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.stopPingLoop();
    this.callbacks.onConnectionChange('connected');
    this.startHttpProbeLoop();

    // Notify UI that system is ready via HTTP transport
    setTimeout(() => {
      this.callbacks.onMessage({
        type: 'server:ready',
        payload: {
          sessionId: this.currentSessionId,
          model: 'gemini-4-hydrogen (RUPAK Core)',
          voice: this.currentVoice,
          honorific: this.currentHonorific,
          personaMode: this.currentPersonaMode,
          isLiveConnected: true,
        },
      });
      this.callbacks.onMessage({
        type: 'server:state',
        payload: { state: 'IDLE' },
      });
    }, 100);
  }

  private startHttpProbeLoop(): void {
    this.stopHttpProbeLoop();
    // Every 25 seconds, check health endpoint and probe WebSocket recovery
    this.probeIntervalId = setInterval(async () => {
      if (this.isExplicitlyClosed || !this.useHttpFallback) {
        this.stopHttpProbeLoop();
        return;
      }
      try {
        const resp = await fetch('/api/health');
        if (resp.ok) {
          console.info('[LiveClient] Server health OK. Attempting WebSocket recovery from HTTP fallback...');
          this.stopHttpProbeLoop();
          this.retry();
        }
      } catch {
        // Server still unavailable, remain safely in HTTP fallback
      }
    }, 25000);
  }

  private stopHttpProbeLoop(): void {
    if (this.probeIntervalId) {
      clearInterval(this.probeIntervalId);
      this.probeIntervalId = null;
    }
  }

  public send(msg: ClientMessage): void {
    if (!this.useHttpFallback && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return;
    }

    // Process via HTTP transport fallback
    this.handleHttpMessage(msg);
  }

  private async handleHttpMessage(msg: ClientMessage): Promise<void> {
    switch (msg.type) {
      case 'client:init':
        this.callbacks.onMessage({
          type: 'server:ready',
          payload: {
            sessionId: this.currentSessionId,
            model: 'gemini-4-hydrogen (RUPAK Core)',
            voice: this.currentVoice,
            honorific: this.currentHonorific,
            personaMode: this.currentPersonaMode,
            currentRole: this.currentRole,
            isLiveConnected: true,
          },
        });
        this.callbacks.onMessage({
          type: 'server:state',
          payload: { state: 'IDLE' },
        });
        break;

      case 'client:text': {
        const text = msg.payload.text?.trim();
        if (!text || this.isProcessingHttp) return;

        this.isProcessingHttp = true;

        // 1. Emit user transcript immediately
        this.callbacks.onMessage({
          type: 'server:transcript',
          payload: {
            id: `trans_user_${Date.now()}`,
            role: 'user',
            text,
            isFinal: true,
            timestamp: Date.now(),
          },
        });

        // 2. Set state to thinking
        this.callbacks.onMessage({
          type: 'server:state',
          payload: { state: 'THINKING' },
        });

        try {
          const resp = await fetch('/api/cognitive/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: 'user_default_local',
              sessionId: this.currentSessionId,
              userText: text,
              honorific: this.currentHonorific,
              voiceName: this.currentVoice,
              personaMode: this.currentPersonaMode,
              currentRole: this.currentRole,
            }),
          });

          if (!resp.ok) {
            throw new Error(`HTTP error ${resp.status}`);
          }

          const result = await resp.json();
          const replyText = result.text || 'আমি আপনার কথা বুঝতে পেরেছি।';

          if (result.activeRole) {
            this.currentRole = result.activeRole;
            if (result.activeRole === 'jarvis') this.currentPersonaMode = 'JARVIS';
            else if (result.activeRole === 'ultron') this.currentPersonaMode = 'ULTRON';
            else if (result.activeRole === 'sky') this.currentPersonaMode = 'COMPANION';
            this.callbacks.onMessage({
              type: 'server:ready',
              payload: {
                sessionId: this.currentSessionId,
                model: 'gemini-4-hydrogen (RUPAK Core)',
                voice: this.currentVoice,
                honorific: this.currentHonorific,
                personaMode: this.currentPersonaMode,
                currentRole: this.currentRole,
                isLiveConnected: true,
              },
            });
          }

          // 3. Emit model transcript
          this.callbacks.onMessage({
            type: 'server:transcript',
            payload: {
              id: `trans_model_${Date.now()}`,
              role: 'model',
              text: replyText,
              isFinal: true,
              timestamp: Date.now(),
            },
          });

          // Check if structured holographic display was returned
          if (result.display) {
            this.callbacks.onMessage({
              type: 'server:display',
              payload: result.display,
            });
          }

          // Check if pending approval is required
          if (result.requiresApproval && result.pendingApproval) {
            this.callbacks.onMessage({
              type: 'server:tool_request',
              payload: {
                callId: result.pendingApproval.callId,
                toolName: result.pendingApproval.toolName,
                riskLevel: result.pendingApproval.riskLevel,
                requiresApproval: result.pendingApproval.requiresApproval,
                args: result.pendingApproval.args,
                descriptionBn: result.pendingApproval.descriptionBn,
                requestedAt: result.pendingApproval.requestedAt,
                confirmationToken: result.pendingApproval.confirmationToken,
              },
            });
          }

          // 4. Voice synthesis if supported
          this.speakText(replyText);
        } catch (err: any) {
          console.warn('[LiveClient] HTTP process error:', err);
          this.callbacks.onMessage({
            type: 'server:transcript',
            payload: {
              id: `trans_err_${Date.now()}`,
              role: 'model',
              text: 'দুঃখিত, সংযোগে কিছুটা বিঘ্ন ঘটেছে। আপনি কি আরেকবার বলবেন?',
              isFinal: true,
              timestamp: Date.now(),
            },
          });
          this.callbacks.onMessage({
            type: 'server:state',
            payload: { state: 'IDLE' },
          });
        } finally {
          this.isProcessingHttp = false;
        }
        break;
      }

      case 'client:interrupt':
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        this.callbacks.onMessage({
          type: 'server:state',
          payload: { state: 'IDLE' },
        });
        break;

      case 'client:ping':
        this.callbacks.onMessage({
          type: 'server:pong',
          payload: { timestamp: Date.now() },
        });
        break;

      case 'client:tool_approval': {
        const { callId, approved } = msg.payload;
        if (approved) {
          try {
            await fetch(`/api/actions/${callId}/confirm`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: 'user_default_local' }),
            });
          } catch (e) {
            console.warn('[LiveClient] Action confirmation error:', e);
          }
        }
        break;
      }
    }
  }

  private speakText(text: string): void {
    if (!('speechSynthesis' in window)) {
      this.callbacks.onMessage({
        type: 'server:state',
        payload: { state: 'IDLE' },
      });
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'bn-BD';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      // Select Bengali voice if available
      const voices = window.speechSynthesis.getVoices();
      const bnVoice = voices.find((v) => v.lang.startsWith('bn') || v.lang.includes('Bengali'));
      if (bnVoice) {
        utterance.voice = bnVoice;
      }

      this.callbacks.onMessage({
        type: 'server:state',
        payload: { state: 'SPEAKING' },
      });

      utterance.onend = () => {
        this.callbacks.onMessage({
          type: 'server:state',
          payload: { state: 'IDLE' },
        });
      };

      utterance.onerror = () => {
        this.callbacks.onMessage({
          type: 'server:state',
          payload: { state: 'IDLE' },
        });
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      this.callbacks.onMessage({
        type: 'server:state',
        payload: { state: 'IDLE' },
      });
    }
  }

  public disconnect(): void {
    this.isExplicitlyClosed = true;
    this.stopPingLoop();
    this.stopHttpProbeLoop();

    if (this.onlineListener) {
      window.removeEventListener('online', this.onlineListener);
      this.onlineListener = null;
    }
    if (this.offlineListener) {
      window.removeEventListener('offline', this.offlineListener);
      this.offlineListener = null;
    }

    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.callbacks.onConnectionChange('disconnected');
  }

  private scheduleReconnect(): void {
    if (this.isExplicitlyClosed) return;

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.activateHttpFallback();
      return;
    }

    this.reconnectAttempts++;
    this.callbacks.onConnectionChange('reconnecting');
    const jitter = Math.floor(Math.random() * 300) + 150;
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts) + jitter, 5000);

    this.reconnectTimeoutId = setTimeout(() => {
      this.connect(this.currentHonorific, this.currentVoice, this.currentPersonaMode);
    }, delay);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingIntervalId = setInterval(() => {
      this.send({
        type: 'client:ping',
        payload: { timestamp: Date.now() },
      });
    }, 15000);
  }

  private stopPingLoop(): void {
    if (this.pingIntervalId) {
      clearInterval(this.pingIntervalId);
      this.pingIntervalId = null;
    }
  }
}
