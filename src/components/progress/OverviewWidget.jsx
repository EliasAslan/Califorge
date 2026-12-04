import React from 'react';
import { Check, Minus, ChevronRight, CalendarDays, Dumbbell, Clock3 } from 'lucide-react';
import { getSchedule } from '@/lib/programData';
import { formatDuration, getCycleConsistency, getProgramSessions } from '@/lib/trainingLogic';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function startOfCurrentWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

export default function OverviewWidget({ sessions, currentWeek, programId, phase, onClick, className }) {
  const schedule = getSchedule(programId);
  const consistency = getCycleConsistency(sessions, currentWeek, programId);
  const start = startOfCurrentWeek();
  const today = new Date();
  const programSessions = getProgramSessions(sessions, programId);

  let workouts = 0;
  let sets = 0;
  let durationSec = 0;
  const days = DAY_LABELS.map((label, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const daySessions = programSessions.filter((session) => {
      const sessionDate = new Date(session.date || session.finishedAt || session.startedAt || 0);
      return Number.isFinite(sessionDate.getTime()) && sameDay(sessionDate, date);
    });
    const completed = daySessions.filter((session) =>
      session.exercises?.some((exercise) => exercise.sets?.some((set) => set.completed && !set.skipped))
    );
    workouts += completed.length;
    completed.forEach((session) => {
      sets += (session.exercises || []).reduce((count, exercise) =>
        count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0);
      durationSec += session.durationSec || 0;
    });
    return {
      label,
      today: sameDay(date, today),
      complete: completed.length > 0,
      rest: !!schedule[i]?.rest,
      date: date.getDate(),
    };
  });

  const stats = [
    { label: 'Workouts', value: workouts, icon: CalendarDays },
    { label: 'Working sets', value: sets, icon: Dumbbell },
    { label: 'Time', value: formatDuration(durationSec) || '0m', icon: Clock3 },
  ];

  return (
    <section
      onClick={onClick}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick?.(); } }}
      role="button"
      tabIndex={0}
      className={`rounded-lg border border-border bg-card p-4 flex flex-col gap-4 cursor-pointer transition-colors hover:border-foreground/25 ${className || ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">This Week</p>
          <h2 className="mt-0.5 text-lg font-bold tracking-tight">{phase.label}</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono tnum text-muted-foreground">{consistency.percent}% cycle</span>
          <ChevronRight size={16} className="text-muted-foreground" />
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day, i) => (
          <div key={day.label + i} className="flex flex-col items-center gap-1.5">
            <span className={`text-[10px] font-mono ${day.today ? 'font-bold text-[var(--brand)]' : 'text-muted-foreground'}`}>
              {day.label}
            </span>
            <span
              className={`flex h-8 w-full max-w-[36px] items-center justify-center rounded-md text-xs font-semibold tnum ${
                day.complete
                  ? 'bg-[var(--brand)] text-[var(--brand-fg)]'
                  : day.rest
                    ? 'bg-secondary text-muted-foreground'
                    : day.today
                      ? 'border border-[var(--brand)] text-[var(--brand)]'
                      : 'border border-border text-muted-foreground'
              }`}
              aria-label={`${day.label} ${day.date}: ${day.complete ? 'workout completed' : day.rest ? 'rest day' : 'no workout logged'}`}
            >
              {day.complete ? <Check size={14} strokeWidth={2.75} /> : day.rest ? <Minus size={12} /> : day.date}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-t border-border pt-3">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="min-w-0 px-3 first:pl-0 last:pr-0">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Icon size={12} />
              <span className="truncate text-[11px]">{label}</span>
            </div>
            <p className="mt-0.5 text-lg font-bold tnum leading-tight">{value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
