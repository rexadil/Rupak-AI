/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  Minus,
  Cpu,
  Layers,
  Sparkles,
  Terminal,
  Presentation,
  Globe,
  Calendar,
  Mail,
  FileCode,
  FileText,
  Shield,
  MessageSquare,
  Share2,
  ExternalLink,
  AlertCircle,
  Loader2,
  HelpCircle,
  Search,
  Smartphone,
} from 'lucide-react';
import { HolographicDisplayData } from '../../shared/contracts/events';
import { CodePanel } from './holographic/CodePanel';
import { SlidePanel } from './holographic/SlidePanel';
import { PreviewPanel } from './holographic/PreviewPanel';
import { CalendarPanel } from './holographic/CalendarPanel';
import { MessageDraftPanel } from './holographic/MessageDraftPanel';
import { DeviceActionPanel } from './holographic/DeviceActionPanel';

export type HoloPresetKey =
  | 'search'
  | 'email'
  | 'whatsapp'
  | 'code'
  | 'slides'
  | 'calendar'
  | 'telemetry';

interface HolographicDisplayProps {
  data: HolographicDisplayData | null;
  onClose: () => void;
  isOpen: boolean;
  onSelectPreset?: (category: HoloPresetKey) => void;
  onDirectSearch?: (query: string) => void;
}

interface HoloErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface HoloErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

export class HoloErrorBoundary extends React.Component<HoloErrorBoundaryProps, HoloErrorBoundaryState> {
  constructor(props: HoloErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): HoloErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[HoloErrorBoundary] Caught panel rendering exception:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-3 bg-[#0a0508]/95 rounded-lg border border-rose-500/40 w-full">
          <div className="p-3 rounded-full bg-rose-500/10 border border-rose-500/40 text-rose-400">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div className="max-w-md">
            <h4 className="text-sm font-semibold text-rose-200">
              {this.props.fallbackTitle || 'প্যানেল রেন্ডারিংয়ে ত্রুটি ঘটেছে'}
            </h4>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              কনটেন্ট লোড করার সময় একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।
            </p>
            {this.state.error?.message && (
              <span className="inline-block mt-2 px-2.5 py-1 rounded bg-rose-950/80 border border-rose-800 text-[10px] font-mono text-rose-300">
                // ERROR: {this.state.error.message}
              </span>
            )}
          </div>
          {this.props.onReset && (
            <button
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onReset?.();
              }}
              className="mt-2 px-3 py-1.5 rounded-lg bg-[#141b2b] hover:bg-[#1a243a] border border-cyan-500/30 text-xs font-mono text-cyan-300 transition-colors cursor-pointer"
            >
              পুনরায় চেষ্টা করুন
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Robust clipboard copy utility with fallback for iframes and non-secure contexts
 */
async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  // 1. Modern navigator.clipboard API
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn('[HolographicDisplay] navigator.clipboard write failed, trying fallback:', err);
    }
  }

  // 2. Offscreen textarea fallback (works across iframe sandboxes)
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
  } catch (err) {
    console.error('[HolographicDisplay] All clipboard copy strategies failed:', err);
    return false;
  }
}

/**
 * HOLOGRAPHIC DISPLAY SYSTEM (Iron Man / J.A.R.V.I.S. Floating Glass HUD)
 *
 * - Optical glass floating projection chassis ("ভাসমান মিনি উইন্ডো")
 * - 1-Click Action Hub: Web Search, Email, WhatsApp, Code, Slides, Calendar, Telemetry
 * - Content-aware panels with real external actions (Search, Gmail, WhatsApp web dispatch)
 * - Scientific telemetry markings & corner brackets
 * - "Copy All" buffer pipeline with tactile feedback & clipboard fallback
 * - Responsive layout across mobile, tablet, and widescreen desktop
 */
