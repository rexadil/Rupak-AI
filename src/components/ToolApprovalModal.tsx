/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, ShieldAlert, Check, X } from 'lucide-react';
import { ToolRiskLevel } from '../../shared/types/tools';

interface ToolApprovalModalProps {
  request: {
    callId: string;
    toolName: string;
    args: Record<string, any>;
    riskLevel: ToolRiskLevel;
    descriptionBn: string;
  };
  onApprove: (callId: string) => void;
  onReject: (callId: string, reason?: string) => void;
}

/**
 * J.A.R.V.I.S. TOOL APPROVAL INTERLOCK MODAL
 *
 * Engineered security authorization dialog with optical glass styling,
 * titanium chamfer, and Arc Reactor telemetry cues.
 */
export const ToolApprovalModal: React.FC<ToolApprovalModalProps> = ({
  request,
  onApprove,
  onReject,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in select-none">
      <div
        id="tool-approval-modal"
        className="w-full max-w-lg bg-[#0a0e14]/98 border border-[#00d4ff]/30 rounded-2xl shadow-[inset_0_1px_1px_rgba(0,240,255,0.2),0_24px_64px_rgba(0,0,0,0.95)] overflow-hidden font-sans text-slate-100"
      >
        {/* Optical Glass Header Bar */}
        <div className="bg-gradient-to-r from-[#1a2230] via-[#111620] to-[#0a0e14] border-b border-[#00d4ff]/20 px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#f5a623]/15 border border-[#f5a623]/30 flex items-center justify-center text-[#f5a623] shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[#f5a623]">
                  SECURITY_GATEWAY // AUTHORIZATION
                </h3>
              </div>
              <p className="text-[11px] text-slate-400 font-sans">
                টুল এক্সিকিউশন অনুমোদনের জন্য অপেক্ষায়
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] font-mono bg-[#f5a623]/20 text-[#f5a623] border border-[#f5a623]/50 uppercase">
            RISK: {request.riskLevel}
          </span>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-3.5">
          <div className="bg-[#05070b] p-3 rounded-xl border border-[#00d4ff]/15">
            <span className="text-[10px] text-[#00d4ff]/70 font-mono uppercase tracking-wider block">
              ACTION_DESCRIPTION
            </span>
            <p className="text-xs font-sans text-slate-200 mt-1 leading-relaxed">
              {request.descriptionBn}
            </p>
          </div>

          <div className="bg-[#05070b] p-3 rounded-xl border border-[#00d4ff]/15 text-xs font-mono space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">TOOL_IDENTIFIER:</span>
              <span className="text-[#00f0ff] font-semibold">{request.toolName}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">CALL_UUID:</span>
              <span className="text-slate-500 truncate max-w-[200px]">{request.callId}</span>
            </div>
            <div className="pt-1.5 border-t border-[#00d4ff]/10">
              <span className="text-slate-400 block text-[10px] mb-1">PAYLOAD_PARAMETERS:</span>
              <pre className="text-slate-300 text-[10px] whitespace-pre-wrap overflow-x-auto bg-[#070b10] p-2 rounded border border-[#00d4ff]/15 font-mono max-h-28">
                {JSON.stringify(request.args, null, 2)}
              </pre>
            </div>
          </div>

          <div className="text-[11px] text-slate-300 flex items-start gap-2 bg-[#f5a623]/10 p-2.5 rounded-lg border border-[#f5a623]/25">
            <AlertTriangle className="w-4 h-4 text-[#f5a623] shrink-0 mt-0.5" />
            <span className="font-sans">
              আপনার সম্মতি ছাড়া রূপক সিস্টেমে কোনো পরিবর্তন বা ঝুঁকিপূর্ণ কাজ এক্সিকিউট করবে না।
            </span>
          </div>
        </div>

        {/* Action Controls (Min 44px touch targets) */}
        <div className="px-5 py-3.5 bg-[#05070b] border-t border-[#00d4ff]/15 flex justify-end gap-2.5">
          <button
            id="btn-reject-tool"
            onClick={() => onReject(request.callId, 'ব্যবহারকারী অনুমোদন বাতিল করেছেন')}
            className="px-4 py-2 rounded-xl text-xs font-mono font-medium text-slate-300 hover:bg-[#111620] border border-slate-700/80 transition-colors flex items-center gap-1.5 min-h-[44px] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>REJECT // বাতিল</span>
          </button>
          <button
            id="btn-approve-tool"
            onClick={() => onApprove(request.callId)}
            className="px-5 py-2 rounded-xl text-xs font-mono font-semibold bg-[#0099cc] hover:bg-[#00b4d8] text-white shadow-[0_0_16px_rgba(0,212,255,0.35)] transition-colors flex items-center gap-1.5 min-h-[44px] cursor-pointer border border-[#00f0ff]/50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>AUTHORIZE // অনুমোদন</span>
          </button>
        </div>
      </div>
    </div>
  );
};
