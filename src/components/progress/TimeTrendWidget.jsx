import React from 'react';
import { Clock3 } from 'lucide-react';
import { getCurrentCycleSessions, formatDuration } from '@/lib/trainingLogic';
import { getWeeks } from '@/lib/programData';

export default function TimeTrendWidget({ sessions, programId, currentWeek, className }) {
  const cycleSessions = getCurrentCycleSessions(sessions, programId);
  const weeks = getWeeks(programId);
  const totals = weeks.map((w) => ({
    week: w.week,
    isCurrent: w.week === currentWeek,
    sec: cycleSessions
      .filter((s) => Number(s.week) === w.week)
      .reduce((n, s) => n + (s.durationSec || 0), 0),
  }));
  const current = totals.find((t) => t.week === currentWeek) || totals[0] || { sec: 0 };
  const previous = totals.find((t) => t.week === currentWeek - 1) || { sec: 0 };
  const deltaPct = previous.sec > 0 ? Math.round(((current.sec - previous.sec) / previous.sec) * 100) : null;
  const maxSec = Math.max(1, ...totals.map((t) => t.sec));

  return (
    <div className={`rounded-lg border border-border bg-card p-4 flex flex-col gap-3 ${className || ''}`}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Training Time</p>
        <Clock3 size={15} className="text-muted-foreground" />
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tnum leading-none">{formatDuration(current.sec) || '0m'}</span>
          <span className="text-xs text-muted-foreground">Week {currentWeek}</span>
        </div>
        <span className="text-xs font-mono text-muted-foreground">
          {deltaPct == null ? 'No prior week' : `${deltaPct > 0 ? '+' : ''}${deltaPct}% vs W${currentWeek - 1}`}
        </span>
      </div>
      <div className="grid grid-cols-8 gap-2 h-16 items-end pt-1">
        {totals.map((t) => {
          const h = Math.round((t.sec / maxSec) * 100);
          return (
            <div key={t.week} className="flex flex-col items-center gap-1 h-full justify-end">
              <div className="w-full flex-1 flex items-end justify-center">
                <div
                  className={`w-full max-w-[22px] rounded-t-sm ${
                    t.isCurrent
                      ? 'bg-[var(--brand)]'
                      : t.sec > 0
                        ? 'bg-foreground/30'
                        : 'bg-border/60'
                  }`}
                  style={{ height: `${t.sec > 0 ? Math.max(14, h) : 6}%` }}
                />
              </div>
              <span className={`text-[10px] font-mono tnum ${t.isCurrent ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
                W{t.week}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
