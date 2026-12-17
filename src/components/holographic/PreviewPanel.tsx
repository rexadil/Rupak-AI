/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Globe, ExternalLink, RefreshCw, ShieldCheck, Code, Eye } from 'lucide-react';

interface PreviewPanelProps {
  previewUrl?: string;
  previewHtml?: string;
  defaultContent?: string;
  title?: string;
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  previewUrl = 'https://nexus.rupak.internal/preview',
  previewHtml,
  defaultContent,
  title = 'ওয়েবসাইট প্রিভিউ',
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'source'>('preview');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const rawHtml = previewHtml || defaultContent || '';

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full bg-[#030712]/90 rounded-lg border border-[#00f0ff]/25 overflow-hidden font-sans">
      {/* Browser Bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#09111e]/90 border-b border-[#00f0ff]/20 gap-2 shrink-0">
        {/* URL Pill */}
        <div className="flex-1 flex items-center justify-between gap-2 px-3 py-1 bg-[#05070b] border border-cyan-500/20 rounded-md text-xs font-mono text-slate-300 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate text-[11px] text-cyan-200">
              {previewUrl}
            </span>
          </div>
          {previewUrl?.startsWith('http') && (
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[10px] text-cyan-400 hover:text-[#00f0ff] shrink-0 font-sans font-medium"
              title="ব্রাউজারে সরাসরি খুলুন"
            >
              <span>খুলুন</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* View Mode Switcher & Reload */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setViewMode(viewMode === 'preview' ? 'source' : 'preview')}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-cyan-300 border border-[#00f0ff]/30 text-[10px] font-mono transition-colors cursor-pointer"
            title="সোর্স ও প্রিভিউ পরিবর্তন"
          >
            {viewMode === 'preview' ? (
              <>
                <Code className="w-3 h-3" />
                <span>সোর্স</span>
              </>
            ) : (
              <>
                <Eye className="w-3 h-3" />
                <span>প্রিভিউ</span>
              </>
            )}
          </button>

          <button
            onClick={handleRefresh}
            className={`p-1 rounded bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-cyan-300 border border-[#00f0ff]/30 transition-transform cursor-pointer ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            title="রিফ্রেশ"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Viewport Content */}
      <div className="flex-1 p-3 overflow-y-auto min-h-0 bg-[#050914] scrollbar-thin">
        {viewMode === 'preview' ? (
          <div className="w-full min-h-full rounded border border-cyan-500/15 p-4 bg-[#0a0f1d] text-slate-100 shadow-inner flex flex-col">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-cyan-500/20 shrink-0">
              <div>
                <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest">
                  // OPTICAL_SURFACE // LIVE_VIEW
                </span>
                <h4 className="text-base font-semibold text-white">{title}</h4>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                HTTPS_SECURE
              </span>
            </div>

            {rawHtml ? (
              rawHtml.includes('<') && rawHtml.includes('>') ? (
                <div
                  className="prose prose-invert prose-sm max-w-none text-slate-200 flex-1 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(rawHtml) }}
                />
              ) : (
                <div className="p-4 rounded-lg bg-[#070e1c] border border-cyan-500/25 text-slate-200 text-xs sm:text-sm font-sans leading-relaxed whitespace-pre-wrap select-text flex-1">
                  {rawHtml}
                </div>
              )
            ) : (
              <div className="space-y-4 flex-1 flex flex-col justify-center">
                <div className="p-4 rounded-lg bg-cyan-950/20 border border-cyan-500/30 flex items-center justify-between">
                  <div>
                    <h5 className="text-sm font-semibold text-cyan-200">
                      রূপক অপটিক্যাল ওয়েব পোর্টাল
                    </h5>
                    <p className="text-xs text-slate-400 mt-1">
                      স্ট্যাটিক ও ডায়নামিক উপাদানসমূহ সফলভাবে প্রস্তুত হয়েছে।
                    </p>
                  </div>
                  <Globe className="w-8 h-8 text-[#00f0ff]/60" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded bg-slate-900/60 border border-slate-800">
                    <span className="text-[10px] font-mono text-cyan-400">LATENCY</span>
                    <p className="text-sm font-semibold text-white font-mono mt-0.5">14 ms</p>
                  </div>
                  <div className="p-3 rounded bg-slate-900/60 border border-slate-800">
                    <span className="text-[10px] font-mono text-cyan-400">STATUS</span>
                    <p className="text-sm font-semibold text-emerald-400 font-mono mt-0.5">200 OK</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <pre className="p-3 bg-[#03060f] rounded border border-cyan-500/20 text-xs font-mono text-slate-300 whitespace-pre-wrap select-text">
            {rawHtml || '<!-- No direct HTML source provided -->'}
          </pre>
        )}
      </div>
    </div>
  );
};

function sanitizeBasicHtml(content: string): string {
  // Strip dangerous script/iframe/object tags, event handlers, and javascript: protocols
  return content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
    .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '')
    .replace(/\son\w+\s*=/gi, ' data-blocked=')
    .replace(/javascript\s*:/gi, 'blocked-javascript:');
}
