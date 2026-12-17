/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import http from 'http';
import { WebSocket } from 'ws';
import {
  BridgeAgentMessage,
  BridgeServerMessage,
  ConnectedDeviceInfo,
  DeviceCapability,
  DeviceCommandName,
  DeviceCommandResult,
  DeviceOS,
} from '../../shared/types/deviceBridge';
import { getServerEnv } from '../config/env';
import { auditLogger } from '../logging/auditLogger';

interface DeviceSessionEntry {
  info: ConnectedDeviceInfo;
  ws: WebSocket;
}

interface PendingCommand {
  commandId: string;
  deviceId: string;
  os: DeviceOS;
  command: DeviceCommandName;
  startedAt: number;
  requestedByUserId: string;
  riskLevel: 'READ_ONLY' | 'LOW_RISK_ACTION' | 'APPROVAL_REQUIRED';
  resolve: (result: DeviceCommandResult) => void;
  timer: NodeJS.Timeout;
}

export class DeviceBridgeManager {
  private static instance: DeviceBridgeManager;
  private devices: Map<string, DeviceSessionEntry> = new Map();
  private pendingCommands: Map<string, PendingCommand> = new Map();
  private deviceListeners: Set<(devices: ConnectedDeviceInfo[]) => void> = new Set();
  private static readonly HEARTBEAT_STALE_MS = 45_000;
  private static readonly DEFAULT_TIMEOUT_MS = 10_000;

  private constructor() {}

  public static getInstance(): DeviceBridgeManager {
    if (!DeviceBridgeManager.instance) {
      DeviceBridgeManager.instance = new DeviceBridgeManager();
    }
    return DeviceBridgeManager.instance;
  }

