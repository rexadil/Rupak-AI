/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Shield, Clock, CheckCircle, AlertOctagon, AlertTriangle } from 'lucide-react';
import { AuditEvent } from '../../shared/types/security';

interface AuditLogViewerProps {
  logs: AuditEvent[];
  onClose: () => void;
}

export const AuditLogViewer: React.FC<AuditLogViewerProps> = ({ logs, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md select-none">
      <div
        id="rupak-audit-viewer"
        className="w-full max-w-3xl bg-[#0a0e14]/98 border border-[#00d4ff]/30 rounded-2xl shadow-[inset_0_1px_1px_rgba(0,240,255,0.2),0_24px_64px_rgba(0,0,0,0.95)] overflow-hidden font-sans text-slate-100 flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#00d4ff]/20 flex items-center justify-between bg-gradient-to-r from-[#1a2230] via-[#111620] to-[#0a0e14]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00d4ff]/15 text-[#00f0ff] flex items-center justify-center border border-[#00d4ff]/30">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-mono font-semibold uppercase tracking-wider text-[#00f0ff]">
                SECURITY_AUDIT // ট্রেইল ও নিরাপত্তা লগ
              </h3>
              <p className="text-xs text-slate-400">
                রূপক যে টুল, মেমোরি বা সেশন এক্সেস করেছে তার অপরিবর্তনীয় রিয়েল-টাইম লগ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] text-slate-400 hover:text-[#00f0ff] text-xs font-mono px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-center"
          >
            ✕ বন্ধ করুন
          </button>
        </div>

        {/* Logs Table */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 font-mono text-xs">
          {logs.length === 0 ? (
            <div className="text-center py-12 text-slate-500">এখনও কোনো অডিট ইভেন্ট তৈরি হয়নি।</div>
          ) : (
            logs.map((log) => {
              const isSuccess = log.status === 'SUCCESS';
              const isDenied = log.status === 'DENIED';

              return (
                <div
                  key={log.id}
                  className="p-3 bg-[#05070b]/90 rounded-xl border border-[#00d4ff]/15 hover:border-[#00d4ff]/40 transition-colors flex items-start gap-3"
                >
                  <div className="mt-0.5 shrink-0">
                    {isSuccess && <CheckCircle className="w-4 h-4 text-[#00f0ff]" />}
                    {isDenied && <AlertOctagon className="w-4 h-4 text-[#ff4d6d]" />}
                    {!isSuccess && !isDenied && <AlertTriangle className="w-4 h-4 text-[#f5a623]" />}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#00f0ff]">{log.action}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-mono ${
                            isSuccess
                              ? 'bg-[#00f0ff]/15 text-[#00f0ff] border border-[#00d4ff]/40'
                              : isDenied
                              ? 'bg-[#ff3344]/20 text-[#ff4d6d] border border-[#ff3344]/40'
                              : 'bg-[#f5a623]/20 text-[#f5a623] border border-[#f5a623]/40'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1 font-sans">
                        <Clock className="w-3 h-3" />
                        {new Date(log.timestamp).toLocaleTimeString('bn-BD')}
                      </span>
                    </div>

                    <div className="text-slate-400 text-[11px] truncate">
                      <span className="text-[#00d4ff]/70">Resource:</span> {log.resource}
                    </div>

                    {log.details && Object.keys(log.details).length > 0 && (
                      <pre className="text-[10px] bg-[#0a0e14] p-2 rounded text-slate-300 overflow-x-auto border border-[#00d4ff]/15">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
