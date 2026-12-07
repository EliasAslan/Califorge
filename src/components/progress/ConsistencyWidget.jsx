import React from 'react';
import { getCycleConsistency } from '@/lib/trainingLogic';

// Warm minimal consistency widget: one big percentage number with a subtle ring.
export default function ConsistencyWidget({ sessions, currentWeek, programId, className }) {
  const c = getCycleConsistency(sessions, currentWeek, programId);

  return (
    <div
      className={`rounded-2xl liquid-glass overflow-hidden p-3 sm:p-4 flex flex-col items-center justify-center text-center ${className || ''}`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/35 via-white/15 to-transparent" />
      <p className="text-[11px] text-muted-foreground font-medium mb-2">Cycle consistency</p>
      <span className="text-3xl font-extrabold tnum leading-none">{c.percent}%</span>
      <p className="mt-1.5 text-[10px] text-muted-foreground">
        {c.completed} of {c.planned} planned workouts done
      </p>
    </div>
  );
}
