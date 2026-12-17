/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCw,
  X,
  Zap,
} from 'lucide-react';
import { ActionRecord, ActionExecutionState, ActionResultStatus } from '../../shared/types/action';

interface ActionStatusWidgetProps {
  onActionConfirmed?: (actionId: string) => void;
}

export const ActionStatusWidget: React.FC<ActionStatusWidgetProps> = ({ onActionConfirmed }) => {
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchActions = async () => {
    try {
      const res = await fetch('/api/actions?limit=5');
      if (res.ok) {
        const data = await res.json();
        setActions(data.actions || []);
      }
    } catch (e) {
      // Ignore poll errors
    }
  };

  useEffect(() => {
    fetchActions();
    const interval = setInterval(fetchActions, 4000);
    return () => clearInterval(interval);
  }, []);

  const latestAction = actions[0];
  const pendingCount = actions.filter((a) => a.executionState === 'WAITING').length;

  const handleConfirm = async (action: ActionRecord) => {
    if (!action.confirmationToken) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/actions/${action.actionId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: action.confirmationToken }),
      });
      if (res.ok) {
        await fetchActions();
        onActionConfirmed?.(action.actionId);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (action: ActionRecord) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/actions/${action.actionId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'ব্যবহারকারী প্রত্যাখ্যান করেছেন' }),
      });
      if (res.ok) {
        await fetchActions();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (state: ActionExecutionState, resultStatus?: ActionResultStatus) => {
    if (state === 'WAITING') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#f5a623]/20 text-[#f5a623] border border-[#f5a623]/50 animate-pulse">
          <ShieldAlert className="w-3 h-3" /> APPROVAL_REQUIRED
        </span>
      );
    }
    if (state === 'RUNNING') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#00d4ff]/20 text-[#00f0ff] border border-[#00d4ff]/50">
          <RotateCw className="w-3 h-3 animate-spin" /> EXECUTING
        </span>
      );
    }
    if (state === 'COMPLETED' || resultStatus === 'SUCCESS') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#00f0ff]/15 text-[#00f0ff] border border-[#00d4ff]/40">
          <CheckCircle2 className="w-3 h-3" /> SUCCESS
        </span>
      );
    }
    if (resultStatus === 'UNKNOWN') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-amber-600/30 text-amber-300 border border-amber-500/60">
          <HelpCircle className="w-3 h-3" /> UNKNOWN_RESULT
        </span>
      );
    }
    if (state === 'FAILED' || state === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#ff3344]/20 text-[#ff4d6d] border border-[#ff3344]/50">
          <XCircle className="w-3 h-3" /> {state === 'CANCELLED' ? 'CANCELLED' : 'FAILED'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#111620] text-slate-300 border border-slate-700">
        <Clock className="w-3 h-3" /> {state}
      </span>
    );
  };

  return (
    <div className="relative">
      {/* Trigger Pill Button */}
      <button
        id="btn-action-telemetry-toggle"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111620] hover:bg-[#1a2230] border border-[#00d4ff]/25 hover:border-[#00f0ff]/50 text-slate-300 text-xs font-mono transition-all backdrop-blur-sm min-h-[44px] cursor-pointer"
        title="Action Engine & Execution Telemetry"
      >
        <Zap className="w-3.5 h-3.5 text-[#00f0ff]" />
        <span className="text-[11px] font-semibold text-slate-200">ACTIONS</span>

        {pendingCount > 0 ? (
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#f5a623] text-black font-bold animate-pulse">
            {pendingCount}
          </span>
        ) : latestAction ? (
          <span className="text-[10px] text-slate-400 hidden sm:inline truncate max-w-[100px]">
            {latestAction.tool}
          </span>
        ) : null}
      </button>

      {/* Expanded Actions Modal / Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in select-none">
          <div
            id="action-telemetry-panel"
            className="w-full max-w-lg bg-[#0a0e14]/98 border border-[#00d4ff]/30 rounded-2xl shadow-[inset_0_1px_1px_rgba(0,240,255,0.2),0_24px_64px_rgba(0,0,0,0.95)] overflow-hidden font-sans text-slate-100 flex flex-col max-h-[85vh]"
          >
            {/* Header */}
            <div className="bg-[#111620] border-b border-[#00d4ff]/20 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#00d4ff]/15 border border-[#00d4ff]/30 flex items-center justify-center text-[#00f0ff]">
                  <Zap className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[#00f0ff]">
                    REAL_ACTION // EXECUTION_ENGINE
                  </h3>
                  <p className="text-[11px] text-slate-400 font-sans">
                    যাচাইকৃত অপারেশন এবং রিয়েল-টাইম সেফটি ট্র্যাকিং
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[44px] min-w-[44px] rounded-lg hover:bg-[#1a2230] flex items-center justify-center text-slate-400 hover:text-[#00f0ff] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Actions List */}
            <div className="p-4 overflow-y-auto space-y-3 divide-y divide-[#00d4ff]/15">
              {actions.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs font-mono">
                  কোনো সক্রিয় অ্যাকশন রেকর্ড পাওয়া যায়নি।
                </div>
              ) : (
                actions.map((act) => (
                  <div key={act.actionId} className="pt-3 first:pt-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-bold text-slate-200">
                          {act.tool}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono block">
                          ID: {act.actionId}
                        </span>
                      </div>
                      {getStatusBadge(act.executionState, act.resultStatus)}
                    </div>

                    {/* Pending Confirmation Block */}
                    {act.executionState === 'WAITING' && (
                      <div className="bg-[#f5a623]/10 border border-[#f5a623]/40 rounded-xl p-3 space-y-2">
                        <div className="text-xs text-amber-200 font-sans">
                          {act.confirmationPromptBn || 'এই কাজটি সম্পন্ন করতে আপনার সরাসরি সম্মতি প্রয়োজন।'}
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            onClick={() => handleReject(act)}
                            disabled={loading}
                            className="px-3 py-1.5 rounded-lg text-xs font-mono text-slate-300 hover:bg-[#111620] border border-slate-700 min-h-[36px] cursor-pointer"
                          >
                            বাতিল করুন
                          </button>
                          <button
                            onClick={() => handleConfirm(act)}
                            disabled={loading}
                            className="px-3 py-1.5 rounded-lg text-xs font-mono bg-[#f5a623] hover:bg-amber-400 text-black font-semibold min-h-[36px] cursor-pointer shadow-[0_0_12px_rgba(245,166,35,0.4)]"
                          >
                            অনুমোদন দিন
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Result or Error */}
                    {act.resultStatus === 'SUCCESS' && act.result && (
                      <div className="text-[11px] font-mono text-[#00f0ff] bg-[#05070b] p-2 rounded border border-[#00d4ff]/20">
                        {act.result.messageBn || JSON.stringify(act.result)}
                      </div>
                    )}

                    {act.resultStatus === 'UNKNOWN' && (
                      <div className="text-[11px] font-sans text-amber-300 bg-amber-500/10 p-2 rounded border border-amber-500/20">
                        সিস্টেম অপারেশনের ফলাফল যাচাই করতে পারেনি। সুরক্ষার স্বার্থে কোনো অনাকাঙ্ক্ষিত পদক্ষেপ গ্রহণ করা হয়নি।
                      </div>
                    )}

                    {act.error && (
                      <div className="text-[11px] font-mono text-[#ff4d6d] bg-[#ff3344]/10 p-2 rounded border border-[#ff3344]/30">
                        ত্রুটি: {act.error}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 bg-[#05070b] border-t border-[#00d4ff]/15 flex justify-between items-center text-[11px] text-slate-500 font-mono">
              <span>NO_MOCK_SUCCESS // VERIFIED_ONLY</span>
              <button
                onClick={fetchActions}
                className="text-[#00d4ff] hover:text-[#00f0ff] flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" /> রিফ্রেশ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
