/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ActionResultStatus } from '../../shared/types/action';

export interface VerificationOutcome {
  status: ActionResultStatus;
  verified: boolean;
  explanation: string;
  explanationBn: string;
}

export class ActionVerifier {
  /**
   * Verifies the execution outcome of an action against reality and state assertions.
   * Never converts UNKNOWN into SUCCESS.
   */
  public static verify(
    toolName: string,
    input: Record<string, any>,
    rawResult: any,
    executionError?: Error | string | null
  ): VerificationOutcome {
    // 1. If execution threw an error
    if (executionError) {
      const errorMsg = typeof executionError === 'string' ? executionError : executionError.message || String(executionError);

      // Check if timeout or unconfirmed network state occurred
      if (
        errorMsg.toLowerCase().includes('timed out') ||
        errorMsg.toLowerCase().includes('network unreachable') ||
        errorMsg.toLowerCase().includes('econnreset') ||
        errorMsg.toLowerCase().includes('socket hang up')
      ) {
        return {
          status: 'UNKNOWN',
          verified: false,
          explanation: `Operation ended in an indeterminate state: ${errorMsg}. Cannot confirm whether external side-effects occurred.`,
          explanationBn: `অপারেশনটির সঠিক অবস্থা নিশ্চিত করা যায়নি (${errorMsg})। কোনো অনির্দিষ্ট পদক্ষেপ পুনরায় কার্যকর করা হবে না।`,
        };
      }

      if (errorMsg.includes('INTEGRATION_UNAVAILABLE') || errorMsg.includes('SERVICE_UNAVAILABLE')) {
        return {
          status: 'FAILED',
          verified: true,
          explanation: `INTEGRATION_UNAVAILABLE: External service is not configured or currently unavailable.`,
          explanationBn: `অনুরোধকৃত বাহ্যিক সেবাটি বর্তমানে সংযুক্ত বা কনফিগার করা নেই।`,
        };
      }

      return {
        status: 'FAILED',
        verified: true,
        explanation: errorMsg,
        explanationBn: `কাজটি ব্যর্থ হয়েছে: ${errorMsg}`,
      };
    }

    // 2. If rawResult is missing or empty
    if (rawResult === undefined || rawResult === null) {
      return {
        status: 'UNKNOWN',
        verified: false,
        explanation: 'Tool finished without returning state or execution payload. State is UNKNOWN.',
        explanationBn: 'টুলটি কোনো ফলাফল প্রদান করেনি। চূড়ান্ত অবস্থা নিশ্চিত নয়।',
      };
    }

    // 3. Prevent Mock / Fake Success Claims
    if (rawResult.isSimulated || rawResult.simulated) {
      return {
        status: 'FAILED',
        verified: false,
        explanation: 'Refused simulated output. Action was not executed by a real service.',
        explanationBn: 'কোনো কাল্পনিক বা ছদ্ম ফলাফল গ্রহণ করা হয়নি। আসল সেবা সংযুক্ত নেই।',
      };
    }

    // 4. Check explicit success flags inside payload
    if (typeof rawResult.success === 'boolean' && !rawResult.success) {
      return {
        status: 'FAILED',
        verified: true,
        explanation: rawResult.error || 'Tool explicitly returned success: false',
        explanationBn: rawResult.error || 'টুল কার্যকরকরণে ব্যর্থতা পাওয়া গেছে।',
      };
    }

    // 5. Partial execution checking
    if (Array.isArray(rawResult.items) && rawResult.errors && rawResult.errors.length > 0) {
      return {
        status: 'PARTIAL',
        verified: true,
        explanation: 'Action executed with partial success and some errors.',
        explanationBn: 'অপারেশনটি আংশিকভাবে সম্পন্ন হয়েছে, কিছু ত্রুটি ঘটেছে।',
      };
    }

    // 6. Tool-specific state validation
    if (toolName === 'delete_user_memory') {
      if (rawResult.deleted === false || rawResult.success === false) {
        return {
          status: 'FAILED',
          verified: true,
          explanation: 'Memory key was not found to delete.',
          explanationBn: 'নির্দিষ্ট মেমোরি কি (Key) পাওয়া যায়নি।',
        };
      }
    }

    if (toolName === 'save_user_memory') {
      if (!rawResult.id && !rawResult.key) {
        return {
          status: 'UNKNOWN',
          verified: false,
          explanation: 'Memory save payload missing record identity.',
          explanationBn: 'মেমোরি সংরক্ষণের আইডি অনুপস্থিত।',
        };
      }
    }

    // Fully verified success
    return {
      status: 'SUCCESS',
      verified: true,
      explanation: 'Action verified and executed successfully by real system handler.',
      explanationBn: 'অ্যাকশনটি সফলভাবে কার্যকর ও বাস্তবায়িত হয়েছে।',
    };
  }
}
