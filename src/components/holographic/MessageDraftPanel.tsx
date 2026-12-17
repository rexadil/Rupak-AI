/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  MessageSquare,
  Check,
  Copy,
  ExternalLink,
  Share2,
} from 'lucide-react';

interface MessageDraftPanelProps {
  content: string;
  recipient?: string;
  subject?: string;
  metadata?: Record<string, any>;
  onCopy?: () => void;
  isCopied?: boolean;
}

export const MessageDraftPanel: React.FC<MessageDraftPanelProps> = ({
  content,
  recipient: initialRecipient = 'recipient@example.com',
  subject: initialSubject = 'রূপক প্রজেক্ট আপডেট',
  metadata,
  onCopy,
  isCopied,
}) => {
  const initialMode = metadata?.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const [activeTab, setActiveTab] = useState<'email' | 'whatsapp'>(initialMode);
  const [recipient, setRecipient] = useState(initialRecipient);
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(content);
  const [phone, setPhone] = useState(metadata?.phone || '');
  const [isCopiedLocal, setIsCopiedLocal] = useState(false);

  useEffect(() => {
    setBody(content);
  }, [content]);

  useEffect(() => {
    if (metadata?.channel === 'whatsapp') {
      setActiveTab('whatsapp');
    }
  }, [metadata]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setIsCopiedLocal(true);
      setTimeout(() => setIsCopiedLocal(false), 2200);
      if (onCopy) onCopy();
    } catch {
      setIsCopiedLocal(true);
      setTimeout(() => setIsCopiedLocal(false), 2200);
    }
  };

  const openGmail = () => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      recipient
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openMailto = () => {
    window.location.href = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
  };

  const openWhatsApp = () => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`
      : `https://wa.me/?text=${encodeURIComponent(body)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full bg-[#030712]/95 rounded-xl border border-[#00f0ff]/30 overflow-hidden font-sans shadow-[inset_0_1px_1px_rgba(0,240,255,0.2)]">
      {/* Header with Email & WhatsApp Mode Switcher */}
      <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-gradient-to-r from-[#09111e] to-[#040813] border-b border-[#00d4ff]/25 text-xs">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Tab Selector: Email vs WhatsApp */}
          <div className="flex items-center bg-[#050914] p-0.5 rounded-lg border border-cyan-500/20">
            <button
              onClick={() => setActiveTab('email')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                activeTab === 'email'
                  ? 'bg-[#00f0ff]/20 text-[#00f0ff] font-semibold border border-[#00f0ff]/40 shadow-[0_0_8px_rgba(0,240,255,0.3)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Mail className="w-3 h-3" />
              <span>ইমেইল (Email)</span>
            </button>
            <button
              onClick={() => setActiveTab('whatsapp')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                activeTab === 'whatsapp'
                  ? 'bg-emerald-500/25 text-emerald-400 font-semibold border border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-3 h-3 text-emerald-400" />
              <span>হোয়াটসঅ্যাপ (WhatsApp)</span>
            </button>
          </div>
        </div>

        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-500/30 hidden xs:inline">
          DISPATCH_ACTIVE
        </span>
      </div>

      {/* Target Fields */}
      <div className="p-3 sm:p-4 border-b border-cyan-500/15 bg-[#050a16] space-y-2 text-xs">
        {activeTab === 'email' ? (
          <>
            <div className="flex items-center gap-2">
              <span className="w-16 font-mono text-[11px] text-cyan-400/90 uppercase">
                প্রাপক:
              </span>
              <input
                type="email"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="example@mail.com"
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#03060f] border border-cyan-500/25 text-slate-100 text-xs font-mono focus:outline-none focus:border-[#00f0ff]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 font-mono text-[11px] text-cyan-400/90 uppercase">
                বিষয়:
              </span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="ইমেইল বিষয়"
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#03060f] border border-cyan-500/25 text-slate-100 text-xs font-medium focus:outline-none focus:border-[#00f0ff]"
              />
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <span className="w-20 font-mono text-[11px] text-emerald-400/90 uppercase">
              ফোন নম্বর:
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+8801700000000 (খালি রাখলে যেকোনো চ্যাটে শেয়ার)"
              className="flex-1 px-3 py-1.5 rounded-lg bg-[#03060f] border border-emerald-500/30 text-emerald-200 text-xs font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>
        )}
      </div>

      {/* Message Body Area */}
      <div className="flex-1 p-3 sm:p-4 overflow-y-auto min-h-[160px] max-h-[300px] bg-[#02050e]">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={7}
          className="w-full h-full p-3 rounded-lg bg-[#050a17]/90 border border-cyan-500/25 text-slate-100 text-xs sm:text-sm font-sans leading-relaxed focus:outline-none focus:border-[#00f0ff] resize-none select-text"
          placeholder="বার্তার মূল অংশ এখানে লিখুন..."
        />
      </div>

      {/* Action Toolbar */}
      <div className="p-3 bg-[#080e1b] border-t border-cyan-500/25 flex flex-wrap items-center justify-between gap-2">
        {/* Copy Button */}
        <button
          onClick={handleCopyText}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-950/70 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/30 text-xs font-mono transition-colors cursor-pointer min-h-[36px]"
        >
          {isCopiedLocal || isCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300 font-semibold">কপি হয়েছে</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>কপি টেক্সট</span>
            </>
          )}
        </button>

        {/* Dispatch Actions */}
        <div className="flex items-center gap-2">
          {activeTab === 'email' ? (
            <>
              <button
                onClick={openGmail}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#ea4335]/20 hover:bg-[#ea4335]/30 text-red-300 border border-red-500/40 text-xs font-medium cursor-pointer transition-all min-h-[36px]"
                title="Gmail এ ওপেন করুন"
              >
                <ExternalLink className="w-3.5 h-3.5 text-red-400" />
                <span>Gmail-এ খুলুন</span>
              </button>
              <button
                onClick={openMailto}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-black font-semibold text-xs transition-all shadow-[0_0_12px_rgba(0,240,255,0.35)] cursor-pointer min-h-[36px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ইমেইল পাঠান</span>
              </button>
            </>
          ) : (
            <button
              onClick={openWhatsApp}
              className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-semibold text-xs transition-all shadow-[0_0_14px_rgba(16,185,129,0.4)] cursor-pointer min-h-[36px]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>হোয়াটসঅ্যাপে পাঠান</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
