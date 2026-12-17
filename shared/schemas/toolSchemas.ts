/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

// 1. Time
export const GetCurrentTimeSchema = z.object({
  timezone: z.string().default('Asia/Dhaka').describe('Timezone identifier e.g. Asia/Dhaka'),
});

export const GetCurrentTimeOutputSchema = z.object({
  timezone: z.string(),
  timeBangla: z.string(),
  timeEnglish: z.string(),
  isoString: z.string(),
  epochMs: z.number(),
});

// 2. Calculator
export const CalculatorSchema = z.object({
  expression: z.string().min(1).max(500).describe('Mathematical expression to calculate, e.g., "15 * (4 + 8) / 2" or "sqrt(144) + 12"'),
});

export const CalculatorOutputSchema = z.object({
  expression: z.string(),
  result: z.number(),
  resultFormatted: z.string(),
  resultBangla: z.string(),
});

// 3. Weather
export const WeatherLookupSchema = z.object({
  location: z.string().min(1).default('Dhaka').describe('City or area name in Bangladesh or global (e.g., Dhaka, Chittagong, Sylhet)'),
});

export const WeatherLookupOutputSchema = z.object({
  location: z.string(),
  temperatureC: z.number(),
  humidityPercent: z.number(),
  windSpeedKmh: z.number(),
  condition: z.string(),
  conditionBn: z.string(),
  source: z.string(),
});

// 4. Web Search
export const WebSearchSchema = z.object({
  query: z.string().min(1).max(300).describe('Search query string'),
  numResults: z.number().int().min(1).max(10).default(5).describe('Number of results to retrieve'),
});

export const WebSearchOutputSchema = z.object({
  query: z.string(),
  totalResults: z.number(),
  results: z.array(
    z.object({
      title: z.string(),
      snippet: z.string(),
      url: z.string(),
    })
  ),
  source: z.string(),
});

// 5. URL Retrieval
export const UrlRetrievalSchema = z.object({
  url: z.string().url().describe('Full HTTP/HTTPS URL of the webpage or document to read'),
});

export const UrlRetrievalOutputSchema = z.object({
  url: z.string(),
  title: z.string().optional(),
  contentLength: z.number(),
  extractedText: z.string(),
  contentType: z.string(),
});

// 6. File Operations (Sandboxed)
export const FileOperationSchema = z.object({
  action: z.enum(['read', 'write', 'delete', 'list']).describe('File action: read, write, delete, or list'),
  filename: z.string().max(100).optional().describe('Relative filename within the safe user workspace (e.g., notes.txt)'),
  content: z.string().max(50000).optional().describe('Content to write when action is "write"'),
});

export const FileOperationOutputSchema = z.object({
  action: z.enum(['read', 'write', 'delete', 'list']),
  filename: z.string().optional(),
  success: z.boolean(),
  messageBn: z.string(),
  content: z.string().optional(),
  files: z.array(z.string()).optional(),
});

// 7. Memory Operations
export const SaveMemorySchema = z.object({
  key: z.string().min(1).max(100).describe('Short mnemonic key for the memory (e.g., user_preferred_editor)'),
  category: z.enum(['working', 'session', 'user', 'project', 'preference', 'personal_fact', 'rule']).describe('Category or boundary of memory'),
  content: z.string().min(1).max(1000).describe('Memory content in clear detail (Bengali or English)'),
  importance: z.number().int().min(1).max(5).default(3).describe('Importance rating from 1 to 5'),
  reason: z.string().max(200).optional().describe('Reason or rationale for storing this memory'),
});

export const SaveMemoryOutputSchema = z.object({
  success: z.boolean(),
  messageBn: z.string(),
  memoryId: z.string(),
});

export const QueryMemorySchema = z.object({
  query: z.string().min(1).describe('Search term or topic to recall from memory'),
  category: z.enum(['working', 'session', 'user', 'project', 'preference', 'personal_fact', 'rule', 'all']).default('all'),
});

export const QueryMemoryOutputSchema = z.object({
  query: z.string(),
  count: z.number(),
  memories: z.array(
    z.object({
      key: z.string(),
      category: z.string(),
      content: z.string(),
      importance: z.number(),
    })
  ),
});

