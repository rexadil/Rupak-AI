/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { deviceBridgeManager } from '../../server/bridge/deviceBridgeManager';
import { getServerEnv } from '../../server/config/env';
import { toolRegistry } from '../../server/tools/toolRegistry';
import { registerSystemTools } from '../../server/tools/systemTools';
import { auditLogger } from '../../server/logging/auditLogger';

export async function runDeviceBridgeTests(): Promise<
  { name: string; passed: boolean; error?: string }[]
> {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e?.message || String(e) });
    }
  }

  registerSystemTools();
  deviceBridgeManager.resetForTesting();

  await test('DeviceBridge: returns honest DEVICE_OFFLINE error when no agent is connected', async () => {
    const res = await deviceBridgeManager.executeDeviceCommand({
      command: 'open_app',
      args: { appName: 'YouTube' },
      targetOs: 'android',
      requestedByUserId: 'test_user',
      riskLevel: 'LOW_RISK_ACTION',
    });

    if (res.success || res.errorCode !== 'DEVICE_OFFLINE') {
      throw new Error(`Expected DEVICE_OFFLINE failure, got: ${JSON.stringify(res)}`);
    }

    const toolRes = await toolRegistry.executeTool(
      'open_app',
      { appName: 'YouTube', targetOs: 'android' },
      { userId: 'test_user', sessionId: 'test_sess', userHonorific: 'aapni' }
    );
    if (toolRes.success || !String(toolRes.error || '').includes('DEVICE_OFFLINE')) {
      throw new Error(`Expected open_app tool to fail honestly with DEVICE_OFFLINE, got: ${JSON.stringify(toolRes)}`);
    }
  });

  // Spin up ephemeral HTTP + WS /bridge server to verify real auth, multi-OS routing, and command RPC
  const server = http.createServer();
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
      deviceBridgeManager.handleSocketConnection(ws, req);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral bridge test server');
  }
  const baseWsUrl = `ws://127.0.0.1:${address.port}/bridge`;
  const validToken = getServerEnv().RUPAK_BRIDGE_TOKEN;

  try {
    await test('DeviceBridge: rejects unauthorized WS client with close code 4001', async () => {
      const closeCode = await new Promise<number>((resolve, reject) => {
        const ws = new WebSocket(baseWsUrl, {
          headers: { Authorization: 'Bearer invalid_wrong_token' },
        });
        const timer = setTimeout(() => {
          ws.terminate();
          reject(new Error('Timed out waiting for unauthorized close'));
        }, 3000);
        ws.on('close', (code) => {
          clearTimeout(timer);
          resolve(code);
        });
        ws.on('error', () => {
          // Ignore network close noise if closed promptly
        });
      });

      if (closeCode !== 4001) {
        throw new Error(`Expected WS close code 4001 for bad token, got ${closeCode}`);
      }
    });

    await test('DeviceBridge: registers Android & Windows agents, dispatches command RPC, and logs audit', async () => {
      const androidWs = new WebSocket(baseWsUrl, {
        headers: { Authorization: `Bearer ${validToken}` },
      });
      const windowsWs = new WebSocket(baseWsUrl, {
        headers: { Authorization: `Bearer ${validToken}` },
      });

      await Promise.all([
        new Promise<void>((resolve, reject) => {
          androidWs.once('open', () => {
            androidWs.send(
              JSON.stringify({
                type: 'bridge:register',
                payload: {
                  deviceId: 'test_android_pixel',
                  deviceName: 'Pixel 9 Pro',
                  os: 'android',
                  capabilities: ['open_app', 'device_setting', 'phone_call', 'system_info'],
                  batteryLevel: 88,
                },
              })
            );
          });
          androidWs.on('message', (raw) => {
            const msg = JSON.parse(raw.toString());
            if (msg.type === 'bridge:registered') resolve();
            if (msg.type === 'bridge:execute') {
              androidWs.send(
                JSON.stringify({
                  type: 'bridge:command_result',
                  payload: {
                    commandId: msg.payload.commandId,
                    success: true,
                    messageBn: 'YouTube খোলা হয়েছে।',
                    data: { launched: msg.payload.args.appName },
                  },
                })
              );
            }
          });
          androidWs.once('error', reject);
        }),
        new Promise<void>((resolve, reject) => {
          windowsWs.once('open', () => {
            windowsWs.send(
              JSON.stringify({
                type: 'bridge:register',
                payload: {
                  deviceId: 'test_windows_desktop',
                  deviceName: 'REX Workstation',
                  os: 'windows',
                  capabilities: ['open_app', 'run_pc_action', 'media_control', 'system_info'],
                },
              })
            );
          });
          windowsWs.on('message', (raw) => {
            const msg = JSON.parse(raw.toString());
            if (msg.type === 'bridge:registered') resolve();
          });
          windowsWs.once('error', reject);
        }),
      ]);

      const list = deviceBridgeManager.listDevices();
      if (list.length !== 2) {
        throw new Error(`Expected 2 online devices, got ${list.length}`);
      }

      const capLookup = deviceBridgeManager.findTargetDevice({ requiredCapability: 'phone_call' });
      if (capLookup.entry?.info.deviceId !== 'test_android_pixel') {
        throw new Error('Expected capability routing to select test_android_pixel for phone_call');
      }

      const toolResult = await toolRegistry.executeTool(
        'open_app',
        { appName: 'YouTube', targetOs: 'android' },
        { userId: 'test_user', sessionId: 'test_sess', userHonorific: 'aapni' }
      );

      if (!toolResult.success || toolResult.result?.data?.launched !== 'YouTube') {
        throw new Error(`Expected Android open_app RPC to succeed, got: ${JSON.stringify(toolResult)}`);
      }

      const recentAudits = auditLogger.getRecentLogs(10);
      const completedAudit = recentAudits.find(
        (l) => l.action === 'DEVICE_COMMAND_COMPLETED' && l.resource.includes('test_android_pixel:open_app')
      );
      if (!completedAudit) {
        throw new Error('Expected DEVICE_COMMAND_COMPLETED audit entry');
      }

      androidWs.close();
      windowsWs.close();
    });
  } finally {
    deviceBridgeManager.resetForTesting();
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  return results;
}
