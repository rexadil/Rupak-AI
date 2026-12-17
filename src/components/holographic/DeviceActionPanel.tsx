/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Monitor, Smartphone, CheckCircle2, AlertTriangle, Cpu } from 'lucide-react';

interface DeviceActionPanelProps {
  title?: string;
  content: string;
  status?: 'idle' | 'loading' | 'success' | 'empty' | 'error' | 'clarification';
  errorMessageBn?: string;
  metadata?: Record<string, any>;
}

export const DeviceActionPanel: React.FC<DeviceActionPanelProps> = ({
  content,
  status = 'success',
  errorMessageBn,
  metadata,
}) => {
  const osType = (metadata?.os || metadata?.targetOs || '').toString().toLowerCase();
  const isAndroid = osType === 'android';
  const isWindows = osType === 'windows';
  const deviceId = metadata?.deviceId ? String(metadata.deviceId) : undefined;
  const toolName = metadata?.toolName ? String(metadata.toolName) : undefined;
  const latencyMs = typeof metadata?.latencyMs === 'number' ? metadata.latencyMs : undefined;
  const isOffline = status === 'error' || metadata?.code === 'DEVICE_OFFLINE';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 p-3 sm:p-4 overflow-y-auto select-text">
      {/* Device Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#00d4ff]/15">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              isOffline
                ? 'bg-[#ff3344]/10 border-[#ff3344]/40 text-[#ff4d6d]'
                : 'bg-[#00d4ff]/10 border-[#00d4ff]/35 text-[#00f0ff]'
            }`}
          >
            {isAndroid ? (
              <Smartphone className="w-4 h-4" />
            ) : isWindows ? (
              <Monitor className="w-4 h-4" />
            ) : (
              <Cpu className="w-4 h-4" />
            )}
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-slate-100">
              {isAndroid ? 'Android Device Agent' : isWindows ? 'Windows Desktop Agent' : 'Device Control Bridge'}
            </span>
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
              {deviceId && <span>{deviceId}</span>}
              {deviceId && toolName && <span aria-hidden="true">·</span>}
              {toolName && <span>{toolName}</span>}
              {latencyMs !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{latencyMs} ms</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium">
          {isOffline ? (
            <span className="flex items-center gap-1 text-[#ff4d6d]">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>ডিভাইস অফলাইন</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[#00f0ff]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>সম্পন্ন</span>
            </span>
          )}
        </div>
      </div>

      {/* Primary Action Message */}
      <div
        className={`p-3.5 rounded-xl border text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans ${
          isOffline
            ? 'bg-[#ff3344]/8 border-[#ff3344]/30 text-rose-100'
            : 'bg-[#05080f] border-[#00d4ff]/20 text-slate-200'
        }`}
      >
        {isOffline && errorMessageBn ? errorMessageBn : content}
      </div>

      {/* Pairing Guidance when Device Offline */}
      {isOffline && (
        <div className="p-3 rounded-xl bg-[#070b12] border border-[#00d4ff]/15 text-xs text-slate-300 space-y-1.5 leading-relaxed">
          <p className="font-medium text-cyan-200">ডিভাইস যুক্ত করার নির্দেশিকা:</p>
          <p className="text-slate-400">
            এই কমান্ডটি চালাতে আপনার ডিভাইসে RUPAK Bridge Agent চালু করে <code className="text-[#00f0ff] font-mono">/bridge</code> এন্ডপয়েন্টে সংযুক্ত করুন। বিস্তারিত সেটআপ <code className="text-slate-300 font-mono">bridge/</code> ফোল্ডারে রয়েছে।
          </p>
        </div>
      )}
    </div>
  );
};
