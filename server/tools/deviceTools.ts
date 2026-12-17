/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ToolDefinition } from '../../shared/types/tools';
import {
  OpenAppSchema,
  DeviceSettingSchema,
  MediaControlSchema,
  ScreenCaptureAndAnalyzeSchema,
  SystemInfoSchema,
  PhoneCallSchema,
  SendSmsOrMessageSchema,
  RunPcActionSchema,
  UiAutomationSchema,
  DeviceCommandOutputSchema,
} from '../../shared/schemas/toolSchemas';
import { DeviceCommandName } from '../../shared/types/deviceBridge';
import { deviceBridgeManager } from '../bridge/deviceBridgeManager';
import { toolRegistry } from './toolRegistry';

async function dispatchBridgeTool(params: {
  command: DeviceCommandName;
  args: Record<string, any>;
  targetOs?: 'auto' | 'android' | 'windows';
  deviceId?: string;
  userId: string;
  riskLevel: 'READ_ONLY' | 'LOW_RISK_ACTION' | 'APPROVAL_REQUIRED';
  timeoutMs?: number;
}) {
  const result = await deviceBridgeManager.executeDeviceCommand({
    command: params.command,
    args: params.args,
    targetOs: params.targetOs || 'auto',
    deviceId: params.deviceId,
    requiredCapability: params.command,
    requestedByUserId: params.userId,
    riskLevel: params.riskLevel,
    timeoutMs: params.timeoutMs,
  });

  if (!result.success) {
    throw new Error(result.error || result.messageBn || 'DEVICE_OFFLINE: ডিভাইস কমান্ড সম্পন্ন করা যায়নি।');
  }

  return {
    success: true,
    deviceId: result.deviceId,
    os: result.os,
    command: params.command,
    messageBn: result.messageBn,
    data: result.data,
    latencyMs: result.latencyMs,
  };
}

