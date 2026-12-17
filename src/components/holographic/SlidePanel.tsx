/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Presentation, ChevronLeft, ChevronRight, Layers, FileText } from 'lucide-react';
import { HolographicSlide } from '../../../shared/contracts/events';

interface SlidePanelProps {
  slides?: HolographicSlide[];
  defaultContent?: string;
  onCopy?: () => void;
}

export const SlidePanel: React.FC<SlidePanelProps> = ({
  slides: rawSlides,
  defaultContent,
}) => {
  // If slides array isn't provided directly, parse markdown/bullet content into slides
  const slides: HolographicSlide[] = React.useMemo(() => {
    if (rawSlides && rawSlides.length > 0) return rawSlides;
    if (!defaultContent) {
      return [
        {
          title: 'প্রেজেন্টেশন ডেক // রূপক সিস্টেম',
          bullets: [
            'সিস্টেম ইনিশিয়ালাইজেশন সম্পন্ন',
            'কোয়ান্টাম আর্কিটেকচার ও নিরাপদ ডাটা পাইপলাইন',
            'রিয়েলটাইম ভয়েস ও হলোগ্রাফিক সিনক্রোনাইজেশন',
          ],
          notes: 'মুখ্য আলোচ্য বিষয়সমূহ স্পষ্টভাবে উপস্থাপন করুন।',
        },
      ];
    }

    // Parse markdown headers / slides separated by --- or ##
    const sections = defaultContent.split(/\n---\n|\n(?=## )/g);
    return sections.map((sec, idx) => {
      const lines = sec.trim().split('\n');
      const titleLine = lines.find((l) => l.startsWith('#')) || lines[0] || `স্লাইড ${idx + 1}`;
      const title = titleLine.replace(/^#+\s*/, '').trim();
      const bullets = lines
        .filter((l) => l.trim().startsWith('-') || l.trim().startsWith('*') || /^\d+\./.test(l.trim()))
        .map((l) => l.replace(/^[-*]\s*|^\d+\.\s*/, '').trim());

      return {
        title,
        bullets: bullets.length > 0 ? bullets : lines.slice(1, 5).filter(Boolean),
        notes: `স্লাইড ${idx + 1}-এর আলোচনা`,
      };
    });
  }, [rawSlides, defaultContent]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showNotes, setShowNotes] = useState(false);

  const currentSlide = slides[currentIndex] || slides[0];

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full bg-[#030712]/90 rounded-lg border border-[#00f0ff]/25 overflow-hidden">
      {/* Slide Navigation Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#09111e]/90 border-b border-[#00f0ff]/20 text-xs">
        <div className="flex items-center gap-2 text-cyan-400 font-mono">
          <Presentation className="w-3.5 h-3.5" />
          <span className="font-semibold uppercase tracking-wider">
            SLIDE {currentIndex + 1} / {slides.length}
          </span>
        </div>

        {/* Next / Previous Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="p-1.5 rounded bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 disabled:opacity-30 disabled:hover:bg-[#00f0ff]/10 text-cyan-300 border border-[#00f0ff]/30 transition-colors cursor-pointer"
            aria-label="পূর্ববর্তী স্লাইড"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] text-slate-400 px-1 select-none">
            {currentIndex + 1} of {slides.length}
          </span>
          <button
            onClick={handleNext}
            disabled={currentIndex === slides.length - 1}
            className="p-1.5 rounded bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 disabled:opacity-30 disabled:hover:bg-[#00f0ff]/10 text-cyan-300 border border-[#00f0ff]/30 transition-colors cursor-pointer"
            aria-label="পরবর্তী স্লাইড"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Slide Stage */}
      <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between overflow-y-auto max-h-[360px] sm:max-h-[420px] bg-radial from-[#00f0ff]/5 via-transparent to-transparent">
        <div>
          {/* Slide Title */}
          <div className="mb-4 pb-2 border-b border-cyan-500/20">
            <span className="text-[10px] font-mono text-cyan-500/80 uppercase tracking-widest block mb-1">
              // PRESENTATION_VIEWPORT
            </span>
            <h3 className="text-base sm:text-lg font-semibold text-white tracking-wide">
              {currentSlide?.title}
            </h3>
          </div>

          {/* Bullets List */}
          <div className="space-y-3 pl-1">
            {currentSlide?.bullets.map((bullet, idx) => (
              <div key={idx} className="flex items-start gap-3 group">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-[#00f0ff] shadow-[0_0_8px_#00f0ff] shrink-0 group-hover:scale-125 transition-transform" />
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-sans">
                  {bullet}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Slide Indicator Dots & Notes toggle */}
        <div className="mt-6 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentIndex(i)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === currentIndex
                    ? 'w-6 bg-[#00f0ff] shadow-[0_0_6px_#00f0ff]'
                    : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
                title={`স্লাইড ${i + 1}`}
              />
            ))}
          </div>

          {currentSlide?.notes && (
            <button
              onClick={() => setShowNotes(!showNotes)}
              className="flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <FileText className="w-3 h-3 text-cyan-400" />
              <span>{showNotes ? 'নোট লুকান' : 'স্পিকার নোট'}</span>
            </button>
          )}
        </div>

        {/* Speaker Notes Overlay */}
        {showNotes && currentSlide?.notes && (
          <div className="mt-2 p-2.5 rounded bg-cyan-950/40 border border-cyan-500/30 text-xs text-cyan-200 font-sans italic animate-fade-in">
            <span className="font-mono text-[10px] uppercase font-bold not-italic text-cyan-400 block mb-0.5">
              [SPEAKER_NOTE]:
            </span>
            {currentSlide.notes}
          </div>
        )}
      </div>
    </div>
  );
};
