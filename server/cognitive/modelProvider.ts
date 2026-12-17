/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from '@google/genai';
import { RUPAK_MODEL_CONFIG } from '../config/modelConfig';

export interface ModelMessage {
  role: 'user' | 'model' | 'system';
  content: string;
}

export interface ModelToolCall {
  id: string;
  name: string;
  args: Record<string, any>;
}

export interface ModelGenerateOptions {
  systemInstruction: string;
  messages: ModelMessage[];
  tools?: any[];
  temperature?: number;
  maxOutputTokens?: number;
}

export interface ModelGenerateResponse {
  text: string;
  toolCalls?: ModelToolCall[];
  finishReason?: string;
}

export interface ModelProvider {
  name: string;
  generate(options: ModelGenerateOptions): Promise<ModelGenerateResponse>;
}

/**
 * Gemini SDK Model Provider implementation
 */
export class GeminiModelProvider implements ModelProvider {
  public name = RUPAK_MODEL_CONFIG.fallbackTextModel;
  private client: GoogleGenAI | null = null;

  constructor(modelName?: string) {
    if (modelName) {
      this.name = modelName;
    }
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY is not configured');
      }
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  public async generate(options: ModelGenerateOptions): Promise<ModelGenerateResponse> {
    const ai = this.getClient();

    const contents = options.messages.map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const config: any = {
      systemInstruction: options.systemInstruction,
      temperature: options.temperature ?? 0.4,
      maxOutputTokens: options.maxOutputTokens ?? 800,
    };

    if (options.tools && options.tools.length > 0) {
      config.tools = [{ functionDeclarations: options.tools }];
    }

    const response = await ai.models.generateContent({
      model: this.name,
      contents,
      config,
    });

    const candidate = response.candidates?.[0];
    const textPart = candidate?.content?.parts?.find((p: any) => p.text);
    const functionCallParts = candidate?.content?.parts?.filter((p: any) => p.functionCall);

    const toolCalls: ModelToolCall[] = (functionCallParts || []).map((p: any, idx: number) => ({
      id: `call_${Date.now()}_${idx}`,
      name: p.functionCall.name,
      args: p.functionCall.args || {},
    }));

    return {
      text: textPart?.text || '',
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      finishReason: candidate?.finishReason,
    };
  }
}

/**
 * Deterministic / Offline Fallback Provider for testing and offline resilience
 */
export class DeterministicFallbackProvider implements ModelProvider {
  public name = 'deterministic-fallback';

  public async generate(options: ModelGenerateOptions): Promise<ModelGenerateResponse> {
    const lastMsg = options.messages[options.messages.length - 1]?.content || '';
    const lower = lastMsg.toLowerCase();

    // Check creator question
    if (
      lower.includes('কে তোমাকে তৈরি করেছে') ||
      lower.includes('তোমার creator কে') ||
      lower.includes('who created you') ||
      lower.includes('who made you')
    ) {
      return {
        text: 'আমাকে তৈরি করেছেন 𝐑𝐄χ।',
      };
    }

    if (lower.includes('are you google') || lower.includes('তুমি কি google')) {
      return {
        text: 'না। আমি রূপক—𝐑𝐄χ-এর তৈরি একটি এআই সঙ্গী।',
      };
    }

    return {
      text: 'আমি আপনার নির্দেশ বুঝেছি। নির্দিষ্ট কাজটি কীভাবে সম্পন্ন করতে চান?',
    };
  }
}

export class ModelProviderManager {
  private static instance: ModelProviderManager;
  private currentProvider: ModelProvider;

  private constructor() {
    if (process.env.GEMINI_API_KEY) {
      this.currentProvider = new GeminiModelProvider();
    } else {
      this.currentProvider = new DeterministicFallbackProvider();
    }
  }

  public static getInstance(): ModelProviderManager {
    if (!ModelProviderManager.instance) {
      ModelProviderManager.instance = new ModelProviderManager();
    }
    return ModelProviderManager.instance;
  }

  public setProvider(provider: ModelProvider): void {
    this.currentProvider = provider;
  }

  public getProvider(): ModelProvider {
    return this.currentProvider;
  }
}

export const modelProviderManager = ModelProviderManager.getInstance();

export interface ModelAvailabilityReport {
  available: boolean;
  status: 'HEALTHY' | 'DEGRADED' | 'KEY_MISSING' | 'ERROR';
  model: string;
  provider: string;
  latencyMs?: number;
  message?: string;
}

/**
 * Health check probe to verify Gemini model availability
 */
export async function checkModelAvailability(): Promise<ModelAvailabilityReport> {
  const apiKey = process.env.GEMINI_API_KEY;
  const targetModel = RUPAK_MODEL_CONFIG.fallbackTextModel;

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      available: false,
      status: 'KEY_MISSING',
      model: targetModel,
      provider: 'deterministic-fallback',
      message: 'GEMINI_API_KEY is not configured in environment or Google AI Studio secrets.',
    };
  }

  const startTime = Date.now();
  try {
    const ai = new GoogleGenAI({ apiKey });
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Model availability check timed out')), 4000)
    );

    const probePromise = ai.models.countTokens({
      model: targetModel,
      contents: 'rupak ping',
    });

    await Promise.race([probePromise, timeoutPromise]);
    const latencyMs = Date.now() - startTime;

    return {
      available: true,
      status: 'HEALTHY',
      model: targetModel,
      provider: 'google-genai',
      latencyMs,
      message: 'Gemini model is online, accessible, and responsive.',
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    return {
      available: false,
      status: 'ERROR',
      model: targetModel,
      provider: 'google-genai',
      latencyMs,
      message: err?.message || 'Failed to communicate with Gemini API endpoint.',
    };
  }
}

