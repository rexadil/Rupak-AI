/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Mic, AudioWaveform as WaveIcon, BarChart2, Disc } from 'lucide-react';
import { audioStreamer } from '../services/audioStreamer';
import { VoiceState } from '../../shared/types/voice';

export type VisualizerMode = 'WAVE' | 'SPECTRUM' | 'CIRCULAR';

interface AudioVisualizerProps {
  isListening: boolean;
  voiceState: VoiceState;
  inputVolume: number;
  onToggleMic?: () => void;
  className?: string;
}

/**
 * RUPAK FLUID AUDIO VISUALIZER
 *
 * Smooth 60fps SVG waveform, FFT spectrum, and acoustic sonar view
 * driven by Web Audio API AnalyserNode with Sky-minimalist restraint.
 */
export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  isListening,
  voiceState,
  inputVolume,
  onToggleMic,
  className = '',
}) => {
  const [mode, setMode] = useState<VisualizerMode>('WAVE');
  const [activeVoiceLevel, setActiveVoiceLevel] = useState<number>(0);

  const wavePrimaryPathRef = useRef<SVGPathElement | null>(null);
  const waveSecondaryPathRef = useRef<SVGPathElement | null>(null);
  const waveAreaPathRef = useRef<SVGPathElement | null>(null);
  const spectrumGroupRef = useRef<SVGGElement | null>(null);
  const circularGroupRef = useRef<SVGGElement | null>(null);

  const animFrameIdRef = useRef<number | null>(null);
  const timeDataRef = useRef<Uint8Array>(new Uint8Array(128));
  const freqDataRef = useRef<Uint8Array>(new Uint8Array(64));
  const smoothedVolumeRef = useRef<number>(0);
  const phaseRef = useRef<number>(0);

  const SVG_WIDTH = 640;
  const SVG_HEIGHT = 96;
  const CENTER_Y = SVG_HEIGHT / 2;

  const isActivelyListening = isListening || voiceState === 'LISTENING';
  const isUserSpeaking = isActivelyListening && activeVoiceLevel > 0.08;

  useEffect(() => {
    let lastUiUpdate = 0;

    const renderLoop = (timestamp: number) => {
      phaseRef.current += 0.04;
      const phase = phaseRef.current;

      audioStreamer.getInputTimeDomainData(timeDataRef.current);
      audioStreamer.getInputFrequencyData(freqDataRef.current);

      const timeBuffer = timeDataRef.current;
      const freqBuffer = freqDataRef.current;

      let sumSquares = 0;
      for (let i = 0; i < timeBuffer.length; i++) {
        const val = (timeBuffer[i] - 128) / 128;
        sumSquares += val * val;
      }
      const rawRms = Math.sqrt(sumSquares / timeBuffer.length);
      const scaledRms = Math.min(1, rawRms * 2.5);

      smoothedVolumeRef.current += (scaledRms - smoothedVolumeRef.current) * 0.22;
      const currentEnergy = Math.max(smoothedVolumeRef.current, inputVolume * 0.9);

      if (timestamp - lastUiUpdate > 80) {
        lastUiUpdate = timestamp;
        setActiveVoiceLevel(currentEnergy);
      }

      if (wavePrimaryPathRef.current) {
        const pointCount = 44;
        const stepX = SVG_WIDTH / (pointCount - 1);
        const primaryPoints: [number, number][] = [];
        const secondaryPoints: [number, number][] = [];

        for (let i = 0; i < pointCount; i++) {
          const x = i * stepX;
          const normalizedX = i / (pointCount - 1);
          const windowTaper = Math.sin(normalizedX * Math.PI);

          let yOffsetPrimary = 0;
          let yOffsetSecondary = 0;

          if (isActivelyListening) {
            const sampleIdx = Math.floor(normalizedX * (timeBuffer.length - 1));
            const rawSample = (timeBuffer[sampleIdx] - 128) / 128;
            const ripple1 = Math.sin(phase * 2.4 + i * 0.35) * 3.5;
            const ripple2 = Math.cos(phase * 3.0 - i * 0.28) * 2.5;
            const dynamicScale = Math.max(10, currentEnergy * (SVG_HEIGHT * 0.85));

            yOffsetPrimary = (rawSample * dynamicScale + ripple1 * (1 + currentEnergy * 2)) * windowTaper;
            yOffsetSecondary = (-rawSample * dynamicScale * 0.72 + ripple2 * (1 + currentEnergy * 1.4)) * windowTaper;
          } else {
            const standbyWave = Math.sin(phase * 1.1 + i * 0.2) * 2.2 * windowTaper;
            yOffsetPrimary = standbyWave;
            yOffsetSecondary = -standbyWave * 0.6;
          }

          primaryPoints.push([x, CENTER_Y - yOffsetPrimary]);
          secondaryPoints.push([x, CENTER_Y - yOffsetSecondary]);
        }

        const buildSvgPath = (pts: [number, number][]) => {
          if (pts.length < 2) return '';
          let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i === 0 ? i : i - 1];
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

            const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
            const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
            const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
            const cp2y = p2[1] - (p3[1] - p1[1]) / 6;

            d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
          }
          return d;
        };

        const primaryD = buildSvgPath(primaryPoints);
        const secondaryD = buildSvgPath(secondaryPoints);

        wavePrimaryPathRef.current.setAttribute('d', primaryD);
        if (waveSecondaryPathRef.current) {
          waveSecondaryPathRef.current.setAttribute('d', secondaryD);
        }
        if (waveAreaPathRef.current) {
          waveAreaPathRef.current.setAttribute('d', `${primaryD} L ${SVG_WIDTH},${CENTER_Y} L 0,${CENTER_Y} Z`);
        }
      }

      if (spectrumGroupRef.current && mode === 'SPECTRUM') {
        const barElements = spectrumGroupRef.current.children;
        const totalBars = barElements.length;
        const halfBars = Math.floor(totalBars / 2);

        for (let i = 0; i < totalBars; i++) {
          const rect = barElements[i] as SVGRectElement;
          if (!rect) continue;
          const distFromCenter = Math.abs(i - halfBars);
          const binIndex = Math.min(freqBuffer.length - 1, Math.floor((distFromCenter / halfBars) * 32));

          let barHeight = 4;
          if (isActivelyListening) {
            const rawFreq = freqBuffer[binIndex] / 255;
            const boost = 1 - (distFromCenter / halfBars) * 0.35;
            barHeight = Math.max(4, rawFreq * (SVG_HEIGHT * 0.78) * boost + currentEnergy * 14);
          } else {
            barHeight = 4 + Math.sin(phase * 1.4 + i * 0.3) * 2;
          }

          rect.setAttribute('y', (CENTER_Y - barHeight / 2).toFixed(1));
          rect.setAttribute('height', barHeight.toFixed(1));
        }
      }

      if (circularGroupRef.current && mode === 'CIRCULAR') {
        const rings = circularGroupRef.current.querySelectorAll('.sonar-ring');
        rings.forEach((ring, idx) => {
          const baseRadius = 15 + idx * 14;
          const expansion = isActivelyListening
            ? currentEnergy * (16 + idx * 6)
            : Math.sin(phase * 1.8 + idx) * 2.5;
          ring.setAttribute('r', Math.max(4, baseRadius + expansion).toFixed(1));
          ring.setAttribute(
            'opacity',
            isActivelyListening
              ? (0.85 - idx * 0.2 + currentEnergy * 0.25).toFixed(2)
              : (0.35 - idx * 0.08).toFixed(2)
          );
        });
      }

      animFrameIdRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameIdRef.current = requestAnimationFrame(renderLoop);

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
    };
  }, [isActivelyListening, mode, inputVolume]);

  return (
    <section
      id="rupak-audio-visualizer-deck"
      aria-label="রিয়েলটাইম অডিও ভিজ্যুয়ালাইজার"
      className={`w-full max-w-full rounded-xl bg-[#070b12]/90 border border-[#00d4ff]/20 backdrop-blur-xl p-3 text-slate-200 flex flex-col gap-2 select-none relative overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-sans text-slate-300">
          {isActivelyListening
            ? isUserSpeaking
              ? 'কণ্ঠ শনাক্ত হচ্ছে'
              : 'মাইক্রোফোন সক্রিয়'
            : 'মাইক্রোফোন নিষ্ক্রিয়'}
        </span>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#05080e] border border-[#00d4ff]/20">
          <button
            type="button"
            onClick={() => setMode('WAVE')}
            aria-label="তরঙ্গ মোড"
            className={`min-h-[44px] min-w-[44px] px-2.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              mode === 'WAVE' ? 'bg-[#00d4ff]/20 text-[#00f0ff]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <WaveIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMode('SPECTRUM')}
            aria-label="স্পেকট্রাম মোড"
            className={`min-h-[44px] min-w-[44px] px-2.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              mode === 'SPECTRUM' ? 'bg-[#00d4ff]/20 text-[#00f0ff]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMode('CIRCULAR')}
            aria-label="সোনার মোড"
            className={`min-h-[44px] min-w-[44px] px-2.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              mode === 'CIRCULAR' ? 'bg-[#00d4ff]/20 text-[#00f0ff]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Disc className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="w-full relative h-[96px] bg-[#030508] rounded-xl border border-[#00d4ff]/15 overflow-hidden flex items-center justify-center cursor-pointer group"
        onClick={onToggleMic}
      >
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-gradient-to-r from-transparent via-[#00d4ff]/25 to-transparent pointer-events-none" />

        <svg
          className="w-full h-full relative z-10 overflow-visible"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <filter id="vis-cyan-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="vis-wave-fill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#004466" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="vis-wave-stroke-secondary" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#f5a623" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#00d4ff" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="vis-wave-stroke-primary" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#00f0ff" stopOpacity="1" />
              <stop offset="100%" stopColor="#00d4ff" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="vis-bar-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#70f3ff" />
              <stop offset="50%" stopColor="#00d4ff" />
              <stop offset="100%" stopColor="#004866" />
            </linearGradient>
          </defs>

          <g style={{ display: mode === 'WAVE' ? 'block' : 'none' }}>
            <path ref={waveAreaPathRef} d={`M 0,${CENTER_Y} L ${SVG_WIDTH},${CENTER_Y} Z`} fill="url(#vis-wave-fill)" />
            <path
              ref={waveSecondaryPathRef}
              d={`M 0,${CENTER_Y} L ${SVG_WIDTH},${CENTER_Y}`}
              fill="none"
              stroke="url(#vis-wave-stroke-secondary)"
              strokeWidth="1.2"
              opacity={isActivelyListening ? 0.7 : 0.25}
            />
            <path
              ref={wavePrimaryPathRef}
              d={`M 0,${CENTER_Y} L ${SVG_WIDTH},${CENTER_Y}`}
              fill="none"
              stroke="url(#vis-wave-stroke-primary)"
              strokeWidth={isUserSpeaking ? 2.4 : 1.8}
              filter={isActivelyListening ? 'url(#vis-cyan-glow)' : undefined}
            />
          </g>

          <g ref={spectrumGroupRef} style={{ display: mode === 'SPECTRUM' ? 'block' : 'none' }}>
            {Array.from({ length: 32 }).map((_, i) => {
              const barWidth = 12;
              const gap = 6;
              const totalSpan = 32 * (barWidth + gap);
              const startX = (SVG_WIDTH - totalSpan) / 2;
              const x = startX + i * (barWidth + gap);
              return (
                <rect
                  key={`bar-${i}`}
                  x={x}
                  y={CENTER_Y - 2}
                  width={barWidth}
                  height={4}
                  rx={2.5}
                  fill="url(#vis-bar-grad)"
                  opacity={isActivelyListening ? 0.9 : 0.3}
                />
              );
            })}
          </g>

          <g ref={circularGroupRef} style={{ display: mode === 'CIRCULAR' ? 'block' : 'none' }}>
            {[0, 1, 2].map((ringIdx) => (
              <circle
                key={`sonar-ring-${ringIdx}`}
                className="sonar-ring"
                cx={SVG_WIDTH / 2}
                cy={CENTER_Y}
                r={15 + ringIdx * 14}
                fill="none"
                stroke="#00d4ff"
                strokeWidth={ringIdx === 1 ? '1.5' : '1'}
                opacity="0.5"
              />
            ))}
            <circle cx={SVG_WIDTH / 2} cy={CENTER_Y} r={isUserSpeaking ? 7 : 4} fill="#00f0ff" />
          </g>
        </svg>

        {!isActivelyListening && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-slate-300 gap-2 z-20 group-hover:text-cyan-300 transition-colors">
            <Mic className="w-4 h-4 text-[#00d4ff]" />
            <span className="text-xs font-sans font-medium">মাইক্রোফোন চালু করতে স্পর্শ করুন</span>
          </div>
        )}
      </div>
    </section>
  );
};