  public verifyBridgeToken(presentedToken: string | undefined | null): boolean {
    if (!presentedToken || typeof presentedToken !== 'string') {
      return false;
    }
    const expected = getServerEnv().RUPAK_BRIDGE_TOKEN;
    if (!expected) {
      return false;
    }
    const presentedBuf = Buffer.from(presentedToken.trim(), 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (presentedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(presentedBuf, expectedBuf);
  }

  public extractTokenFromRequest(req: http.IncomingMessage): string | undefined {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    if (req.url) {
      try {
        const parsed = new URL(req.url, 'http://localhost');
        const qToken = parsed.searchParams.get('token');
        if (qToken) return qToken.trim();
      } catch {
        // Ignore invalid URL parse
      }
    }
    return undefined;
  }

  public handleSocketConnection(ws: WebSocket, req: http.IncomingMessage): void {
    const token = this.extractTokenFromRequest(req);
    if (!this.verifyBridgeToken(token)) {
      auditLogger.log(
        'SECURITY_VIOLATION',
        'device_bridge',
        'ws:/bridge',
        'DENIED',
        { reason: 'Invalid or missing bridge token', remoteIp: req.socket?.remoteAddress },
        undefined,
        req.socket?.remoteAddress
      );
      this.sendWs(ws, {
        type: 'bridge:error',
        payload: {
          code: 'UNAUTHORIZED',
          message: 'Invalid or missing RUPAK Bridge bearer token.',
        },
      });
      ws.close(4001, 'Unauthorized bridge client');
      return;
    }

    let boundDeviceId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as BridgeAgentMessage;
        if (!msg || typeof msg !== 'object') return;

        switch (msg.type) {
          case 'bridge:register': {
            const p = msg.payload;
            if (!p?.deviceId || !p?.os || (p.os !== 'android' && p.os !== 'windows')) {
              this.sendWs(ws, {
                type: 'bridge:error',
                payload: {
                  code: 'INVALID_REGISTER',
                  message: 'deviceId and os ("android" | "windows") are required.',
                },
              });
              return;
            }

            // Close existing stale socket for same deviceId if reconnecting
            const previous = this.devices.get(p.deviceId);
            if (previous && previous.ws !== ws && previous.ws.readyState === WebSocket.OPEN) {
              try {
                previous.ws.close(4002, 'Superseded by new connection');
              } catch {
                // Ignore
              }
            }

            const now = Date.now();
            const info: ConnectedDeviceInfo = {
              deviceId: p.deviceId,
              deviceName: p.deviceName || `${p.os.toUpperCase()} Device`,
              os: p.os,
              osVersion: p.osVersion,
              agentVersion: p.agentVersion,
              capabilities: Array.isArray(p.capabilities) ? p.capabilities : [],
              status: 'online',
              connectedAt: now,
              lastHeartbeatAt: now,
              batteryLevel: p.batteryLevel,
            };

            boundDeviceId = p.deviceId;
            this.devices.set(p.deviceId, { info, ws });

            auditLogger.log(
              'DEVICE_BRIDGE_CONNECTED',
              'device_bridge',
              `device:${p.deviceId}`,
              'SUCCESS',
              {
                deviceId: p.deviceId,
                os: p.os,
                deviceName: info.deviceName,
                capabilities: info.capabilities,
              },
              undefined,
              req.socket?.remoteAddress
            );

            this.sendWs(ws, {
              type: 'bridge:registered',
              payload: {
                deviceId: p.deviceId,
                serverTime: now,
                heartbeatIntervalMs: 15_000,
              },
            });

            this.notifyListeners();
            break;
          }

          case 'bridge:heartbeat': {
            const p = msg.payload;
            const targetId = p?.deviceId || boundDeviceId;
            if (!targetId) return;
            const entry = this.devices.get(targetId);
            if (entry) {
              entry.info.lastHeartbeatAt = Date.now();
              entry.info.status = 'online';
              if (typeof p.batteryLevel === 'number') {
                entry.info.batteryLevel = p.batteryLevel;
              }
              if (p.activeApp) {
                entry.info.activeApp = p.activeApp;
              }
            }
            this.sendWs(ws, {
              type: 'bridge:pong',
              payload: { timestamp: Date.now() },
            });
            break;
          }

          case 'bridge:command_result': {
            const p = msg.payload;
            if (!p?.commandId) return;
            const pending = this.pendingCommands.get(p.commandId);
            if (!pending) return;

            clearTimeout(pending.timer);
            this.pendingCommands.delete(p.commandId);

            const latencyMs = Date.now() - pending.startedAt;
            const result: DeviceCommandResult = {
              commandId: p.commandId,
              deviceId: pending.deviceId,
              os: pending.os,
              success: Boolean(p.success),
              messageBn:
                p.messageBn ||
                (p.success
                  ? `${pending.deviceId}-এ কমান্ড সফলভাবে সম্পন্ন হয়েছে।`
                  : `${pending.deviceId}-এ কমান্ড ব্যর্থ হয়েছে: ${p.error || 'অজানা ত্রুটি'}`),
              data: p.data,
              errorCode: p.success ? undefined : ((p.errorCode as any) || 'EXECUTION_FAILED'),
              error: p.error,
              latencyMs,
              executedAt: Date.now(),
            };

            auditLogger.log(
              p.success ? 'DEVICE_COMMAND_COMPLETED' : 'DEVICE_COMMAND_FAILED',
              pending.requestedByUserId,
              `device:${pending.deviceId}:${pending.command}`,
              p.success ? 'SUCCESS' : 'FAILURE',
              {
                commandId: pending.commandId,
                deviceId: pending.deviceId,
                os: pending.os,
                riskTier: pending.riskLevel,
                executionState: p.success ? 'COMPLETED' : 'FAILED',
                latencyMs,
                error: p.error,
              }
            );

            pending.resolve(result);
            break;
          }
        }
      } catch (err: any) {
        this.sendWs(ws, {
          type: 'bridge:error',
          payload: {
            code: 'INVALID_PAYLOAD',
            message: err?.message || 'Malformed bridge message JSON',
          },
        });
      }
    });

    const handleDisconnect = (reason: string) => {
      if (!boundDeviceId) return;
      const current = this.devices.get(boundDeviceId);
      if (current && current.ws === ws) {
        this.devices.delete(boundDeviceId);

        // Fail any in-flight commands targeting this disconnected device
        for (const [cmdId, pending] of this.pendingCommands.entries()) {
          if (pending.deviceId === boundDeviceId) {
            clearTimeout(pending.timer);
            this.pendingCommands.delete(cmdId);
            const latencyMs = Date.now() - pending.startedAt;
            auditLogger.log(
              'DEVICE_COMMAND_FAILED',
              pending.requestedByUserId,
              `device:${boundDeviceId}:${pending.command}`,
              'FAILURE',
              {
                commandId: cmdId,
                deviceId: boundDeviceId,
                riskTier: pending.riskLevel,
                executionState: 'FAILED',
                latencyMs,
                error: 'Device disconnected during execution',
              }
            );
            pending.resolve({
              commandId: cmdId,
              deviceId: boundDeviceId,
              os: pending.os,
              success: false,
              messageBn: `ডিভাইস '${boundDeviceId}' সংযোগ বিচ্ছিন্ন হয়ে গেছে।`,
              errorCode: 'DEVICE_OFFLINE',
              error: `DEVICE_OFFLINE: ${reason}`,
              latencyMs,
              executedAt: Date.now(),
            });
          }
        }

        auditLogger.log(
          'DEVICE_BRIDGE_DISCONNECTED',
          'device_bridge',
          `device:${boundDeviceId}`,
          'SUCCESS',
          { deviceId: boundDeviceId, reason }
        );
        this.notifyListeners();
      }
    };

