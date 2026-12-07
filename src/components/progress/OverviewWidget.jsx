import React from 'react';
import { formatDuration, getCycleConsistency, getProgramSessions } from '@/lib/trainingLogic';
import Widget from '@/components/progress/Widget';

function startOfCurrentWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

const doneSets = (session) => (session.exercises || []).reduce((count, exercise) =>
  count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0);

// Where the cycle stands and what this calendar week added up to. The day-by-day
// strip lives on Home; this tile is the summary.
export default function OverviewWidget({ sessions, currentWeek, programId, phase, onClick, className }) {
  const consistency = getCycleConsistency(sessions, currentWeek, programId);
  const start = startOfCurrentWeek();
  const thisWeek = getProgramSessions(sessions, programId).filter((session) => {
    const date = new Date(session.date || session.finishedAt || session.startedAt || 0);
    return Number.isFinite(date.getTime()) && date >= start && doneSets(session) > 0;
  });
  const sets = thisWeek.reduce((count, session) => count + doneSets(session), 0);
  const durationSec = thisWeek.reduce((total, session) => total + (session.durationSec || 0), 0);

  const stats = [
    { label: 'Workouts', value: thisWeek.length },
    { label: 'Sets', value: sets },
    { label: 'Time', value: formatDuration(durationSec) || '0m' },
  ];

  return (
    <Widget label={`Week ${currentWeek} of 8`} onClick={onClick} className={className}>
      <h2 className="mt-1 text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em]">{phase.label}</h2>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <span
            key={index}
            className="h-1 flex-1 rounded-full"
            style={{ background: index < currentWeek ? 'var(--brand)' : 'hsl(var(--border))' }}
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2">
        {stats.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <p className="text-[1.3rem] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{value}</p>
            <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{label}</p>
          </div>
        ))}
        <div className="min-w-0 text-right">
          <p className="text-[1.3rem] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{consistency.percent}%</p>
          <p className="mt-1.5 truncate text-[11px] text-muted-foreground">Consistency</p>
        </div>
      </div>
    </Widget>
  );
}