export const DeleteMemorySchema = z.object({
  key: z.string().min(1).describe('Key of the memory item to delete'),
});

export const DeleteMemoryOutputSchema = z.object({
  success: z.boolean(),
  key: z.string(),
  messageBn: z.string(),
});

// 8. System Diagnostics
export const SystemDiagnosticSchema = z.object({
  scope: z.enum(['health', 'voice_pipeline', 'memory_status', 'all']).default('all'),
});

export const SystemDiagnosticOutputSchema = z.object({
  scope: z.string(),
  status: z.string(),
  timestamp: z.number(),
  memoryCount: z.number(),
  systemVersion: z.string(),
  audioPipeline: z.object({
    inputRate: z.number(),
    outputRate: z.number(),
    encoding: z.string(),
  }),
});

// 9. External Messaging / Notification Tool (APPROVAL_REQUIRED, requires live integration)
export const SendMessageSchema = z.object({
  recipient: z.string().min(1).describe('Target channel, webhook URL, phone or user handle'),
  message: z.string().min(1).max(2000).describe('Message content to be delivered'),
  channel: z.enum(['webhook', 'telegram', 'email', 'whatsapp']).default('webhook'),
});

export const SendMessageOutputSchema = z.object({
  success: z.boolean(),
  recipient: z.string(),
  messageId: z.string(),
  deliveryStatus: z.string(),
  deliveredAt: z.number(),
  source: z.string(),
});

// 10. Calendar Tool (READ_ONLY for list, APPROVAL_REQUIRED for create/delete)
export const CalendarOperationSchema = z.object({
  action: z.enum(['list_events', 'create_event', 'delete_event', 'get_availability']).default('list_events'),
  summary: z.string().optional().describe('Event title or summary'),
  description: z.string().optional().describe('Event description details'),
  startTime: z.string().optional().describe('Start timestamp (ISO or date string)'),
  endTime: z.string().optional().describe('End timestamp (ISO or date string)'),
  eventId: z.string().optional().describe('Event ID to delete'),
});

export const CalendarOperationOutputSchema = z.object({
  action: z.string(),
  events: z.array(z.object({
    id: z.string(),
    summary: z.string(),
    start: z.string(),
    end: z.string(),
  })).optional(),
  createdEvent: z.object({
    id: z.string(),
    summary: z.string(),
    start: z.string(),
    end: z.string(),
  }).optional(),
  isAvailable: z.boolean().optional(),
  messageBn: z.string().optional(),
});

// 11. Email Tool (APPROVAL_REQUIRED for send)
export const EmailOperationSchema = z.object({
  action: z.enum(['read_inbox', 'compose_draft', 'send_email']).default('read_inbox'),
  to: z.string().optional().describe('Recipient email address'),
  subject: z.string().optional().describe('Email subject line'),
  body: z.string().optional().describe('Email body text'),
  draftId: z.string().optional().describe('Draft identifier'),
});

export const EmailOperationOutputSchema = z.object({
  action: z.string(),
  success: z.boolean(),
  messageId: z.string().optional(),
  draftId: z.string().optional(),
  emails: z.array(z.object({
    id: z.string(),
    from: z.string(),
    subject: z.string(),
    date: z.string(),
  })).optional(),
  statusMessageBn: z.string().optional(),
});

// 12. Integration Status & Discovery Tool
export const IntegrationStatusSchema = z.object({
  integrationId: z.string().optional().describe('Optional specific integration ID to inspect'),
});

export const IntegrationStatusOutputSchema = z.object({
  overallState: z.string(),
  activeCount: z.number(),
  totalCount: z.number(),
  integrations: z.array(z.object({
    integrationId: z.string(),
    category: z.string(),
    provider: z.string(),
    displayNameBn: z.string(),
    displayNameEn: z.string(),
    healthState: z.string(),
    isConfigured: z.boolean(),
    missingCredentials: z.array(z.string()).optional(),
  })),
});

// ============================================================================
// 13-21. Unified OS Device Control Tools (Android + Windows Bridge)
// ============================================================================

export const DeviceTargetOsSchema = z.enum(['auto', 'android', 'windows']).default('auto');

