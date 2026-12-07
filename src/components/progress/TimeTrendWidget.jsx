import React from 'react';
import { getCurrentCycleSessions, formatDuration } from '@/lib/trainingLogic';
import { getWeeks } from '@/lib/programData';
import Widget, { WidgetStat, WeekBars } from '@/components/progress/Widget';

// Time actually spent training per program week, against the week before.
export default function TimeTrendWidget({ sessions, programId, currentWeek, className }) {
  const cycleSessions = getCurrentCycleSessions(sessions, programId);
  const totals = getWeeks(programId).map((w) => ({
    week: w.week,
    value: cycleSessions.filter((s) => Number(s.week) === w.week).reduce((n, s) => n + (s.durationSec || 0), 0),
  }));
  const current = totals.find((t) => t.week === currentWeek) || totals[totals.length - 1];
  const previous = totals.find((t) => t.week === currentWeek - 1);
  const deltaPct = previous?.value > 0 ? Math.round(((current.value - previous.value) / previous.value) * 100) : null;

  return (
    <Widget label="Training time" className={className}>
      <div className="mt-3">
        <WidgetStat
          value={formatDuration(current.value) || '0m'}
          sub={deltaPct == null ? 'this week' : `this week · ${deltaPct > 0 ? '+' : ''}${deltaPct}% vs last`}
        />
      </div>
      <WeekBars values={totals} currentWeek={currentWeek} />
    </Widget>
  );
}