export const HolographicDisplay: React.FC<HolographicDisplayProps> = ({
  data,
  onClose,
  isOpen,
  onSelectPreset,
  onDirectSearch,
}) => {
  const [isCopied, setIsCopied] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startX: number; startY: number }>({
    mouseX: 0,
    mouseY: 0,
    startX: 0,
    startY: 0,
  });
  const copyTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Clean state when data changes or panel closes
  useEffect(() => {
    setIsCopied(false);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [data?.id, isOpen]);

  // Clean state and trigger parent close
  const handleClose = useCallback(() => {
    setIsCopied(false);
    setIsMaximized(false);
    setIsMinimized(false);
    setDragOffset({ x: 0, y: 0 });
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    onClose();
  }, [onClose]);

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  // Desktop mouse dragging on header
  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || window.innerWidth < 640 || isMaximized || isMinimized) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('a')) return;

    isDraggingRef.current = true;
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: dragOffset.x,
      startY: dragOffset.y,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = moveEvent.clientX - dragStartRef.current.mouseX;
      const dy = moveEvent.clientY - dragStartRef.current.mouseY;
      const maxDeltaX = Math.max(100, (window.innerWidth - 300) / 2);
      const maxDeltaY = Math.max(100, (window.innerHeight - 200) / 2);
      const newX = Math.max(-maxDeltaX, Math.min(maxDeltaX, dragStartRef.current.startX + dx));
      const newY = Math.max(-maxDeltaY, Math.min(maxDeltaY, dragStartRef.current.startY + dy));
      setDragOffset({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  if (!isOpen || !data) return null;

  if (isMinimized) {
    return (
      <div
        id="rupak-holo-minimized-dock"
        className="fixed bottom-20 right-4 z-50 flex items-center gap-2 p-2 rounded-xl bg-[#070d18]/95 border border-[#00f0ff]/50 backdrop-blur-xl shadow-[0_0_25px_rgba(0,240,255,0.35)] animate-fade-in select-none"
        role="region"
        aria-label="মিনিমাইজড হলোগ্রাফিক প্যানেল"
      >
        <div className="flex items-center gap-2 px-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#00f0ff] animate-ping" />
          <span className="text-xs font-mono font-semibold text-cyan-200 truncate max-w-[150px] sm:max-w-[200px]">
            {data.title || 'হলোগ্রাফিক প্যানেল'}
          </span>
        </div>
        <button
          onClick={() => setIsMinimized(false)}
          className="p-1.5 rounded-lg bg-[#0e192c] hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-300 hover:text-white transition-colors cursor-pointer min-h-[32px] min-w-[32px] flex items-center justify-center"
          title="উইন্ডো রিস্টোর করুন"
          aria-label="প্যানেল রিস্টোর"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleClose}
          className="p-1.5 rounded-lg bg-[#0e192c] hover:bg-rose-950/60 border border-rose-500/30 text-rose-300 hover:text-white transition-colors cursor-pointer min-h-[32px] min-w-[32px] flex items-center justify-center"
          title="বন্ধ করুন"
          aria-label="প্যানেল বন্ধ"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // Synthesize and copy all content cleanly based on type
  const handleCopyAll = async () => {
    try {
      let textToCopy = data.content || '';

      if (data.type === 'presentation' && data.slides && data.slides.length > 0) {
        textToCopy = data.slides
          .map(
            (s, idx) =>
              `## স্লাইড ${idx + 1}: ${s.title}\n${s.bullets.map((b) => `- ${b}`).join('\n')}${
                s.notes ? `\n[স্পিকার নোট]: ${s.notes}` : ''
              }`
          )
          .join('\n\n---\n\n');
      } else if (data.type === 'calendar' && data.events && data.events.length > 0) {
        textToCopy = data.events
          .map(
            (e) =>
              `• ${e.date} | ${e.time}: ${e.title} (${e.location || 'Online'})${
                e.attendees ? ` [উপস্থিতি: ${e.attendees.join(', ')}]` : ''
              }`
          )
          .join('\n');
      } else if (data.type === 'message') {
        textToCopy = `প্রাপক: ${data.metadata?.recipient || 'N/A'}\nবিষয়: ${data.metadata?.subject || 'N/A'}\n\n${data.content}`;
      } else if (data.type === 'website') {
        textToCopy = `${data.title}\nURL: ${data.previewUrl || 'N/A'}\n\n${data.content || data.previewHtml || ''}`;
      }

      const success = await copyToClipboard(textToCopy);
      if (success) {
        setIsCopied(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setIsCopied(false), 2200);
      }
    } catch (e) {
      console.error('[HolographicDisplay] Copy failed:', e);
    }
  };

  // Get icon and tag based on holographic content type
  const getTypeBadge = () => {
    if (data.status === 'clarification' || data.isAmbiguous) {
      return {
        icon: <HelpCircle className="w-3.5 h-3.5 text-amber-300" />,
        label: 'CLARIFICATION',
        color: 'text-amber-300 border-amber-400/40 bg-amber-400/10',
      };
    }
    if (data.status === 'loading' || data.isLoading) {
      return {
        icon: <Loader2 className="w-3.5 h-3.5 text-[#00f0ff] animate-spin" />,
        label: 'PROCESSING',
        color: 'text-cyan-300 border-cyan-400/40 bg-cyan-400/10',
      };
    }
    if (data.status === 'error') {
      return {
        icon: <AlertCircle className="w-3.5 h-3.5 text-rose-400" />,
        label: 'INTEGRATION_STATUS',
        color: 'text-rose-400 border-rose-400/40 bg-rose-400/10',
      };
    }
    switch (data.type) {
      case 'code':
        return {
          icon: <FileCode className="w-3.5 h-3.5 text-[#00f0ff]" />,
          label: 'CODE_PROJECTOR',
          color: 'text-[#00f0ff] border-[#00f0ff]/40 bg-[#00f0ff]/10',
        };
      case 'presentation':
        return {
          icon: <Presentation className="w-3.5 h-3.5 text-amber-400" />,
          label: 'SLIDE_DECK_HOLO',
          color: 'text-amber-400 border-amber-400/40 bg-amber-400/10',
        };
      case 'website':
        return {
          icon: <Globe className="w-3.5 h-3.5 text-cyan-300" />,
          label: 'WEB_SEARCH_VIEWPORT',
          color: 'text-cyan-300 border-cyan-300/40 bg-cyan-300/10',
        };
      case 'calendar':
        return {
          icon: <Calendar className="w-3.5 h-3.5 text-emerald-400" />,
          label: 'SCHEDULE_MATRIX',
          color: 'text-emerald-400 border-emerald-400/40 bg-emerald-400/10',
        };
      case 'message':
        return {
          icon: <Mail className="w-3.5 h-3.5 text-sky-400" />,
          label: data.metadata?.channel === 'whatsapp' ? 'WHATSAPP_DISPATCH' : 'EMAIL_DISPATCH',
          color: data.metadata?.channel === 'whatsapp' ? 'text-emerald-400 border-emerald-400/40 bg-emerald-400/10' : 'text-sky-400 border-sky-400/40 bg-sky-400/10',
        };
      case 'document':
        return {
          icon: <FileText className="w-3.5 h-3.5 text-indigo-400" />,
          label: 'ডকুমেন্ট',
          color: 'text-indigo-400 border-indigo-400/40 bg-indigo-400/10',
        };
      case 'device_action':
        return {
          icon: <Smartphone className="w-3.5 h-3.5 text-[#00f0ff]" />,
          label: 'ডিভাইস কন্ট্রোল',
          color: 'text-[#00f0ff] border-[#00f0ff]/40 bg-[#00f0ff]/10',
        };
      default:
        return {
          icon: <Cpu className="w-3.5 h-3.5 text-[#00f0ff]" />,
          label: 'প্রজেকশন',
          color: 'text-[#00f0ff] border-[#00f0ff]/40 bg-[#00f0ff]/10',
        };
    }
  };

  const badge = getTypeBadge();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    if (onDirectSearch) {
      onDirectSearch(searchQuery.trim());
    } else {
      window.open(`https://www.google.com/search?q=${encodeURIComponent(searchQuery.trim())}`, '_blank');
    }
  };

  return (
    <div
      id="rupak-holographic-display-container"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/75 backdrop-blur-md pointer-events-auto transition-all animate-fade-in select-none"
      role="dialog"
      aria-modal="true"
      aria-label="হলোগ্রাফিক ডিসপ্লে প্যানেল"
      onClick={(e) => {
        // Close when clicking directly on backdrop
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      {/* ====================================================================
          1. AMBIENT PULSE CIRCLE LIGHTING (Smooth Arc Reactor / Repulsor Halo)
          ==================================================================== */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
        {/* Outer Rotating Concentric Arc 1 */}
        <div className="absolute w-[440px] sm:w-[660px] md:w-[860px] h-[440px] sm:h-[660px] md:h-[860px] rounded-full border border-[#00f0ff]/20 animate-holo-ring-slow [border-dasharray:10_16]" />

        {/* Inner Counter-Rotating Concentric Arc 2 */}
        <div className="absolute w-[340px] sm:w-[520px] md:w-[720px] h-[340px] sm:h-[520px] md:h-[720px] rounded-full border border-cyan-400/15 animate-holo-ring-reverse [border-dasharray:14_18]" />

        {/* Ambient Radial Soft Glow */}
        <div className="absolute w-[300px] sm:w-[460px] md:w-[620px] h-[300px] sm:h-[460px] md:h-[620px] rounded-full bg-gradient-to-tr from-[#00f0ff]/15 via-emerald-500/10 to-cyan-400/15 blur-[90px] animate-holo-pulse" />
      </div>

      {/* ====================================================================
          2. HOLOGRAPHIC OPTICAL GLASS & METAL CHASSIS
          ==================================================================== */}
      <div
        className={`relative w-full ${
          isMaximized
            ? 'h-[96vh] max-w-6xl'
            : 'max-w-md sm:max-w-xl md:max-w-3xl lg:max-w-4xl h-[82vh] min-h-[420px] sm:min-h-[500px] max-h-[88vh]'
        } flex flex-col glass-holographic bg-[#050914]/95 backdrop-blur-2xl rounded-t-2xl sm:rounded-2xl border border-[#00f0ff]/45 shadow-[0_0_50px_rgba(0,240,255,0.32),inset_0_1px_2px_rgba(0,240,255,0.4)] overflow-hidden transition-all duration-300 hud-scanline select-text animate-holo-float pb-[env(safe-area-inset-bottom,0px)]`}
        style={{
          boxShadow:
            '0 0 35px rgba(0, 240, 255, 0.3), 0 20px 50px rgba(0, 0, 0, 0.95), inset 0 1px 2px rgba(0, 240, 255, 0.45)',
          transform:
            !isMaximized && typeof window !== 'undefined' && window.innerWidth >= 640 && (dragOffset.x !== 0 || dragOffset.y !== 0)
              ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`
              : undefined,
        }}
      >
        {/* Mobile bottom-sheet drag handle */}
        <div className="w-10 h-1 rounded-full bg-cyan-400/40 mx-auto my-1.5 sm:hidden shrink-0" />
        {/* Tactical Corner Brackets (Iron Man HUD markers) */}
        <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#00f0ff] pointer-events-none z-30" />
        <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#00f0ff] pointer-events-none z-30" />
        <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#00f0ff] pointer-events-none z-30" />
        <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#00f0ff] pointer-events-none z-30" />

        {/* Ambient Top Laser Chamfer Line */}
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#00f0ff] to-transparent shrink-0 opacity-80" />

        {/* ====================================================================
            3. CNC MILLED TITANIUM BEZEL HEADER (Responsive Mobile / Desktop)
            ==================================================================== */}
        <header
          onMouseDown={handleHeaderMouseDown}
          className={`px-3 sm:px-5 py-2.5 bg-gradient-to-b from-[#0e1726]/95 via-[#0a101b]/95 to-[#060a12]/95 border-b border-[#00f0ff]/30 flex items-center justify-between gap-2 shrink-0 z-20 ${
            !isMaximized ? 'sm:cursor-grab sm:active:cursor-grabbing' : ''
          }`}
        >
          {/* Left: Status Tag & Title */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 max-w-[55%] xs:max-w-[65%] sm:max-w-[70%]">
            {/* Animated Holo Dot */}
            <div className="relative flex items-center justify-center shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]" />
              <span className="absolute w-4 h-4 rounded-full border border-[#00f0ff]/60 animate-ping" />
            </div>

            {/* Type badge */}
            <div
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border shrink-0 ${badge.color}`}
            >
              {badge.icon}
              <span className="font-semibold hidden xs:inline">{badge.label}</span>
            </div>

            {/* Title / Subtitle */}
            <div className="truncate">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-100 truncate tracking-wide">
                {data.title || 'হলোগ্রাফিক প্রজেকশন'}
              </h3>
              {data.subtitle && (
                <p className="text-[10px] text-cyan-400/80 font-sans truncate hidden sm:block">
                  {data.subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Right: Actions (Copy All, Minimize, Maximize, Close) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* "Copy All" Button */}
            <button
              id="btn-holo-copy-all"
              onClick={handleCopyAll}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-sans font-medium transition-all cursor-pointer min-h-[44px] ${
                isCopied
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                  : 'bg-[#00f0ff]/15 hover:bg-[#00f0ff]/25 text-[#00f0ff] border border-[#00f0ff]/40'
              }`}
              title="সম্পূর্ণ কন্টেন্ট কপি করুন"
              aria-label="কপি বাটন"
            >
              {isCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[11px] font-semibold">কপি হয়েছে</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[11px] font-semibold hidden xs:inline">কপি</span>
                </>
              )}
            </button>

            {/* Minimize to Floating Dock Toggle */}
            <button
              onClick={() => setIsMinimized(true)}
              className="p-1.5 rounded-lg bg-[#060a12] hover:bg-[#0e1726] border border-cyan-500/20 text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="মিনিমাইজ করুন"
              aria-label="উইন্ডো মিনিমাইজ"
            >
              <Minus className="w-4 h-4" />
            </button>

            {/* Maximize / Restore Toggle (Desktop only) */}
            <button
              onClick={() => setIsMaximized(!isMaximized)}
              className="p-1.5 rounded-lg bg-[#060a12] hover:bg-[#0e1726] border border-cyan-500/20 text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer min-h-[44px] min-w-[44px] items-center justify-center hidden sm:flex"
              title={isMaximized ? 'ছোট করুন' : 'বড় করুন'}
              aria-label="উইন্ডো আকার পরিবর্তন"
            >
              {isMaximized ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {/* Close Button */}
            <button
              id="btn-holo-close"
              onClick={handleClose}
              className="p-1.5 rounded-lg bg-[#060a12] hover:bg-rose-950/40 border border-cyan-500/20 hover:border-rose-500/50 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="বন্ধ করুন (Esc)"
              aria-label="হলোগ্রাফিক ডিসপ্লে বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* ====================================================================
            3b. INTERACTIVE PRESET SWITCHER (Search, Email, WhatsApp, Code, Slides)
            ==================================================================== */}
        {onSelectPreset && (
          <div className="px-3 sm:px-5 py-2 bg-[#060b17] border-b border-[#00d4ff]/20 flex items-center gap-1.5 overflow-x-auto scrollbar-none text-xs select-none">
            <span className="text-[10px] font-mono text-cyan-400/80 uppercase tracking-wider shrink-0 mr-1 hidden xs:inline">
              HUD_MODES:
            </span>

            {/* Web Search */}
            <button
              onClick={() => onSelectPreset('search')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                data.type === 'website'
                  ? 'bg-cyan-500/25 border border-cyan-400 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                  : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-cyan-200'
              }`}
            >
              <Search className="w-3 h-3 text-[#00f0ff]" />
              <span>ওয়েব সার্চ</span>
            </button>

            {/* Email */}
            <button
              onClick={() => onSelectPreset('email')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                data.type === 'message' && data.metadata?.channel !== 'whatsapp'
                  ? 'bg-sky-500/25 border border-sky-400 text-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.3)]'
                  : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-sky-200'
              }`}
            >
              <Mail className="w-3 h-3 text-sky-400" />
              <span>ইমেইল</span>
            </button>

            {/* WhatsApp */}
            <button
              onClick={() => onSelectPreset('whatsapp')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                data.metadata?.channel === 'whatsapp'
                  ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                  : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-emerald-200'
              }`}
            >
              <MessageSquare className="w-3 h-3 text-emerald-400" />
              <span>হোয়াটসঅ্যাপ</span>
            </button>

            {/* Code */}
            <button
              onClick={() => onSelectPreset('code')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                data.type === 'code'
                  ? 'bg-cyan-500/25 border border-cyan-400 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                  : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-cyan-200'
              }`}
            >
              <FileCode className="w-3 h-3 text-[#00f0ff]" />
              <span>কোড</span>
            </button>

            {/* Slides */}
            <button
              onClick={() => onSelectPreset('slides')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                data.type === 'presentation'
                  ? 'bg-amber-500/25 border border-amber-400 text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                  : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-amber-200'
              }`}
            >
              <Presentation className="w-3 h-3 text-amber-400" />
              <span>স্লাইড</span>
            </button>

            {/* Calendar */}
            <button
              onClick={() => onSelectPreset('calendar')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                data.type === 'calendar'
                  ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                  : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-emerald-200'
              }`}
            >
              <Calendar className="w-3 h-3 text-emerald-400" />
              <span>ক্যালেন্ডার</span>
            </button>

              {/* Telemetry */}
              <button
                onClick={() => onSelectPreset('telemetry')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-sans transition-colors shrink-0 cursor-pointer min-h-[40px] ${
                  data.type === 'document'
                    ? 'bg-indigo-500/25 border border-indigo-400 text-indigo-200'
                    : 'bg-[#0a1222] border border-cyan-500/20 text-slate-300 hover:text-indigo-200'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                <span>ডকুমেন্ট</span>
              </button>
            </div>
        )}

        {/* Live Search Input Bar (When in Search / Website view mode) */}
        {data.type === 'website' && (
          <form
            onSubmit={handleSearchSubmit}
            className="px-3 sm:px-5 py-2 bg-[#040813] border-b border-[#00d4ff]/20 flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="যেকোনো কিছু লিখুন ও রিয়েলটাইম সার্চ করুন... (उदा. 'কৃত্রিম বুদ্ধিমত্তা বাংলাদেশ')"
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#081020] border border-cyan-500/30 text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-[#00f0ff]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-black font-semibold text-xs transition-colors cursor-pointer shrink-0"
            >
              অনুসন্ধান
            </button>
          </form>
        )}

        {/* ====================================================================
            4. HOLOGRAPHIC CONTENT VIEWPORT (Responsive min-h-0)
            ==================================================================== */}
        <div className="flex-1 p-2 sm:p-3 overflow-hidden flex flex-col min-h-0 bg-gradient-to-b from-[#050a16] via-[#02050e] to-[#040814]">
          <HoloErrorBoundary fallbackTitle="হলোগ্রাফিক কনটেন্ট রেন্ডারিং ত্রুটি">
            {/* STATE A: ACTIVE LOADING STATE */}
            {(data.status === 'loading' || data.isLoading) && (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-3 bg-[#03060f]/95 rounded-lg border border-cyan-500/30">
                <div className="relative flex items-center justify-center">
                  <Loader2 className="w-10 h-10 text-[#00f0ff] animate-spin" />
                  <span className="absolute w-14 h-14 rounded-full border border-cyan-400/30 animate-ping pointer-events-none" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-cyan-200">
                    {data.title || 'ডাটা প্রস্তুত করা হচ্ছে...'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 font-mono">
                    // অপটিক্যাল বাফার ও অ্যালগরিদম প্রসেসিং চলছে...
                  </p>
                </div>
              </div>
            )}

            {/* STATE B: AMBIGUOUS CLARIFICATION PROMPT */}
            {!data.isLoading && data.status === 'clarification' && (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-4 bg-[#03060f]/95 rounded-lg border border-amber-500/40 overflow-y-auto w-full scrollbar-thin">
                <div className="p-3 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
                  <HelpCircle className="w-8 h-8 animate-pulse" />
                </div>
                <div className="max-w-md">
                  <h4 className="text-sm sm:text-base font-semibold text-amber-200">
                    {data.title || 'হলোগ্রাফিক প্রজেকশন // স্পষ্টীকরণ প্রয়োজন'}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                    {data.content || 'আপনি স্ক্রিনে ঠিক কোন বিষয়টি দেখতে চান? অনুগ্রহ করে বলুন অথবা নিচের যেকোনো অপশনে স্পর্শ করুন:'}
                  </p>
                </div>

                {/* Clarification Quick Presets */}
                <div className="flex flex-wrap items-center justify-center gap-2 max-w-lg mt-1">
                  {[
                    { key: 'code', label: '💻 কোড ভিউয়ার', sub: 'পাইথন / টাইপস্ক্রিপ্ট' },
                    { key: 'search', label: '🔍 ওয়েব সার্চ', sub: 'গুগল ও ডাকডাকগো' },
                    { key: 'slides', label: '📑 স্লাইড ডেক', sub: 'প্রেজেন্টেশন' },
                    { key: 'calendar', label: '📅 ক্যালেন্ডার', sub: 'শিডিউল ও ইভেন্ট' },
                    { key: 'email', label: '✉️ ইমেইল ড্রাফট', sub: 'জিমেইল ও খসড়া' },
                    { key: 'telemetry', label: '📊 টেলিমেট্রি', sub: 'পারফরম্যান্স গ্রাফ' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      onClick={() => onSelectPreset && onSelectPreset(item.key as HoloPresetKey)}
                      className="flex flex-col items-start p-2.5 rounded-xl bg-[#081224] hover:bg-[#0c1a35] border border-cyan-500/30 hover:border-[#00f0ff] text-left transition-all cursor-pointer min-w-[130px] group shadow-[0_0_10px_rgba(0,240,255,0.1)]"
                    >
                      <span className="text-xs font-semibold text-cyan-200 group-hover:text-[#00f0ff]">
                        {item.label}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {item.sub}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* STATE C: ERROR STATE */}
            {!data.isLoading && data.status === 'error' && (
              data.type === 'device_action' ? (
                <DeviceActionPanel
                  title={data.title}
                  content={data.content || ''}
                  status="error"
                  errorMessageBn={data.errorMessageBn}
                  metadata={data.metadata}
                />
              ) : (
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-3 bg-[#0a0508]/95 rounded-lg border border-rose-500/40 overflow-y-auto w-full scrollbar-thin">
                  <div className="p-3 rounded-full bg-rose-500/10 border border-rose-500/40 text-rose-400">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <div className="max-w-md">
                    <h4 className="text-sm sm:text-base font-semibold text-rose-200">
                      {data.title || 'ইন্টিগ্রেশন বা সার্ভিস ত্রুটি'}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                      {data.errorMessageBn || data.content || 'সার্ভিসটি এই মুহূর্তে সম্পন্ন করা যায়নি।'}
                    </p>
                    {data.subtitle && (
                      <span className="inline-block mt-2 px-2.5 py-1 rounded bg-rose-950/80 border border-rose-800 text-[10px] font-mono text-rose-300">
                        {data.subtitle}
                      </span>
                    )}
                  </div>
                  {onSelectPreset && (
                    <button
                      onClick={() => onSelectPreset('telemetry')}
                      className="mt-2 px-3 py-1.5 rounded-lg bg-[#141b2b] hover:bg-[#1a243a] border border-cyan-500/30 text-xs font-sans text-cyan-300 transition-colors cursor-pointer min-h-[44px]"
                    >
                      ফিরে যান
                    </button>
                  )}
                </div>
              )
            )}

            {/* STATE D: EMPTY STATE */}
            {!data.isLoading &&
              (data.status === 'empty' ||
                (data.status !== 'clarification' &&
                  data.status !== 'error' &&
                  !data.content?.trim() &&
                  (!data.slides || data.slides.length === 0) &&
                  (!data.events || data.events.length === 0) &&
                  !data.previewHtml?.trim() &&
                  !data.previewUrl)) && (
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-3 bg-[#03060f]/95 rounded-lg border border-cyan-500/25 w-full">
                  <Sparkles className="w-8 h-8 text-cyan-400/70" />
                  <div className="max-w-md">
                    <h4 className="text-sm font-semibold text-cyan-200">
                      {data.title || 'কোনো ফলাফল পাওয়া যায়নি'}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {data.content ||
                        'এই অনুরোধের জন্য বর্তমানে কোনো ডেটা রেকর্ড নেই। অন্য কোনো অনুসন্ধান বা কমান্ড দিয়ে চেষ্টা করুন।'}
                    </p>
                  </div>
                </div>
              )}

            {/* STATE E: NORMAL CONTENT VIEWS */}
            {!data.isLoading &&
              data.status !== 'clarification' &&
              data.status !== 'error' &&
              data.status !== 'empty' &&
              (Boolean(data.content?.trim()) ||
                (data.slides && data.slides.length > 0) ||
                (data.events && data.events.length > 0) ||
                Boolean(data.previewHtml?.trim()) ||
                Boolean(data.previewUrl)) && (
                <>
                  {(() => {
                    const rawType = (data.type || '').toString().toLowerCase().trim();
                    const isDeviceAction = rawType === 'device_action';
                    const isCode =
                      rawType === 'code' ||
                      rawType === 'script' ||
                      rawType === 'python' ||
                      rawType === 'typescript' ||
                      rawType === 'javascript';
                    const isPres =
                      rawType === 'presentation' ||
                      rawType === 'slides' ||
                      rawType === 'slide' ||
                      rawType === 'deck';
                    const isWeb =
                      rawType === 'website' ||
                      rawType === 'web' ||
                      rawType === 'search' ||
                      rawType === 'url' ||
                      rawType === 'preview';
                    const isCal =
                      rawType === 'calendar' ||
                      rawType === 'schedule' ||
                      rawType === 'events' ||
                      rawType === 'event';
                    const isMsg =
                      rawType === 'message' ||
                      rawType === 'email' ||
                      rawType === 'mail' ||
                      rawType === 'whatsapp' ||
                      rawType === 'draft';

                    if (isDeviceAction) {
                      return (
                        <DeviceActionPanel
                          title={data.title}
                          content={data.content || ''}
                          status={data.status}
                          errorMessageBn={data.errorMessageBn}
                          metadata={data.metadata}
                        />
                      );
                    }
                    if (isCode) {
                      return (
                        <CodePanel
                          content={data.content || ''}
                          language={data.language || 'typescript'}
                          onCopy={handleCopyAll}
                          isCopied={isCopied}
                        />
                      );
                    }
                    if (isPres) {
                      return (
                        <SlidePanel
                          slides={data.slides}
                          defaultContent={data.content}
                          onCopy={handleCopyAll}
                        />
                      );
                    }
                    if (isWeb) {
                      return (
                        <PreviewPanel
                          previewUrl={data.previewUrl}
                          previewHtml={data.previewHtml}
                          defaultContent={data.content}
                          title={data.title}
                        />
                      );
                    }
                    if (isCal) {
                      return (
                        <CalendarPanel
                          events={data.events}
                          defaultContent={data.content}
                          onCopy={handleCopyAll}
                        />
                      );
                    }
                    if (isMsg) {
                      return (
                        <MessageDraftPanel
                          content={data.content || ''}
                          recipient={data.metadata?.recipient}
                          subject={data.metadata?.subject}
                          metadata={data.metadata}
                          onCopy={handleCopyAll}
                          isCopied={isCopied}
                        />
                      );
                    }
                    return (
                      <div className="flex-1 min-h-0 p-3 sm:p-4 rounded-lg bg-[#03060f] border border-cyan-500/25 overflow-y-auto text-slate-200 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap select-text font-sans scrollbar-thin">
                        {data.content || 'কোনো নথি কনটেন্ট পাওয়া যায়নি।'}
                      </div>
                    );
                  })()}
                </>
              )}
          </HoloErrorBoundary>
        </div>

        {/* Clean Minimal Footer */}
        <footer className="px-4 py-2 bg-[#05080e]/95 border-t border-[#00f0ff]/15 flex items-center justify-between gap-2 text-xs text-slate-400 shrink-0 select-none">
          <span className="text-[#f5a623] font-medium">RUPAK · 𝐑𝐄χ</span>
          <span className="font-mono text-[11px] tabular-nums">
            {new Date(data.timestamp).toLocaleTimeString('bn-BD', { timeZone: 'Asia/Dhaka' })}
          </span>
        </footer>
      </div>
    </div>
  );
};
