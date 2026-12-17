/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * RUPAK Iron Man / J.A.R.V.I.S. Scientific HUD Visual Tokens
 *
 * Defines the high-end cinematic Stark Mark / J.A.R.V.I.S. aesthetic:
 * - Background: Near-black with deep cosmic blue undertone (#05070b → #0a0e14)
 * - Primary Accent: Arc Reactor Cyan / Electric Blue (#00d4ff, #00f0ff)
 * - Secondary Accent: Warm Stark Gold / Amber (#f5a623) + Soft Energy Pulse Red (#ff3344)
 * - Metals: Brushed Titanium + Dark Stark Alloy (#111620, #1a2230, #2a364a)
 * - Glow: Arc Reactor holographic pulse + collimated energy scan lines
 * - Glass: Holographic heads-up display (HUD) glass with subtle optical scan-lines
 */

export const RUPAK_VISUAL_TOKENS = {
  colors: {
    // Environment & Structural Frame (Near-black with subtle blue)
    environment: {
      void: '#030508',
      canvas: '#05070b',
      chassis: '#0a0e14',
      surface: '#0e141d',
      frameMilled: '#111620',
      frameHighlight: '#1a2230',
      alloyDark: '#111620',
      alloyMedium: '#1a2230',
      alloyLight: '#2a364a',
      borderSubtle: 'rgba(0, 212, 255, 0.12)',
      borderMetallic: 'rgba(148, 163, 184, 0.20)',
      borderActive: 'rgba(0, 240, 255, 0.60)',
    },

    // Primary Identity: Arc Reactor Cyan / Electric Blue
    arcCyan: {
      deep: '#004866',
      standard: '#0099cc',
      electric: '#00d4ff',
      luminous: '#00f0ff',
      bright: '#70f3ff',
      ambientGlow: 'rgba(0, 212, 255, 0.24)',
      highEnergyGlow: 'rgba(0, 240, 255, 0.45)',
    },

    // Secondary Identity: Stark Warm Gold / Amber
    starkGold: {
      deep: '#945b0d',
      standard: '#d97706',
      warm: '#f5a623',
      bright: '#fbbf24',
      luminous: '#fde047',
      ambientGlow: 'rgba(245, 166, 35, 0.22)',
    },

    // Energy Red: Soft Repulsor / Emergency Pulse Red
    energyRed: {
      deep: '#7f1d1d',
      standard: '#e63946',
      pulse: '#ff3344',
      luminous: '#ff4d6d',
      ambientGlow: 'rgba(255, 51, 68, 0.28)',
    },

    // Metals & Engineering Alloys
    metals: {
      titaniumSilver: '#cbd5e1',
      brushedSteel: '#94a3b8',
      brushedTitanium: '#334155',
      darkAlloy: '#1a2230',
      deepChassis: '#111620',
      fastenerBezel: '#243040',
      chamferHighlight: 'rgba(255, 255, 255, 0.18)',
    },

    // Diagnostics / System States (J.A.R.V.I.S. HUD telemetry)
    diagnostics: {
      onlineCyan: '#00f0ff',
      analyzingGold: '#f5a623',
      warningAmber: '#f59e0b',
      alertRed: '#ff3344',
      offlineSlate: '#64748b',
    },
  },

  // Engineered Optical Glass & Physical Materials
  materials: {
    // Holographic HUD glass with cyan edge refraction and deep contrast
    holographicGlass:
      'backdrop-blur-xl bg-[#0a0e14]/85 border border-[#00d4ff]/25 shadow-[inset_0_1px_1px_rgba(0,240,255,0.22),0_12px_36px_rgba(0,0,0,0.85)]',

    // Deep recessed well for instrumentation displays
    recessedInstrumentWell:
      'bg-[#05070b] border border-[#00d4ff]/15 shadow-[inset_0_2px_12px_rgba(0,0,0,0.95),0_1px_1px_rgba(0,212,255,0.08)]',

    // Milled metallic chassis plate with authentic titanium chamfered edge
    milledTitaniumPlate:
      'bg-gradient-to-b from-[#1a2230] via-[#111620] to-[#0a0e14] border border-slate-700/60 shadow-[inset_0_1px_1px_rgba(255,255,255,0.18),0_8px_24px_rgba(0,0,0,0.9)]',

    // Tactile precision push control with Arc Reactor feedback
    tactileControl:
      'bg-gradient-to-b from-[#1a2230] to-[#0a0e14] border border-[#00d4ff]/30 hover:border-[#00f0ff]/60 active:border-[#00f0ff] shadow-[inset_0_1px_1px_rgba(0,240,255,0.25),0_4px_16px_rgba(0,0,0,0.8)]',

    // Arc reactor specular highlight
    arcGlowHighlight:
      'background: radial-gradient(circle at 50% 50%, rgba(0, 240, 255, 0.28) 0%, rgba(0, 212, 255, 0.08) 50%, transparent 80%)',
  },

  // Scientific Telemetry Typography & Ticks
  telemetry: {
    fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontDisplay: '"Plus Jakarta Sans", sans-serif',
    fontBangla: '"Hind Siliguri", "Tiro Bangla", sans-serif',
  },

  // 8-State Plasma/Glass Orb Chromatic Mapping (Hybrid Sky + J.A.R.V.I.S.)
  plasmaOrbStates: {
    IDLE: { accent: '#00d4ff', secondary: '#004866', glow: 'rgba(0, 212, 255, 0.16)' },
    LISTENING: { accent: '#00d4ff', secondary: '#00f0ff', glow: 'rgba(0, 212, 255, 0.40)' },
    THINKING: { accent: '#f5a623', secondary: '#00d4ff', glow: 'rgba(245, 166, 35, 0.36)' },
    SPEAKING: { accent: '#00f0ff', secondary: '#00d4ff', glow: 'rgba(0, 240, 255, 0.48)' },
    TOOL_RUNNING: { accent: '#f5a623', secondary: '#fbbf24', glow: 'rgba(245, 166, 35, 0.42)' },
    WAITING_APPROVAL: { accent: '#ff3344', secondary: '#f5a623', glow: 'rgba(255, 51, 68, 0.42)' },
    ERROR: { accent: '#ff3344', secondary: '#7f1d1d', glow: 'rgba(255, 51, 68, 0.38)' },
    MUTED: { accent: '#64748b', secondary: '#334155', glow: 'rgba(100, 116, 139, 0.12)' },
  },
} as const;
