/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ToolDefinition, ToolExecutionContext, ToolRiskLevel } from '../../shared/types/tools';
import { auditLogger } from '../logging/auditLogger';

export interface AuthorizationResult {
  allowed: boolean;
  requiresApproval: boolean;
  reason?: string;
  reasonBn?: string;
}

export class PermissionGuard {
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

  public static resolveEffectiveRiskLevel(
    tool: ToolDefinition,
    args?: Record<string, any>
  ): ToolRiskLevel {
    if (tool.riskLevel === 'RESTRICTED') {
      return 'RESTRICTED';
    }

    const serialized = JSON.stringify(args || {});
    for (const pattern of PermissionGuard.RESTRICTED_PATTERNS) {
      if (pattern.test(serialized)) {
        return 'RESTRICTED';
      }
    }

    if (tool.name === 'file_operations' && args?.action) {
      if (args.action === 'read' || args.action === 'list') {
        return 'READ_ONLY';
      }
      if (args.action === 'write' || args.action === 'delete') {
        return 'APPROVAL_REQUIRED';
      }
    } else if (tool.name === 'calendar_service' && args?.action) {
      if (args.action === 'list_events' || args.action === 'get_availability') {
        return 'READ_ONLY';
      }
      if (args.action === 'create_event' || args.action === 'delete_event') {
        return 'APPROVAL_REQUIRED';
      }
    } else if (tool.name === 'email_service' && args?.action) {
      if (args.action === 'read_inbox' || args.action === 'compose_draft') {
        return 'READ_ONLY';
      }
      if (args.action === 'send_email') {
        return 'APPROVAL_REQUIRED';
      }
    } else if (tool.name === 'device_setting' && args?.setting) {
      return PermissionGuard.SAFE_DEVICE_SETTINGS.has(String(args.setting))
        ? 'LOW_RISK_ACTION'
        : 'APPROVAL_REQUIRED';
    } else if (tool.name === 'run_pc_action' && args?.action) {
      return PermissionGuard.SAFE_PC_ACTIONS.has(String(args.action))
        ? 'LOW_RISK_ACTION'
        : 'APPROVAL_REQUIRED';
    } else if (tool.name === 'ui_automation' && args?.action) {
      return PermissionGuard.SAFE_UI_ACTIONS.has(String(args.action))
        ? 'LOW_RISK_ACTION'
        : 'APPROVAL_REQUIRED';
    }

    return tool.riskLevel;
  }

  public static evaluate(
    tool: ToolDefinition,
    context: ToolExecutionContext,
    args?: Record<string, any>
  ): AuthorizationResult {
    const effectiveRiskLevel = PermissionGuard.resolveEffectiveRiskLevel(tool, args);

    // 1. Check RESTRICTED tools & prohibited parameter payloads
    if (effectiveRiskLevel === 'RESTRICTED') {
      auditLogger.log(
        'SECURITY_VIOLATION',
        context.userId,
        `tool:${tool.name}`,
        'DENIED',
        {
          riskLevel: 'RESTRICTED',
          reason: 'Restricted tool or prohibited OS security/destructive pattern blocked by Smart Automation policy',
        },
        context.sessionId
      );

      return {
        allowed: false,
        requiresApproval: false,
        reason: `Action blocked by Smart Automation security policy (${tool.name}).`,
        reasonBn: `সিস্টেম নিরাপত্তা নীতি অনুযায়ী এই ঝুঁকিপূর্ণ কাজটি (${tool.name}) সম্পূর্ণরূপে নিষিদ্ধ।`,
      };
    }

    // 2. Check APPROVAL_REQUIRED tools (Smart Automation medium/high risk)
    const isDynamicLowOrRead =
      effectiveRiskLevel === 'READ_ONLY' || effectiveRiskLevel === 'LOW_RISK_ACTION';

    if (
      effectiveRiskLevel === 'APPROVAL_REQUIRED' ||
      (tool.permissionRequirement === 'USER_CONFIRMATION' && !isDynamicLowOrRead)
    ) {
      if (!context.userConfirmed) {
        return {
          allowed: false,
          requiresApproval: true,
          reason: `Tool '${tool.name}' requires explicit user confirmation before executing.`,
          reasonBn: `এই কাজটি (${tool.purposeBn || tool.name}) সম্পন্ন করার জন্য আপনার সরাসরি সম্মতি প্রয়োজন।`,
        };
      }
    }

    // 3. READ_ONLY and LOW_RISK_ACTION auto-execute with audit trail
    return {
      allowed: true,
      requiresApproval: false,
    };
  }
}
