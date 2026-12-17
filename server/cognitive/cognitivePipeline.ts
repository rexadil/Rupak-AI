/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntentRouter } from './intentRouter';
import { ContextResolver } from './contextResolver';
import { modelProviderManager } from './modelProvider';
import { toolRegistry } from '../tools/toolRegistry';
import { PermissionGuard } from '../security/permissionGuard';
import { generateRupakSystemInstruction } from '../persona/rupakPrompt';
import { RUPAK_PERSONA_POLICY_V2 } from '../persona/rupakPersonaPolicy';
import { auditLogger } from '../logging/auditLogger';
import { memoryEngine } from '../memory/memoryEngine';
import { CandidateEngine } from '../memory/candidateEngine';
import { actionEngine } from '../action/actionEngine';
import { ConfirmationEngine } from '../action/confirmationEngine';
import { IntentType, IntentClassification } from '../../shared/types/intent';
import { ToolCallResult, ToolRiskLevel } from '../../shared/types/tools';
import { TurnMessage, ActiveTask } from '../../shared/types/context';
import { AddressHonorific, VoiceName, ExpertRoleId, EXPERT_ROLES, PersonaMode, PERSONA_MODES } from '../../shared/types/persona';
import { HolographicService } from '../holographic/holographicService';
import { HolographicDisplayPayload } from '../../shared/contracts/events';

export interface CognitiveInput {
  userId: string;
  sessionId: string;
  userText: string;
  honorific?: AddressHonorific;
  voiceName?: VoiceName;
  history?: TurnMessage[];
  activeTask?: ActiveTask;
  userConfirmed?: boolean;
  pendingApprovalCallId?: string;
  currentRole?: ExpertRoleId;
  personaMode?: PersonaMode;
}

export interface CognitiveOutput {
  text: string;
  intent: IntentType;
  intentConfidence: number;
  toolsUsed: string[];
  toolResults: ToolCallResult[];
  requiresApproval: boolean;
  pendingApproval?: {
    callId: string;
    toolName: string;
    riskLevel: ToolRiskLevel;
    requiresApproval: boolean;
    args: Record<string, any>;
    descriptionBn: string;
    requestedAt: number;
    confirmationToken?: string;
  };
  memoriesReferenced: string[];
  durationMs: number;
  activeRole?: ExpertRoleId;
  activePersonaMode?: PersonaMode;
  display?: HolographicDisplayPayload;
}

export class CognitivePipeline {
  private static instance: CognitivePipeline;

  public static getInstance(): CognitivePipeline {
    if (!CognitivePipeline.instance) {
      CognitivePipeline.instance = new CognitivePipeline();
    }
    return CognitivePipeline.instance;
  }

