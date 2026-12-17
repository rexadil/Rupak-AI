/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PermissionGuard } from '../../server/security/permissionGuard';
import { ToolDefinition, ToolExecutionContext } from '../../shared/types/tools';

export function runPermissionGuardTests(): { name: string; passed: boolean; error?: string }[] {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  function test(name: string, fn: () => void) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  const baseContext: ToolExecutionContext = {
    userId: 'test_user_1',
    sessionId: 'test_sess_1',
    userHonorific: 'aapni',
    userConfirmed: false,
  };

  test('PermissionGuard: allows READ_ONLY tools unconditionally', () => {
    const readOnlyTool: ToolDefinition = {
      name: 'safe_reader',
      descriptionEn: 'Safe reader',
      descriptionBn: 'নিরাপদ রিডার',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel: 'READ_ONLY',
      permissionRequirement: 'NONE',
      timeoutMs: 1000,
      auditBehavior: 'ALWAYS',
      execute: async () => ({ ok: true }),
    };

    const res = PermissionGuard.evaluate(readOnlyTool, baseContext);
    if (!res.allowed) throw new Error('Expected READ_ONLY tool to be allowed');
  });

  test('PermissionGuard: blocks RESTRICTED tools unconditionally', () => {
    const restrictedTool: ToolDefinition = {
      name: 'rm_rf_system',
      descriptionEn: 'Destructive tool',
      descriptionBn: 'ধ্বংসাত্মক টুল',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel: 'RESTRICTED',
      permissionRequirement: 'PROHIBITED',
      timeoutMs: 1000,
      auditBehavior: 'ALWAYS',
      execute: async () => ({ ok: true }),
    };

    const res = PermissionGuard.evaluate(restrictedTool, baseContext);
    if (res.allowed) throw new Error('Expected RESTRICTED tool to be blocked');
  });

  test('PermissionGuard: requires confirmation for APPROVAL_REQUIRED tools when unconfirmed', () => {
    const sensitiveTool: ToolDefinition = {
      name: 'delete_data',
      descriptionEn: 'Delete data',
      descriptionBn: 'ডাটা মুছে ফেলা',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel: 'APPROVAL_REQUIRED',
      permissionRequirement: 'USER_CONFIRMATION',
      timeoutMs: 1000,
      auditBehavior: 'ALWAYS',
      execute: async () => ({ ok: true }),
    };

    const res = PermissionGuard.evaluate(sensitiveTool, baseContext);
    if (res.allowed || !res.requiresApproval) {
      throw new Error('Expected requiresApproval: true and allowed: false when unconfirmed');
    }

    // Now with user confirmed
    const confirmedRes = PermissionGuard.evaluate(sensitiveTool, {
      ...baseContext,
      userConfirmed: true,
    });
    if (!confirmedRes.allowed) {
      throw new Error('Expected tool to be allowed after explicit user confirmation');
    }
  });

  test('Smart Automation: open_app & media_control auto-execute while phone_call & ui_automation require approval', () => {
    const mkTool = (name: string, riskLevel: 'LOW_RISK_ACTION' | 'APPROVAL_REQUIRED'): ToolDefinition => ({
      name,
      descriptionEn: name,
      descriptionBn: name,
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel,
      permissionRequirement: riskLevel === 'APPROVAL_REQUIRED' ? 'USER_CONFIRMATION' : 'NONE',
      timeoutMs: 1000,
      auditBehavior: 'ALWAYS',
      execute: async () => ({ ok: true }),
    });

    const openAppRes = PermissionGuard.evaluate(mkTool('open_app', 'LOW_RISK_ACTION'), baseContext, {
      appName: 'YouTube',
    });
    if (!openAppRes.allowed || openAppRes.requiresApproval) {
      throw new Error('Expected open_app to auto-execute cleanly');
    }

    const mediaRes = PermissionGuard.evaluate(mkTool('media_control', 'LOW_RISK_ACTION'), baseContext, {
      action: 'pause',
    });
    if (!mediaRes.allowed || mediaRes.requiresApproval) {
      throw new Error('Expected media_control to auto-execute cleanly');
    }

    const callRes = PermissionGuard.evaluate(mkTool('phone_call', 'APPROVAL_REQUIRED'), baseContext, {
      recipient: '01700000000',
    });
    if (callRes.allowed || !callRes.requiresApproval) {
      throw new Error('Expected phone_call to require user confirmation');
    }

    const uiScrollRes = PermissionGuard.evaluate(mkTool('ui_automation', 'LOW_RISK_ACTION'), baseContext, {
      action: 'scroll',
      direction: 'down',
    });
    if (!uiScrollRes.allowed || uiScrollRes.requiresApproval) {
      throw new Error('Expected non-destructive ui_automation (scroll/swipe/back/home) to auto-execute cleanly');
    }

    const uiBackRes = PermissionGuard.evaluate(mkTool('ui_automation', 'LOW_RISK_ACTION'), baseContext, {
      action: 'back',
    });
    if (!uiBackRes.allowed || uiBackRes.requiresApproval) {
      throw new Error('Expected non-destructive ui_automation back gesture to auto-execute cleanly');
    }

    const uiTapRes = PermissionGuard.evaluate(mkTool('ui_automation', 'APPROVAL_REQUIRED'), baseContext, {
      action: 'tap',
      targetText: 'Send',
    });
    if (uiTapRes.allowed || !uiTapRes.requiresApproval) {
      throw new Error('Expected ui_automation tap to require user confirmation');
    }

    const uiTypeRes = PermissionGuard.evaluate(mkTool('ui_automation', 'APPROVAL_REQUIRED'), baseContext, {
      action: 'type_text',
      inputText: 'Hello',
    });
    if (uiTypeRes.allowed || !uiTypeRes.requiresApproval) {
      throw new Error('Expected ui_automation type_text to require user confirmation');
    }
  });

  test('Smart Automation: device_setting & run_pc_action resolve dynamic risk & hard-block RESTRICTED patterns', () => {
    const deviceSettingTool: ToolDefinition = {
      name: 'device_setting',
      descriptionEn: 'Device setting',
      descriptionBn: 'ডিভাইস সেটিং',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel: 'LOW_RISK_ACTION',
      permissionRequirement: 'NONE',
      timeoutMs: 1000,
      auditBehavior: 'ALWAYS',
      execute: async () => ({ ok: true }),
    };

    const wifiRes = PermissionGuard.evaluate(deviceSettingTool, baseContext, {
      setting: 'wifi',
      state: 'on',
    });
    if (!wifiRes.allowed) throw new Error('Expected safe wifi toggle to auto-execute');

    const hotspotRes = PermissionGuard.evaluate(deviceSettingTool, baseContext, {
      setting: 'hotspot',
      state: 'on',
    });
    if (hotspotRes.allowed || !hotspotRes.requiresApproval) {
      throw new Error('Expected sensitive hotspot toggle to require confirmation');
    }

    const pcTool: ToolDefinition = {
      name: 'run_pc_action',
      descriptionEn: 'PC action',
      descriptionBn: 'পিসি অ্যাকশন',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel: 'APPROVAL_REQUIRED',
      permissionRequirement: 'USER_CONFIRMATION',
      timeoutMs: 1000,
      auditBehavior: 'ALWAYS',
      execute: async () => ({ ok: true }),
    };

    for (const safePc of [
      { action: 'open_url', target: 'https://google.com' },
      { action: 'open_file', target: 'C:\\Users\\Demo\\notes.txt' },
      { action: 'clipboard_set', target: 'copied snippet' },
      { action: 'shell_allowlisted', target: 'ipconfig' },
    ]) {
      const r = PermissionGuard.evaluate(pcTool, baseContext, safePc);
      if (!r.allowed || r.requiresApproval) {
        throw new Error(`Expected safe PC action ${safePc.action} to auto-execute`);
      }
    }

    const shellCustomRes = PermissionGuard.evaluate(pcTool, baseContext, {
      action: 'shell_custom',
      target: 'Get-Process',
    });
    if (shellCustomRes.allowed || !shellCustomRes.requiresApproval) {
      throw new Error('Expected shell_custom PC action to require explicit confirmation');
    }

    for (const prohibitedCmd of [
      'Stop-Service WinDefend',
      'factory_reset',
      'bcdedit /deletevalue {current}',
      'reg delete HKCU\\Software\\Test /f',
      'rm -rf /',
    ]) {
      const blocked = PermissionGuard.evaluate(pcTool, { ...baseContext, userConfirmed: true }, {
        action: 'shell_custom',
        target: prohibitedCmd,
      });
      if (blocked.allowed || blocked.requiresApproval) {
        throw new Error(`Expected prohibited command "${prohibitedCmd}" to be hard-blocked as RESTRICTED`);
      }
    }
  });

  return results;
}
