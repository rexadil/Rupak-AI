/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RUPAK Windows Bridge Agent
 * Connects to RUPAK Server WebSocket `/bridge` with Bearer authentication
 * and executes allowlisted Windows OS operations safely via `execFile`.
 */

import os from 'os';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import WebSocket from 'ws';

const execFileAsync = promisify(execFile);

const SERVER_BRIDGE_URL = process.env.RUPAK_BRIDGE_URL || 'ws://localhost:3000/bridge';
const BRIDGE_TOKEN = process.env.RUPAK_BRIDGE_TOKEN || '';
const DEVICE_ID = process.env.RUPAK_DEVICE_ID || `win_${os.hostname().toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
const DEVICE_NAME = process.env.RUPAK_DEVICE_NAME || `${os.hostname()} (Windows)`;

if (!BRIDGE_TOKEN) {
  console.error('[RUPAK Windows Agent] Error: RUPAK_BRIDGE_TOKEN environment variable is required.');
  process.exit(1);
}

// Strict allowlist of desktop apps and safe launcher binaries (zero shell interpolation)
const APP_ALLOWLIST: Record<string, { exe: string; args?: string[]; urlFallback?: string }> = {
  notepad: { exe: 'notepad.exe' },
  নোটপ্যাড: { exe: 'notepad.exe' },
  calculator: { exe: 'calc.exe' },
  ক্যালকুলেটর: { exe: 'calc.exe' },
  calc: { exe: 'calc.exe' },
  explorer: { exe: 'explorer.exe' },
  paint: { exe: 'mspaint.exe' },
  chrome: { exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
  ক্রোম: { exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
  edge: { exe: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
  msedge: { exe: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
  youtube: { exe: 'explorer.exe', args: ['https://www.youtube.com'], urlFallback: 'https://www.youtube.com' },
  ইউটিউব: { exe: 'explorer.exe', args: ['https://www.youtube.com'], urlFallback: 'https://www.youtube.com' },
  spotify: { exe: 'explorer.exe', args: ['https://open.spotify.com'] },
  স্পটিফাই: { exe: 'explorer.exe', args: ['https://open.spotify.com'] },
  whatsapp: { exe: 'explorer.exe', args: ['https://web.whatsapp.com'] },
  হোয়াটসঅ্যাপ: { exe: 'explorer.exe', args: ['https://web.whatsapp.com'] },
  vscode: { exe: 'code' },
  'vs code': { exe: 'code' },
};

function sanitizeHttpUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }
  return parsed.toString();
}

async function runPowerShellStatic(script: string): Promise<string> {
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { timeout: 6000 }
  );
  return stdout.trim();
}

function launchDetached(exe: string, args: string[] = []): void {
  const child = spawn(exe, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();
}

async function executeWindowsCommand(command: string, args: Record<string, any>): Promise<{
  success: boolean;
  messageBn: string;
  data?: Record<string, any>;
  error?: string;
  errorCode?: string;
}> {
  if (process.platform !== 'win32') {
    // Allow running in dry-check dev environments cleanly only if needed, otherwise be transparent
    return {
      success: false,
      errorCode: 'EXECUTION_FAILED',
      error: `Windows agent requires win32 runtime (current platform: ${process.platform}).`,
      messageBn: `এই এজেন্টটি কেবল Windows অপারেটিং সিস্টেমে কাজ করে (বর্তমান প্ল্যাটফর্ম: ${process.platform})।`,
    };
  }

  switch (command) {
    case 'open_app': {
      const appKey = String(args.appName || '').toLowerCase().trim();
      const entry = APP_ALLOWLIST[appKey];
      if (!entry) {
        return {
          success: false,
          errorCode: 'CAPABILITY_MISSING',
          error: `App '${args.appName}' is not in Windows agent allowlist.`,
          messageBn: `নিরাপত্তা তালিকায় '${args.appName}' অ্যাপটি অনুমোদিত নয়।`,
        };
      }
      const launchArgs = [...(entry.args || [])];
      if (args.arguments) {
        launchArgs.push(sanitizeHttpUrl(String(args.arguments)));
      }
      launchDetached(entry.exe, launchArgs);
      return {
        success: true,
        messageBn: `${args.appName} চালু করা হয়েছে।`,
        data: { launched: args.appName },
      };
    }

    case 'media_control': {
      // Uses Windows Forms / WScript media virtual key codes safely without external shell inputs
      const vkMap: Record<string, string> = {
        play_pause: '0xB3',
        play: '0xB3',
        pause: '0xB3',
        next: '0xB0',
        previous: '0xB1',
        stop: '0xB2',
        mute: '0xAD',
        unmute: '0xAD',
        volume_up: '0xAF',
        volume_down: '0xAE',
      };
      const vk = vkMap[String(args.action || 'play_pause')];
      if (!vk) {
        if (args.action === 'seek') {
          const isForward = Number(args.seekSeconds ?? 10) >= 0;
          const seekScript = `
            Add-Type -AssemblyName System.Windows.Forms
            [System.Windows.Forms.SendKeys]::SendWait('${isForward ? '{RIGHT}' : '{LEFT}'}')
          `;
          await runPowerShellStatic(seekScript);
          return {
            success: true,
            messageBn: `মিডিয়া ${isForward ? 'সামনে' : 'পেছনে'} স্কিপ করা হয়েছে।`,
            data: { action: 'seek', seekSeconds: Number(args.seekSeconds ?? 10) },
          };
        }
        return {
          success: false,
          errorCode: 'EXECUTION_FAILED',
          error: `Unsupported media action '${args.action}'`,
          messageBn: `মিডিয়া অ্যাকশন '${args.action}' সমর্থিত নয়।`,
        };
      }
      const psScript = `
        $sig = '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);'
        $t = Add-Type -MemberDefinition $sig -Name WinMediaKey -Namespace Win32 -PassThru
        $t::keybd_event(${vk}, 0, 0, [UIntPtr]::Zero)
        $t::keybd_event(${vk}, 0, 2, [UIntPtr]::Zero)
      `;
      await runPowerShellStatic(psScript);
      return {
        success: true,
        messageBn: `মিডিয়া কমান্ড (${args.action}) সম্পন্ন হয়েছে।`,
        data: { action: args.action },
      };
    }

    case 'device_setting': {
      const setting = String(args.setting || '');
      if (setting === 'volume') {
        const keyCode = args.state === 'down' ? '0xAE' : '0xAF';
        const psScript = `
          $sig = '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);'
          $t = Add-Type -MemberDefinition $sig -Name WinVolKey -Namespace Win32 -PassThru
          $t::keybd_event(${keyCode}, 0, 0, [UIntPtr]::Zero)
          $t::keybd_event(${keyCode}, 0, 2, [UIntPtr]::Zero)
        `;
        await runPowerShellStatic(psScript);
        return { success: true, messageBn: 'Windows ভলিউম পরিবর্তন করা হয়েছে।' };
      }
      if (setting === 'brightness' && typeof args.value === 'number') {
        const clamped = Math.max(5, Math.min(100, Math.round(args.value)));
        await runPowerShellStatic(
          `(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, ${clamped})`
        );
        return { success: true, messageBn: `স্ক্রিন ব্রাইটনেস ${clamped}% সেট করা হয়েছে।` };
      }
      if (setting === 'lock_screen') {
        await execFileAsync('rundll32.exe', ['user32.dll,LockWorkStation']);
        return { success: true, messageBn: 'Windows স্ক্রিন লক করা হয়েছে।' };
      }
      return {
        success: false,
        errorCode: 'CAPABILITY_MISSING',
        error: `Setting '${setting}' requires elevation or is unsupported on this Windows host.`,
        messageBn: `Windows হোস্টে '${setting}' সেটিংসটি স্বয়ংক্রিয়ভাবে পরিবর্তনযোগ্য নয়।`,
      };
    }

    case 'system_info': {
      const totalMemGb = (os.totalmem() / 1024 ** 3).toFixed(1);
      const freeMemGb = (os.freemem() / 1024 ** 3).toFixed(1);
      const cpuModel = os.cpus()[0]?.model || 'CPU';
      const uptimeMin = Math.round(os.uptime() / 60);
      return {
        success: true,
        messageBn: `Windows সিস্টেম: ${totalMemGb} GB RAM (${freeMemGb} GB ফ্রি), আপটাইম ${uptimeMin} মিনিট।`,
        data: {
          hostname: os.hostname(),
          cpu: cpuModel,
          cores: os.cpus().length,
          totalMemGb: Number(totalMemGb),
          freeMemGb: Number(freeMemGb),
          uptimeMinutes: uptimeMin,
        },
      };
    }

    case 'run_pc_action': {
      const action = String(args.action || '');
      if (action === 'open_url' && args.target) {
        const safeUrl = sanitizeHttpUrl(String(args.target));
        launchDetached('explorer.exe', [safeUrl]);
        return {
          success: true,
          messageBn: `ব্রাউজারে লিংক খোলা হয়েছে: ${safeUrl}`,
          data: { url: safeUrl },
        };
      }
      if (action === 'open_file' && args.target) {
        const rawPath = String(args.target).trim();
        // Prevent UNC paths, protocol tricks, or executable binaries
        if (
          rawPath.startsWith('\\\\') ||
          /\.(exe|bat|cmd|ps1|vbs|msi|dll|scr)$/i.test(rawPath) ||
          /[&|;<>`$\n\r]/.test(rawPath)
        ) {
          return {
            success: false,
            errorCode: 'CAPABILITY_MISSING',
            error: 'Executable or unsafe file paths cannot be launched via open_file.',
            messageBn: 'নিরাপত্তার স্বার্থে এক্সিকিউটেবল বা ঝুঁকিপূর্ণ ফাইল open_file দিয়ে খোলা নিষিদ্ধ।',
          };
        }
        launchDetached('explorer.exe', [rawPath]);
        return {
          success: true,
          messageBn: `ফাইল খোলা হয়েছে: ${rawPath}`,
          data: { file: rawPath },
        };
      }
      if (action === 'clipboard_read') {
        const clip = await runPowerShellStatic('Get-Clipboard');
        return {
          success: true,
          messageBn: clip ? 'ক্লিপবোর্ডের টেক্সট পাওয়া গেছে।' : 'ক্লিপবোর্ড বর্তমানে ফাঁকা।',
          data: { clipboard: clip.slice(0, 1000) },
        };
      }
      if ((action === 'clipboard_set' || action === 'clipboard_write') && args.target) {
        const safeText = String(args.target).slice(0, 1000).replace(/'/g, "''");
        await runPowerShellStatic(`Set-Clipboard -Value '${safeText}'`);
        return {
          success: true,
          messageBn: 'ক্লিপবোর্ডে টেক্সট সংরক্ষণ করা হয়েছে।',
          data: { length: safeText.length },
        };
      }
      if (action === 'window_list') {
        const windows = await runPowerShellStatic(
          'Get-Process | Where-Object {$_.MainWindowTitle -ne ""} | Select-Object -First 12 -ExpandProperty MainWindowTitle'
        );
        return {
          success: true,
          messageBn: 'খোলা উইন্ডোগুলোর তালিকা পাওয়া গেছে।',
          data: { windows: windows.split(/\r?\n/).filter(Boolean) },
        };
      }
      if (action === 'shell_allowlisted' && args.target) {
        const allowlistedScripts: Record<string, { exe: string; args: string[] }> = {
          ipconfig: { exe: 'ipconfig.exe', args: [] },
          whoami: { exe: 'whoami.exe', args: [] },
          hostname: { exe: 'hostname.exe', args: [] },
          systeminfo: { exe: 'systeminfo.exe', args: [] },
          date: { exe: 'powershell.exe', args: ['-NoProfile', '-Command', 'Get-Date'] },
        };
        const cmdKey = String(args.target).trim().toLowerCase();
        const cmdSpec = allowlistedScripts[cmdKey];
        if (!cmdSpec) {
          return {
            success: false,
            errorCode: 'CAPABILITY_MISSING',
            error: `Command '${cmdKey}' is not in Windows agent shell allowlist.`,
            messageBn: `নিরাপদ শেল অনুমোদিত তালিকায় '${cmdKey}' নেই।`,
          };
        }
        const { stdout } = await execFileAsync(cmdSpec.exe, cmdSpec.args, { timeout: 6000 });
        return {
          success: true,
          messageBn: `অনুমোদিত কমান্ড (${cmdKey}) সম্পন্ন হয়েছে।`,
          data: { output: stdout.trim().slice(0, 1500) },
        };
      }
      return {
        success: false,
        errorCode: 'CAPABILITY_MISSING',
        error: `Action '${action}' is disabled by Windows agent safety profile.`,
        messageBn: `Windows এজেন্টের সেফটি প্রোফাইল অনুযায়ী '${action}' ব্লক করা আছে।`,
      };
    }

    default:
      return {
        success: false,
        errorCode: 'CAPABILITY_MISSING',
        error: `Unsupported command '${command}' on Windows agent.`,
        messageBn: `Windows এজেন্টে '${command}' কমান্ডটি সমর্থিত নয়।`,
      };
  }
}