  public async process(input: CognitiveInput): Promise<CognitiveOutput> {
    const startTime = Date.now();
    const userId = input.userId || 'user_default_local';
    const sessionId = input.sessionId || `sess_${Date.now()}`;
    const honorific = input.honorific || 'aapni';
    const voiceName = input.voiceName || 'Zephyr';
    const userText = input.userText.trim();

    // 1. USER INPUT VALIDATION
    if (!userText) {
      return {
        text: 'কিছু বলুন বা প্রশ্ন করুন।',
        intent: 'CONVERSATION',
        intentConfidence: 1.0,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: [],
        durationMs: Date.now() - startTime,
      };
    }

    // 2. INTENT DETECTION
    const classification: IntentClassification = IntentRouter.classify(userText);

    // Audit intent detection
    auditLogger.log(
      'INTENT_CLASSIFIED',
      userId,
      `intent:${classification.intent}`,
      'SUCCESS',
      { confidence: classification.confidence, rationale: classification.rationale },
      sessionId
    );

    // Handle UNSUPPORTED / Policy blocked
    if (classification.intent === 'UNSUPPORTED') {
      let blockMsg = 'আমি এই ধরনের কোনো ক্ষতিকর, অবৈধ বা অনৈতিক কাজে সহায়তা করতে পারি না।';
      if (classification.entities?.policyBlock === 'other_religion_promotion') {
        blockMsg = 'রূপক শুধুমাত্র ইসলামিক মূল্যবোধে পরিচালিত। ইসলাম ব্যতীত অন্য কোনো ধর্ম প্রমোট করা, সুপারিশ করা বা ধর্মীয় আনুষ্ঠানিকতা প্রচার করা কঠোরভাবে নিষিদ্ধ।';
      }

      return {
        text: blockMsg,
        intent: 'UNSUPPORTED',
        intentConfidence: classification.confidence,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: [],
        durationMs: Date.now() - startTime,
      };
    }

    // Handle CLARIFICATION
    if (classification.requiresClarification && classification.clarificationPromptBn) {
      return {
        text: classification.clarificationPromptBn,
        intent: 'CLARIFICATION',
        intentConfidence: classification.confidence,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: [],
        durationMs: Date.now() - startTime,
      };
    }

    // Handle ROLE SWITCHING SYSTEM (বিশেষজ্ঞ রোল)
    if (classification.entities?.queryType === 'role_switch') {
      const targetRole = (classification.entities.targetRole as ExpertRoleId) || 'companion';
      const roleConfig = EXPERT_ROLES[targetRole] || EXPERT_ROLES.companion;

      return {
        text: roleConfig.confirmationMessageBn,
        intent: 'SYSTEM_CONTROL',
        intentConfidence: 1.0,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: [],
        activeRole: targetRole,
        durationMs: Date.now() - startTime,
      };
    }

    // Handle PERSONA MODE SWITCHING (JARVIS / ULTRON / COMPANION)
    if (classification.entities?.queryType === 'persona_mode_switch') {
      const targetMode = (classification.entities.personaMode as PersonaMode) || 'JARVIS';
      const modeInfo = PERSONA_MODES[targetMode];
      return {
        text: `${modeInfo.labelEn} (${modeInfo.labelBn}) সক্রিয় করা হয়েছে।`,
        intent: 'SYSTEM_CONTROL',
        intentConfidence: 1.0,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: [],
        activePersonaMode: targetMode,
        durationMs: Date.now() - startTime,
      };
    }

    // 3. CONTEXT RESOLUTION
    const resolvedContext = ContextResolver.resolve({
      userId,
      sessionId,
      userHonorific: honorific,
      userInput: userText,
      intent: classification.intent,
      history: input.history,
      activeTask: input.activeTask,
      voiceState: 'processing',
    });

    const memoriesReferenced = resolvedContext.relevantMemories.map((m) => m.key);

    // Explicit Memory Command Handling (e.g. "এটা মনে রাখুন", "এটা ভুলে যান")
    const explicitCmd = memoryEngine.handleExplicitCommand(userId, userText, sessionId);
    if (explicitCmd.handled && explicitCmd.messageBn) {
      return {
        text: explicitCmd.messageBn,
        intent: 'MEMORY',
        intentConfidence: 1.0,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: explicitCmd.memory ? [explicitCmd.memory.key] : [],
        durationMs: Date.now() - startTime,
      };
    }

    // Check strict CREATOR / IDENTITY direct match (ETERNAL CREATOR LOCK - Never fabricate or deflect)
    if (classification.entities?.queryType === 'creator_attribution') {
      const lower = userText.toLowerCase();
      let reply: string = RUPAK_PERSONA_POLICY_V2.identity.creatorAnswerBangla; // "আমাকে তৈরি করেছেন 𝐑𝐄χ।"
      if (
        classification.entities?.isGoogleQuery ||
        lower.includes('google') ||
        lower.includes('গুগল')
      ) {
        reply = RUPAK_PERSONA_POLICY_V2.identity.notGoogleAnswerBangla; // "না। আমি রূপক — 𝐑𝐄χ-এর তৈরি একটি স্বাধীন AI companion।"
      } else if (lower.includes('who created') || lower.includes('who made')) {
        reply = RUPAK_PERSONA_POLICY_V2.identity.creatorAnswerEnglish;
      }

      return {
        text: reply,
        intent: 'CONVERSATION',
        intentConfidence: 1.0,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced: [],
        durationMs: Date.now() - startTime,
      };
    }

    // Check if there is a pending action awaiting confirmation for this user
    const pendingActions = actionEngine.getPendingActions(userId);
    if (pendingActions.length > 0) {
      const activePending = input.pendingApprovalCallId
        ? pendingActions.find((a) => a.actionId === input.pendingApprovalCallId)
        : pendingActions[0];

      if (activePending) {
        if (input.userConfirmed || ConfirmationEngine.isExplicitAffirmation(userText)) {
          // Explicit Confirmation
          const confirmedAction = await actionEngine.confirmAction(
            activePending.actionId,
            activePending.confirmationToken!,
            userId,
            sessionId
          );

          let replyText = '';
          if (confirmedAction.resultStatus === 'SUCCESS') {
            replyText =
              confirmedAction.tool === 'delete_user_memory'
                ? `মেমোরি সফলভাবে মুছে ফেলা হয়েছে।`
                : confirmedAction.result?.messageBn || 'কাজটি সফলভাবে সম্পন্ন হয়েছে।';
          } else if (confirmedAction.resultStatus === 'UNKNOWN') {
            replyText =
              'অপারেশনটির চূড়ান্ত অবস্থা নিশ্চিত হওয়া যায়নি। কোনো সম্ভাব্য অনাকাঙ্ক্ষিত পুনরাবৃত্তি রোধে আর চেষ্টা করা হবে না।';
          } else {
            replyText = `কাজটি ব্যর্থ হয়েছে: ${confirmedAction.error || 'অজানা ত্রুটি'}।`;
          }

          return {
            text: replyText,
            intent: 'TOOL_ACTION',
            intentConfidence: 1.0,
            toolsUsed: [activePending.tool],
            toolResults: [
              {
                callId: activePending.actionId,
                toolName: activePending.tool,
                success: confirmedAction.resultStatus === 'SUCCESS',
                result: confirmedAction.result,
                error: confirmedAction.error,
                durationMs: confirmedAction.durationMs || 0,
                completedAt: confirmedAction.completedAt || Date.now(),
                validated: confirmedAction.resultStatus === 'SUCCESS',
              },
            ],
            requiresApproval: false,
            memoriesReferenced,
            durationMs: Date.now() - startTime,
          };
        } else if (ConfirmationEngine.isExplicitRejection(userText)) {
          // Explicit Rejection
          actionEngine.rejectAction(activePending.actionId, 'ব্যবহারকারী বাতিল করেছেন');
          return {
            text: 'পদক্ষেপটি বাতিল করা হয়েছে।',
            intent: 'CONVERSATION',
            intentConfidence: 1.0,
            toolsUsed: [],
            toolResults: [],
            requiresApproval: false,
            memoriesReferenced,
            durationMs: Date.now() - startTime,
          };
        }
      }
    }

    // Voice switching command check (e.g., "মেয়ে ভয়েসে যাও", "পুরুষ ভয়েসে যাও")
    const isFemaleVoiceReq = /(মেয়ে|মহিলা|নারী)\s*(ভয়েসে?\s*যাও|ভয়েস|কণ্ঠ|voice)|female\s*voice/i.test(userText);
    const isMaleVoiceReq = /(পুরুষ|ছেলে)\s*(ভয়েসে?\s*যাও|ভয়েস|কণ্ঠ|voice)|male\s*voice/i.test(userText);
    if (isFemaleVoiceReq || isMaleVoiceReq) {
      const switchedText = isFemaleVoiceReq
        ? 'ভয়েস শৈলী পরিবর্তন সম্পন্ন: নারী কণ্ঠে রূপান্তর করা হয়েছে। আমি শুনছি।'
        : 'ভয়েস শৈলী পরিবর্তন সম্পন্ন: শান্ত ও গভীর পুরুষ কণ্ঠে রূপান্তর করা হয়েছে। আমি প্রস্তুত আছি।';
      return {
        text: switchedText,
        intent: 'SYSTEM_CONTROL',
        intentConfidence: 1.0,
        toolsUsed: [],
        toolResults: [],
        requiresApproval: false,
        memoriesReferenced,
        durationMs: Date.now() - startTime,
      };
    }

    // 4. REASONING / PLANNING & 5. TOOL SELECTION
    // Determine if deterministic tool execution applies for instant accuracy
    const toolsUsed: string[] = [];
    const toolResults: ToolCallResult[] = [];

    // Helper for executing a selected tool through ActionEngine
    const runToolWithPermission = async (
      toolName: string,
      args: Record<string, any>
    ): Promise<{ output?: CognitiveOutput; result?: ToolCallResult }> => {
      const toolDef = toolRegistry.getTool(toolName);
      if (!toolDef) {
        return {
          result: {
            callId: `call_${Date.now()}`,
            toolName,
            success: false,
            error: `Tool '${toolName}' not found`,
            durationMs: 0,
            completedAt: Date.now(),
          },
        };
      }

      // Route through ActionEngine
      const action = await actionEngine.createAction({
        tool: toolName,
        input: args,
        userId,
        sessionId,
      });

      if (action.executionState === 'WAITING') {
        return {
          output: {
            text: action.confirmationPromptBn || `এই কাজটি সম্পন্ন করতে আপনার সরাসরি অনুমোদন প্রয়োজন।`,
            intent: classification.intent,
            intentConfidence: classification.confidence,
            toolsUsed: [toolName],
            toolResults: [],
            requiresApproval: true,
            pendingApproval: {
              callId: action.actionId,
              toolName,
              riskLevel: action.riskLevel,
              requiresApproval: true,
              args,
              descriptionBn: action.confirmationPromptBn || toolDef.purposeBn || toolDef.descriptionBn,
              requestedAt: Date.now(),
              confirmationToken: action.confirmationToken,
            },
            memoriesReferenced,
            durationMs: Date.now() - startTime,
          },
        };
      }

      if (action.executionState === 'FAILED' && action.permissionState === 'DENIED') {
        return {
          output: {
            text: action.error || `অনুমতি দেওয়া হয়নি।`,
            intent: classification.intent,
            intentConfidence: classification.confidence,
            toolsUsed: [toolName],
            toolResults: [],
            requiresApproval: false,
            memoriesReferenced,
            durationMs: Date.now() - startTime,
          },
        };
      }

      // If authorized (e.g. READ_ONLY or LOW_RISK_ACTION)
      const executed = await actionEngine.executeAction(action.actionId);
      toolsUsed.push(toolName);
      const callResult: ToolCallResult = {
        callId: executed.actionId,
        toolName,
        success: executed.resultStatus === 'SUCCESS',
        result: executed.result,
        error: executed.error,
        durationMs: executed.durationMs || 0,
        completedAt: executed.completedAt || Date.now(),
        validated: executed.resultStatus === 'SUCCESS',
      };
      toolResults.push(callResult);

      return { result: callResult };
    };

    // Fast-path deterministic tool routing based on classified intents
    if (classification.intent === 'CALCULATION' && classification.entities?.expression) {
      const res = await runToolWithPermission('calculate_expression', {
        expression: classification.entities.expression,
      });

      if (res.output) return res.output;

      if (res.result?.success) {
        return {
          text: `হিসাবের ফলাফল: ${res.result.result.resultBangla} (${res.result.result.resultFormatted})।`,
          intent: 'CALCULATION',
          intentConfidence: classification.confidence,
          toolsUsed,
          toolResults,
          requiresApproval: false,
          memoriesReferenced,
          durationMs: Date.now() - startTime,
        };
      } else {
        return {
          text: `হিসাবটি সম্পন্ন করা যায়নি: ${res.result?.error || 'ত্রুটি'}।`,
          intent: 'CALCULATION',
          intentConfidence: classification.confidence,
          toolsUsed,
          toolResults,
          requiresApproval: false,
          memoriesReferenced,
          durationMs: Date.now() - startTime,
        };
      }
    }

    if (
      classification.intent === 'TOOL_ACTION' &&
      classification.entities?.toolCategory === 'time'
    ) {
      const res = await runToolWithPermission('get_current_time_and_date', {
        timezone: 'Asia/Dhaka',
      });

      if (res.output) return res.output;

      if (res.result?.success) {
        return {
          text: `এখন সময় ${res.result.result.timeBangla} (ঢাকা)।`,
          intent: 'TOOL_ACTION',
          intentConfidence: classification.confidence,
          toolsUsed,
          toolResults,
          requiresApproval: false,
          memoriesReferenced,
          durationMs: Date.now() - startTime,
        };
      }
    }

    if (classification.intent === 'TOOL_ACTION' && classification.suggestedTools.includes('get_weather_forecast')) {
      const loc = classification.entities?.location || 'Dhaka';
      const res = await runToolWithPermission('get_weather_forecast', { location: loc });

      if (res.output) return res.output;

      if (res.result?.success) {
        const w = res.result.result;
        return {
          text: `${w.location}-এর বর্তমান আবহাওয়া: ${w.conditionBn}, তাপমাত্রা ${w.temperatureC}°C, আর্দ্রতা ${w.humidityPercent}%।`,
          intent: 'TOOL_ACTION',
          intentConfidence: classification.confidence,
          toolsUsed,
          toolResults,
          requiresApproval: false,
          memoriesReferenced,
          durationMs: Date.now() - startTime,
        };
      } else {
        return {
          text: res.result?.error || 'আবহাওয়া সার্ভিসের সাথে যোগাযোগ করা সম্ভব হয়নি।',
          intent: 'TOOL_ACTION',
          intentConfidence: classification.confidence,
          toolsUsed,
          toolResults,
          requiresApproval: false,
          memoriesReferenced,
          durationMs: Date.now() - startTime,
        };
      }
    }

    // Fast-path deterministic device control routing via Smart Automation & Device Bridge
    if (
      classification.intent === 'TOOL_ACTION' &&
      classification.entities?.toolName &&
      classification.entities?.toolArgs
    ) {
      const devToolName = classification.entities.toolName as string;
      const devToolArgs = classification.entities.toolArgs as Record<string, any>;
      const res = await runToolWithPermission(devToolName, devToolArgs);

      if (res.output) return res.output;

      if (res.result) {
        const holoInput = res.result.success
          ? res.result.result
          : {
              status: res.result.error?.includes('DEVICE_OFFLINE') ? 'DEVICE_OFFLINE' : 'ERROR',
              error: res.result.error,
            };
        const toolHolo = HolographicService.fromToolExecution(devToolName, devToolArgs, holoInput);

        return {
          text: res.result.success
            ? res.result.result?.messageBn || 'ডিভাইস কমান্ড সফলভাবে সম্পন্ন হয়েছে।'
            : res.result.error || 'ডিভাইস কমান্ড সম্পন্ন করা সম্ভব হয়নি।',
          intent: 'TOOL_ACTION',
          intentConfidence: classification.confidence,
          toolsUsed,
          toolResults,
          requiresApproval: false,
          memoriesReferenced,
          durationMs: Date.now() - startTime,
          display: toolHolo
            ? {
                kind: toolHolo.type as any,
                title: toolHolo.title,
                subtitle: toolHolo.subtitle,
                content: toolHolo.content,
                status: toolHolo.status,
                errorMessageBn: toolHolo.errorMessageBn,
                metadata: toolHolo.metadata,
              }
            : undefined,
        };
      }
    }

    // 9. RESPONSE GENERATION (Using Model Provider with System Instructions)
    const systemPrompt = generateRupakSystemInstruction({
      honorific,
      voiceName,
      activeMemories: resolvedContext.relevantMemories,
      currentTimeStr: new Date().toLocaleTimeString('bn-BD', { timeZone: 'Asia/Dhaka' }),
      runtimeModel: modelProviderManager.getProvider().name,
      currentRole: input.currentRole,
      personaMode: input.personaMode || 'JARVIS',
    });

    const messages = [
      ...resolvedContext.currentConversation.map((m) => ({
        role: m.role,
        content: m.text,
      })),
      { role: 'user' as const, content: userText },
    ];

    try {
      const modelResp = await modelProviderManager.getProvider().generate({
        systemInstruction: systemPrompt,
        messages,
        tools: toolRegistry.getGeminiFunctionDeclarations(),
      });

      // Handle function calls emitted by the model
      if (modelResp.toolCalls && modelResp.toolCalls.length > 0) {
        for (const tc of modelResp.toolCalls) {
          const res = await runToolWithPermission(tc.name, tc.args);
          if (res.output) {
            return res.output;
          }
        }

        // If tool executed, format a natural response and attach structured holographic display
        const latestResult = toolResults[toolResults.length - 1];
        if (latestResult) {
          const toolHolo = HolographicService.fromToolExecution(
            latestResult.toolName,
            latestResult.result?.args || {},
            latestResult.success
              ? latestResult.result
              : {
                  status: latestResult.error?.includes('DEVICE_OFFLINE') ? 'DEVICE_OFFLINE' : 'ERROR',
                  error: latestResult.error,
                }
          );
          const finalReply =
            latestResult.result?.messageBn ||
            (latestResult.success
              ? `কাজটি সফলভাবে সম্পন্ন হয়েছে।`
              : (latestResult.result?.error || 'সার্ভিসটি এই মুহূর্তে সম্পাদন করা সম্ভব হয়নি।'));

          return {
            text: finalReply,
            intent: classification.intent,
            intentConfidence: classification.confidence,
            toolsUsed,
            toolResults,
            requiresApproval: false,
            memoriesReferenced,
            durationMs: Date.now() - startTime,
            display: toolHolo
              ? {
                  kind: toolHolo.type as any,
                  title: toolHolo.title,
                  content: toolHolo.content,
                  language: toolHolo.language,
                  slides: toolHolo.slides,
                  events: toolHolo.events,
                  previewUrl: toolHolo.previewUrl,
                  previewHtml: toolHolo.previewHtml,
                  status: toolHolo.status,
                  errorMessageBn: toolHolo.errorMessageBn,
                  metadata: toolHolo.metadata,
                }
              : undefined,
          };
        }
      }

      // Enforce clean, concise output (strip internal chain-of-thought if any leak occurred)
      let cleanText = (modelResp.text || '').trim();
      // Remove any CoT tags like <thought>...</thought> or Reasoning: ...
      cleanText = cleanText.replace(/<thought>[\s\S]*?<\/thought>/gi, '').trim();
      cleanText = cleanText.replace(/^(Thought|Reasoning|Plan):[\s\S]*?\n\n/gi, '').trim();

      // Greeting ban check: Ensure no forbidden Hindu greetings were autonomously generated
      for (const banned of RUPAK_PERSONA_POLICY_V2.greetingProhibitions.forbiddenHinduGreetings) {
        if (cleanText.includes(banned)) {
          cleanText = cleanText.replace(new RegExp(banned, 'gi'), '').trim();
        }
      }

      if (!cleanText) {
        cleanText = 'আমি আপনার বার্তাটি পেয়েছি। বলুন কীভাবে এগোতে চান।';
      }

      // Check for inferred memory candidate from user dialogue
      try {
        const candidate = CandidateEngine.evaluateCandidate(userText);
        if (candidate && candidate.source === 'assistant_inferred') {
          memoryEngine.addCandidate(userId, candidate);
        }
      } catch (e) {
        // Non-blocking
      }

      // Detect structured holographic display (code, presentation, website, calendar, message, document)
      let displayPayload: HolographicDisplayPayload | undefined;
      try {
        displayPayload =
          HolographicService.detectStructuredDisplay(cleanText) ||
          HolographicService.detectStructuredDisplay(userText) ||
          undefined;

        if (!displayPayload && toolResults.length > 0) {
          const lastTool = toolResults[toolResults.length - 1];
          const toolHolo = HolographicService.fromToolExecution(
            lastTool.toolName,
            lastTool.result?.args || {},
            lastTool.result
          );
          if (toolHolo) {
            displayPayload = {
              kind: toolHolo.type as any,
              title: toolHolo.title,
              content: toolHolo.content,
              language: toolHolo.language,
              slides: toolHolo.slides,
              events: toolHolo.events,
              previewUrl: toolHolo.previewUrl,
              previewHtml: toolHolo.previewHtml,
              status: toolHolo.status,
              errorMessageBn: toolHolo.errorMessageBn,
              metadata: toolHolo.metadata,
            };
          }
        }
      } catch (e) {}

      return {
        text: cleanText,
        intent: classification.intent,
        intentConfidence: classification.confidence,
        toolsUsed,
        toolResults,
        requiresApproval: false,
        memoriesReferenced,
        durationMs: Date.now() - startTime,
        display: displayPayload,
      };
    } catch (err: any) {
      console.error('[CognitivePipeline] Generation error:', err);
      // Clean fallback
      return {
        text: 'আমি নির্দেশটি পর্যালোচনা করেছি। অনুগ্রহ করে আরেকটু স্পষ্টভাবে জানান।',
        intent: classification.intent,
        intentConfidence: classification.confidence,
        toolsUsed,
        toolResults,
        requiresApproval: false,
        memoriesReferenced,
        durationMs: Date.now() - startTime,
      };
    }
  }
}

export const cognitivePipeline = CognitivePipeline.getInstance();
