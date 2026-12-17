/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ActionRiskLevel } from '../../shared/types/action';
import { ToolDefinition } from '../../shared/types/tools';

export class RiskClassifier {
  private static readonly RESTRICTED_PATTERNS = [
    /rm\s+-rf/i,
    /drop\s+table/i,
    /(format\s+[a-z]:|disk\s*format|format\s+(drive|volume|partition)|mkfs\b)/i,
    /diskpart/i,
    /bcdedit/i,
    /chmod\s+777/i,
    /eval\s*\(/i,
    /child_process/i,
    /\/etc\/(passwd|shadow)/i,
    /factory[\s_-]*reset/i,
    /wipe[\s_-]*data/i,
    /disable[\s_-]*(defender|antivirus|firewall|security)/i,
    /Stop-Service\s+WinDefend/i,
    /DisableRealtimeMonitoring/i,
    /netsh\s+advfirewall\s+set\s+allprofiles\s+state\s+off/i,
    /reg\s+delete/i,
    /mimikatz|lsass/i,
  ];

  private static readonly SAFE_DEVICE_SETTINGS = new Set([
    'wifi',
    'bluetooth',
    'brightness',
    'volume',
    'flashlight',
    'dnd',
    'dark_mode',
  ]);

  private static readonly SAFE_PC_ACTIONS = new Set([
    'open_url',
    'open_file',
    'clipboard_read',
    'clipboard_write',
    'clipboard_set',
    'window_list',
    'shell_allowlisted',
  ]);

  private static readonly SAFE_UI_ACTIONS = new Set([
    'scroll',
    'swipe',
    'back',
    'home',
    'recents',
  ]);

  /**
   * Classifies an action's risk level based on Smart Automation policy, tool definition, and parameters.
   */
  public static classify(tool: ToolDefinition, input: Record<string, any>): ActionRiskLevel {
    // 1. Check strict RESTRICTED rules
    if (tool.riskLevel === 'RESTRICTED') {
      return 'RESTRICTED';
    }

    // Inspect inputs for dangerous injection, factory reset, security disabling, or destructive shell patterns
    const serialized = JSON.stringify(input || {});
    for (const pattern of this.RESTRICTED_PATTERNS) {
      if (pattern.test(serialized)) {
        return 'RESTRICTED';
      }
    }

    // 2. Specific tool parameter inspection (Smart Automation dynamic tiers)
    if (tool.name === 'file_operations') {
      const action = input?.action;
      if (action === 'read' || action === 'list') {
        return 'READ_ONLY';
      }
      if (action === 'delete' || action === 'write') {
        return 'APPROVAL_REQUIRED';
      }
    }

    if (tool.name === 'calendar_service') {
      const action = input?.action;
      if (action === 'list_events' || action === 'get_availability') {
        return 'READ_ONLY';
      }
      if (action === 'create_event' || action === 'delete_event') {
        return 'APPROVAL_REQUIRED';
      }
    }

    if (tool.name === 'email_service') {
      const action = input?.action;
      if (action === 'read_inbox' || action === 'compose_draft') {
        return 'READ_ONLY';
      }
      if (action === 'send_email') {
        return 'APPROVAL_REQUIRED';
      }
    }

    if (tool.name === 'device_setting') {
      return this.SAFE_DEVICE_SETTINGS.has(String(input?.setting || ''))
        ? 'LOW_RISK_ACTION'
        : 'APPROVAL_REQUIRED';
    }

    if (tool.name === 'run_pc_action') {
      return this.SAFE_PC_ACTIONS.has(String(input?.action || ''))
        ? 'LOW_RISK_ACTION'
        : 'APPROVAL_REQUIRED';
    }

    if (tool.name === 'ui_automation') {
      return this.SAFE_UI_ACTIONS.has(String(input?.action || ''))
        ? 'LOW_RISK_ACTION'
        : 'APPROVAL_REQUIRED';
    }

    // Memory deletion, phone calls, and SMS always require confirmation
    if (
      tool.name === 'delete_user_memory' ||
      tool.name === 'phone_call' ||
      tool.name === 'send_sms_or_message'
    ) {
      return 'APPROVAL_REQUIRED';
    }

    // External communication, publishing, or destructive operations
    if (
      tool.name.includes('send_message') ||
      tool.name.includes('send_external_message') ||
      tool.name.includes('publish') ||
      tool.name.includes('delete') ||
      tool.name.includes('modify_settings') ||
      tool.permissionRequirement === 'USER_CONFIRMATION'
    ) {
      return 'APPROVAL_REQUIRED';
    }

    // Default to tool definition's declared risk level
    return tool.riskLevel || 'LOW_RISK_ACTION';
  }

  /**
   * Determines whether an action is safe to retry automatically upon transient failure.
   */
  public static isSafeToRetry(riskLevel: ActionRiskLevel, isIdempotent: boolean): boolean {
    if (riskLevel === 'RESTRICTED' || riskLevel === 'APPROVAL_REQUIRED') {
      return false;
    }
    if (riskLevel === 'READ_ONLY') {
      return true;
    }
    return isIdempotent;
  }
}
