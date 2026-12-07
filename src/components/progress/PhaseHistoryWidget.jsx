import React from 'react';
import { getCycleWeeks } from '@/lib/trainingLogic';

export default function PhaseHistoryWidget({ sessions, currentWeek, programId, onWeekClick, className }) {
  const weeks = getCycleWeeks(sessions, currentWeek, programId);
  const max = Math.max(...weeks.map((w) => w.sets));
  const maxSets = Math.max(1, max);
  const peak = max > 0 ? weeks.find((w) => w.sets === max) : null;

  return (
    <div className={`h-[200px] min-h-[200px] rounded-2xl liquid-glass overflow-hidden p-3.5 sm:p-5 flex flex-col ${className || ''}`}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/35 via-white/15 to-transparent" />
      <div className="flex items-center justify-between mb-2.5">
        <div>
          <p className="text-[11px] text-muted-foreground font-medium">Cycle volume</p>
          <p className="text-sm font-semibold mt-0.5">Sets logged each week</p>
        </div>
        {peak && (
          <span className="liquid-glass-subtle rounded-full px-2.5 py-0.5 text-xs text-muted-foreground">
            Peak <span className="font-bold tnum ml-1 text-foreground">W{peak.week}</span>
          </span>
        )}
      </div>
      <div className="flex-1 flex items-end justify-between gap-2 min-h-[88px]">
        {weeks.map((w) => {
          const h = Math.round((w.sets / maxSets) * 100);
          const empty = !w.sets;
          const widths = [58, 100, 42, 76, 54, 88, 48, 68];
          const radii = ['3px', '999px', '2px', '7px', '999px', '2px', '6px', '999px'];
          return (
            <button
              key={w.week}
              onClick={() => onWeekClick(w.week)}
              className="flex-1 flex flex-col items-center gap-2 h-full justify-end group apex-press"
            >
              <span className="text-[10px] font-bold tnum" style={{ color: w.sets ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground) / 0.5)' }}>
                {w.sets || ''}
              </span>
              <div
                className="mx-auto transition-all group-active:scale-95"
                style={{
                  width: `${widths[w.week - 1]}%`,
                  height: `${empty ? 8 : Math.max(12, h)}%`,
                  borderRadius: radii[w.week - 1],
                  background: w.isCurrent
                    ? 'var(--pastel-butter)'
                    : w.sets
                    ? 'var(--pastel-pink)'
                    : 'transparent',
                  border: empty && !w.isCurrent ? '1.5px dashed hsl(var(--border))' : 'none',
                  opacity: empty && !w.isCurrent ? 0.7 : w.isCurrent ? 1 : 0.72,
                  boxShadow: w.isCurrent ? '0 0 14px rgba(242, 240, 168, 0.28)' : 'none',
                }}
              />
              <span className="text-[10px] font-semibold tnum" style={{ color: w.isCurrent ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground))' }}>
                {w.week}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}