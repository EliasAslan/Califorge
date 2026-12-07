import React from 'react';
import { Calendar } from 'lucide-react';

// Attendance calendar: small date cells showing which days had training in the last 30 days.
export default function AttendanceCalendarWidget({ sessions, className }) {
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 29);
  const recent = sessions.filter((s) => new Date(s.date || s.startedAt || 0) >= start);
  const daysWithTraining = new Set(recent.map((s) => new Date(s.date || s.startedAt || 0).toDateString()));
  const trainingDays = daysWithTraining.size;

  return (
    <div
      onClick={() => {}}
      role="button"
      tabIndex={0}
      className={`rounded-2xl liquid-glass apex-press overflow-hidden p-3 sm:p-4 flex flex-col cursor-pointer ${className || ''}`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/35 via-white/15 to-transparent" />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] text-muted-foreground font-medium">Attendance</p>
          <p className="text-xl font-bold tnum leading-none mt-0.5">{trainingDays}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">training days, last 30 days</p>
        </div>
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--pastel-mint)] text-[var(--pastel-ink)] shrink-0">
          <Calendar size={13} />
        </span>
      </div>

      <div className="mt-auto grid grid-cols-7 gap-1 h-[64px]">
        {Array.from({ length: 30 }, (_, i) => {
          const d = new Date(start);
          d.setDate(start.getDate() + i);
          const done = daysWithTraining.has(d.toDateString());
          const isToday = d.toDateString() === today.toDateString();
          return (
            <div
              key={i}
              className={`aspect-square rounded-md transition-all ${done ? 'bg-[var(--pastel-mint)]' : 'bg-border/40'} ${isToday ? 'ring-1 ring-[var(--pastel-butter)]' : ''}`}
            />
          );
        })}
      </div>
    </div>
  );
}
