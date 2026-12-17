/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Calendar as CalendarIcon, Clock, MapPin, Users, Plus, CheckCircle2 } from 'lucide-react';
import { HolographicCalendarEvent } from '../../../shared/contracts/events';

interface CalendarPanelProps {
  events?: HolographicCalendarEvent[];
  defaultContent?: string;
  onCopy?: () => void;
}

export const CalendarPanel: React.FC<CalendarPanelProps> = ({
  events: rawEvents,
  defaultContent,
}) => {
  const events: HolographicCalendarEvent[] = React.useMemo(() => {
    if (rawEvents && rawEvents.length > 0) return rawEvents;

    // Parse defaultContent if given, but never synthesize mock events from auth/system errors
    if (defaultContent) {
      if (
        defaultContent.includes('AUTHENTICATION_REQUIRED') ||
        defaultContent.includes('INTEGRATION_UNAVAILABLE') ||
        defaultContent.includes('অনুমতি প্রয়োজন') ||
        defaultContent.includes('ত্রুটি')
      ) {
        return [];
      }
      const lines = defaultContent.split('\n').filter(Boolean);
      return lines.slice(0, 6).map((l, i) => ({
        id: `cal_ev_${i}`,
        title: l.replace(/^[-*•\d.]\s*/, '').trim(),
        time: `${9 + i * 2}:00 AM`,
        date: 'আজকের সময়সূচি',
        location: 'Virtual Quantum Link',
        type: 'meeting',
      }));
    }

    return [];
  }, [rawEvents, defaultContent]);

  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming'>('all');

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full bg-[#030712]/90 rounded-lg border border-[#00f0ff]/25 overflow-hidden font-sans">
      {/* Calendar Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#09111e]/90 border-b border-[#00f0ff]/20 text-xs">
        <div className="flex items-center gap-2 text-cyan-400 font-mono">
          <CalendarIcon className="w-3.5 h-3.5" />
          <span className="font-semibold uppercase tracking-wider">
            CALENDAR_MATRIX // ইভেন্ট সিঙ্ক
          </span>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 font-mono text-[10px]">
          <button
            onClick={() => setFilter('all')}
            className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
              filter === 'all'
                ? 'bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            সব ({events.length})
          </button>
          <button
            onClick={() => setFilter('today')}
            className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
              filter === 'today'
                ? 'bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            আজ
          </button>
        </div>
      </div>

      {/* Events List */}
      <div className="flex-1 p-3 sm:p-4 overflow-y-auto min-h-0 space-y-3">
        {events.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2 text-slate-400 my-auto">
            <CalendarIcon className="w-8 h-8 text-cyan-400/50" />
            <p className="text-xs font-semibold text-slate-200">কোনো ইভেন্ট পাওয়া যায়নি</p>
            <p className="text-[11px] text-slate-400 max-w-sm">
              {defaultContent || 'ক্যালেন্ডারে বর্তমানে কোনো নির্ধারিত ইভেন্ট নেই।'}
            </p>
          </div>
        ) : (
          events.map((ev) => (
          <div
            key={ev.id}
            className="p-3 rounded-lg bg-[#060c18] border border-cyan-500/20 hover:border-cyan-400/50 transition-all group"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-950 text-cyan-400 border border-cyan-500/30">
                    {ev.date}
                  </span>
                  <div className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                    <Clock className="w-3 h-3 text-[#00f0ff]" />
                    <span>{ev.time}</span>
                  </div>
                </div>

                <h4 className="text-xs sm:text-sm font-semibold text-white group-hover:text-cyan-200 transition-colors">
                  {ev.title}
                </h4>

                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  {ev.location && (
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-cyan-500" />
                      <span className="truncate max-w-[140px]">{ev.location}</span>
                    </div>
                  )}

                  {ev.attendees && ev.attendees.length > 0 && (
                    <div className="flex items-center gap-1">
                      <Users className="w-3 h-3 text-cyan-500" />
                      <span>{ev.attendees.join(', ')}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="w-2 h-2 rounded-full bg-[#00f0ff] shadow-[0_0_6px_#00f0ff] shrink-0 mt-1" />
            </div>
          </div>
        )))}
      </div>
    </div>
  );
};
