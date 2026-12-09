import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getExercise, getSchedule, getWorkout, getActiveProgramId } from '@/lib/programData';
import { useSessions } from '@/hooks/useTrainingData';
import { startOfWeek, isSameDay, formatDuration, getProgramSessions } from '@/lib/trainingLogic';
import ExerciseVisual from '@/components/ExerciseVisual';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function WeekDetail() {
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const programId = getActiveProgramId();
  const programSessions = getProgramSessions(sessions, programId);
  const start = startOfWeek();
  const today = new Date();
  const schedule = getSchedule(programId);

  const dayRows = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const sched = schedule[i];
    const sess = programSessions.find((s) => isSameDay(new Date(s.date), d))
      || sessions.find((s) => isSameDay(new Date(s.date), d));
    const sets = sess
      ? sess.exercises.reduce((n, e) => n + e.sets.filter((x) => x.completed && !x.skipped).length, 0)
      : 0;
    return {
      index: i,
      date: d,
      sched,
      workout: sched?.workoutId ? getWorkout(sched.workoutId) : null,
      session: sess || null,
      sets,
      isToday: isSameDay(d, today),
    };
  });

  const totalWorkouts = dayRows.filter((d) => d.session && d.sets > 0).length;
  const totalSets = dayRows.reduce((n, d) => n + d.sets, 0);
  const totalSec = dayRows.reduce((n, d) => n + (d.session?.durationSec || 0), 0);
  const maxDaySets = Math.max(10, ...dayRows.map((d) => d.sets));

  return (
    <div className="apex-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={() => navigate('/progress')}
        className="apex-press mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft size={18} /> Progress
      </button>

      <header>
        <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-[-0.03em]">This Week</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Week of {start.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}
        </p>
      </header>

      {/* Hero summary + Mon-Sun proportional rhythm strip */}
      <section className="surface mt-5 rounded-3xl p-5">
        <div className="grid grid-cols-3 gap-3 border-b border-border/70 pb-4">
          <div>
            <p className="text-[1.6rem] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{totalWorkouts}</p>
            <p className="mt-1.5 text-[11.5px] font-medium text-muted-foreground">Workouts</p>
          </div>
          <div>
            <p className="text-[1.6rem] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{totalSets}</p>
            <p className="mt-1.5 text-[11.5px] font-medium text-muted-foreground">Working sets</p>
          </div>
          <div>
            <p className="text-[1.6rem] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
              {formatDuration(totalSec) || '0m'}
            </p>
            <p className="mt-1.5 text-[11.5px] font-medium text-muted-foreground">Time trained</p>
          </div>
        </div>

        <div className="mt-5 flex h-[104px] items-end gap-2.5">
          {dayRows.map((row) => {
            const pct = row.sets > 0 ? Math.max(14, Math.round((row.sets / maxDaySets) * 100)) : 0;
            return (
              <div key={row.index} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-[10px] font-bold tabular-nums text-muted-foreground">
                  {row.sets > 0 ? row.sets : ''}
                </span>
                <span className="flex w-full flex-1 items-end justify-center">
                  <span
                    className="w-full max-w-[20px] rounded-t-md rounded-b-[3px]"
                    style={{
                      height: row.sets > 0 ? `${pct}%` : '4px',
                      background: row.sets > 0
                        ? (row.isToday ? 'var(--brand)' : 'hsl(var(--foreground) / 0.5)')
                        : 'hsl(var(--border))',
                    }}
                  />
                </span>
                <span
                  className={`text-[10.5px] font-semibold ${
                    row.isToday ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {DAY_SHORT[row.index]}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily breakdown */}
      <div className="mt-4 space-y-2.5">
        {dayRows.map((row) => (
          <div
            key={row.index}
            className="surface rounded-2xl p-4"
            style={row.isToday ? { borderColor: 'color-mix(in srgb, var(--brand) 55%, hsl(var(--border)))' } : undefined}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14.5px] font-bold text-foreground">
                  {DAY_NAMES[row.index]}
                  {row.isToday && (
                    <span className="ml-2 text-[11px] font-semibold" style={{ color: 'var(--brand)' }}>
                      · Today
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {row.workout ? row.workout.name : 'Rest day'}
                </p>
              </div>

              {row.session ? (
                <button
                  type="button"
                  onClick={() => navigate(`/history/${row.session.id}`)}
                  className="apex-press inline-flex min-h-[40px] shrink-0 items-center gap-1 text-xs font-bold text-foreground"
                >
                  <span className="tabular-nums">{row.sets} sets</span>
                  <ChevronRight size={15} className="text-muted-foreground" />
                </button>
              ) : (
                <span className="shrink-0 text-xs font-medium text-muted-foreground">
                  {row.sched?.rest ? 'Recovery' : 'Not logged'}
                </span>
              )}
            </div>

            {row.session && row.session.exercises?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                {row.session.exercises.map((e, idx) => {
                  const exDef = getExercise(e.exerciseId);
                  const inner = (
                    <>
                      <span className="h-6 w-6 shrink-0">
                        <ExerciseVisual visualId={e.visualId} category={e.category} animate={false} className="h-full w-full" />
                      </span>
                      <span className="truncate">{e.name}</span>
                    </>
                  );
                  return exDef ? (
                    <Link
                      key={`${e.exerciseId}-${idx}`}
                      to={`/progress/exercise/${exDef.id}`}
                      className="inline-flex items-center gap-2 rounded-xl border border-border/60 bg-background/50 py-1 pl-1.5 pr-2.5 text-xs font-medium text-foreground transition-colors hover:border-border hover:bg-background/80"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div
                      key={`${e.exerciseId}-${idx}`}
                      className="inline-flex items-center gap-2 rounded-xl border border-border/60 bg-background/50 py-1 pl-1.5 pr-2.5 text-xs font-medium text-foreground"
                    >
                      {inner}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}