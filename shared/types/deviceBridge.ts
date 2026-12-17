/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DeviceOS = 'android' | 'windows';

export type DeviceCapability =
  | 'open_app'
  | 'device_setting'
  | 'media_control'
  | 'screen_capture'
  | 'system_info'
  | 'phone_call'
  | 'send_sms_or_message'
  | 'run_pc_action'
  | 'ui_automation';

export type DeviceCommandName =
  | 'open_app'
  | 'device_setting'
  | 'media_control'
  | 'screen_capture'
  | 'system_info'
  | 'phone_call'
  | 'send_sms_or_message'
  | 'run_pc_action'
  | 'ui_automation';

export type DeviceConnectionStatus = 'online' | 'stale' | 'offline';

export interface ConnectedDeviceInfo {
  deviceId: string;
  deviceName: string;
  os: DeviceOS;
  osVersion?: string;
  agentVersion?: string;
  capabilities: DeviceCapability[];
  status: DeviceConnectionStatus;
  connectedAt: number;
  lastHeartbeatAt: number;
  activeApp?: string;
  batteryLevel?: number;
}

export interface DeviceCommandDispatchPayload {
  commandId: string;
  command: DeviceCommandName;
  args: Record<string, any>;
  requestedAt: number;
  requestedByUserId: string;
  riskLevel: 'READ_ONLY' | 'LOW_RISK_ACTION' | 'APPROVAL_REQUIRED';
}

export interface DeviceCommandResult {
  commandId: string;
  deviceId: string;
  os: DeviceOS;
  success: boolean;
  messageBn: string;
  data?: Record<string, any>;
  errorCode?:
    | 'DEVICE_OFFLINE'
    | 'CAPABILITY_MISSING'
    | 'COMMAND_TIMEOUT'
    | 'EXECUTION_FAILED'
    | 'UNAUTHORIZED'
    | 'RESTRICTED_ACTION';
  error?: string;
  latencyMs: number;
  executedAt: number;
}

export type BridgeAgentMessage =
  | {
      type: 'bridge:register';
      payload: {
        deviceId: string;
        deviceName: string;
        os: DeviceOS;
        osVersion?: string;
        agentVersion?: string;
        capabilities: DeviceCapability[];
        batteryLevel?: number;
      };
    }
  | {
      type: 'bridge:heartbeat';
      payload: {
        deviceId: string;
        timestamp: number;
        batteryLevel?: number;
        activeApp?: string;
      };
    }
  | {
      type: 'bridge:command_result';
      payload: {
        commandId: string;
        success: boolean;
        messageBn?: string;
        data?: Record<string, any>;
        error?: string;
        errorCode?: string;
      };
    };

export type BridgeServerMessage =
  | {
      type: 'bridge:registered';
      payload: {
        deviceId: string;
        serverTime: number;
        heartbeatIntervalMs: number;
      };
    }
  | {
      type: 'bridge:execute';
      payload: DeviceCommandDispatchPayload;
    }
  | {
      type: 'bridge:pong';
      payload: {
        timestamp: number;
      };
    }
  | {
      type: 'bridge:error';
      payload: {
        code: string;
        message: string;
      };
    };
