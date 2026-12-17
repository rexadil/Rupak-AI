/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  AudioWaveform as WaveIcon,
  Code,
  Layers,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Copy,
  Check,
  Eye,
  EyeOff,
  Sparkles,
  FileCode,
  Presentation,
  Calendar,
  Mail,
  FileText,
  Activity,
  Terminal,
  X,
  AlertCircle,
  Loader2,
  HelpCircle,
  Smartphone,
} from 'lucide-react';
import { AudioVisualizer } from './AudioVisualizer';
import { CodePanel } from './holographic/CodePanel';
import { SlidePanel } from './holographic/SlidePanel';
import { PreviewPanel } from './holographic/PreviewPanel';
import { CalendarPanel } from './holographic/CalendarPanel';
import { MessageDraftPanel } from './holographic/MessageDraftPanel';
import { DeviceActionPanel } from './holographic/DeviceActionPanel';
import { HolographicDisplayData } from '../../shared/contracts/events';
import { VoiceState } from '../../shared/types/voice';

export type PanelViewMode = 'WAVEFORM' | 'CONTENT';

export interface RupakDynamicPanelProps {
  holographicData: HolographicDisplayData | null;
  isListening: boolean;
  voiceState: VoiceState;
  inputVolume: number;
  onToggleMic: () => void;
  onExpandFullscreen?: () => void;
  onCloseContent?: () => void;
  isExternallyHidden?: boolean;
  onToggleHidden?: (hidden: boolean) => void;
  onTriggerExample?: (command: string) => void;
  className?: string;
  viewMode?: PanelViewMode;
  onViewModeChange?: (mode: PanelViewMode) => void;
}

/**
 * Robust clipboard copy utility for dynamic panel
 */
async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    textarea.setAttribute('readonly', '');
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textarea);
    return successful;
  } catch {
    return false;
  }
}

/**
 * RUPAK SCIENTIFIC DYNAMIC MINI PANEL
 *
 * 1. Default / Normal State: Displays real-time Voice Waveform & Equalizer.
 * 2. Visual / Content State: Automatically transitions to display Code, Visualization,
 *    Slides, Telemetry Graphs, or Results when user says "কোড লিখে দাও", "দেখাও", "ভিজ্যুয়ালাইজ করো".
 * 3. Hidden State: Automatically collapses/hides when user says "হাইড করো", "লুকিয়ে রাখো", "বন্ধ করো".
 * 4. 100% Mobile-Friendly & Responsive across mobile, tablet, and desktop screens.
 */
