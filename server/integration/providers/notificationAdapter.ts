/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntegrationAdapter } from './adapterInterface';
import {
  IntegrationCategory,
  IntegrationAuthMethod,
  IntegrationContext,
  IntegrationResult,
} from '../../../shared/types/integration';
import { ResultVerifier } from '../verification/resultVerifier';

export interface NotificationArgs {
  recipient: string;
  message: string;
  channel?: 'webhook' | 'telegram' | 'system';
  priority?: 'normal' | 'high';
}

export interface NotificationResult {
  recipient: string;
  messageId: string;
  deliveryStatus: 'DELIVERED' | 'QUEUED';
  channel: string;
  deliveredAt: number;
}

export class NotificationAdapter implements IntegrationAdapter<NotificationArgs, NotificationResult> {
  public readonly integrationId = 'integration:notifications';
  public readonly category: IntegrationCategory = 'NOTIFICATIONS';
  public readonly providerId = 'webhook_or_telegram';
  public readonly displayNameBn = 'নোটিফিকেশন ও অ্যালার্ট গেটওয়ে';
  public readonly displayNameEn = 'External Notifications & Webhooks';
  public readonly authMethod: IntegrationAuthMethod = 'API_KEY';
  public readonly defaultTimeoutMs = 6000;
  public readonly supportedOperations = ['send_notification', 'status'];
  public readonly requiredPermissions = ['APPROVAL_REQUIRED'];

  public isConfigured(): boolean {
    return Boolean(process.env.NOTIFICATION_WEBHOOK_URL || process.env.TELEGRAM_BOT_TOKEN);
  }

  public getMissingCredentials(): string[] {
    const missing: string[] = [];
    if (!process.env.NOTIFICATION_WEBHOOK_URL && !process.env.TELEGRAM_BOT_TOKEN) {
      missing.push('NOTIFICATION_WEBHOOK_URL or TELEGRAM_BOT_TOKEN');
    }
    return missing;
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
    if (!this.isConfigured()) {
      return { healthy: false, latencyMs: 0, error: 'No webhook or bot token configured' };
    }
    return { healthy: true, latencyMs: 1 };
  }

  public async execute(
    operation: string,
    args: NotificationArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<NotificationResult>> {
    const startTime = Date.now();

    // 1. Permission check
    if (!context.userConfirmed) {
      return {
        success: false,
        error: 'বাহ্যিক নোটিফিকেশন পাঠানোর জন্য ব্যবহারকারীর অনুমোদন আবশ্যক।',
        errorClass: 'PERMISSION_DENIED',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Notification Gateway', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    // 2. Real Integration Check (NO FAKE SUCCESS)
    const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL;
    const telegramToken = process.env.TELEGRAM_BOT_TOKEN;

    if (!webhookUrl && !telegramToken) {
      return {
        success: false,
        error: 'INTEGRATION_UNAVAILABLE: কোনো সক্রিয় বাহ্যিক মেসেজিং গেটওয়ে (Webhook/Telegram) কনফিগার করা নেই।',
        errorClass: 'INTEGRATION_UNAVAILABLE',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Notification Gateway', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    // 3. Real dispatch via webhook
    if (webhookUrl) {
      try {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipient: args.recipient,
            message: args.message,
            channel: args.channel || 'webhook',
            sender: 'RUPAK AI Engine',
            timestamp: Date.now(),
          }),
          signal: AbortSignal.timeout(this.defaultTimeoutMs),
        });

        if (!resp.ok) {
          throw new Error(`Webhook endpoint rejected dispatch with status ${resp.status}`);
        }

        return {
          success: true,
          data: {
            recipient: args.recipient,
            messageId: `msg_${Date.now()}`,
            deliveryStatus: 'DELIVERED',
            channel: 'webhook',
            deliveredAt: Date.now(),
          },
          provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'External Webhook Service', this.providerId, webhookUrl),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      } catch (err: any) {
        return {
          success: false,
          error: `নোটিফিকেশন প্রেরণ ব্যর্থ হয়েছে: ${err.message}`,
          errorClass: 'PROVIDER_ERROR',
          provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'Webhook Gateway', this.providerId, webhookUrl, { isVerified: false }),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }
    }

    return {
      success: false,
      error: 'INTEGRATION_UNAVAILABLE: নোটিফিকেশন কনফিগারেশন অসম্পূর্ণ।',
      errorClass: 'INTEGRATION_UNAVAILABLE',
      provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Notification Gateway', this.providerId, undefined, { isVerified: false }),
      latencyMs: Date.now() - startTime,
      retryCount: 0,
    };
  }
}
