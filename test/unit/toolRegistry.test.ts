/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { toolRegistry } from '../../server/tools/toolRegistry';
import { registerSystemTools } from '../../server/tools/systemTools';

export async function runToolRegistryTests(): Promise<{ name: string; passed: boolean; error?: string }[]> {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  registerSystemTools();

  await test('ToolRegistry: system tools are registered', async () => {
    const timeTool = toolRegistry.getTool('get_current_time_and_date');
    if (!timeTool) throw new Error('Time tool not registered');
    if (timeTool.riskLevel !== 'READ_ONLY') throw new Error('Expected READ_ONLY risk');

    const delTool = toolRegistry.getTool('delete_user_memory');
    if (!delTool) throw new Error('Delete memory tool not registered');
    if (delTool.riskLevel !== 'APPROVAL_REQUIRED') throw new Error('Expected APPROVAL_REQUIRED risk');
  });

  await test('ToolRegistry: executes READ_ONLY tool successfully', async () => {
    const res = await toolRegistry.executeTool('get_current_time_and_date', { timezone: 'Asia/Dhaka' }, {
      userId: 'test_user',
      sessionId: 'test_sess',
      userHonorific: 'aapni',
    });

    if (!res.success || !res.result?.timeBangla) {
      throw new Error(`Tool execution failed: ${res.error}`);
    }
  });

  await test('ToolRegistry: enforces timeout protection', async () => {
    toolRegistry.registerTool({
      name: 'infinite_laggy_tool',
      descriptionEn: 'Laggy tool',
      descriptionBn: 'ধীরগতির টেস্ট টুল',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
      riskLevel: 'READ_ONLY',
      permissionRequirement: 'NONE',
      timeoutMs: 50, // very short timeout
      auditBehavior: 'NEVER',
      execute: async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return { ok: true };
      },
    });

    const res = await toolRegistry.executeTool('infinite_laggy_tool', {}, {
      userId: 'test_user',
      sessionId: 'test_sess',
      userHonorific: 'aapni',
    });

    if (res.success) {
      throw new Error('Expected tool to fail due to timeout');
    }
  });

  return results;
}