export function registerDeviceTools(): void {
  // 1. open_app (AUTO-EXECUTE: LOW_RISK_ACTION)
  const openAppTool: ToolDefinition = {
    name: 'open_app',
    purpose: 'Launch an application or URL on the paired Android phone or Windows PC',
    purposeBn: 'সংযুক্ত Android বা Windows ডিভাইসে যেকোনো অ্যাপ বা লিংক খোলা',
    descriptionEn: 'Launch an application (YouTube, Chrome, Spotify, WhatsApp, Notepad, etc.) on the bridged Android or Windows device.',
    descriptionBn: 'সংযুক্ত Android বা Windows ডিভাইসে নির্ধারিত অ্যাপ খোলা (যেমন: YouTube, Chrome, Notepad)',
    parameters: {
      type: 'OBJECT',
      properties: {
        appName: { type: 'STRING', description: 'Application name, e.g., YouTube, Chrome, Spotify, Notepad' },
        targetOs: { type: 'STRING', enum: ['auto', 'android', 'windows'], description: 'Target OS preference' },
        deviceId: { type: 'STRING', description: 'Optional specific paired device ID' },
        arguments: { type: 'STRING', description: 'Optional URL or launch argument' },
      },
      required: ['appName'],
    },
    inputSchema: OpenAppSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'LOW_RISK_ACTION',
    permissionRequirement: 'NONE',
    timeoutMs: 10000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = OpenAppSchema.parse(args);
      return dispatchBridgeTool({
        command: 'open_app',
        args: { appName: parsed.appName, arguments: parsed.arguments },
        targetOs: parsed.targetOs,
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: 'LOW_RISK_ACTION',
      });
    },
  };

  // 2. device_setting (SMART AUTOMATION: safe toggles auto-execute, sensitive settings require confirmation)
  const deviceSettingTool: ToolDefinition = {
    name: 'device_setting',
    purpose: 'Toggle or adjust OS device settings (Wi-Fi, Bluetooth, brightness, volume, DND, flashlight)',
    purposeBn: 'ডিভাইসের সেটিংস (Wi-Fi, Bluetooth, ভলিউম, ব্রাইটনেস, ফ্ল্যাশলাইট, DND) নিয়ন্ত্রণ করা',
    descriptionEn: 'Adjust Android/Windows system settings. Safe toggles auto-execute; sensitive toggles (hotspot, airplane mode, lock) require confirmation.',
    descriptionBn: 'Wi-Fi, Bluetooth, ভলিউম, ব্রাইটনেস, ফ্ল্যাশলাইট বা সিস্টেম সেটিংস পরিবর্তন করা',
    parameters: {
      type: 'OBJECT',
      properties: {
        setting: {
          type: 'STRING',
          enum: ['wifi', 'bluetooth', 'brightness', 'volume', 'flashlight', 'dnd', 'dark_mode', 'hotspot', 'airplane_mode', 'location', 'lock_screen'],
          description: 'Setting name',
        },
        state: { type: 'STRING', enum: ['on', 'off', 'toggle', 'up', 'down', 'set'], description: 'Desired setting action' },
        value: { type: 'INTEGER', description: 'Percentage 0-100 when setting volume/brightness' },
        targetOs: { type: 'STRING', enum: ['auto', 'android', 'windows'], description: 'Target device OS preference' },
        deviceId: { type: 'STRING', description: 'Optional specific paired device ID' },
      },
      required: ['setting'],
    },
    inputSchema: DeviceSettingSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'LOW_RISK_ACTION',
    permissionRequirement: 'NONE',
    timeoutMs: 10000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = DeviceSettingSchema.parse(args);
      const sensitive = ['hotspot', 'airplane_mode', 'location', 'lock_screen'].includes(parsed.setting);
      return dispatchBridgeTool({
        command: 'device_setting',
        args: { setting: parsed.setting, state: parsed.state, value: parsed.value },
        targetOs: parsed.targetOs,
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: sensitive ? 'APPROVAL_REQUIRED' : 'LOW_RISK_ACTION',
      });
    },
  };

  // 3. media_control (AUTO-EXECUTE: LOW_RISK_ACTION)
  const mediaControlTool: ToolDefinition = {
    name: 'media_control',
    purpose: 'Control media playback and system volume (play, pause, next, previous, mute, volume up/down)',
    purposeBn: 'মিডিয়া প্লেব্যাক ও সাউন্ড (প্লে, পজ, নেক্সট, মিউট, ভলিউম) নিয়ন্ত্রণ করা',
    descriptionEn: 'Control audio/video playback and volume on connected Android or Windows device.',
    descriptionBn: 'সংযুক্ত ডিভাইসে মিউজিক/ভিডিও প্লে, পজ, নেক্সট বা ভলিউম নিয়ন্ত্রণ করা',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          enum: ['play', 'pause', 'play_pause', 'next', 'previous', 'seek', 'stop', 'mute', 'unmute', 'volume_up', 'volume_down'],
          description: 'Media playback or volume action',
        },
        seekSeconds: { type: 'INTEGER', description: 'Optional relative seek offset in seconds' },
        targetOs: { type: 'STRING', enum: ['auto', 'android', 'windows'], description: 'Target device OS preference' },
        deviceId: { type: 'STRING', description: 'Optional specific paired device ID' },
      },
      required: ['action'],
    },
    inputSchema: MediaControlSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'LOW_RISK_ACTION',
    permissionRequirement: 'NONE',
    timeoutMs: 8000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = MediaControlSchema.parse(args);
      return dispatchBridgeTool({
        command: 'media_control',
        args: { action: parsed.action, seekSeconds: parsed.seekSeconds },
        targetOs: parsed.targetOs,
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: 'LOW_RISK_ACTION',
      });
    },
  };

  // 4. screen_capture_and_analyze (AUTO-EXECUTE: READ_ONLY)
  const screenCaptureTool: ToolDefinition = {
    name: 'screen_capture_and_analyze',
    purpose: 'Inspect active screen context or capture screen summary from the connected device',
    purposeBn: 'সংযুক্ত ডিভাইসের বর্তমান স্ক্রিন ক্যাপচার ও বিশ্লেষণ করা',
    descriptionEn: 'Read active screen summary/snapshot from the bridged device to answer user questions about what is on screen.',
    descriptionBn: 'ডিভাইসের বর্তমান স্ক্রিনে কী আছে তা দেখা ও বিশ্লেষণ করা',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: { type: 'STRING', description: 'Optional question about screen content' },
        targetOs: { type: 'STRING', enum: ['auto', 'android', 'windows'], description: 'Target device OS preference' },
        deviceId: { type: 'STRING', description: 'Optional specific paired device ID' },
      },
      required: [],
    },
    inputSchema: ScreenCaptureAndAnalyzeSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'READ_ONLY',
    permissionRequirement: 'NONE',
    timeoutMs: 12000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = ScreenCaptureAndAnalyzeSchema.parse(args);
      return dispatchBridgeTool({
        command: 'screen_capture',
        args: { prompt: parsed.prompt },
        targetOs: parsed.targetOs,
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: 'READ_ONLY',
      });
    },
  };

  // 5. system_info (AUTO-EXECUTE: READ_ONLY)
  const systemInfoTool: ToolDefinition = {
    name: 'system_info',
    purpose: 'Read battery, CPU, RAM, storage, network, and active app telemetry from paired device',
    purposeBn: 'সংযুক্ত ডিভাইসের ব্যাটারি, CPU, RAM, স্টোরেজ ও নেটওয়ার্ক অবস্থা দেখা',
    descriptionEn: 'Retrieve real-time battery, CPU, RAM, disk, and network status from the bridged Android or Windows device.',
    descriptionBn: 'সংযুক্ত ফোন বা পিসির ব্যাটারি, মেমোরি, প্রসেসর ও নেটওয়ার্ক তথ্য পড়া',
    parameters: {
      type: 'OBJECT',
      properties: {
        metrics: {
          type: 'ARRAY',
          items: { type: 'STRING', description: 'Metric identifier' },
          description: 'Metrics to fetch: battery, cpu, ram, storage, network, active_app, all',
        },
        targetOs: { type: 'STRING', enum: ['auto', 'android', 'windows'], description: 'Target device OS preference' },
        deviceId: { type: 'STRING', description: 'Optional specific paired device ID' },
      },
      required: [],
    },
    inputSchema: SystemInfoSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'READ_ONLY',
    permissionRequirement: 'NONE',
    timeoutMs: 8000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = SystemInfoSchema.parse(args);
      return dispatchBridgeTool({
        command: 'system_info',
        args: { metrics: parsed.metrics || ['all'] },
        targetOs: parsed.targetOs,
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: 'READ_ONLY',
      });
    },
  };

  // 6. phone_call (APPROVAL_REQUIRED)
  const phoneCallTool: ToolDefinition = {
    name: 'phone_call',
    purpose: 'Initiate a voice phone call via the connected Android device (requires confirmation)',
    purposeBn: 'অনুমতি সাপেক্ষে সংযুক্ত Android ফোন থেকে কল করা',
    descriptionEn: 'Place a phone call to a contact or phone number via the paired Android phone. Always requires user confirmation.',
    descriptionBn: 'ব্যবহারকারীর সম্মতি নিয়ে নির্দিষ্ট নম্বর বা কন্টাক্টে ফোন কল করা',
    parameters: {
      type: 'OBJECT',
      properties: {
        recipient: { type: 'STRING', description: 'Contact name or phone number' },
        deviceId: { type: 'STRING', description: 'Optional specific paired Android device ID' },
        speakerphone: { type: 'BOOLEAN', description: 'Enable speakerphone for the call' },
      },
      required: ['recipient'],
    },
    inputSchema: PhoneCallSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'APPROVAL_REQUIRED',
    permissionRequirement: 'USER_CONFIRMATION',
    timeoutMs: 12000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = PhoneCallSchema.parse(args);
      return dispatchBridgeTool({
        command: 'phone_call',
        args: { recipient: parsed.recipient, speakerphone: Boolean(parsed.speakerphone) },
        targetOs: 'android',
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: 'APPROVAL_REQUIRED',
      });
    },
  };

  // 7. send_sms_or_message (APPROVAL_REQUIRED)
  const sendSmsTool: ToolDefinition = {
    name: 'send_sms_or_message',
    purpose: 'Send SMS or mobile messenger dispatch via paired device (requires confirmation)',
    purposeBn: 'অনুমতি সাপেক্ষে সংযুক্ত ফোনের মাধ্যমে SMS বা মেসেজ পাঠানো',
    descriptionEn: 'Send an SMS, WhatsApp, or Telegram message through the paired device. Always requires user confirmation.',
    descriptionBn: 'ব্যবহারকারীর সম্মতি নিয়ে ফোনের মাধ্যমে SMS বা মেসেজ পাঠানো',
    parameters: {
      type: 'OBJECT',
      properties: {
        recipient: { type: 'STRING', description: 'Recipient phone number or contact name' },
        message: { type: 'STRING', description: 'Message content' },
        platform: { type: 'STRING', enum: ['sms', 'whatsapp', 'telegram'], description: 'Messaging channel' },
        deviceId: { type: 'STRING', description: 'Optional specific paired Android device ID' },
      },
      required: ['recipient', 'message'],
    },
    inputSchema: SendSmsOrMessageSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'APPROVAL_REQUIRED',
    permissionRequirement: 'USER_CONFIRMATION',
    timeoutMs: 12000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = SendSmsOrMessageSchema.parse(args);
      return dispatchBridgeTool({
        command: 'send_sms_or_message',
        args: {
          recipient: parsed.recipient,
          message: parsed.message,
          platform: parsed.platform,
        },
        targetOs: 'android',
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: 'APPROVAL_REQUIRED',
      });
    },
  };

  // 8. run_pc_action (SMART AUTOMATION: open_url/open_file/clipboard/window_list/shell_allowlisted auto-execute; shell_custom/kill/power require confirmation)
  const runPcActionTool: ToolDefinition = {
    name: 'run_pc_action',
    purpose: 'Execute allowlisted Windows PC actions such as opening URLs, files, clipboard, managing windows, or running approved tasks',
    purposeBn: 'সংযুক্ত Windows পিসিতে URL/ফাইল খোলা, ক্লিপবোর্ড দেখা, উইন্ডো ও প্রসেস পরিচালনা করা',
    descriptionEn: 'Run a Windows PC action. Safe actions (open_url, open_file, clipboard_read, clipboard_set, window_list, shell_allowlisted) auto-execute; custom commands, process kill, and power options require approval.',
    descriptionBn: 'Windows পিসিতে নির্ধারিত কাজ সম্পাদন করা (যেমন ব্রাউজারে লিংক/ফাইল খোলা, ক্লিপবোর্ড বা উইন্ডো তালিকা দেখা)',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          enum: [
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
          ],
          description: 'Windows PC action to run',
        },
        target: { type: 'STRING', description: 'URL, file path, window title, process name, or command' },
        deviceId: { type: 'STRING', description: 'Optional specific paired Windows device ID' },
      },
      required: ['action'],
    },
    inputSchema: RunPcActionSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'APPROVAL_REQUIRED', // Evaluated dynamically in PermissionGuard & RiskClassifier
    permissionRequirement: 'USER_CONFIRMATION',
    timeoutMs: 12000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = RunPcActionSchema.parse(args);
      const isSafeAction =
        parsed.action === 'open_url' ||
        parsed.action === 'open_file' ||
        parsed.action === 'clipboard_read' ||
        parsed.action === 'clipboard_set' ||
        parsed.action === 'clipboard_write' ||
        parsed.action === 'window_list' ||
        parsed.action === 'shell_allowlisted';
      return dispatchBridgeTool({
        command: 'run_pc_action',
        args: { action: parsed.action, target: parsed.target },
        targetOs: 'windows',
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: isSafeAction ? 'LOW_RISK_ACTION' : 'APPROVAL_REQUIRED',
      });
    },
  };

  // 9. ui_automation (SMART AUTOMATION: scroll/swipe/back/home/recents auto-execute; tap/type/type_text require confirmation)
  const uiAutomationTool: ToolDefinition = {
    name: 'ui_automation',
    purpose: 'Perform Android Accessibility UI gestures (scroll, swipe, back, home auto-execute; tap and type require confirmation)',
    purposeBn: 'সংযুক্ত Android স্ক্রিনে স্ক্রল/সোয়াইপ/ব্যাক/হোম (স্বয়ংক্রিয়) এবং ট্যাপ/টাইপ (অনুমতি সাপেক্ষে) করা',
    descriptionEn: 'Execute Android Accessibility UI interactions. Non-destructive navigation (scroll, swipe, back, home, recents) auto-executes; tap and text entry require confirmation.',
    descriptionBn: 'Android অ্যাক্সেসিবিলিটি ব্যবহার করে স্ক্রিনে স্ক্রল, নেভিগেশন বা ট্যাপ/টাইপ করা',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', enum: ['tap', 'type', 'type_text', 'scroll', 'swipe', 'back', 'home', 'recents'], description: 'Android accessibility UI gesture' },
        targetText: { type: 'STRING', description: 'Visible label or button text to tap' },
        inputText: { type: 'STRING', description: 'Text to type' },
        direction: { type: 'STRING', enum: ['up', 'down', 'left', 'right'], description: 'Swipe or scroll direction' },
        deviceId: { type: 'STRING', description: 'Optional specific paired Android device ID' },
      },
      required: ['action'],
    },
    inputSchema: UiAutomationSchema,
    outputSchema: DeviceCommandOutputSchema,
    riskLevel: 'APPROVAL_REQUIRED',
    permissionRequirement: 'USER_CONFIRMATION',
    timeoutMs: 10000,
    failureBehavior: 'ABORT',
    auditRequirement: 'ALWAYS',
    execute: async (args, context) => {
      const parsed = UiAutomationSchema.parse(args);
      const isNonDestructive =
        parsed.action === 'scroll' ||
        parsed.action === 'swipe' ||
        parsed.action === 'back' ||
        parsed.action === 'home' ||
        parsed.action === 'recents';
      return dispatchBridgeTool({
        command: 'ui_automation',
        args: {
          action: parsed.action,
          targetText: parsed.targetText,
          inputText: parsed.inputText,
          direction: parsed.direction,
        },
        targetOs: 'android',
        deviceId: parsed.deviceId,
        userId: context.userId,
        riskLevel: isNonDestructive ? 'LOW_RISK_ACTION' : 'APPROVAL_REQUIRED',
      });
    },
  };

  toolRegistry.registerTool(openAppTool);
  toolRegistry.registerTool(deviceSettingTool);
  toolRegistry.registerTool(mediaControlTool);
  toolRegistry.registerTool(screenCaptureTool);
  toolRegistry.registerTool(systemInfoTool);
  toolRegistry.registerTool(phoneCallTool);
  toolRegistry.registerTool(sendSmsTool);
  toolRegistry.registerTool(runPcActionTool);
  toolRegistry.registerTool(uiAutomationTool);
}
