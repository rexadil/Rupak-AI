/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { VoiceState } from '../../shared/types/voice';

interface RupakCoreProps {
  state: VoiceState;
  inputVolume: number;
  outputVolume: number;
  onClick: () => void;
  onInterrupt?: () => void;
  isMicActive: boolean;
  isMuted?: boolean;
  className?: string;
}

/**
 * RUPAK PLASMA / GLASS ORB — Hybrid Sky + J.A.R.V.I.S. Core
 *
 * Living, fluid, audio-reactive orb smoothly morphing across all 8 states:
 * IDLE, LISTENING, THINKING, SPEAKING, TOOL_RUNNING, WAITING_APPROVAL, ERROR, MUTED
 * (with seamless support for CONNECTING, INTERRUPTED, RECONNECTING).
 */
export const RupakCore: React.FC<RupakCoreProps> = ({
  state,
  inputVolume,
  outputVolume,
  onClick,
  onInterrupt,
  isMicActive,
  isMuted = false,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();

  const effectiveState: VoiceState = isMuted && state !== 'SPEAKING' && state !== 'WAITING_APPROVAL'
    ? 'MUTED'
    : state;

  const activeVolume = useMemo(() => {
    const vol = effectiveState === 'SPEAKING' ? outputVolume : inputVolume;
    return Math.max(0, Math.min(1, vol));
  }, [effectiveState, inputVolume, outputVolume]);

  const orbScale = useMemo(() => {
    if (shouldReduceMotion) return 1.0;
    if (effectiveState === 'MUTED') return 0.96;
    if (effectiveState === 'SPEAKING') return 1.02 + activeVolume * 0.14;
    if (effectiveState === 'LISTENING') return 1.0 + activeVolume * 0.11;
    if (effectiveState === 'THINKING' || effectiveState === 'TOOL_RUNNING') return 1.03;
    if (effectiveState === 'WAITING_APPROVAL') return 1.04;
    return 1.0;
  }, [effectiveState, activeVolume, shouldReduceMotion]);

  const profile = useMemo(() => {
    switch (effectiveState) {
      case 'LISTENING':
        return {
          labelBn: activeVolume > 0.08 ? 'শুনছি...' : 'বলুন, রূপক শুনছে',
          accent: '#00d4ff',
          secondary: '#00f0ff',
          aura: 'rgba(0, 212, 255, 0.36)',
          coreBg:
            'radial-gradient(circle at 38% 32%, rgba(112, 243, 255, 0.42) 0%, rgba(0, 212, 255, 0.24) 40%, rgba(3, 18, 32, 0.92) 82%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(0, 240, 255, 0.45)',
          textColor: 'text-[#00f0ff]',
          pulseSpeed: 1.8,
        };
      case 'SPEAKING':
        return {
          labelBn: 'রূপক কথা বলছে — থামাতে স্পর্শ করুন',
          accent: '#00f0ff',
          secondary: '#38bdf8',
          aura: 'rgba(0, 240, 255, 0.45)',
          coreBg:
            'radial-gradient(circle at 42% 34%, rgba(186, 230, 253, 0.50) 0%, rgba(0, 212, 255, 0.32) 38%, rgba(4, 24, 42, 0.92) 80%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(0, 240, 255, 0.65)',
          textColor: 'text-[#70f3ff]',
          pulseSpeed: 1.1,
        };
      case 'THINKING':
        return {
          labelBn: 'চিন্তা করছি...',
          accent: '#f5a623',
          secondary: '#00d4ff',
          aura: 'rgba(245, 166, 35, 0.32)',
          coreBg:
            'radial-gradient(circle at 38% 32%, rgba(251, 191, 36, 0.40) 0%, rgba(245, 166, 35, 0.22) 42%, rgba(28, 18, 6, 0.92) 82%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(245, 166, 35, 0.55)',
          textColor: 'text-[#fbbf24]',
          pulseSpeed: 1.3,
        };
      case 'TOOL_RUNNING':
        return {
          labelBn: 'ডিভাইস কমান্ড চলছে...',
          accent: '#f5a623',
          secondary: '#fbbf24',
          aura: 'rgba(245, 166, 35, 0.38)',
          coreBg:
            'radial-gradient(circle at 40% 34%, rgba(253, 224, 71, 0.38) 0%, rgba(245, 166, 35, 0.26) 44%, rgba(30, 18, 5, 0.94) 82%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(245, 166, 35, 0.65)',
          textColor: 'text-[#f5a623]',
          pulseSpeed: 0.95,
        };
      case 'WAITING_APPROVAL':
        return {
          labelBn: 'অনুমতি প্রয়োজন',
          accent: '#ff3344',
          secondary: '#f5a623',
          aura: 'rgba(255, 51, 68, 0.38)',
          coreBg:
            'radial-gradient(circle at 40% 32%, rgba(255, 107, 129, 0.42) 0%, rgba(255, 51, 68, 0.26) 42%, rgba(32, 6, 12, 0.94) 82%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(255, 51, 68, 0.65)',
          textColor: 'text-[#ff4d6d]',
          pulseSpeed: 1.15,
        };
      case 'ERROR':
      case 'INTERRUPTED':
        return {
          labelBn: effectiveState === 'ERROR' ? 'সংযোগ বা সিস্টেম ত্রুটি' : 'কথা থামানো হয়েছে',
          accent: '#ff3344',
          secondary: '#991b1b',
          aura: 'rgba(255, 51, 68, 0.30)',
          coreBg:
            'radial-gradient(circle at 40% 34%, rgba(248, 113, 113, 0.34) 0%, rgba(255, 51, 68, 0.20) 44%, rgba(26, 6, 10, 0.94) 84%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(255, 51, 68, 0.5)',
          textColor: 'text-rose-400',
          pulseSpeed: 2.2,
        };
      case 'MUTED':
        return {
          labelBn: 'মাইক্রোফোন মিউট',
          accent: '#64748b',
          secondary: '#334155',
          aura: 'rgba(100, 116, 139, 0.14)',
          coreBg:
            'radial-gradient(circle at 38% 32%, rgba(148, 163, 184, 0.22) 0%, rgba(51, 65, 85, 0.20) 45%, rgba(10, 14, 20, 0.95) 85%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(148, 163, 184, 0.22)',
          textColor: 'text-slate-400',
          pulseSpeed: 4.5,
        };
      case 'CONNECTING':
      case 'RECONNECTING':
        return {
          labelBn: effectiveState === 'CONNECTING' ? 'সংযুক্ত হচ্ছে...' : 'পুনরায় সংযুক্ত হচ্ছে...',
          accent: '#f5a623',
          secondary: '#00d4ff',
          aura: 'rgba(245, 166, 35, 0.25)',
          coreBg:
            'radial-gradient(circle at 40% 35%, rgba(0, 212, 255, 0.28) 0%, rgba(245, 166, 35, 0.20) 45%, rgba(8, 14, 24, 0.95) 85%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: 'rgba(245, 166, 35, 0.45)',
          textColor: 'text-amber-300',
          pulseSpeed: 1.6,
        };
      case 'IDLE':
      default:
        return {
          labelBn: isMicActive ? 'শুনতে প্রস্তুত' : 'শুরু করতে স্পর্শ করুন',
          accent: '#00d4ff',
          secondary: '#006688',
          aura: isMicActive ? 'rgba(0, 212, 255, 0.24)' : 'rgba(0, 212, 255, 0.14)',
          coreBg:
            'radial-gradient(circle at 38% 32%, rgba(0, 212, 255, 0.28) 0%, rgba(0, 119, 153, 0.18) 44%, rgba(6, 12, 20, 0.94) 84%, rgba(3, 5, 8, 0.98) 100%)',
          ringColor: isMicActive ? 'rgba(0, 212, 255, 0.35)' : 'rgba(0, 212, 255, 0.18)',
          textColor: isMicActive ? 'text-cyan-300' : 'text-slate-400',
          pulseSpeed: 3.6,
        };
    }
  }, [effectiveState, activeVolume, isMicActive]);

  const handlePress = () => {
    if (effectiveState === 'SPEAKING' && onInterrupt) {
      onInterrupt();
      return;
    }
    onClick();
  };

  return (
    <div
      id="rupak-core-instrument"
      data-orb-state={effectiveState}
      className={`relative flex flex-col items-center justify-center select-none ${className}`}
    >
      {/* Ambient Plasma Halo Field */}
      <div className="relative flex items-center justify-center w-[210px] h-[210px] sm:w-[260px] sm:h-[260px] md:w-[290px] md:h-[290px]">
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  scale: [1, 1.07 + activeVolume * 0.16, 1],
                  opacity: [0.55, 0.88, 0.55],
                }
          }
          transition={{
            duration: profile.pulseSpeed,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute -inset-6 rounded-full blur-3xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${profile.aura} 0%, transparent 70%)`,
          }}
        />

        {/* Subtle Fluid Secondary Energy Lobe */}
        {!shouldReduceMotion && effectiveState !== 'MUTED' && (
          <motion.div
            animate={{
              rotate: effectiveState === 'THINKING' || effectiveState === 'TOOL_RUNNING' ? -360 : 360,
              scale: 1 + activeVolume * 0.08,
            }}
            transition={{
              rotate: { duration: effectiveState === 'TOOL_RUNNING' ? 5 : 14, repeat: Infinity, ease: 'linear' },
              scale: { type: 'spring', stiffness: 220, damping: 20 },
            }}
            className="absolute inset-4 rounded-full pointer-events-none animate-plasma-morph opacity-70"
            style={{
              background: `conic-gradient(from 0deg, transparent 0%, ${profile.accent}45 28%, transparent 56%, ${profile.secondary}40 82%, transparent 100%)`,
              filter: 'blur(12px)',
            }}
          />
        )}

        {/* Acoustic Pulse Wavefront Ring on Active Audio / Approval */}
        {!shouldReduceMotion &&
          (effectiveState === 'SPEAKING' ||
            effectiveState === 'LISTENING' ||
            effectiveState === 'TOOL_RUNNING' ||
            effectiveState === 'WAITING_APPROVAL') && (
            <motion.div
              animate={{
                scale: effectiveState === 'LISTENING' ? [1.14, 0.96] : [0.98, 1.24 + activeVolume * 0.15],
                opacity: effectiveState === 'LISTENING' ? [0.1, 0.55] : [0.65, 0],
              }}
              transition={{
                duration: effectiveState === 'SPEAKING' ? 1.15 : 1.5,
                repeat: Infinity,
                ease: 'easeOut',
              }}
              className="absolute inset-5 rounded-full pointer-events-none"
              style={{
                border: `1.5px solid ${profile.accent}`,
              }}
            />
          )}

        {/* Main Interactive Living Glass & Plasma Orb */}
        <motion.button
          id="rupak-core-activator"
          type="button"
          onClick={handlePress}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
          whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
          animate={{ scale: orbScale }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          aria-label={profile.labelBn}
          className="relative z-10 w-[164px] h-[164px] sm:w-[196px] sm:h-[196px] md:w-[216px] md:h-[216px] rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d4ff] min-h-[48px] min-w-[48px] flex items-center justify-center overflow-hidden transition-colors duration-300"
          style={{
            background: profile.coreBg,
            border: `1px solid ${profile.ringColor}`,
            boxShadow: `0 0 42px ${profile.aura}, inset 0 1px 2px rgba(255,255,255,0.28), inset 0 -18px 36px rgba(3,5,8,0.88)`,
            backdropFilter: 'blur(20px)',
          }}
        >
          {/* Living Fluid Plasma Swirl Layer Inside Glass */}
          <div
            className={`absolute inset-3 rounded-full pointer-events-none transition-opacity duration-500 ${
              effectiveState === 'MUTED' ? 'opacity-25' : 'opacity-85 animate-plasma-morph'
            }`}
            style={{
              background: `radial-gradient(circle at ${50 + activeVolume * 12}% ${
                44 - activeVolume * 10
              }%, ${profile.secondary}66 0%, ${profile.accent}24 46%, transparent 74%)`,
              filter: 'blur(8px)',
            }}
          />

          {/* Subtle Embedded Brand Mark */}
          <div className="relative z-20 flex flex-col items-center justify-center pointer-events-none select-none">
            <img
              src="/assets/rupak_core_logo.png"
              alt="RUPAK"
              className={`w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-full transition-all duration-300 ${
                effectiveState === 'MUTED' ? 'opacity-35 grayscale' : 'opacity-90'
              }`}
              style={{
                filter:
                  effectiveState === 'MUTED'
                    ? 'none'
                    : `drop-shadow(0 0 18px ${profile.aura})`,
              }}
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Optical Glass Specular Crescent */}
          <div className="absolute top-2.5 left-7 right-7 h-10 rounded-full bg-gradient-to-b from-white/25 via-white/5 to-transparent pointer-events-none z-30" />
        </motion.button>
      </div>

      {/* Minimal, Natural State Label (Zero Mechanical Jargon / Zero Pill Clutter) */}
      <div
        id="rupak-telemetry-readout"
        className="mt-2 flex items-center justify-center gap-2 text-xs sm:text-sm font-sans font-medium tracking-wide"
      >
        <span className={profile.textColor}>{profile.labelBn}</span>
      </div>
    </div>
  );
};