    ws.on('close', () => handleDisconnect('Socket closed'));
    ws.on('error', (err) => handleDisconnect(err?.message || 'Socket error'));
  }

  public listDevices(): ConnectedDeviceInfo[] {
    const now = Date.now();
    const list: ConnectedDeviceInfo[] = [];

    for (const [deviceId, entry] of this.devices.entries()) {
      if (entry.ws.readyState !== WebSocket.OPEN) {
        this.devices.delete(deviceId);
        continue;
      }
      const age = now - entry.info.lastHeartbeatAt;
      entry.info.status = age > DeviceBridgeManager.HEARTBEAT_STALE_MS ? 'stale' : 'online';
      list.push({ ...entry.info });
    }

    return list;
  }

  public getDevice(deviceId: string): ConnectedDeviceInfo | undefined {
    const entry = this.devices.get(deviceId);
    if (!entry || entry.ws.readyState !== WebSocket.OPEN) return undefined;
    const age = Date.now() - entry.info.lastHeartbeatAt;
    entry.info.status = age > DeviceBridgeManager.HEARTBEAT_STALE_MS ? 'stale' : 'online';
    return { ...entry.info };
  }

  public findTargetDevice(params: {
    targetOs?: 'auto' | DeviceOS;
    deviceId?: string;
    requiredCapability?: DeviceCapability;
  }): { entry?: DeviceSessionEntry; errorCode?: 'DEVICE_OFFLINE' | 'CAPABILITY_MISSING'; errorMessageBn?: string } {
    // Cleanup closed sockets first
    this.listDevices();

    if (params.deviceId) {
      const explicit = this.devices.get(params.deviceId);
      if (!explicit || explicit.ws.readyState !== WebSocket.OPEN) {
        return {
          errorCode: 'DEVICE_OFFLINE',
          errorMessageBn: `DEVICE_OFFLINE: নির্ধারিত ডিভাইস '${params.deviceId}' বর্তমানে অনলাইন নেই।`,
        };
      }
      if (
        params.requiredCapability &&
        explicit.info.capabilities.length > 0 &&
        !explicit.info.capabilities.includes(params.requiredCapability)
      ) {
        return {
          errorCode: 'CAPABILITY_MISSING',
          errorMessageBn: `CAPABILITY_MISSING: ডিভাইস '${explicit.info.deviceName}'-এ '${params.requiredCapability}' সক্ষমতা সক্রিয় নেই।`,
        };
      }
      return { entry: explicit };
    }

    const candidates = Array.from(this.devices.values()).filter((e) => e.ws.readyState === WebSocket.OPEN);
    if (candidates.length === 0) {
      const osHint =
        params.targetOs && params.targetOs !== 'auto' ? `${params.targetOs.toUpperCase()} ` : 'Android বা Windows ';
      return {
        errorCode: 'DEVICE_OFFLINE',
        errorMessageBn: `DEVICE_OFFLINE: কোনো অনলাইন ${osHint}ডিভাইস ব্রিজ (/bridge) সংযুক্ত নেই। অনুগ্রহ করে ডিভাইস এজেন্ট চালু করুন।`,
      };
    }

    const osFiltered =
      params.targetOs && params.targetOs !== 'auto'
        ? candidates.filter((c) => c.info.os === params.targetOs)
        : candidates;

    if (osFiltered.length === 0) {
      return {
        errorCode: 'DEVICE_OFFLINE',
        errorMessageBn: `DEVICE_OFFLINE: কোনো অনলাইন ${params.targetOs?.toUpperCase()} ডিভাইস সংযুক্ত নেই।`,
      };
    }

    if (params.requiredCapability) {
      const capMatch = osFiltered.find(
        (c) => c.info.capabilities.length === 0 || c.info.capabilities.includes(params.requiredCapability!)
      );
      if (!capMatch) {
        return {
          errorCode: 'CAPABILITY_MISSING',
          errorMessageBn: `CAPABILITY_MISSING: সংযুক্ত ডিভাইসে '${params.requiredCapability}' সক্ষমতা অনুপলব্ধ।`,
        };
      }
      return { entry: capMatch };
    }

    return { entry: osFiltered[0] };
  }

  public async executeDeviceCommand(params: {
    command: DeviceCommandName;
    args: Record<string, any>;
    targetOs?: 'auto' | DeviceOS;
    deviceId?: string;
    requiredCapability?: DeviceCapability;
    requestedByUserId?: string;
    riskLevel?: 'READ_ONLY' | 'LOW_RISK_ACTION' | 'APPROVAL_REQUIRED';
    timeoutMs?: number;
  }): Promise<DeviceCommandResult> {
    const startedAt = Date.now();
    const userId = params.requestedByUserId || 'user_default_local';
    const riskLevel = params.riskLevel || 'LOW_RISK_ACTION';
    const lookup = this.findTargetDevice({
      targetOs: params.targetOs,
      deviceId: params.deviceId,
      requiredCapability: params.requiredCapability || params.command,
    });

    if (!lookup.entry) {
      const osFallback: DeviceOS =
        params.targetOs === 'windows' || params.targetOs === 'android' ? params.targetOs : 'android';
      const errorCode = lookup.errorCode || 'DEVICE_OFFLINE';
      const errorMessage = lookup.errorMessageBn || 'DEVICE_OFFLINE: কোনো ডিভাইস সংযুক্ত নেই।';

      auditLogger.log(
        'DEVICE_COMMAND_FAILED',
        userId,
        `device:${params.deviceId || 'unassigned'}:${params.command}`,
        'FAILURE',
        {
          command: params.command,
          targetOs: params.targetOs || 'auto',
          riskTier: riskLevel,
          executionState: 'FAILED',
          errorCode,
          latencyMs: Date.now() - startedAt,
        }
      );

      return {
        commandId: `cmd_err_${startedAt}`,
        deviceId: params.deviceId || 'none',
        os: osFallback,
        success: false,
        messageBn: errorMessage,
        errorCode,
        error: errorMessage,
        latencyMs: Date.now() - startedAt,
        executedAt: Date.now(),
      };
    }

    const { info, ws } = lookup.entry;
    const commandId = `cmd_${startedAt}_${crypto.randomBytes(4).toString('hex')}`;
    const timeoutMs = params.timeoutMs || DeviceBridgeManager.DEFAULT_TIMEOUT_MS;

    auditLogger.log(
      'DEVICE_COMMAND_DISPATCHED',
      userId,
      `device:${info.deviceId}:${params.command}`,
      'PENDING',
      {
        commandId,
        deviceId: info.deviceId,
        os: info.os,
        riskTier: riskLevel,
        executionState: 'DISPATCHED',
      }
    );

    return new Promise<DeviceCommandResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingCommands.delete(commandId);
        const latencyMs = Date.now() - startedAt;
        const msgBn = `COMMAND_TIMEOUT: ডিভাইস '${info.deviceName}' নির্ধারিত সময়ের (${timeoutMs}ms) মধ্যে সাড়া দেয়নি।`;
        auditLogger.log(
          'DEVICE_COMMAND_FAILED',
          userId,
          `device:${info.deviceId}:${params.command}`,
          'FAILURE',
          {
            commandId,
            deviceId: info.deviceId,
            os: info.os,
            riskTier: riskLevel,
            executionState: 'TIMEOUT',
            latencyMs,
          }
        );
        resolve({
          commandId,
          deviceId: info.deviceId,
          os: info.os,
          success: false,
          messageBn: msgBn,
          errorCode: 'COMMAND_TIMEOUT',
          error: msgBn,
          latencyMs,
          executedAt: Date.now(),
        });
      }, timeoutMs);

      this.pendingCommands.set(commandId, {
        commandId,
        deviceId: info.deviceId,
        os: info.os,
        command: params.command,
        startedAt,
        requestedByUserId: userId,
        riskLevel,
        resolve,
        timer,
      });

      this.sendWs(ws, {
        type: 'bridge:execute',
        payload: {
          commandId,
          command: params.command,
          args: params.args,
          requestedAt: startedAt,
          requestedByUserId: userId,
          riskLevel,
        },
      });
    });
  }

  public onDevicesChanged(listener: (devices: ConnectedDeviceInfo[]) => void): () => void {
    this.deviceListeners.add(listener);
    return () => {
      this.deviceListeners.delete(listener);
    };
  }

  public resetForTesting(): void {
    for (const pending of this.pendingCommands.values()) {
      clearTimeout(pending.timer);
    }
    this.pendingCommands.clear();
    for (const entry of this.devices.values()) {
      try {
        entry.ws.close(1000, 'Test reset');
      } catch {
        // Ignore
      }
    }
    this.devices.clear();
  }

  private notifyListeners(): void {
    const snapshot = this.listDevices();
    for (const listener of this.deviceListeners) {
      try {
        listener(snapshot);
      } catch {
        // Non-blocking
      }
    }
  }

  private sendWs(ws: WebSocket, msg: BridgeServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
}

export const deviceBridgeManager = DeviceBridgeManager.getInstance();
