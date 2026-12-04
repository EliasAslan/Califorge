import React from 'react';
import { getCycleWeeks } from '@/lib/trainingLogic';

export default function PhaseHistoryWidget({ sessions, currentWeek, programId, onWeekClick, className }) {
  const weeks = getCycleWeeks(sessions, currentWeek, programId);
  const max = Math.max(...weeks.map((w) => w.sets));
  const maxSets = Math.max(1, max);
  const peak = max > 0 ? weeks.find((w) => w.sets === max) : null;

  return (
    <div className={`rounded-lg border border-border bg-card p-4 flex flex-col gap-3 ${className || ''}`}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Cycle Volume</p>
          <p className="text-sm font-semibold mt-0.5">Working sets per week</p>
        </div>
        {peak && (
          <span className="text-xs font-mono text-muted-foreground">
            Peak <span className="font-bold tnum text-foreground">W{peak.week} ({peak.sets})</span>
          </span>
        )}
      </div>
      <div className="grid grid-cols-8 gap-2 h-28 items-end pt-2">
        {weeks.map((w) => {
          const h = Math.round((w.sets / maxSets) * 100);
          const empty = !w.sets;
          return (
            <button
              key={w.week}
              type="button"
              onClick={() => onWeekClick(w.week)}
              className="flex flex-col items-center gap-1.5 h-full justify-end group"
            >
              <span className="text-[10px] font-mono font-semibold tnum text-muted-foreground">
                {w.sets || '—'}
              </span>
              <div className="w-full flex-1 flex items-end justify-center">
                <div
                  className={`w-full max-w-[26px] rounded-t-sm transition-colors ${
                    w.isCurrent
                      ? 'bg-[var(--brand)]'
                      : w.sets
                        ? 'bg-foreground/35 group-hover:bg-foreground/55'
                        : 'border border-dashed border-border bg-transparent'
                  }`}
                  style={{ height: `${empty ? 10 : Math.max(12, h)}%` }}
                />
              </div>
              <span className={`text-[11px] font-mono tnum ${w.isCurrent ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
                W{w.week}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
