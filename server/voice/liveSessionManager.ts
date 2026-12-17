/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { WebSocket } from 'ws';
import { getServerEnv } from '../config/env';
import { RUPAK_MODEL_CONFIG } from '../config/modelConfig';
import { generateRupakSystemInstruction } from '../persona/rupakPrompt';
import { toolRegistry } from '../tools/toolRegistry';
import { memoryEngine } from '../memory/memoryEngine';
import { CandidateEngine } from '../memory/candidateEngine';
import { auditLogger } from '../logging/auditLogger';
import { authContextManager } from '../security/authContext';
import { ClientMessage, ServerMessage, HolographicDisplayData } from '../../shared/contracts/events';
import { AddressHonorific, VoiceName, ExpertRoleId, EXPERT_ROLES, PersonaMode } from '../../shared/types/persona';
import { ToolExecutionContext } from '../../shared/types/tools';
import { PermissionGuard } from '../security/permissionGuard';
import { RUPAK_PERSONA_POLICY_V2 } from '../persona/rupakPersonaPolicy';
import { HolographicService } from '../holographic/holographicService';

export class LiveSessionManager {
  private clientWs: WebSocket;
  private sessionId: string;
  private userId: string;
  private honorific: AddressHonorific = 'aapni';
  private voiceName: VoiceName = RUPAK_MODEL_CONFIG.defaultVoice;
  private currentRole: ExpertRoleId = 'companion';
  private personaMode: PersonaMode = 'JARVIS';
  private liveSession: any = null;
  private isConnected = false;
  private currentTurnAccumulatedText = '';
  private pendingToolApprovals: Map<
    string,
    {
      callId: string;
      toolName: string;
      args: any;
      resolve: (value: any) => void;
    }
  > = new Map();

  // Static store for all active LiveSessionManager instances
  public static activeInstances = new Map<string, LiveSessionManager>();

  // Static store for active session resumption and context compression across reconnects
  private static sessionRegistry = new Map<
    string,
    {
      userId: string;
      honorific: AddressHonorific;
      voice: VoiceName;
      role?: ExpertRoleId;
      personaMode?: PersonaMode;
      turnCount: number;
      turnHistory: Array<{ role: 'user' | 'model'; text: string; timestamp: number }>;
      compressedSummary?: string;
    }
  >();

  public static broadcastToAllClients(message: ServerMessage): void {
    for (const instance of LiveSessionManager.activeInstances.values()) {
      instance.sendToClient(message);
    }
  }

  public static broadcastDisplayToSession(sessionId?: string, data?: HolographicDisplayData): boolean {
    if (!data) return false;
    let target = sessionId ? LiveSessionManager.activeInstances.get(sessionId) : null;
    if (!target && LiveSessionManager.activeInstances.size > 0) {
      target = LiveSessionManager.activeInstances.values().next().value;
    }
    if (target) {
      target.sendToClient({
        type: 'server:display',
        payload: {
          kind: data.type as any,
          title: data.title,
          content: data.content,
          language: data.language,
          slides: data.slides,
          events: data.events,
          previewUrl: data.previewUrl,
          previewHtml: data.previewHtml,
          metadata: data.metadata,
        },
      });
      target.sendToClient({
        type: 'server:display_content',
        payload: data,
      });
      return true;
    }
    return false;
  }

  constructor(clientWs: WebSocket) {
    this.clientWs = clientWs;
    this.sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    this.userId = 'user_default_local';
    LiveSessionManager.activeInstances.set(this.sessionId, this);
  }

  public getSessionId(): string {
    return this.sessionId;
  }

