/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export type LogoVariant = 'default' | 'metallic' | 'monochrome' | 'illuminated' | 'core';

interface RupakLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'display';
  variant?: LogoVariant;
  showLabel?: boolean;
  className?: string;
  isAnimated?: boolean;
}

/**
 * AUTHENTIC RUPAK SCIENTIFIC LOGO EMBLEM
 *
 * Direct vector translation of the uploaded RUPAK identity:
 * - Multi-faceted machined chrome/gunmetal 'R' monogram with beveled ridges
 * - Left downward-pointing chisel blade with specular spine
 * - Aerodynamic upper crescent blade loop
 * - Kinetic curved trailing scythe/wing leg
 * - Vertical surgical lancet axis with top ruby-crimson laser pip & bottom spearhead
 * - Luminous central cyan/emerald reactor core eye with concentric collet
 * - Concentric precision measurement rings with lateral emerald LED guides (090° & 270°)
 * - Futuristic RUPAK letterforms with flanking crimson diamonds ◆ রূপক ◆
 */
export const RupakLogo: React.FC<RupakLogoProps> = ({
  size = 'md',
  variant = 'default',
  showLabel = true,
  className = '',
  isAnimated = false,
}) => {
  const dimensions = {
    xs: { box: 24, text: 'text-[11px]', sub: 'text-[8px]', code: 'SYS.01', rounded: 'rounded-md' },
    sm: { box: 34, text: 'text-xs', sub: 'text-[9px]', code: 'SYS.01', rounded: 'rounded-lg' },
    md: { box: 44, text: 'text-sm', sub: 'text-[10px]', code: 'SYS.01', rounded: 'rounded-xl' },
    lg: { box: 56, text: 'text-base', sub: 'text-xs', code: 'V2.5-SCI', rounded: 'rounded-xl' },
    xl: { box: 72, text: 'text-xl', sub: 'text-sm', code: 'V2.5-SCI', rounded: 'rounded-2xl' },
    display: { box: 112, text: 'text-3xl', sub: 'text-base', code: 'INSTRUMENT-01', rounded: 'rounded-3xl' },
  }[size];

  // Optical & structural styling palettes
  const getTheme = () => {
    switch (variant) {
      case 'metallic':
        return {
          chassis: 'bg-gradient-to-b from-[#1c2734] via-[#101823] to-[#080d14]',
          border: 'border-slate-600/60 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_6px_20px_rgba(0,0,0,0.85)]',
          textColor: 'text-slate-100',
          reactorGlow: '#38bdf8',
          rubyNode: '#e11d48',
        };
      case 'monochrome':
        return {
          chassis: 'bg-[#080d14]',
          border: 'border-slate-800 shadow-none',
          textColor: 'text-slate-200',
          reactorGlow: '#94a3b8',
          rubyNode: '#cbd5e1',
        };
      case 'illuminated':
        return {
          chassis: 'bg-gradient-to-b from-[#063324]/80 via-[#091b22]/90 to-[#04080c]',
          border: 'border-emerald-500/60 shadow-[inset_0_1px_2px_rgba(16,185,129,0.4),0_0_20px_rgba(16,185,129,0.35)]',
          textColor: 'text-emerald-300',
          reactorGlow: '#00e5ff',
          rubyNode: '#f42a41',
        };
      case 'core':
        return {
          chassis: 'bg-[#060a0f]',
          border: 'border-emerald-500/40 shadow-[inset_0_1px_2px_rgba(255,255,255,0.15),0_8px_24px_rgba(0,0,0,0.9)]',
          textColor: 'text-slate-100',
          reactorGlow: '#00e5ff',
          rubyNode: '#f42a41',
        };
      case 'default':
      default:
        return {
          chassis: 'bg-gradient-to-b from-[#111c26] via-[#09121a] to-[#04070a]',
          border: 'border-slate-700/70 shadow-[inset_0_1px_1px_rgba(255,255,255,0.18),0_8px_24px_rgba(0,0,0,0.9)]',
          textColor: 'text-slate-100',
          reactorGlow: '#00e5ff',
          rubyNode: '#f42a41',
        };
    }
  };

  const theme = getTheme();

  return (
    <div
      id="rupak-scientific-mark"
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      {/* Precision Engineered Mark Vessel */}
      <div
        className={`relative flex items-center justify-center ${dimensions.rounded} border ${theme.chassis} ${theme.border} overflow-hidden shrink-0 transition-all duration-300`}
        style={{ width: dimensions.box, height: dimensions.box }}
      >
        {/* Specular Liquid-Chrome Reflection Arch */}
        <div className="absolute top-0 inset-x-0 h-[38%] bg-gradient-to-b from-white/[0.22] to-transparent pointer-events-none z-10" />

        {/* Direct Authentic Uploaded Logo Image */}
        <img
          src="/assets/rupak_core_logo.png"
          alt="RUPAK"
          className={`w-full h-full object-cover rounded-[inherit] pointer-events-none select-none ${isAnimated ? 'animate-pulse' : ''}`}
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Precision Typography Identifier */}
      {showLabel && (
        <div className="flex flex-col justify-center leading-none">
          <div className="flex items-center gap-1.5">
            <span className={`font-semibold tracking-wide ${theme.textColor} font-sans ${dimensions.text}`}>
              রূপক
            </span>
            <span className="px-1.5 py-0.5 rounded-[4px] text-[8px] font-mono font-semibold bg-[#004d38]/40 text-emerald-400 border border-emerald-500/30 tracking-widest uppercase">
              {dimensions.code}
            </span>
          </div>
          <div className="flex items-center gap-1 mt-0.5">
            <span className={`text-slate-400 font-mono uppercase tracking-widest ${dimensions.sub}`}>
              RUPAK
            </span>
            <span className="text-[8px] text-slate-500 font-mono">::</span>
            <span className="text-[8px] text-emerald-500 font-semibold font-mono">𝐑𝐄χ</span>
          </div>
        </div>
      )}
    </div>
  );
};
