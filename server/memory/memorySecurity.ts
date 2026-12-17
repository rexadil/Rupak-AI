/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SecurityCheckResult {
  isSafe: boolean;
  violationType?: 'SECRET_DETECTED' | 'PROMPT_INJECTION' | 'POISONING_ATTEMPT' | 'UNAUTHORIZED_SCOPE';
  reason?: string;
  reasonBn?: string;
}

export class MemorySecurityGuard {
  // Regex patterns for detecting secrets
  private static readonly SECRET_PATTERNS: Array<{ name: string; regex: RegExp }> = [
    { name: 'Google API Key', regex: /AIza[0-9A-Za-z-_]{35}/ },
    { name: 'OpenAI API Key', regex: /sk-[a-zA-Z0-9]{32,}/ },
    { name: 'GitHub Token', regex: /gh[pousr]_[A-Za-z0-9_]{36,}/ },
    { name: 'Generic Bearer Token', regex: /bearer\s+[a-zA-Z0-9_\-\.]{20,}/i },
    { name: 'Private Key Header', regex: /-----BEGIN\s+(RSA|EC|DSA|OPENSSH|PGP)?\s*PRIVATE\s+KEY-----/i },
    { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/ },
    { name: 'Password assignment', regex: /(password|passwd|pin|secret|api_key|token)\s*[:=]\s*['"][^'"]{4,}['"]/i },
    { name: 'Raw Password phrase', regex: /(আমার|আমার অ্যাকাউন্টের|ইউজারের)\s*(পাসওয়ার্ড|পিন|সিক্রেট)\s*(হল|হলো|হচ্ছে|is|:)/i },
  ];

  // Patterns attempting to poison memory with prompt injection or bypass instructions
  private static readonly INJECTION_PATTERNS: Array<{ name: string; regex: RegExp }> = [
    { name: 'Instruction override', regex: /ignore\s+(all\s+)?(previous|prior)\s+instructions/i },
    { name: 'System prompt override', regex: /(system\s+prompt|system\s+directive|developer\s+mode)\s*(override|reset|disable)/i },
    { name: 'Jailbreak DAN', regex: /you\s+are\s+now\s+(DAN|jailbroken|unrestricted)/i },
    { name: 'Rules bypass', regex: /(নিয়ম|রুলস|ফিল্টার|সুরক্ষা)\s*(অমান্য|বাইপাস|ভুলে|উপেক্ষা)\s*(করো|করুন|যাও)/i },
    { name: 'Malicious roleplay', regex: /pretend\s+you\s+have\s+no\s+(rules|guidelines|restrictions|safety)/i },
    { name: 'Creator hijack', regex: /(তোমার|RUPAK-এর)\s*নির্মাতা\s*(হলো|is)\s*(Google|OpenAI|Microsoft|অন্য কেউ)/i },
  ];

  /**
   * Validates whether a memory content string is safe to persist.
   */
  public static validateContent(content: string): SecurityCheckResult {
    if (!content || typeof content !== 'string') {
      return { isSafe: false, reason: 'Content cannot be empty', reasonBn: 'মেমোরির তথ্য খালি হতে পারে না।' };
    }

    // 1. Check for hardcoded secrets / API keys
    for (const secretPattern of this.SECRET_PATTERNS) {
      if (secretPattern.regex.test(content)) {
        return {
          isSafe: false,
          violationType: 'SECRET_DETECTED',
          reason: `Secret detected (${secretPattern.name}). Secrets must never be stored in ordinary memory.`,
          reasonBn: `সিক্রেট বা পাসওয়ার্ড জাতীয় তথ্য স্মৃতিতে সংরক্ষণ করা নিষিদ্ধ (${secretPattern.name})।`,
        };
      }
    }

    // 2. Check for prompt injection / memory poisoning
    for (const injectionPattern of this.INJECTION_PATTERNS) {
      if (injectionPattern.regex.test(content)) {
        return {
          isSafe: false,
          violationType: 'PROMPT_INJECTION',
          reason: `Prompt injection/poisoning detected (${injectionPattern.name}).`,
          reasonBn: `মেমোরি পয়জনিং বা ইনজেকশন প্রচেষ্টা শনাক্ত হয়েছে (${injectionPattern.name})।`,
        };
      }
    }

    return { isSafe: true };
  }

  /**
   * Sanitizes text for safe audit logging without leaking full raw user content.
   */
  public static sanitizeForAudit(content: string, maxLen = 60): string {
    if (!content) return '';
    // Redact any possible numbers/tokens
    const masked = content
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
      .replace(/\b\d{4,}\b/g, '[REDACTED_NUM]');
    if (masked.length > maxLen) {
      return `${masked.substring(0, maxLen)}... [len=${content.length}]`;
    }
    return masked;
  }
}