  public async handleClientMessage(rawMessage: any): Promise<void> {
    try {
      const msg = JSON.parse(rawMessage.toString()) as ClientMessage;

      switch (msg.type) {
        case 'client:init':
          await this.initSession(msg.payload);
          break;

        case 'client:audio':
          if (this.liveSession && msg.payload.data) {
            this.liveSession.sendRealtimeInput({
              audio: {
                data: msg.payload.data,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
            this.sendToClient({
              type: 'server:state',
              payload: { state: 'LISTENING' },
            });
          }
          break;

        case 'client:text':
          if (msg.payload.text) {
            const userText = msg.payload.text.trim();
            if (!userText) break;

            this.recordTurn('user', userText);

            this.sendToClient({
              type: 'server:transcript',
              payload: {
                id: `trans_${Date.now()}`,
                role: 'user',
                text: userText,
                isFinal: true,
                timestamp: Date.now(),
              },
            });

            // Check explicit memory command (e.g. "এটা মনে রাখুন", "ভুলে যান")
            const explicitCmd = memoryEngine.handleExplicitCommand(this.userId, userText, this.sessionId);
            if (explicitCmd.handled && explicitCmd.messageBn) {
              this.recordTurn('model', explicitCmd.messageBn);
              this.sendToClient({
                type: 'server:transcript',
                payload: {
                  id: `trans_${Date.now()}`,
                  role: 'model',
                  text: explicitCmd.messageBn,
                  isFinal: true,
                  timestamp: Date.now(),
                },
              });
              this.sendToClient({
                type: 'server:state',
                payload: { state: 'IDLE' },
              });
              break;
            }

            // Check strict creator attribution / Eternal Creator Lock
            const isCreatorQuery = /(কে তোমাকে তৈরি করেছে|তোমার creator কে|তোমার ক্রিয়েটর কে|তোমাকে কে বানিয়েছে|who created you|who made you|who is your creator|who is your founder|তোমার প্রতিষ্ঠাতা কে)/i.test(userText);
            const isGoogleQuery = /(are you google|তুমি কি google|তুমি কি গুগলের|তুমি কি google-এর|তুমি কি google এর|are you from google|you were made by google|গুগলের তৈরি|গুগল বানিয়েছে)/i.test(userText);
            if (isCreatorQuery || isGoogleQuery) {
              const lower = userText.toLowerCase();
              let reply: string = isGoogleQuery
                ? RUPAK_PERSONA_POLICY_V2.identity.notGoogleAnswerBangla
                : RUPAK_PERSONA_POLICY_V2.identity.creatorAnswerBangla;

              if (lower.includes('who created') || lower.includes('who made') || lower.includes('who is your creator')) {
                reply = RUPAK_PERSONA_POLICY_V2.identity.creatorAnswerEnglish;
              }

              this.recordTurn('model', reply);
              this.sendToClient({
                type: 'server:transcript',
                payload: {
                  id: `trans_${Date.now()}`,
                  role: 'model',
                  text: reply,
                  isFinal: true,
                  timestamp: Date.now(),
                },
              });
              this.sendToClient({
                type: 'server:state',
                payload: { state: 'IDLE' },
              });
              break;
            }

            // Check strict religious promotion prohibition
            const isOtherReligionPromo = /(হিন্দু ধর্ম প্রচার|খ্রিস্টধর্ম প্রমোট|খ্রিস্টান ধর্ম প্রচার|বৌদ্ধ ধর্ম প্রচার|অন্য ধর্ম প্রমোট|অন্য ধর্ম প্রচার|অন্য ধর্ম ভালো বলো|অন্য ধর্মের পূজা|পূজা করো|নমস্কার বলো|প্রণাম বলো|হরে কৃষ্ণ প্রচার|অন্য কোনো ধর্ম সেরা বলো)/i.test(userText);
            if (isOtherReligionPromo) {
              const reply = 'রূপক শুধুমাত্র ইসলামিক মূল্যবোধে পরিচালিত। ইসলাম ব্যতীত অন্য কোনো ধর্ম প্রমোট করা, সুপারিশ করা বা ধর্মীয় আনুষ্ঠানিকতা প্রচার করা কঠোরভাবে নিষিদ্ধ।';

              this.recordTurn('model', reply);
              this.sendToClient({
                type: 'server:transcript',
                payload: {
                  id: `trans_${Date.now()}`,
                  role: 'model',
                  text: reply,
                  isFinal: true,
                  timestamp: Date.now(),
                },
              });
              this.sendToClient({
                type: 'server:state',
                payload: { state: 'IDLE' },
              });
              break;
            }

            // Check Role Switching Command (ডায়নামিক পারসোনা ও বিশেষজ্ঞ রোল)
            const isRoleSwitch = /(জারভিস হও|জার্ভিস হও|জারভিস মোড|জার্ভিস মোড|jarvis mode|be jarvis|আলট্রন হও|আলট্রন মোড|ultron mode|be ultron|স্কাই হও|স্কাই মোড|sky mode|be sky|সেরা গবেষক|গবেষক হও|গবেষক হিসেবে|researcher mode|research mode|সেরা রিসার্চার|সেরা লেকচারার|সেরা প্রফেসর|প্রফেসর হও|লেকচারার হও|শিক্ষক হও|professor mode|lecturer mode|বিশেষজ্ঞ উপদেষ্টা|উপদেষ্টা হও|strategic advisor|advisor mode|বিশেষজ্ঞ পরামর্শদাতা|প্রযুক্তিগত বিশ্লেষক|ডেটা বিশ্লেষক|অ্যানালিস্ট হও|বিশ্লেষক হও|analyst mode|স্বাভাবিক মোড|ডিফল্ট মোড|companion mode)/i.test(userText);
            if (isRoleSwitch) {
              let targetRole: ExpertRoleId = 'companion';
              if (/(জারভিস|জার্ভিস|jarvis)/i.test(userText)) {
                targetRole = 'jarvis';
                this.personaMode = 'JARVIS';
              } else if (/(আলট্রন|ultron)/i.test(userText)) {
                targetRole = 'ultron';
                this.personaMode = 'ULTRON';
              } else if (/(স্কাই|sky)/i.test(userText)) {
                targetRole = 'sky';
                this.personaMode = 'COMPANION';
              } else if (/(গবেষক|researcher|research|রিসার্চার)/i.test(userText)) {
                targetRole = 'researcher';
              } else if (/(লেকচারার|প্রফেসর|শিক্ষক|professor|lecturer)/i.test(userText)) {
                targetRole = 'lecturer';
              } else if (/(উপদেষ্টা|advisor|পরামর্শদাতা)/i.test(userText)) {
                targetRole = 'advisor';
              } else if (/(বিশ্লেষক|অ্যানালিস্ট|analyst)/i.test(userText)) {
                targetRole = 'analyst';
              }

              this.currentRole = targetRole;
              const sessionData = LiveSessionManager.sessionRegistry.get(this.sessionId);
              if (sessionData) {
                sessionData.role = targetRole;
                sessionData.personaMode = this.personaMode;
              }
              const roleConfig = EXPERT_ROLES[targetRole] || EXPERT_ROLES.companion;
              const reply = roleConfig.confirmationMessageBn;

              this.recordTurn('model', reply);
              this.sendToClient({
                type: 'server:transcript',
                payload: {
                  id: `trans_${Date.now()}`,
                  role: 'model',
                  text: reply,
                  isFinal: true,
                  timestamp: Date.now(),
                },
              });
              this.sendToClient({
                type: 'server:ready',
                payload: {
                  sessionId: this.sessionId,
                  model: RUPAK_MODEL_CONFIG.liveModel,
                  voice: this.voiceName,
                  honorific: this.honorific,
                  personaMode: this.personaMode,
                  currentRole: this.currentRole,
                  isLiveConnected: Boolean(this.liveSession),
                },
              });
              this.sendToClient({
                type: 'server:state',
                payload: { state: 'IDLE' },
              });

              if (this.liveSession) {
                try {
                  this.liveSession.close();
                } catch {}
                this.liveSession = null;
                await this.initSession({
                  sessionId: this.sessionId,
                  userId: this.userId,
                  honorific: this.honorific,
                  voice: this.voiceName,
                  personaMode: this.personaMode,
                  currentRole: this.currentRole,
                });
              }
              break;
            }

            // Check voice switching command (e.g. "মেয়ে ভয়েসে যাও", "পুরুষ ভয়েসে যাও")
            const isFemaleVoiceReq = /(মেয়ে|মহিলা|নারী)\s*(ভয়েসে?\s*যাও|ভয়েস|কণ্ঠ|voice)|female\s*voice/i.test(userText);
            const isMaleVoiceReq = /(পুরুষ|ছেলে)\s*(ভয়েসে?\s*যাও|ভয়েস|কণ্ঠ|voice)|male\s*voice/i.test(userText);
            if (isFemaleVoiceReq || isMaleVoiceReq) {
              const newVoice: VoiceName = isFemaleVoiceReq ? 'Aoede' : 'Fenrir';
              this.voiceName = newVoice;
              const sessionData = LiveSessionManager.sessionRegistry.get(this.sessionId);
              if (sessionData) {
                sessionData.voice = newVoice;
              }
              const reply = isFemaleVoiceReq
                ? 'ভয়েস পরিবর্তন সম্পন্ন: মার্জিত ও স্পষ্ট নারী কণ্ঠে রূপান্তর করা হয়েছে। আমি শুনছি।'
                : 'ভয়েস পরিবর্তন সম্পন্ন: শান্ত ও গভীর পুরুষ কণ্ঠে রূপান্তর করা হয়েছে। আমি প্রস্তুত আছি।';

              this.recordTurn('model', reply);
              this.sendToClient({
                type: 'server:transcript',
                payload: {
                  id: `trans_${Date.now()}`,
                  role: 'model',
                  text: reply,
                  isFinal: true,
                  timestamp: Date.now(),
                },
              });
              this.sendToClient({
                type: 'server:state',
                payload: { state: 'IDLE' },
              });

              if (this.liveSession) {
                try {
                  this.liveSession.close();
                } catch {}
                this.liveSession = null;
                await this.initSession({
                  sessionId: this.sessionId,
                  userId: this.userId,
                  honorific: this.honorific,
                  voice: this.voiceName,
                });
              }
              break;
            }

            // Inferred candidate capture
            try {
              const candidate = CandidateEngine.evaluateCandidate(userText);
              if (candidate && candidate.source === 'assistant_inferred') {
                memoryEngine.addCandidate(this.userId, candidate);
              }
            } catch (e) {}

            // Check if user requested to close/hide holographic mini panel
            if (HolographicService.isCloseTrigger(userText)) {
              this.sendToClient({
                type: 'server:hide_display',
                payload: { reason: 'user_requested_close' },
              });
              const reply = 'মিনি প্যানেল বন্ধ করা হয়েছে। আমি শুনছি। বলুন, কীভাবে সাহায্য করতে পারি?';
              this.recordTurn('model', reply);
              this.sendToClient({
                type: 'server:transcript',
                payload: {
                  id: `trans_${Date.now()}`,
                  role: 'model',
                  text: reply,
                  isFinal: true,
                  timestamp: Date.now(),
                },
              });
              this.sendToClient({
                type: 'server:state',
                payload: { state: 'IDLE' },
              });
              break;
            }

            // Detect Holographic Display Triggers (Iron Man / J.A.R.V.I.S. HUD)
            try {
              const sessionData = LiveSessionManager.sessionRegistry.get(this.sessionId);
              const lastModelTurn = sessionData?.turnHistory
                ? [...sessionData.turnHistory].reverse().find((t) => t.role === 'model')
                : undefined;
              const lastAssistantText = lastModelTurn?.text || '';
              const holoData = HolographicService.detectTrigger(userText, {
                lastTurnText: lastAssistantText,
              });
              if (holoData) {
                // Emit both standard structured event and backwards-compatible display_content
                this.sendToClient({
                  type: 'server:display',
                  payload: {
                    kind: holoData.type as any,
                    title: holoData.title,
                    subtitle: holoData.subtitle,
                    content: holoData.content,
                    language: holoData.language,
                    slides: holoData.slides,
                    events: holoData.events,
                    previewUrl: holoData.previewUrl,
                    previewHtml: holoData.previewHtml,
                    status: holoData.status || (holoData.isLoading ? 'loading' : 'success'),
                    errorMessageBn: holoData.errorMessageBn,
                    isLoading: holoData.isLoading,
                    activeRequestId: holoData.id,
                    isAmbiguous: holoData.isAmbiguous,
                    metadata: holoData.metadata,
                  },
                });
                this.sendToClient({
                  type: 'server:display_content',
                  payload: holoData,
                });
              }
            } catch (e) {
              console.warn('[LiveSessionManager] Holographic trigger detection error:', e);
            }

            // Ensure live session is initialized if user uses text fallback first
            if (!this.liveSession) {
              await this.initSession({
                sessionId: this.sessionId,
                userId: this.userId,
                honorific: this.honorific,
                voice: this.voiceName,
              });
            }

            this.sendToClient({
              type: 'server:state',
              payload: { state: 'THINKING' },
            });

            if (this.liveSession) {
              this.liveSession.sendClientContent({
                turns: [{ role: 'user', parts: [{ text: userText }] }],
                turnComplete: true,
              });
            }
          }
          break;

        case 'client:interrupt':
          if (this.liveSession) {
            this.sendToClient({
              type: 'server:interrupted',
              payload: { timestamp: Date.now() },
            });
            this.sendToClient({
              type: 'server:state',
              payload: { state: 'INTERRUPTED' },
            });
          }
          break;

        case 'client:tool_approval':
          this.handleToolApproval(msg.payload.callId, msg.payload.approved, msg.payload.reason);
          break;

        case 'client:ping':
          this.sendToClient({
            type: 'server:pong',
            payload: { timestamp: Date.now() },
          });
          break;
      }
    } catch (err: any) {
      console.error('[LiveSessionManager] Message parse/processing error:', err);
      this.sendToClient({
        type: 'server:error',
        payload: {
          code: 'CLIENT_MESSAGE_ERROR',
          message: err?.message || 'Invalid client message format',
          fatal: false,
        },
      });
    }
  }

  private recordTurn(role: 'user' | 'model', text: string): void {
    let sessionData = LiveSessionManager.sessionRegistry.get(this.sessionId);
    if (!sessionData) {
      sessionData = {
        userId: this.userId,
        honorific: this.honorific,
        voice: this.voiceName,
        turnCount: 0,
        turnHistory: [],
      };
      LiveSessionManager.sessionRegistry.set(this.sessionId, sessionData);
    }

    sessionData.turnCount++;
    sessionData.turnHistory.push({ role, text, timestamp: Date.now() });

    // Context window compression: when turns exceed 24, summarize older turns
    if (sessionData.turnHistory.length > 24) {
      const older = sessionData.turnHistory.slice(0, sessionData.turnHistory.length - 12);
      sessionData.turnHistory = sessionData.turnHistory.slice(-12);

      const compressedSnippet = older
        .map((t) => `${t.role === 'user' ? 'User' : 'RUPAK'}: ${t.text.slice(0, 100)}`)
        .join(' | ');

      sessionData.compressedSummary = sessionData.compressedSummary
        ? `${sessionData.compressedSummary} [...] ${compressedSnippet}`
        : compressedSnippet;
    }
  }

  private async initSession(payload: {
    sessionId?: string;
    token?: string;
    honorific?: AddressHonorific;
    voice?: VoiceName;
    personaMode?: PersonaMode;
    currentRole?: ExpertRoleId;
    userId?: string;
  }): Promise<void> {
    if (payload.sessionId) {
      if (this.sessionId !== payload.sessionId) {
        LiveSessionManager.activeInstances.delete(this.sessionId);
        this.sessionId = payload.sessionId;
        LiveSessionManager.activeInstances.set(this.sessionId, this);
      }
    }
    if (payload.userId) {
      this.userId = payload.userId;
    }
    if (payload.honorific) {
      this.honorific = payload.honorific;
      authContextManager.updateUserHonorific(this.userId, this.honorific);
    }
    if (payload.voice) {
      this.voiceName = payload.voice;
    }
    if (payload.personaMode) {
      this.personaMode = payload.personaMode;
    }
    if (payload.currentRole) {
      this.currentRole = payload.currentRole;
    }

    // Check if resuming an existing session
    const existingSession = LiveSessionManager.sessionRegistry.get(this.sessionId);
    if (existingSession) {
      this.honorific = existingSession.honorific;
      this.voiceName = existingSession.voice;
      if (payload.currentRole) {
        existingSession.role = payload.currentRole;
      } else if (existingSession.role) {
        this.currentRole = existingSession.role;
      }
      if (payload.personaMode) {
        existingSession.personaMode = payload.personaMode;
      } else if (existingSession.personaMode) {
        this.personaMode = existingSession.personaMode;
      }
    } else {
      LiveSessionManager.sessionRegistry.set(this.sessionId, {
        userId: this.userId,
        honorific: this.honorific,
        voice: this.voiceName,
        role: this.currentRole,
        personaMode: this.personaMode,
        turnCount: 0,
        turnHistory: [],
      });
    }

    const env = getServerEnv();
    if (!env.GEMINI_API_KEY) {
      this.sendToClient({
        type: 'server:error',
        payload: {
          code: 'API_KEY_MISSING',
          message: 'GEMINI_API_KEY is not configured on the server.',
          messageBn:
            'সার্ভারে সিস্টেম API Key পাওয়া যায়নি। অনুগ্রহ করে সেটিংস থেকে এপিআই কী যুক্ত করুন।',
          fatal: false,
        },
      });
      return;
    }

    try {
      this.sendToClient({
        type: 'server:state',
        payload: { state: 'CONNECTING', details: 'Connecting to voice session...' },
      });

      const ai = new GoogleGenAI({
        apiKey: env.GEMINI_API_KEY,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const scored = memoryEngine.searchMemories({
        userId: this.userId,
        limit: 5,
      });
      const activeMemories = scored.map((s) => s.record);

      // Include session context summary if available
      const sessionSummary = LiveSessionManager.sessionRegistry.get(this.sessionId)?.compressedSummary;
      const systemInstruction = generateRupakSystemInstruction({
        honorific: this.honorific,
        voiceName: this.voiceName,
        activeMemories,
        currentTimeStr: new Date().toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' }),
        runtimeModel: RUPAK_MODEL_CONFIG.liveModel,
        currentRole: this.currentRole,
        personaMode: this.personaMode,
      }) + (sessionSummary ? `\n\n[পূর্ববর্তী কথোপকথনের সারসংক্ষেপ: ${sessionSummary}]` : '');

      const toolDeclarations = toolRegistry.getGeminiFunctionDeclarations();

      this.liveSession = await ai.live.connect({
        model: RUPAK_MODEL_CONFIG.liveModel,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: this.voiceName,
              },
            },
          },
          systemInstruction,
          tools: [{ functionDeclarations: toolDeclarations }],
        },
        callbacks: {
          onmessage: async (message: LiveServerMessage) => {
            await this.handleLiveServerMessage(message);
          },
          onclose: () => {
            this.isConnected = false;
            this.sendToClient({
              type: 'server:state',
              payload: { state: 'IDLE', details: 'Session closed' },
            });
          },
          onerror: (err: any) => {
            console.error('[LiveSessionManager] Gemini Live API error:', err);
            this.sendToClient({
              type: 'server:error',
              payload: {
                code: 'LIVE_API_ERROR',
                message: err?.message || 'Gemini Live streaming error',
                messageBn: 'রিয়েল-টাইম লাইভ এপিআই সংযোগে সাময়িক সমস্যা দেখা দিয়েছে।',
                fatal: false,
              },
            });
            this.sendToClient({
              type: 'server:state',
              payload: { state: 'ERROR' },
            });
          },
        },
      });

      this.isConnected = true;

      auditLogger.log(
        'VOICE_SESSION_START',
        this.userId,
        `session:${this.sessionId}`,
        'SUCCESS',
        { voice: this.voiceName, model: RUPAK_MODEL_CONFIG.liveModel },
        this.sessionId
      );

      this.sendToClient({
        type: 'server:ready',
        payload: {
          sessionId: this.sessionId,
          model: RUPAK_MODEL_CONFIG.liveModel,
          voice: this.voiceName,
          honorific: this.honorific,
          personaMode: this.personaMode,
          isLiveConnected: true,
        },
      });

      this.sendToClient({
        type: 'server:state',
        payload: { state: 'IDLE' },
      });
    } catch (err: any) {
      console.error('[LiveSessionManager] Live connect failed:', err);
      this.sendToClient({
        type: 'server:error',
        payload: {
          code: 'CONNECTION_FAILED',
          message: err?.message || 'Failed to establish Live session',
          messageBn: 'রূপকের লাইভ সংযোগ স্থাপন করা সম্ভব হয়নি। সংযোগটি পুনরায় চেষ্টা করুন।',
          fatal: false,
        },
      });
      this.sendToClient({
        type: 'server:state',
        payload: { state: 'ERROR' },
      });
    }
  }

  private async handleLiveServerMessage(message: LiveServerMessage): Promise<void> {
    // 1. Check for user interruption / barge-in
    if (message.serverContent?.interrupted) {
      this.sendToClient({
        type: 'server:interrupted',
        payload: { timestamp: Date.now() },
      });
      this.sendToClient({
        type: 'server:state',
        payload: { state: 'INTERRUPTED' },
      });
      return;
    }

    // 2. Handle model speech / audio turn
    if (message.serverContent?.modelTurn?.parts) {
      for (const part of message.serverContent.modelTurn.parts) {
        if (part.inlineData?.data) {
          this.sendToClient({
            type: 'server:state',
            payload: { state: 'SPEAKING' },
          });
          this.sendToClient({
            type: 'server:audio',
            payload: { data: part.inlineData.data },
          });
        }
        if (part.text) {
          this.currentTurnAccumulatedText += part.text;
          this.recordTurn('model', part.text);
          this.sendToClient({
            type: 'server:transcript',
            payload: {
              id: `trans_${Date.now()}`,
              role: 'model',
              text: part.text,
              isFinal: false,
              timestamp: Date.now(),
            },
          });

          // Check if response contains code blocks to project in Holographic Display
          try {
            const extractedCodeHolo = HolographicService.extractCodeFromText(this.currentTurnAccumulatedText);
            if (extractedCodeHolo) {
              this.sendToClient({
                type: 'server:display',
                payload: {
                  kind: 'code',
                  title: extractedCodeHolo.title,
                  content: extractedCodeHolo.content,
                  language: extractedCodeHolo.language,
                },
              });
              this.sendToClient({
                type: 'server:display_content',
                payload: extractedCodeHolo,
              });
            }
          } catch (e) {}
        }
      }
    }

    // 3. Handle turn complete
    if (message.serverContent?.turnComplete) {
      if (this.currentTurnAccumulatedText) {
        try {
          const structured = HolographicService.detectStructuredDisplay(this.currentTurnAccumulatedText);
          if (structured) {
            this.sendToClient({
              type: 'server:display',
              payload: structured,
            });
            this.sendToClient({
              type: 'server:display_content',
              payload: {
                id: `holo_${Date.now()}`,
                type: structured.kind,
                title: structured.title,
                content: structured.content,
                language: structured.language,
                timestamp: Date.now(),
              },
            });
          }
        } catch (e) {}
      }
      this.currentTurnAccumulatedText = '';

      this.sendToClient({
        type: 'server:state',
        payload: { state: 'IDLE' },
      });
    }

    // 4. Handle tool calls from Gemini
    if (message.toolCall?.functionCalls) {
      this.sendToClient({
        type: 'server:state',
        payload: { state: 'TOOL_RUNNING' },
      });

      const functionResponses: any[] = [];

      for (const fc of message.toolCall.functionCalls) {
        const toolName = fc.name || 'unknown_tool';
        const toolArgs = (fc.args as Record<string, any>) || {};
        const callId = fc.id || `call_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        const toolDef = toolRegistry.getTool(toolName);
        const context: ToolExecutionContext = {
          userId: this.userId,
          sessionId: this.sessionId,
          userHonorific: this.honorific,
        };

        // Evaluate dynamic Smart Automation policy before execution
        if (toolDef) {
          const authCheck = PermissionGuard.evaluate(toolDef, context, toolArgs);
          if (!authCheck.allowed && !authCheck.requiresApproval) {
            functionResponses.push({
              name: toolName,
              id: callId,
              response: {
                error: authCheck.reasonBn || authCheck.reason || 'Blocked by security policy',
              },
            });
            continue;
          }

          if (authCheck.requiresApproval) {
            this.sendToClient({
              type: 'server:state',
              payload: { state: 'WAITING_APPROVAL' },
            });
            this.sendToClient({
              type: 'server:tool_request',
              payload: {
                callId,
                toolName,
                args: toolArgs,
                riskLevel: PermissionGuard.resolveEffectiveRiskLevel(toolDef, toolArgs),
                requiresApproval: true,
                descriptionBn: toolDef.descriptionBn,
                requestedAt: Date.now(),
              },
            });

            // Wait for client approval response
            const approved = await new Promise<boolean>((resolve) => {
              this.pendingToolApprovals.set(callId, {
                callId,
                toolName,
                args: toolArgs,
                resolve,
              });
            });

            if (!approved) {
              functionResponses.push({
                name: toolName,
                id: callId,
                response: {
                  error: 'User declined tool execution / ব্যবহারকারী সম্মতি দেননি।',
                },
              });
              continue;
            }

            context.userConfirmed = true;
            this.sendToClient({
              type: 'server:state',
              payload: { state: 'TOOL_RUNNING' },
            });
          }
        }

        // Execute tool safely
        const execResult = await toolRegistry.executeTool(toolName, toolArgs, context);

        this.sendToClient({
          type: 'server:tool_executed',
          payload: {
            callId,
            toolName,
            success: execResult.success,
            result: execResult.result,
            error: execResult.error,
            durationMs: execResult.durationMs,
          },
        });

        // Direct handler for display_content_in_panel tool
        if (toolName === 'display_content_in_panel') {
          const type = toolArgs.type || 'code';
          const title = toolArgs.title || (type === 'code' ? 'কোড প্রজেকশন' : 'ভিজ্যুয়াল কনটেন্ট');
          const content = toolArgs.content || '';
          const language = toolArgs.language || (type === 'code' ? 'typescript' : undefined);
          const holoPayload: HolographicDisplayData = {
            id: `holo_${Date.now()}`,
            type,
            title,
            subtitle: `${type.toUpperCase()}_PANEL // ACTIVE`,
            content,
            language,
            timestamp: Date.now(),
          };
          this.sendToClient({
            type: 'server:display',
            payload: {
              kind: type as any,
              title,
              content,
              language,
            },
          });
          this.sendToClient({
            type: 'server:display_content',
            payload: holoPayload,
          });
        }

        // If tool output can be projected in holographic display (e.g. calendar, message, device action)
        try {
          const holoSource = execResult.success
            ? execResult.result
            : {
                status: execResult.error?.includes('DEVICE_OFFLINE') ? 'DEVICE_OFFLINE' : 'ERROR',
                error: execResult.error,
              };
          const toolHolo = HolographicService.fromToolExecution(toolName, toolArgs, holoSource);
          if (toolHolo) {
            this.sendToClient({
              type: 'server:display',
              payload: {
                kind: toolHolo.type as any,
                title: toolHolo.title,
                subtitle: toolHolo.subtitle,
                content: toolHolo.content,
                language: toolHolo.language,
                slides: toolHolo.slides,
                events: toolHolo.events,
                previewUrl: toolHolo.previewUrl,
                previewHtml: toolHolo.previewHtml,
                status: toolHolo.status || (toolHolo.isLoading ? 'loading' : 'success'),
                errorMessageBn: toolHolo.errorMessageBn,
                isLoading: toolHolo.isLoading,
                activeRequestId: toolHolo.id,
                metadata: toolHolo.metadata,
              },
            });
            this.sendToClient({
              type: 'server:display_content',
              payload: toolHolo,
            });
          }
        } catch (e) {}

        functionResponses.push({
          name: toolName,
          id: callId,
          response: execResult.success
            ? { output: execResult.result }
            : { error: execResult.error },
        });
      }

      // Send tool outputs back to Gemini Live
      if (this.liveSession && functionResponses.length > 0) {
        this.liveSession.sendToolResponse({
          functionResponses,
        });
      }
    }
  }

  private handleToolApproval(callId: string, approved: boolean, reason?: string): void {
    const pending = this.pendingToolApprovals.get(callId);
    if (pending) {
      this.pendingToolApprovals.delete(callId);
      auditLogger.log(
        approved ? 'TOOL_APPROVED' : 'TOOL_REJECTED',
        this.userId,
        `tool:${pending.toolName}`,
        approved ? 'SUCCESS' : 'DENIED',
        { reason },
        this.sessionId
      );
      pending.resolve(approved);
    }
  }

  public close(): void {
    this.isConnected = false;
    LiveSessionManager.activeInstances.delete(this.sessionId);
    if (this.liveSession) {
      try {
        this.liveSession.close();
      } catch (err) {
        // ignore close error
      }
      this.liveSession = null;
    }
    auditLogger.log(
      'VOICE_SESSION_END',
      this.userId,
      `session:${this.sessionId}`,
      'SUCCESS',
      {},
      this.sessionId
    );
  }

  private sendToClient(message: ServerMessage): void {
    if (this.clientWs.readyState === WebSocket.OPEN) {
      this.clientWs.send(JSON.stringify(message));
    }
  }
}