export const OpenAppSchema = z.object({
  appName: z.string().min(1).max(120).describe('Application name or package/executable identifier (e.g., YouTube, Chrome, Spotify, Notepad, WhatsApp)'),
  targetOs: DeviceTargetOsSchema.optional(),
  deviceId: z.string().max(120).optional(),
  arguments: z.string().max(300).optional().describe('Optional URL or deep-link/document argument'),
});

export const DeviceSettingSchema = z.object({
  setting: z
    .enum([
      'wifi',
      'bluetooth',
      'brightness',
      'volume',
      'flashlight',
      'dnd',
      'dark_mode',
      'hotspot',
      'airplane_mode',
      'location',
      'lock_screen',
    ])
    .describe('Target device setting to toggle or adjust'),
  state: z.enum(['on', 'off', 'toggle', 'up', 'down', 'set']).default('toggle'),
  value: z.number().min(0).max(100).optional().describe('Numeric percentage (0-100) for brightness or volume'),
  targetOs: DeviceTargetOsSchema.optional(),
  deviceId: z.string().max(120).optional(),
});

export const MediaControlSchema = z.object({
  action: z
    .enum([
      'play',
      'pause',
      'play_pause',
      'next',
      'previous',
      'seek',
      'stop',
      'mute',
      'unmute',
      'volume_up',
      'volume_down',
    ])
    .describe('Media playback or audio control action'),
  seekSeconds: z.number().min(-3600).max(3600).optional().describe('Relative seek offset in seconds when action is seek'),
  targetOs: DeviceTargetOsSchema.optional(),
  deviceId: z.string().max(120).optional(),
});

export const ScreenCaptureAndAnalyzeSchema = z.object({
  prompt: z.string().max(500).optional().describe('Optional question or instruction about what to check on screen'),
  targetOs: DeviceTargetOsSchema.optional(),
  deviceId: z.string().max(120).optional(),
});

export const SystemInfoSchema = z.object({
  metrics: z
    .array(z.enum(['battery', 'cpu', 'ram', 'storage', 'network', 'active_app', 'all']))
    .default(['all'])
    .optional(),
  targetOs: DeviceTargetOsSchema.optional(),
  deviceId: z.string().max(120).optional(),
});

export const PhoneCallSchema = z.object({
  recipient: z.string().min(1).max(120).describe('Contact name or phone number to call'),
  deviceId: z.string().max(120).optional(),
  speakerphone: z.boolean().optional(),
});

export const SendSmsOrMessageSchema = z.object({
  recipient: z.string().min(1).max(120).describe('Contact name, phone number, or handle'),
  message: z.string().min(1).max(2000).describe('Message text body'),
  platform: z.enum(['sms', 'whatsapp', 'telegram']).default('sms'),
  deviceId: z.string().max(120).optional(),
});

export const RunPcActionSchema = z.object({
  action: z
    .enum([
      'open_url',
      'open_file',
      'clipboard_read',
      'clipboard_write',
      'clipboard_set',
      'window_list',
      'window_focus',
      'kill_process',
      'shell_allowlisted',
      'shell_custom',
      'run_command',
      'power_sleep',
      'power_restart',
      'power_shutdown',
    ])
    .describe('Windows/PC operation type'),
  target: z.string().max(500).optional().describe('URL, file path, app window title, process name, or command string'),
  deviceId: z.string().max(120).optional(),
});

export const UiAutomationSchema = z.object({
  action: z
    .enum(['tap', 'type', 'type_text', 'scroll', 'swipe', 'back', 'home', 'recents'])
    .describe('Android Accessibility UI gesture/action'),
  targetText: z.string().max(200).optional().describe('Visible button/label text on screen to tap or scroll toward'),
  inputText: z.string().max(1000).optional().describe('Text to type into focused input field'),
  direction: z.enum(['up', 'down', 'left', 'right']).optional(),
  deviceId: z.string().max(120).optional(),
});

export const DeviceCommandOutputSchema = z.object({
  success: z.boolean(),
  deviceId: z.string(),
  os: z.string(),
  command: z.string(),
  messageBn: z.string(),
  data: z.record(z.string(), z.any()).optional(),
  errorCode: z.string().optional(),
  error: z.string().optional(),
  latencyMs: z.number().optional(),
});


