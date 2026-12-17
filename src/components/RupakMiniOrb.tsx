/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Mic, MicOff, Maximize2, Move } from 'lucide-react';
import { VoiceState } from '../../shared/types/voice';

export interface MiniOrbPosition {
  x: number;
  y: number;
}

export function clampMiniOrbOffset(
  offset: MiniOrbPosition,
  viewportWidth: number,
  viewportHeight: number
): MiniOrbPosition {
  // Anchored bottom-right (20px inset). Negative x moves left; negative y moves up.
  const minX = -Math.max(0, viewportWidth - 260);
  const maxX = 12;
  const minY = -Math.max(0, viewportHeight - 104);
  const maxY = 12;
  return {
    x: Math.max(minX, Math.min(maxX, offset.x)),
    y: Math.max(minY, Math.min(maxY, offset.y)),
  };
}

interface RupakMiniOrbProps {
  voiceState: VoiceState;
  inputVolume: number;
  outputVolume: number;
  isMicActive: boolean;
  isMuted: boolean;
  hasBufferedDisplay: boolean;
  onRestore: () => void;
  onToggleMic: () => void;
}

/**
 * RUPAK FLOATING MINI-ORB (Minimize Mode)
 *
 * - Draggable bottom-right floating HUD capsule
 * - Keeps WebSocket session, microphone stream, playback & holographicData alive
 * - Displays live audio-reactive orb pulse, "রূপক" label, Mic toggle, and Restore button (>= 44px hitboxes)
 */
export const RupakMiniOrb: React.FC<RupakMiniOrbProps> = ({
  voiceState,
  inputVolume,
  outputVolume,
  isMicActive,
  isMuted,
  hasBufferedDisplay,
  onRestore,
  onToggleMic,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [offset, setOffset] = useState<MiniOrbPosition>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragOriginRef = useRef({ pointerX: 0, pointerY: 0, startX: 0, startY: 0 });

  const effectiveState: VoiceState =
    isMuted && voiceState !== 'SPEAKING' && voiceState !== 'WAITING_APPROVAL'
      ? 'MUTED'
      : voiceState;

  const activeVolume = useMemo(() => {
    const vol = effectiveState === 'SPEAKING' ? outputVolume : inputVolume;
    return Math.max(0, Math.min(1, vol));
  }, [effectiveState, inputVolume, outputVolume]);

  const orbTheme = useMemo(() => {
    switch (effectiveState) {
      case 'SPEAKING':
      case 'LISTENING':
        return {
          accent: '#00d4ff',
          aura: 'rgba(0, 212, 255, 0.48)',
          statusBn: effectiveState === 'SPEAKING' ? 'বলছে' : 'শুনছে',
        };
      case 'THINKING':
      case 'TOOL_RUNNING':
      case 'CONNECTING':
      case 'RECONNECTING':
        return {
          accent: '#f5a623',
          aura: 'rgba(245, 166, 35, 0.44)',
          statusBn: effectiveState === 'TOOL_RUNNING' ? 'চলছে' : 'ভাবছে',
        };
      case 'WAITING_APPROVAL':
      case 'ERROR':
      case 'INTERRUPTED':
        return {
          accent: '#ff3344',
          aura: 'rgba(255, 51, 68, 0.44)',
          statusBn: effectiveState === 'WAITING_APPROVAL' ? 'অনুমতি' : 'ত্রুটি',
        };
      case 'MUTED':
        return {
          accent: '#64748b',
          aura: 'rgba(100, 116, 139, 0.22)',
          statusBn: 'মিউট',
        };
      case 'IDLE':
      default:
        return {
          accent: '#00d4ff',
          aura: 'rgba(0, 212, 255, 0.24)',
          statusBn: isMicActive ? 'সক্রিয়' : 'প্রস্তুত',
        };
    }
  }, [effectiveState, isMicActive]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;

    isDraggingRef.current = true;
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = moveEvent.clientX - dragOriginRef.current.pointerX;
      const dy = moveEvent.clientY - dragOriginRef.current.pointerY;
      setOffset(
        clampMiniOrbOffset(
          {
            x: dragOriginRef.current.startX + dx,
            y: dragOriginRef.current.startY + dy,
          },
          window.innerWidth,
          window.innerHeight
        )
      );
    };

    const handlePointerUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  return (
    <motion.div
      id="rupak-floating-mini-orb"
      data-orb-state={effectiveState}
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
      onPointerDown={handlePointerDown}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        boxShadow: `0 12px 32px rgba(0, 0, 0, 0.78), 0 0 24px ${orbTheme.aura}`,
      }}
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 p-2 pr-2.5 rounded-full bg-[#0a0e14]/95 border border-[#00d4ff]/30 backdrop-blur-xl select-none touch-none cursor-grab active:cursor-grabbing"
    >
      {/* Live Pulsing Plasma Mini-Orb */}
      <div
        className="relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 overflow-hidden"
        style={{
          background: `radial-gradient(circle at 38% 32%, ${orbTheme.accent}66 0%, #06101a 72%, #030508 100%)`,
          border: `1.5px solid ${orbTheme.accent}`,
        }}
      >
        {!shouldReduceMotion && effectiveState !== 'MUTED' && (
          <motion.div
            animate={{
              scale: [1, 1.15 + activeVolume * 0.25, 1],
              opacity: [0.45, 0.9, 0.45],
            }}
            transition={{
              duration: effectiveState === 'SPEAKING' || effectiveState === 'TOOL_RUNNING' ? 1.0 : 2.1,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${orbTheme.aura} 0%, transparent 72%)`,
            }}
          />
        )}
        <img
          src="/assets/rupak_core_logo.png"
          alt="রূপক"
          className="relative z-10 w-7 h-7 object-contain rounded-full"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Label & Quiet Live Status */}
      <div className="flex flex-col min-w-[54px] pr-1">
        <div className="flex items-center gap-1">
          <span className="text-xs font-semibold text-slate-100 leading-tight whitespace-nowrap">
            রূপক
          </span>
          <Move className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
        </div>
        <span className="text-[11px] text-slate-400 leading-tight whitespace-nowrap">
          {orbTheme.statusBn}
          {hasBufferedDisplay ? ' · প্যানেল' : ''}
        </span>
      </div>

      {/* Mic Toggle Button (>= 44px touch target) */}
      <button
        id="btn-mini-orb-mic"
        type="button"
        onClick={onToggleMic}
        aria-label={isMicActive ? 'মাইক্রোফোন বন্ধ করুন' : 'মাইক্রোফোন চালু করুন'}
        title={isMicActive ? 'মাইক বন্ধ' : 'মাইক চালু'}
        className={`min-h-[44px] min-w-[44px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
          isMicActive
            ? 'bg-[#ff3344]/85 hover:bg-[#ff3344] border-[#ff4d6d]/60 text-white'
            : 'bg-[#05070b] hover:border-[#00d4ff]/50 border-slate-700 text-slate-200'
        }`}
      >
        {isMicActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>

      {/* Restore Full HUD Button (>= 44px touch target) */}
      <button
        id="btn-mini-orb-restore"
        type="button"
        onClick={onRestore}
        aria-label="পূর্ণ স্ক্রিনে ফিরুন"
        title="সম্পূর্ণ স্ক্রিন খুলুন"
        className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-[#0099cc] hover:bg-[#00b4d8] border border-[#00d4ff]/50 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>বড় করুন</span>
      </button>
    </motion.div>
  );
};
