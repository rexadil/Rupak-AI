/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  RefreshCw,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ArrowRight,
  LifeBuoy,
} from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

/**
 * RUPAK SCIENTIFIC ERROR BOUNDARY & SAFEGUARD
 *
 * User-friendly, culturally respectful Bengali error interface:
 * - Dignified Bengali language & reassuring polite tone ("আপনি" honorific)
 * - In-place 'Retry' (পুনরায় চেষ্টা করুন) recovery without full browser reload
 * - Reassuring explanation: user data & memories remain 100% safe
 * - J.A.R.V.I.S. / Arc Reactor cybernetic safety containment design
 * - 100% responsive, mobile-first touch targets (>= 48px)
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    errorInfo: null,
    showDetails: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[RUPAK ErrorBoundary] Intercepted runtime exception:', error, errorInfo);
    this.setState({ errorInfo });
  }

  /**
   * In-place state recovery to give the UI an immediate chance to re-render
   */
  private handleRetry = (): void => {
    if (this.props.onReset) {
      try {
        this.props.onReset();
      } catch (e) {
        console.warn('[ErrorBoundary] onReset callback error:', e);
      }
    }
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetSession = (): void => {
    try {
      sessionStorage.clear();
      localStorage.removeItem('rupak_transient_cache');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  private toggleDetails = (): void => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div
          id="rupak-error-boundary-screen"
          className="min-h-screen w-full bg-[#05070b] text-slate-100 flex items-center justify-center p-3 sm:p-6 font-sans relative overflow-x-hidden"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 30%, rgba(0, 212, 255, 0.10) 0%, rgba(5, 7, 11, 0.98) 75%)`,
          }}
        >
          {/* Subtle Ambient HUD Scanline */}
          <div className="absolute inset-0 pointer-events-none hud-scanline opacity-60" />

          {/* J.A.R.V.I.S. Styled Safety Interlock Container */}
          <div className="relative z-10 w-full max-w-lg bg-[#090e17]/95 border border-[#00d4ff]/35 rounded-2xl p-5 sm:p-8 shadow-[0_0_50px_rgba(0,212,255,0.18),inset_0_1px_1px_rgba(0,240,255,0.3)] backdrop-blur-2xl">
            {/* Top Security & Status Bar */}
            <div className="flex items-center justify-between pb-3.5 border-b border-[#00d4ff]/20 mb-4 sm:mb-5">
              <div className="flex items-center gap-2 text-cyan-400">
                <ShieldAlert className="w-5 h-5 text-[#00f0ff] animate-pulse" />
                <span className="font-mono text-xs tracking-widest uppercase font-semibold text-cyan-200">
                  RUPAK // SAFEGUARD_RECOVERY
                </span>
              </div>
              <span className="font-mono text-[10px] text-cyan-500/70 bg-[#05080e] px-2 py-0.5 rounded border border-[#00d4ff]/20">
                STATUS: PROTECTED
              </span>
            </div>

            {/* Core Dignified Bengali Message */}
            <div className="space-y-3 mb-6">
              <h2 className="text-lg sm:text-xl font-semibold text-slate-100 tracking-tight font-sans">
                সিস্টেমে সাময়িক বিঘ্ন ঘটেছে
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-sans">
                রূপকের ইন্টারফেসে সাময়িক অপ্রত্যাশিত সমস্যা তৈরি হয়েছে। তবে অনুগ্রহ করে নিশ্চিন্ত থাকুন—আপনার কথোপকথন, সংরক্ষিত মেমোরি এবং সেটিংস সম্পূর্ণ নিরাপদ রয়েছে।
              </p>
              <div className="p-3 rounded-xl bg-[#00d4ff]/10 border border-[#00d4ff]/25 text-xs text-cyan-200 flex items-start gap-2.5">
                <LifeBuoy className="w-4 h-4 text-[#00f0ff] shrink-0 mt-0.5" />
                <span>
                  নিচের <strong>‘পুনরায় চেষ্টা করুন (Retry)’</strong> বা <strong>‘পুনরায় লোড (RELOAD)’</strong> বোতামে চাপ দিয়ে রূপককে আগের সক্রিয় অবস্থায় ফিরিয়ে আনুন।
                </span>
              </div>
            </div>

            {/* Primary Action Buttons (Touch Target >= 48px) */}
            <div className="flex flex-col gap-2.5 sm:gap-3 mb-5">
              {/* Main Recovery Button: Retry (পুনরায় চেষ্টা করুন) */}
              <button
                id="btn-error-retry"
                onClick={this.handleRetry}
                aria-label="রূপকের ইন্টারফেস পুনরায় চালু করার চেষ্টা করুন"
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#00b4d8] via-[#0096c7] to-[#0077b6] hover:from-[#00f0ff] hover:to-[#0096c7] text-slate-950 font-semibold text-xs sm:text-sm font-mono tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,212,255,0.4)] transition-all cursor-pointer select-none active:scale-[0.98]"
              >
                <RefreshCw className="w-4 h-4 text-slate-950" />
                <span>পুনরায় চেষ্টা করুন (RETRY)</span>
                <ArrowRight className="w-4 h-4 text-slate-950" />
              </button>

              {/* Secondary Actions: Full Reload & Session Reset */}
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <button
                  id="btn-error-reload"
                  onClick={this.handleReload}
                  aria-label="ব্রাউজার পৃষ্ঠা পুনরায় লোড করুন"
                  className="min-h-[46px] px-3 py-2 rounded-xl bg-[#0f1725] hover:bg-[#162238] border border-[#00d4ff]/30 hover:border-[#00f0ff]/50 text-cyan-300 font-mono text-xs tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#00f0ff]" />
                  <span>পুনরায় লোড (RELOAD)</span>
                </button>

                <button
                  id="btn-error-reset"
                  onClick={this.handleResetSession}
                  aria-label="সেশন রিসেট করুন"
                  className="min-h-[46px] px-3 py-2 rounded-xl bg-[#0f1725] hover:bg-[#162238] border border-slate-700 hover:border-slate-500 text-slate-300 font-mono text-xs tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  <span>সেশন রিস্টার্ট</span>
                </button>
              </div>
            </div>

            {/* Diagnostic Details Toggle */}
            <div className="pt-3 border-t border-slate-800/80">
              <button
                onClick={this.toggleDetails}
                aria-label="কারিগরি ডায়াগনস্টিক তথ্য প্রদর্শন করুন"
                className="w-full min-h-[44px] flex items-center justify-between text-left text-xs font-mono text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
              >
                <span>কারিগরি তথ্য (DIAGNOSTIC TRACE)</span>
                {this.state.showDetails ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {this.state.showDetails && (
                <div className="mt-2 p-3 bg-[#04070e] border border-cyan-900/40 rounded-xl text-[11px] font-mono text-cyan-300/90 overflow-x-auto max-h-48 scrollbar-thin">
                  <div className="font-semibold mb-1 text-rose-300">
                    {this.state.error?.name}: {this.state.error?.message}
                  </div>
                  {this.state.error?.stack && (
                    <pre className="whitespace-pre-wrap text-[10px] text-slate-400 font-mono">
                      {this.state.error.stack}
                    </pre>
                  )}
                </div>
              )}
            </div>

            {/* Founder Attribution */}
            <div className="mt-4 pt-2 text-center text-[10px] font-mono text-slate-500">
              RUPAK AI PLATFORM • ARCHITECTURE BY 𝐑𝐄χ
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

