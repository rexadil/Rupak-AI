/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { TranscriptEntry } from '../../shared/types/voice';

interface TranscriptPaneProps {
  entries: TranscriptEntry[];
  isThinking: boolean;
  isSpeaking: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  className?: string;
}

/**
 * J.A.R.V.I.S. TELEMETRY STREAM & TRANSCRIPT READOUT
 *
 * Designed as an integrated aircraft/laboratory HUD instrumentation log:
 * - Holographic optical glass with hairline Arc Cyan border
 * - Monospace telemetry direction indicators (TX ▶ / RX ◀)
 * - Restrained typography with no cartoon speech bubbles
 */
export const TranscriptPane: React.FC<TranscriptPaneProps> = ({
  entries,
  isThinking,
  isSpeaking,
  isCollapsed = true,
  onToggleCollapse,
  className = '',
}) => {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const latestEntry = entries.length > 0 ? entries[entries.length - 1] : null;

  useEffect(() => {
    if (!isCollapsed) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [entries, isThinking, isSpeaking, isCollapsed]);

  return (
    <div
      id="rupak-telemetry-stream"
      className={`flex flex-col rounded-xl bg-[#0a0e14]/85 backdrop-blur-xl border border-[#00d4ff]/20 shadow-[inset_0_1px_1px_rgba(0,240,255,0.14),0_8px_28px_rgba(0,0,0,0.8)] overflow-hidden transition-all duration-300 ${className}`}
    >
      {/* Header Bar / Instrument Switch (Min 44px touch target) */}
      <button
        id="transcript-collapse-toggle"
        onClick={onToggleCollapse}
        aria-label={isCollapsed ? 'লগ ও কথোপকথন রেকর্ড সম্প্রসারণ করুন' : 'লগ লুকান'}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#111620]/90 hover:bg-[#16202e] border-b border-[#00d4ff]/15 text-left transition-colors select-none min-h-[44px] cursor-pointer"
      >
        <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isSpeaking
                ? 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]'
                : isThinking
                ? 'bg-[#f5a623] animate-ping'
                : entries.length > 0
                ? 'bg-[#00d4ff]'
                : 'bg-slate-600'
            }`}
          />
          <span className="font-mono text-[11px] uppercase tracking-wider text-slate-300">
            TELEMETRY // LOG
          </span>
          <span className="text-[10px] text-[#00d4ff]/60 font-mono">[{entries.length}]</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Active Audio State Pill */}
          {isSpeaking && (
            <span className="text-[9px] font-mono text-[#00f0ff] bg-cyan-950/70 px-2 py-0.5 rounded border border-[#00d4ff]/50 uppercase tracking-widest animate-pulse">
              TX_ACTIVE
            </span>
          )}
          {isThinking && (
            <span className="text-[9px] font-mono text-[#f5a623] bg-amber-950/70 px-2 py-0.5 rounded border border-[#f5a623]/50 uppercase tracking-widest animate-pulse">
              DSP_RUN
            </span>
          )}
          <span className="p-1 text-slate-400 hover:text-[#00f0ff]">
            {isCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </button>

      {/* Collapsed Preview Strip (Shows single latest message unobtrusively) */}
      {isCollapsed && latestEntry && (
        <div className="px-3.5 py-2 text-xs font-sans text-slate-300 truncate bg-[#05070b]/80 flex items-center gap-2 border-t border-[#00d4ff]/10">
          <span className={`text-[9px] font-mono shrink-0 uppercase tracking-wider ${
            latestEntry.role === 'user' ? 'text-[#f5a623]' : 'text-[#00f0ff]'
          }`}>
            {latestEntry.role === 'user' ? 'USER ▶' : 'RUPAK ◀'}
          </span>
          <span className="truncate text-[11px] text-slate-300">{latestEntry.text}</span>
        </div>
      )}

      {/* Expanded Scientific Telemetry Stream */}
      {!isCollapsed && (
        <div
          id="rupak-transcript-stream"
          className="flex-1 overflow-y-auto p-3 space-y-2 text-xs font-sans text-slate-200 min-h-[140px] max-h-48 sm:max-h-60 md:max-h-[380px] lg:max-h-[460px] xl:max-h-[540px] scrollbar-thin scrollbar-thumb-slate-800 bg-[#05070b]/95"
        >
          {entries.length === 0 ? (
            <div className="py-3 text-center text-slate-500 font-mono text-[11px]">
              // NO TELEMETRY SIGNALS LOGGED. MICROPHONE ACTIVE.
            </div>
          ) : (
            entries.map((entry) => {
              const isUser = entry.role === 'user';
              const isSystem = entry.role === 'system';

              if (isSystem) {
                return (
                  <div key={entry.id} className="flex justify-center my-1">
                    <span className="text-[9px] bg-[#111620] text-slate-400 px-2.5 py-0.5 rounded border border-[#00d4ff]/15 font-mono">
                      // {entry.text}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={entry.id}
                  className={`flex flex-col gap-0.5 p-2 rounded-lg border transition-colors ${
                    isUser
                      ? 'bg-[#111620]/90 border-slate-700/60'
                      : 'bg-[#071926]/90 border-[#00d4ff]/30 shadow-[inset_0_0_10px_rgba(0,212,255,0.06)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span
                      className={`font-semibold tracking-wider ${
                        isUser ? 'text-[#f5a623]' : 'text-[#00f0ff]'
                      }`}
                    >
                      {isUser ? 'TX // USER INPUT' : 'RX // RUPAK RESPONSE'}
                    </span>
                    <span className="text-slate-500">
                      {new Date(entry.timestamp).toLocaleTimeString('bn-BD', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-100 font-sans mt-0.5 whitespace-pre-wrap">
                    {entry.text}
                  </p>
                </div>
              );
            })
          )}

          {/* Computational Processing Indicator */}
          {isThinking && (
            <div className="flex items-center gap-2 text-[10px] text-[#f5a623] bg-amber-950/40 border border-[#f5a623]/50 px-2.5 py-1.5 rounded-lg w-fit font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f5a623] animate-ping" />
              <span>COGNITIVE COMPUTATION IN PROGRESS...</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      )}
    </div>
  );
};