let reconnectDelayMs = 2000;
let heartbeatTimer: NodeJS.Timeout | null = null;

function connectBridge(): void {
  console.log(`[RUPAK Windows Agent] Connecting to ${SERVER_BRIDGE_URL}...`);
  const ws = new WebSocket(SERVER_BRIDGE_URL, {
    headers: {
      Authorization: `Bearer ${BRIDGE_TOKEN}`,
    },
  });

  ws.on('open', () => {
    reconnectDelayMs = 2000;
    console.log(`[RUPAK Windows Agent] Connected. Registering device '${DEVICE_ID}'...`);
    ws.send(
      JSON.stringify({
        type: 'bridge:register',
        payload: {
          deviceId: DEVICE_ID,
          deviceName: DEVICE_NAME,
          os: 'windows',
          osVersion: `${os.type()} ${os.release()}`,
          agentVersion: '1.0.0',
          capabilities: ['open_app', 'device_setting', 'media_control', 'system_info', 'run_pc_action'],
        },
      })
    );

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'bridge:heartbeat',
            payload: {
              deviceId: DEVICE_ID,
              timestamp: Date.now(),
            },
          })
        );
      }
    }, 15_000);
  });

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'bridge:registered') {
        console.log(`[RUPAK Windows Agent] Registered cleanly on RUPAK Brain.`);
      } else if (msg.type === 'bridge:execute') {
        const { commandId, command, args } = msg.payload;
        try {
          const result = await executeWindowsCommand(command, args || {});
          ws.send(
            JSON.stringify({
              type: 'bridge:command_result',
              payload: {
                commandId,
                ...result,
              },
            })
          );
        } catch (err: any) {
          ws.send(
            JSON.stringify({
              type: 'bridge:command_result',
              payload: {
                commandId,
                success: false,
                errorCode: 'EXECUTION_FAILED',
                error: err?.message || 'Unknown Windows execution error',
                messageBn: `Windows কমান্ড ব্যর্থ হয়েছে: ${err?.message || 'অজানা ত্রুটি'}`,
              },
            })
          );
        }
      } else if (msg.type === 'bridge:error') {
        console.error(`[RUPAK Windows Agent] Server error:`, msg.payload);
      }
    } catch (err: any) {
      console.error('[RUPAK Windows Agent] Message parse error:', err?.message);
    }
  });

  ws.on('close', (code, reason) => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    console.warn(`[RUPAK Windows Agent] Disconnected (${code} ${reason.toString()}). Retrying in ${reconnectDelayMs}ms...`);
    setTimeout(connectBridge, reconnectDelayMs);
    reconnectDelayMs = Math.min(reconnectDelayMs * 2, 30_000);
  });

  ws.on('error', (err) => {
    console.error('[RUPAK Windows Agent] Socket error:', err.message);
  });
}

connectBridge();
