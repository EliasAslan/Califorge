import React from 'react';
import { formatDuration, getCycleConsistency, getProgramDurationWeeks, getProgramSessions, isSameDay } from '@/lib/trainingLogic';
import Widget from '@/components/progress/Widget';

const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function startOfCurrentWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

const doneSets = (session) => (session.exercises || []).reduce((count, exercise) =>
  count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0);

// Hero current-week & cycle consistency card with Mon–Sun day rhythm and weekly trio.
export default function OverviewWidget({ sessions, currentWeek, programId, phase, onClick, className = '' }) {
  const totalWeeks = getProgramDurationWeeks(programId);
  const today = new Date();
  const consistency = getCycleConsistency(sessions, currentWeek, programId);
  const start = startOfCurrentWeek(today);
  const programSessions = getProgramSessions(sessions, programId);
  const thisWeek = programSessions.filter((session) => {
    const date = new Date(session.date || session.finishedAt || session.startedAt || 0);
    return Number.isFinite(date.getTime()) && date >= start && doneSets(session) > 0;
  });
  const sets = thisWeek.reduce((count, session) => count + doneSets(session), 0);
  const durationSec = thisWeek.reduce((total, session) => total + (session.durationSec || 0), 0);

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const daySets = programSessions
      .filter((s) => {
        const dt = new Date(s.date || s.finishedAt || s.startedAt || 0);
        return Number.isFinite(dt.getTime()) && isSameDay(dt, d);
      })
      .reduce((n, s) => n + doneSets(s), 0);
    return {
      label: DAY_SHORT[i],
      sets: daySets,
      isToday: isSameDay(d, today),
    };
  });
  const maxDaySets = Math.max(8, ...days.map((d) => d.sets));

  const r = 24;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - Math.max(0, Math.min(100, consistency.percent)) / 100);

  const stats = [
    { label: 'Workouts', value: thisWeek.length },
    { label: 'Working sets', value: sets },
    { label: 'Time trained', value: formatDuration(durationSec) || '0m' },
  ];

  return (
    <Widget label={`Week ${currentWeek} of ${totalWeeks}`} onClick={onClick} className={`p-5 ${className}`}>
      <div className="mt-2.5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.025em] text-foreground">
            {phase.label}
          </h2>
          <p className="mt-1.5 text-[12.5px] text-muted-foreground tabular-nums">
            {consistency.completed} / {consistency.planned} sessions
          </p>
        </div>

        {/* Radial cycle consistency ring */}
        <div className="relative h-16 w-16 shrink-0" aria-label={`Cycle consistency ${consistency.percent}%`}>
          <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
            <circle cx="32" cy="32" r={r} fill="none" stroke="hsl(var(--border))" strokeWidth="5" />
            <circle
              cx="32"
              cy="32"
              r={r}
              fill="none"
              stroke="var(--brand)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[13px] font-semibold leading-none tabular-nums">{consistency.percent}%</span>
            <span className="mt-0.5 text-xs font-medium text-muted-foreground">cycle</span>
          </div>
        </div>
      </div>

      {/* Mon–Sun this-week mini rhythm bars */}
      <div className="mt-5 grid grid-cols-7 gap-2" aria-hidden="true">
        {days.map((day, idx) => {
          const pct = day.sets > 0 ? Math.max(24, Math.round((day.sets / maxDaySets) * 100)) : 0;
          return (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <div className="flex h-7 w-full items-end justify-center">
                <span
                  className="h-full w-full max-w-[20px] origin-bottom rounded-full transition-transform duration-300"
                  style={{
                    transform: `scaleY(${day.sets > 0 ? pct / 100 : 0.14})`,
                    background: day.sets > 0
                      ? (day.isToday ? 'var(--brand)' : 'hsl(var(--foreground) / 0.55)')
                      : day.isToday
                        ? 'color-mix(in srgb, var(--brand) 38%, hsl(var(--border)))'
                        : 'hsl(var(--border))',
                  }}
                />
              </div>
              <span className={`text-[11px] font-medium leading-none ${day.isToday ? 'text-foreground' : 'text-muted-foreground'}`}>
                {day.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Current week metrics */}
      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
        {stats.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <p className="text-[1.4rem] font-semibold leading-none tracking-[-0.025em] tabular-nums text-foreground">
              {value}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </Widget>
  );
}
