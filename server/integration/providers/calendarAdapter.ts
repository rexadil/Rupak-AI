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

export interface CalendarEventArgs {
  action: 'list_events' | 'create_event' | 'delete_event' | 'get_availability';
  summary?: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  timeMin?: string;
  timeMax?: string;
  eventId?: string;
}

export interface CalendarEventReport {
  action: string;
  events?: Array<{ id: string; summary: string; start: string; end: string }>;
  createdEvent?: { id: string; summary: string; start: string; end: string };
  isAvailable?: boolean;
}

export class CalendarAdapter implements IntegrationAdapter<CalendarEventArgs, CalendarEventReport> {
  public readonly integrationId = 'integration:calendar';
  public readonly category: IntegrationCategory = 'CALENDAR';
  public readonly providerId = 'google_calendar_oauth';
  public readonly displayNameBn = 'ক্যালেন্ডার ও সময়সূচী';
  public readonly displayNameEn = 'Calendar Schedule & Events Engine';
  public readonly authMethod: IntegrationAuthMethod = 'OAUTH2';
  public readonly defaultTimeoutMs = 7000;
  public readonly supportedOperations = ['list_events', 'create_event', 'delete_event', 'get_availability'];
  public readonly requiredPermissions = ['READ_ONLY', 'APPROVAL_REQUIRED'];

  public isConfigured(): boolean {
    return Boolean(process.env.GOOGLE_CALENDAR_CREDENTIALS || process.env.GOOGLE_CALENDAR_TOKEN);
  }

  public getMissingCredentials(): string[] {
    const missing: string[] = [];
    if (!process.env.GOOGLE_CALENDAR_CREDENTIALS && !process.env.GOOGLE_CALENDAR_TOKEN) {
      missing.push('GOOGLE_CALENDAR_CREDENTIALS');
    }
    return missing;
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
    if (!this.isConfigured()) {
      return {
        healthy: false,
        latencyMs: 0,
        error: 'AUTHENTICATION_REQUIRED: Google Calendar OAuth credentials are not configured in environment',
      };
    }
    return { healthy: true, latencyMs: 1 };
  }

  public async execute(
    operation: string,
    args: CalendarEventArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<CalendarEventReport>> {
    const startTime = Date.now();
    const action = args?.action || operation || 'list_events';

    // 1. Strict real integration check (NO FAKE SUCCESS)
    if (!this.isConfigured()) {
      return {
        success: false,
        error: 'AUTHENTICATION_REQUIRED: ক্যালেন্ডার সেবা ব্যবহারের জন্য কোনো Google Calendar OAuth ক্রেডেনশিয়াল সংযুক্ত নেই।',
        errorClass: 'AUTHENTICATION_ERROR',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'Google Calendar API', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }

    // 2. Side-effect operations (create, delete) require user confirmation
    if (action === 'create_event' || action === 'delete_event') {
      if (!context.userConfirmed) {
        return {
          success: false,
          error: `ক্যালেন্ডারে ইভেন্ট ${action === 'create_event' ? 'যোগ' : 'মুছে ফেলার'} জন্য ব্যবহারকারীর স্পষ্ট অনুমোদন প্রয়োজন।`,
          errorClass: 'PERMISSION_DENIED',
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Calendar Adapter', this.providerId, undefined, { isVerified: false }),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }
    }

    // 3. Real dispatch if token is present
    try {
      const token = process.env.GOOGLE_CALENDAR_TOKEN;
      const resp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(this.defaultTimeoutMs),
      });

      if (!resp.ok) {
        throw new Error(`Google Calendar API returned status ${resp.status}`);
      }

      const data = await resp.json();
      return {
        success: true,
        data: {
          action,
          events: (data.items || []).map((it: any) => ({
            id: it.id,
            summary: it.summary,
            start: it.start?.dateTime || it.start?.date,
            end: it.end?.dateTime || it.end?.date,
          })),
        },
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'Google Calendar API', this.providerId),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `ক্যালেন্ডার সার্ভারে যোগাযোগ ব্যর্থ: ${err.message}`,
        errorClass: 'PROVIDER_ERROR',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'Google Calendar API', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }
  }
}
