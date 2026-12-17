/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  ActionRecord,
  ActionConfirmationRequest,
  ConfirmationState,
} from '../../shared/types/action';

export interface ConfirmationValidationResult {
  valid: boolean;
  error?: string;
  errorBn?: string;
}

export class ConfirmationEngine {
  private static readonly TOKEN_TTL_MS = 120_000; // 2 minutes expiry for security
  private static pendingConfirmations: Map<string, ActionConfirmationRequest & {
    userId: string;
    sessionId: string;
    inputHash: string;
  }> = new Map();

  /**
   * Generates a deterministic hash for inputs to prevent parameter substitution.
   */
  public static hashInput(input: Record<string, any>): string {
    const keys = Object.keys(input || {}).sort();
    const normalized: Record<string, any> = {};
    for (const k of keys) {
      normalized[k] = input[k];
    }
    return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  }

  /**
   * Generates a natural, ultra-concise Bengali prompt requesting confirmation.
   */
  public static generateConfirmationPromptBn(toolName: string, input: Record<string, any>): string {
    if (toolName === 'delete_user_memory') {
      return `আপনি কি স্মৃতি থেকে "${input.key || 'এই'}" তথ্যটি স্থায়ীভাবে মুছে ফেলতে চান?`;
    }
    if (toolName === 'file_operations' && input.action === 'delete') {
      return `আপনি কি "${input.path || 'ফাইলটি'}" মুছে ফেলতে নিশ্চিত?`;
    }
    if (toolName.includes('send_message') || toolName.includes('publish')) {
      return `এই বার্তাটি পাঠাব?`;
    }
    if (toolName.includes('modify_settings')) {
      return `সেটিংস পরিবর্তন নিশ্চিত করবেন কি?`;
    }
    return `এই পদক্ষেপটি সম্পাদন করতে আপনার সম্মতি প্রয়োজন। আপনি কি এগিয়ে যেতে চান?`;
  }

  /**
   * Creates and registers a new secure pending confirmation request.
   */
  public static createConfirmationRequest(action: ActionRecord): ActionConfirmationRequest {
    const expiresAt = Date.now() + this.TOKEN_TTL_MS;
    const tokenPayload = `${action.actionId}:${action.userId}:${action.sessionId}:${action.inputHash}:${expiresAt}`;
    const token = crypto.createHash('sha256').update(tokenPayload + crypto.randomBytes(16).toString('hex')).digest('hex');

    const promptBn = action.confirmationPromptBn || this.generateConfirmationPromptBn(action.tool, action.input);

    const request: ActionConfirmationRequest = {
      actionId: action.actionId,
      tool: action.tool,
      riskLevel: action.riskLevel,
      descriptionBn: promptBn,
      promptBn,
      expiresAt,
      token,
    };

    this.pendingConfirmations.set(action.actionId, {
      ...request,
      userId: action.userId,
      sessionId: action.sessionId,
      inputHash: action.inputHash,
    });

    return request;
  }

  /**
   * Validates whether a confirmation attempt is legitimate and strictly bound.
   */
  public static validateConfirmation(
    actionId: string,
    token: string,
    userId: string,
    sessionId: string,
    currentInputHash: string
  ): ConfirmationValidationResult {
    const pending = this.pendingConfirmations.get(actionId);

    if (!pending) {
      return {
        valid: false,
        error: 'No active confirmation request found or already consumed.',
        errorBn: 'অনুমোদনের কোনো সক্রিয় অনুরোধ পাওয়া যায়নি অথবা এটি ইতিমধ্যে ব্যবহৃত হয়েছে।',
      };
    }

    // 1. Check expiration
    if (Date.now() > pending.expiresAt) {
      this.pendingConfirmations.delete(actionId);
      return {
        valid: false,
        error: 'Confirmation request has expired.',
        errorBn: 'অনুমোদনের অনুরোধটির সময়সীমা অতিক্রান্ত হয়েছে। অনুগ্রহ করে আবার শুরু করুন।',
      };
    }

    // 2. Check token match (Anti-forgery)
    if (pending.token !== token) {
      return {
        valid: false,
        error: 'Invalid confirmation token.',
        errorBn: 'অনুমোদন টোকেনটি সঠিক নয়।',
      };
    }

    // 3. User & Session isolation (Anti-spoofing)
    if (pending.userId !== userId) {
      return {
        valid: false,
        error: 'Confirmation user does not match action owner.',
        errorBn: 'অনুরোধকারী ব্যবহারকারী ও অনুমোদনকারীর পরিচয় মিলছে না।',
      };
    }

    if (pending.sessionId !== sessionId) {
      return {
        valid: false,
        error: 'Confirmation session does not match original action session.',
        errorBn: 'সেশন অমিল। অনুমোদনটি এই সেশনের জন্য প্রযোজ্য নয়।',
      };
    }

    // 4. Input hash check (Anti-action substitution)
    if (pending.inputHash !== currentInputHash) {
      return {
        valid: false,
        error: 'Action inputs were modified after confirmation was requested.',
        errorBn: 'অনুরোধের পর ইনপুট পরিবর্তন শনাক্ত হয়েছে। নিরাপত্তা সুরক্ষায় এটি বাতিল করা হলো।',
      };
    }

    // Consumed: Invalidate token to prevent reuse
    this.pendingConfirmations.delete(actionId);

    return { valid: true };
  }

  /**
   * Revokes a pending confirmation request (e.g. user denied or cancelled).
   */
  public static revokeConfirmation(actionId: string): boolean {
    return this.pendingConfirmations.delete(actionId);
  }

  /**
   * Evaluates user spoken/text message for explicit affirmative confirmation.
   * Vague conversation ("হুম", "দেখি", "দেখা যাক") is strictly rejected as non-authorization.
   */
  public static isExplicitAffirmation(text: string): boolean {
    const trimmed = text.trim().toLowerCase();
    const affirmativePatterns = [
      /^(হ্যাঁ|হ্যা|জি|জী|করুন|করেন|পাঠান|মুছে\s*ফেলুন|নিশ্চিত|সম্মতি\s*দিচ্ছি|yes|confirm|proceed|ok\s*send)$/i,
      /^(হ্যাঁ\s*,?\s*(পাঠান|করুন|নিশ্চিত|মুছে\s*ফেলুন))$/i,
    ];

    for (const pattern of affirmativePatterns) {
      if (pattern.test(trimmed)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Evaluates user spoken/text message for explicit rejection.
   */
  public static isExplicitRejection(text: string): boolean {
    const trimmed = text.trim().toLowerCase();
    const rejectionPatterns = [
      /^(না|দরকার\s*নেই|বাতিল|ক্যান্সেল|থাক|করবেন\s*না|পাঠাবেন\s*না|no|cancel|abort|stop)$/i,
      /^(না\s*,?\s*(থাক|দরকার\s*নেই|করবেন\s*না))$/i,
    ];

    for (const pattern of rejectionPatterns) {
      if (pattern.test(trimmed)) {
        return true;
      }
    }
    return false;
  }
}