export const RupakDynamicPanel: React.FC<RupakDynamicPanelProps> = ({
  holographicData,
  isListening,
  voiceState,
  inputVolume,
  onToggleMic,
  onExpandFullscreen,
  onCloseContent,
  isExternallyHidden = false,
  onToggleHidden,
  onTriggerExample,
  className = '',
  viewMode: controlledViewMode,
  onViewModeChange,
}) => {
  const [internalViewMode, setInternalViewMode] = useState<PanelViewMode>(
    controlledViewMode || (holographicData ? 'CONTENT' : 'WAVEFORM')
  );
  const activeViewMode = controlledViewMode !== undefined ? controlledViewMode : internalViewMode;

  const handleSetViewMode = (mode: PanelViewMode) => {
    setInternalViewMode(mode);
    if (onViewModeChange) onViewModeChange(mode);
  };

  const [isHidden, setIsHidden] = useState<boolean>(isExternallyHidden);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const copyTimerRef = useRef<NodeJS.Timeout | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);

  // Sync external hidden state if passed from parent
  useEffect(() => {
    setIsHidden(isExternallyHidden);
  }, [isExternallyHidden]);

  // Sync controlled view mode if passed from parent
  useEffect(() => {
    if (controlledViewMode) {
      setInternalViewMode(controlledViewMode);
    }
  }, [controlledViewMode]);

  // When new holographic data arrives (e.g., user asks "কোড লিখে দাও", "দেখাও", "ভিজ্যুয়ালাইজ করো"):
  // Automatically switch to CONTENT mode, reveal panel, and auto-scroll smoothly on mobile!
  useEffect(() => {
    if (holographicData) {
      handleSetViewMode('CONTENT');
      setIsHidden(false);
      if (onToggleHidden) onToggleHidden(false);

      // Mobile auto-scroll smoothly to panel
      setTimeout(() => {
        if (panelRef.current) {
          panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 100);
    }
  }, [holographicData, holographicData?.id]);

  const handleToggleHide = () => {
    const nextHidden = !isHidden;
    setIsHidden(nextHidden);
    if (onToggleHidden) onToggleHidden(nextHidden);
  };

  const handleCopyAll = async () => {
    if (!holographicData) return;
    let fullText = holographicData.content || '';
    if (holographicData.slides && holographicData.slides.length > 0) {
      fullText = holographicData.slides
        .map((s, idx) => `[Slide ${idx + 1}] ${s.title}\n${s.bullets.map((b) => `• ${b}`).join('\n')}`)
        .join('\n\n');
    }
    const success = await copyToClipboard(fullText);
    if (success) {
      setIsCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setIsCopied(false), 2000);
    }
  };

  // Helper for content type badge
  const getContentBadge = () => {
    if (!holographicData) return null;
    if (holographicData.status === 'clarification' || holographicData.isAmbiguous) {
      return {
        icon: <HelpCircle className="w-3.5 h-3.5 text-amber-300" />,
        label: 'স্পষ্টীকরণ',
        color: 'bg-amber-950/80 border-amber-500/40 text-amber-300',
      };
    }
    if (holographicData.status === 'loading' || holographicData.isLoading) {
      return {
        icon: <Loader2 className="w-3.5 h-3.5 text-[#00f0ff] animate-spin" />,
        label: 'প্রসেসিং',
        color: 'bg-cyan-950/80 border-cyan-500/40 text-cyan-300',
      };
    }
    if (holographicData.status === 'error') {
      return {
        icon: <AlertCircle className="w-3.5 h-3.5 text-rose-400" />,
        label: 'ত্রুটি',
        color: 'bg-rose-950/80 border-rose-500/40 text-rose-300',
      };
    }
    switch (holographicData.type) {
      case 'code':
        return {
          icon: <FileCode className="w-3.5 h-3.5 text-[#00f0ff]" />,
          label: holographicData.language?.toUpperCase() || 'CODE',
          color: 'bg-cyan-950/80 border-cyan-500/40 text-cyan-300',
        };
      case 'presentation':
        return {
          icon: <Presentation className="w-3.5 h-3.5 text-amber-400" />,
          label: 'স্লাইড ডেক',
          color: 'bg-amber-950/80 border-amber-500/40 text-amber-300',
        };
      case 'calendar':
        return {
          icon: <Calendar className="w-3.5 h-3.5 text-emerald-400" />,
          label: 'শিডিউল',
          color: 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300',
        };
      case 'message':
        return {
          icon: <Mail className="w-3.5 h-3.5 text-violet-400" />,
          label: 'মেসেজ ড্রাফট',
          color: 'bg-violet-950/80 border-violet-500/40 text-violet-300',
        };
      case 'website':
        return {
          icon: <Terminal className="w-3.5 h-3.5 text-[#00f0ff]" />,
          label: 'ওয়েব প্রিভিউ',
          color: 'bg-cyan-950/80 border-cyan-500/40 text-cyan-300',
        };
      case 'device_action':
        return {
          icon: <Smartphone className="w-3.5 h-3.5 text-[#00f0ff]" />,
          label: 'ডিভাইস কমান্ড',
          color: 'bg-cyan-950/80 border-cyan-500/40 text-cyan-300',
        };
      default:
        return {
          icon: <FileText className="w-3.5 h-3.5 text-sky-400" />,
          label: 'ডকুমেন্ট',
          color: 'bg-slate-900 border-slate-700 text-slate-300',
        };
    }
  };

  const badge = getContentBadge();

  // ==========================================================================
  // STATE 1: SLEEK COLLAPSED INDICATOR DURING PURE VOICE CONVERSATION
  // ==========================================================================
  if (isHidden) {
    return (
      <div
        id="rupak-dynamic-panel-hidden"
        className={`w-full max-w-full rounded-xl bg-[#070b12]/80 border border-[#00d4ff]/20 backdrop-blur-md px-3 py-1.5 text-slate-300 flex items-center justify-between gap-2 transition-all select-none ${className}`}
      >
        <button
          onClick={handleToggleHide}
          aria-label="হলোগ্রাফিক ও অডিও প্যানেল খুলুন"
          className="flex items-center gap-2 text-xs font-sans text-slate-300 hover:text-[#00f0ff] transition-colors cursor-pointer min-h-[44px]"
        >
          <WaveIcon className="w-3.5 h-3.5 text-[#00d4ff]" />
          <span>{holographicData ? holographicData.title : 'ভিজ্যুয়াল ও অডিও ডেক'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {holographicData && (
            <button
              onClick={() => {
                handleSetViewMode('CONTENT');
                setIsHidden(false);
                if (onToggleHidden) onToggleHidden(false);
              }}
              aria-label="ফলাফল দেখুন"
              className="px-3 py-1 rounded-lg bg-[#00d4ff]/15 border border-[#00f0ff]/40 text-xs font-sans text-[#00f0ff] hover:text-white transition-colors flex items-center gap-1.5 min-h-[44px] cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>দেখুন</span>
            </button>
          )}

          <button
            onClick={handleToggleHide}
            aria-label="প্যানেল প্রসারিত করুন"
            className="p-2 rounded-lg bg-[#0b1320] border border-[#00d4ff]/20 text-slate-300 hover:text-[#00f0ff] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // STATE 2: ACTIVE DYNAMIC MINI PANEL (Normal Waveform OR Visual Content)
  // ==========================================================================
  return (
    <div
      ref={panelRef}
      id="rupak-dynamic-panel"
      className={`w-full max-w-full rounded-2xl bg-[#080d16]/95 border border-[#00d4ff]/30 backdrop-blur-xl text-slate-200 shadow-[inset_0_1px_1px_rgba(0,240,255,0.25),0_12px_36px_rgba(0,0,0,0.9)] flex flex-col transition-all select-none relative overflow-hidden ${className}`}
    >
      {/* Top Laser Accent Strip */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#00f0ff] to-transparent shadow-[0_0_10px_#00f0ff] opacity-80" />

      {/* ====================================================================
          PANEL HEADER: Dynamic Mode Tabs & Actions
          ==================================================================== */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[#0a101b]/90 border-b border-[#00d4ff]/20">
        {/* Dynamic Mode Switcher Tabs */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#05080e] border border-[#00d4ff]/20">
          {/* Tab 1: Voice Waveform & Equalizer */}
          <button
            onClick={() => handleSetViewMode('WAVEFORM')}
            aria-label="ভয়েস ওয়েভফর্ম ও ইকুলাইজার"
            className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewMode === 'WAVEFORM'
                ? 'bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/50 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <WaveIcon className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">ওয়েভফর্ম ও ইকুলাইজার</span>
            <span className="xs:hidden">ওয়েভফর্ম</span>
          </button>

          {/* Tab 2: Visual Content / Code / Result */}
          <button
            onClick={() => handleSetViewMode('CONTENT')}
            aria-label="কোড ও ভিজ্যুয়ালাইজেশন"
            className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewMode === 'CONTENT'
                ? 'bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/50 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">কোড ও রেজাল্ট</span>
            <span className="xs:hidden">রেজাল্ট</span>
            {holographicData && activeViewMode !== 'CONTENT' && (
              <span className="w-2 h-2 rounded-full bg-[#00f0ff] animate-ping" />
            )}
          </button>
        </div>

        {/* Panel Action Controls (Copy, Fullscreen, Hide) */}
        <div className="flex items-center gap-1">
          {activeViewMode === 'CONTENT' && holographicData && (
            <>
              {/* Copy All Button */}
              <button
                onClick={handleCopyAll}
                aria-label="কনটেন্ট কপি করুন"
                title="সম্পূর্ণ কনটেন্ট কপি"
                className={`min-h-[32px] px-2 py-1 rounded-md text-[11px] font-mono transition-all flex items-center gap-1 cursor-pointer ${
                  isCopied
                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/60'
                    : 'bg-[#111620] text-cyan-300 border border-[#00d4ff]/30 hover:border-[#00f0ff]/50'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="hidden sm:inline">কপি হয়েছে</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-cyan-300" />
                    <span className="hidden sm:inline">কপি</span>
                  </>
                )}
              </button>

              {/* Fullscreen Expand Button */}
              {onExpandFullscreen && (
                <button
                  onClick={onExpandFullscreen}
                  aria-label="ফুলস্ক্রিন হলোগ্রাফিক ডিসপ্লে"
                  title="ফুলস্ক্রিন উন্মুক্ত করুন"
                  className="min-h-[32px] min-w-[32px] p-1.5 rounded-md bg-[#111620] border border-[#00d4ff]/30 text-slate-300 hover:text-[#00f0ff] transition-colors flex items-center justify-center cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Close Content / Dismiss Button */}
              {onCloseContent && (
                <button
                  onClick={onCloseContent}
                  aria-label="কনটেন্ট বন্ধ করুন"
                  title="কনটেন্ট বন্ধ করে ওয়েভফর্মে ফিরুন"
                  className="min-h-[32px] min-w-[32px] p-1.5 rounded-md bg-[#111620] border border-rose-500/30 text-slate-400 hover:text-rose-300 transition-colors flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          {/* Hide / Collapse Panel Button */}
          <button
            onClick={handleToggleHide}
            aria-label="প্যানেল লুকিয়ে রাখুন (হাইড)"
            title="প্যানেল হাইড করুন"
            className="min-h-[32px] px-2 py-1 rounded-md bg-[#111620] border border-[#00d4ff]/30 text-slate-400 hover:text-white transition-colors flex items-center gap-1 text-[11px] font-mono cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
            <span className="hidden sm:inline">হাইড</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ====================================================================
          PANEL BODY: Dynamic View Content
          ==================================================================== */}
      <div className="p-2 sm:p-3 max-h-[440px] sm:max-h-[500px] min-h-0 overflow-y-auto scrollbar-thin">
        {/* VIEW 1: DYNAMIC SVG VOICE WAVEFORM & EQUALIZER */}
        {activeViewMode === 'WAVEFORM' && (
          <AudioVisualizer
            isListening={isListening}
            voiceState={voiceState}
            inputVolume={inputVolume}
            onToggleMic={onToggleMic}
            className="border-none shadow-none bg-transparent p-0"
          />
        )}

        {/* VIEW 2: VISUAL CONTENT / CODE / PRESENTATION / RESULT */}
        {activeViewMode === 'CONTENT' && (
          <div className="flex flex-col gap-2">
            {holographicData ? (
              <>
                {/* Content Header Badge & Title */}
                <div className="flex items-center justify-between gap-2 border-b border-[#00d4ff]/15 pb-2">
                  <div className="flex items-center gap-2 truncate">
                    {badge && (
                      <span
                        className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border shrink-0 ${badge.color}`}
                      >
                        {badge.icon}
                        <span className="font-semibold">{badge.label}</span>
                      </span>
                    )}
                    <h4 className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                      {holographicData.title}
                    </h4>
                  </div>
                  {holographicData.subtitle && (
                    <span className="text-[10px] font-mono text-cyan-400/80 truncate hidden sm:block">
                      // {holographicData.subtitle}
                    </span>
                  )}
                </div>

                {/* Specific Content Type Renderers */}
                <div className="rounded-xl overflow-hidden bg-[#04070e] border border-[#00d4ff]/20">
                  {/* STATE A: ACTIVE LOADING */}
                  {(holographicData.status === 'loading' || holographicData.isLoading) && (
                    <div className="p-6 flex flex-col items-center justify-center text-center gap-2">
                      <Loader2 className="w-8 h-8 text-[#00f0ff] animate-spin" />
                      <h5 className="text-xs font-semibold text-cyan-200">
                        {holographicData.title || 'ডাটা প্রস্তুত করা হচ্ছে...'}
                      </h5>
                      <p className="text-[11px] text-slate-400 font-mono">
                        // প্রসেসিং ও অপটিক্যাল বাফার সিনক্রোনাইজেশন চলছে...
                      </p>
                    </div>
                  )}

                  {/* STATE B: CLARIFICATION PROMPT */}
                  {!holographicData.isLoading && holographicData.status === 'clarification' && (
                    <div className="p-4 flex flex-col gap-3">
                      <div className="flex items-start gap-2.5">
                        <HelpCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <h5 className="text-xs font-semibold text-amber-200">
                            {holographicData.title || 'কী দেখতে চান নির্বাচন করুন'}
                          </h5>
                          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                            {holographicData.content || 'আপনি স্ক্রিনে ঠিক কোন বিষয়টি দেখতে চান? অনুগ্রহ করে বলুন অথবা নিচের যেকোনো অপশনে স্পর্শ করুন:'}
                          </p>
                        </div>
                      </div>

                      {/* Quick Option Buttons */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1">
                        {[
                          { label: '💻 কোড', cmd: 'কোড লিখে দাও' },
                          { label: '🔍 ওয়েব সার্চ', cmd: 'ওয়েব সার্চ করো' },
                          { label: '📑 স্লাইড ডেক', cmd: 'স্লাইড বানাও' },
                          { label: '📅 ক্যালেন্ডার', cmd: 'ক্যালেন্ডার দেখাও' },
                          { label: '✉️ ইমেইল', cmd: 'ইমেইল ড্রাফট করো' },
                          { label: '📊 টেলিমেট্রি', cmd: 'টেলিমেট্রি চার্ট' },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            onClick={() => onTriggerExample && onTriggerExample(opt.cmd)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0b1322] hover:bg-[#111f38] border border-cyan-500/25 hover:border-[#00f0ff]/60 text-xs text-cyan-200 font-mono transition-colors text-left cursor-pointer"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* STATE C: ERROR STATE */}
                  {!holographicData.isLoading && holographicData.status === 'error' && (
                    holographicData.type === 'device_action' ? (
                      <DeviceActionPanel
                        title={holographicData.title}
                        content={holographicData.content || ''}
                        status="error"
                        errorMessageBn={holographicData.errorMessageBn}
                        metadata={holographicData.metadata}
                      />
                    ) : (
                      <div className="p-4 flex flex-col items-center justify-center text-center gap-2 bg-rose-950/20 border border-rose-500/30 rounded-xl">
                        <AlertCircle className="w-6 h-6 text-rose-400" />
                        <h5 className="text-xs font-semibold text-rose-200">
                          {holographicData.title || 'ইন্টিগ্রেশন ত্রুটি'}
                        </h5>
                        <p className="text-xs text-slate-300 leading-relaxed max-w-sm">
                          {holographicData.errorMessageBn || holographicData.content}
                        </p>
                      </div>
                    )
                  )}

                  {/* STATE D: EMPTY STATE */}
                  {!holographicData.isLoading && holographicData.status === 'empty' && (
                    <div className="p-5 flex flex-col items-center justify-center text-center gap-1.5 text-slate-400">
                      <Sparkles className="w-5 h-5 text-cyan-400" />
                      <p className="text-xs text-slate-200 font-medium">কোনো ফলাফল পাওয়া যায়নি</p>
                      <p className="text-[11px] text-slate-400">
                        {holographicData.content || 'অনুসন্ধান বা কমান্ড পরিবর্তন করে আবার চেষ্টা করুন।'}
                      </p>
                    </div>
                  )}

                  {/* STATE E: NORMAL CONTENT VIEWS */}
                  {!holographicData.isLoading &&
                    holographicData.status !== 'loading' &&
                    holographicData.status !== 'clarification' &&
                    holographicData.status !== 'error' &&
                    holographicData.status !== 'empty' && (
                      <>
                        {holographicData.type === 'device_action' && (
                          <DeviceActionPanel
                            title={holographicData.title}
                            content={holographicData.content || ''}
                            status={holographicData.status}
                            errorMessageBn={holographicData.errorMessageBn}
                            metadata={holographicData.metadata}
                          />
                        )}

                        {holographicData.type === 'code' && (
                          <CodePanel
                            content={holographicData.content}
                            language={holographicData.language}
                          />
                        )}

                        {holographicData.type === 'presentation' && (
                          <SlidePanel
                            slides={holographicData.slides}
                            defaultContent={holographicData.content}
                          />
                        )}

                        {holographicData.type === 'calendar' && (
                          <CalendarPanel
                            defaultContent={holographicData.content}
                            events={holographicData.events}
                          />
                        )}

                        {holographicData.type === 'message' && (
                          <MessageDraftPanel
                            content={holographicData.content}
                            recipient={holographicData.metadata?.recipient}
                            subject={holographicData.metadata?.subject}
                            metadata={holographicData.metadata}
                          />
                        )}

                        {holographicData.type === 'website' && (
                          <PreviewPanel
                            previewUrl={holographicData.previewUrl}
                            previewHtml={holographicData.previewHtml}
                            defaultContent={holographicData.content}
                            title={holographicData.title}
                          />
                        )}

                        {(holographicData.type === 'document' || holographicData.type === 'general') && (
                          <div className="p-3 sm:p-4 text-xs font-sans text-slate-200 whitespace-pre-wrap leading-relaxed select-text">
                            {holographicData.content}
                          </div>
                        )}
                      </>
                    )}
                </div>
              </>
            ) : (
              /* No content yet prompt with quick trigger examples */
              <div className="py-5 px-3 flex flex-col items-center justify-center text-center gap-2 text-slate-400 bg-[#04070e] rounded-xl border border-dashed border-[#00d4ff]/25">
                <Sparkles className="w-5 h-5 text-[#00f0ff] animate-pulse" />
                <p className="text-xs text-slate-200 font-sans font-medium">
                  বর্তমানে কোনো ভিজ্যুয়াল কনটেন্ট ওপেন নেই
                </p>
                <p className="text-[11px] text-cyan-400/80 font-mono">
                  ভয়েসে বলুন অথবা নিচের বাটনটিতে স্পর্শ করুন:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
                  {[
                    { label: '🔍 ওয়েব সার্চ', cmd: 'ওয়েব সার্চ করো' },
                    { label: '✉️ ইমেইল', cmd: 'ইমেইল ড্রাফট করো' },
                    { label: '💬 হোয়াটসঅ্যাপ', cmd: 'হোয়াটসঅ্যাপ মেসেজ' },
                    { label: '💻 কোড দেখাও', cmd: 'কোড লিখে দাও' },
                    { label: '📑 স্লাইড ডেক', cmd: 'প্রেজেন্টেশন বানিয়ে দাও' },
                    { label: '📅 ক্যালেন্ডার', cmd: 'ক্যালেন্ডার দেখাও' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      onClick={() => {
                        if (onTriggerExample) {
                          onTriggerExample(item.cmd);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#00d4ff]/10 hover:bg-[#00d4ff]/20 text-[#00f0ff] border border-[#00f0ff]/30 text-[11px] font-mono transition-colors cursor-pointer min-h-[36px]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => handleSetViewMode('WAVEFORM')}
                  className="mt-2 px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer min-h-[36px]"
                >
                  <WaveIcon className="w-3.5 h-3.5 text-cyan-400" />
                  <span>ওয়েভফর্মে ফিরে যান</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
