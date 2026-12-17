/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Radio, Cpu, Mic, Volume2, ShieldCheck, CheckCircle2, X, Globe, RefreshCw, Smartphone } from 'lucide-react';
import { ConnectionStatus } from '../../shared/types/voice';
import { PersonaMode } from '../../shared/types/persona';
import { IntegrationStatusSummary } from '../../shared/types/integration';
import { RupakLogo } from './RupakLogo';

interface SystemStatusModalProps {
  connectionStatus: ConnectionStatus;
  activeModel: string;
  voiceName: string;
  personaMode?: PersonaMode;
  connectedDevicesCount?: number;
  toolsCount: number;
  apiKeyConfigured: boolean;
  onClose: () => void;
}

/**
 * J.A.R.V.I.S. SCIENTIFIC INSTRUMENTATION STATUS MODAL
 *
 * Displays telemetry diagnostics for audio pipeline, runtime engine,
 * security perimeter, and external integration gateway using the engineered glass & metal visual language.
 */
export const SystemStatusModal: React.FC<SystemStatusModalProps> = ({
  connectionStatus,
  activeModel,
  voiceName,
  personaMode = 'JARVIS',
  connectedDevicesCount = 0,
  toolsCount,
  apiKeyConfigured,
  onClose,
}) => {
  const [integrationSummary, setIntegrationSummary] = useState<IntegrationStatusSummary | null>(null);
  const [loadingIntegrations, setLoadingIntegrations] = useState(false);

  const fetchIntegrations = async () => {
    try {
      setLoadingIntegrations(true);
      const res = await fetch('/api/integrations/summary');
      if (res.ok) {
        const data = await res.json();
        setIntegrationSummary(data.summary);
      }
    } catch {
      // Keep silent on transient failure
    } finally {
      setLoadingIntegrations(false);
    }
  };

  useEffect(() => {
    fetchIntegrations();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md select-none">
      <div
        id="rupak-status-modal"
        className="w-full max-w-lg bg-[#0a0e14]/98 border border-[#00d4ff]/30 rounded-2xl shadow-[inset_0_1px_1px_rgba(0,240,255,0.2),0_24px_64px_rgba(0,0,0,0.95)] overflow-hidden font-sans text-slate-100 flex flex-col max-h-[90vh]"
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-[#00d4ff]/20 flex items-center justify-between bg-gradient-to-r from-[#1a2230] via-[#111620] to-[#0a0e14]">
          <div className="flex items-center gap-2.5">
            <RupakLogo size="sm" variant="illuminated" showLabel={false} />
            <div>
              <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[#00f0ff]">
                SYSTEM_DIAGNOSTICS // RUPAK
              </h3>
              <p className="text-[10px] text-slate-400 font-mono">
                TELEMETRY & HARDWARE MATRIX
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-[#00f0ff] rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Telemetry Grid */}
        <div className="p-5 space-y-2.5 text-xs font-mono overflow-y-auto">
          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <Radio className="w-3.5 h-3.5 text-[#00f0ff]" />
              <span className="text-[11px]">CONNECTION_BUS:</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                connectionStatus === 'connected'
                  ? 'bg-cyan-950/60 text-[#00f0ff] border border-[#00d4ff]/50'
                  : 'bg-amber-950/60 text-[#f5a623] border border-[#f5a623]/50'
              }`}
            >
              {connectionStatus}
            </span>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-[#00d4ff]" />
              <span className="text-[11px]">RUNTIME_ENGINE:</span>
            </div>
            <span className="text-slate-200 font-mono text-[11px]">{activeModel}</span>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <Volume2 className="w-3.5 h-3.5 text-[#00f0ff]" />
              <span className="text-[11px]">TIMBRE_PROFILE:</span>
            </div>
            <span className="text-[#00f0ff] font-mono text-[11px]">{voiceName} (PCM)</span>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <Mic className="w-3.5 h-3.5 text-[#00d4ff]" />
              <span className="text-[11px]">SIGNAL_SAMPLING:</span>
            </div>
            <span className="text-slate-400 text-[10px]">16kHz RX / 24kHz TX</span>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-[#f5a623]" />
              <span className="text-[11px]">REGISTERED_TOOLS:</span>
            </div>
            <span className="text-[#f5a623] font-bold text-[11px] tabular-nums">{toolsCount} ACTIVE</span>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <Smartphone className="w-3.5 h-3.5 text-[#00d4ff]" />
              <span className="text-[11px]">DEVICE_BRIDGE ({personaMode}):</span>
            </div>
            <span className="text-slate-200 font-bold text-[11px] tabular-nums">
              {connectedDevicesCount > 0 ? `${connectedDevicesCount} ONLINE` : 'NO AGENT LINKED'}
            </span>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#05070b] rounded-xl border border-[#00d4ff]/15">
            <div className="flex items-center gap-2 text-slate-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00f0ff]" />
              <span className="text-[11px]">AUTHENTICATION_KEY:</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] ${
                apiKeyConfigured
                  ? 'text-[#00f0ff] bg-cyan-950/60 border border-[#00d4ff]/50'
                  : 'text-[#ff4d6d] bg-rose-950/60 border border-[#ff3344]/50'
              }`}
            >
              {apiKeyConfigured ? 'ONLINE' : 'ABSENT'}
            </span>
          </div>

          {/* External Integrations Matrix */}
          <div className="mt-4 pt-3 border-t border-[#00d4ff]/15">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-slate-300">
                <Globe className="w-3.5 h-3.5 text-[#00d4ff]" />
                <span className="text-[11px] font-semibold text-slate-200">EXTERNAL_INTEGRATIONS_GATEWAY:</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={fetchIntegrations}
                  disabled={loadingIntegrations}
                  title="রিফ্রেশ করুন"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-[#00f0ff] rounded cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingIntegrations ? 'animate-spin' : ''}`} />
                </button>
                {integrationSummary && (
                  <span
                    className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                      integrationSummary.overallState === 'CONNECTED'
                        ? 'bg-cyan-950/60 text-[#00f0ff] border border-[#00d4ff]/50'
                        : integrationSummary.overallState === 'DEGRADED'
                        ? 'bg-amber-950/60 text-[#f5a623] border border-[#f5a623]/50'
                        : 'bg-rose-950/60 text-[#ff4d6d] border border-[#ff3344]/50'
                    }`}
                  >
                    {integrationSummary.overallState} ({integrationSummary.activeCount}/{integrationSummary.totalCount})
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {integrationSummary?.integrations.map((item) => (
                <div
                  key={item.integrationId}
                  className="flex items-center justify-between px-2.5 py-1.5 bg-[#05070b] rounded-lg border border-[#00d4ff]/10 text-[10px]"
                >
                  <div className="flex flex-col">
                    <span className="text-slate-200 font-medium">{item.displayNameBn}</span>
                    <span className="text-[9px] text-slate-400">{item.provider}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                        item.healthState === 'CONNECTED'
                          ? 'text-[#00f0ff] bg-cyan-950/40 border border-[#00d4ff]/40'
                          : item.healthState === 'AUTHENTICATION_REQUIRED'
                          ? 'text-[#f5a623] bg-amber-950/40 border border-[#f5a623]/40'
                          : 'text-[#ff4d6d] bg-rose-950/40 border border-[#ff3344]/40'
                      }`}
                    >
                      {item.healthState === 'CONNECTED'
                        ? 'ACTIVE'
                        : item.healthState === 'AUTHENTICATION_REQUIRED'
                        ? 'AUTH REQ'
                        : 'OFFLINE'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Identity */}
        <div className="px-5 py-3 bg-[#05070b] border-t border-[#00d4ff]/15 flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>RUPAK // BENGALI SCIENTIFIC INSTRUMENT</span>
          <span className="text-[#f5a623] font-semibold">CREATOR: 𝐑𝐄χ</span>
        </div>
      </div>
    </div>
  );
};
