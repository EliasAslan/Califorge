import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { getSchedule, getActiveProgram, getWorkout, getExercise, categoryColor } from '@/lib/programData';
import { getPhaseForWeek, getWeekMeta, isDeloadWeek, isTestWeek, buildSession } from '@/lib/trainingLogic';
import { planSessionForTimeBudget, getWarmupPlan } from '@/lib/routines';
import {
  loadCurrentWeek, saveCurrentWeek, startNewCycle, loadActiveSession, saveActiveSession, getEnjoyment, loadSettings,
  loadTimeBudget,
} from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import { withViewTransition } from '@/lib/viewTransition';
import ConfirmSheet from '@/components/ConfirmSheet';
import ExerciseVisual from '@/components/ExerciseVisual';
import { ChevronDown, ChevronRight, Dumbbell, Moon, Play } from 'lucide-react';

const DOW_TO_SCHED = [6, 0, 1, 2, 3, 4, 5];

export default function Plan() {
  const navigate = useNavigate();
  const [programId, setProgramId] = useState(() => getActiveProgram().id);
  const [week, setWeek] = useState(() => loadCurrentWeek(getActiveProgram().id));
  const [active, setActive] = useState(() => loadActiveSession());
  // Session length is chosen on Home; the plan just follows it.
  const [availableMinutes, setAvailableMinutes] = useState(loadTimeBudget);
  const [selectedDay, setSelectedDay] = useState(null);
  const [warmupPreviewDay, setWarmupPreviewDay] = useState(null);
  const [confirmNewCycle, setConfirmNewCycle] = useState(false);
  const { data: sessions = [] } = useSessions();

  useEffect(() => {
    const sync = () => {
      const nextProgramId = getActiveProgram().id;
      setProgramId(nextProgramId);
      setWeek(loadCurrentWeek(nextProgramId));
      setActive(loadActiveSession());
      setAvailableMinutes(loadTimeBudget());
    };
    sync();
    window.addEventListener('califorge:settings-changed', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('califorge:settings-changed', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  const planContext = { sessions, enjoyment: getEnjoyment(), equipment: loadSettings().equipment, programId };

  const startWorkout = (workoutId) => {
    if (active) { withViewTransition(() => navigate('/workout'), 'console-in'); return; }
    const workout = getWorkout(workoutId);
    const plan = planSessionForTimeBudget(workout, week, availableMinutes, planContext);
    if (!plan.exercisePlan.length) return;
    const session = buildSession(workoutId, week, plan.mode, {
      ...planContext,
      exercisePlan: plan.exercisePlan,
      timeBudgetMin: availableMinutes,
      workoutBudgetMin: plan.workoutBudgetMin,
    });
    if (!session) return;
    saveActiveSession(session);
    triggerFeedback('workoutStart');
    withViewTransition(() => navigate('/workout'), 'console-in');
  };

  const selectWeek = (w) => {
    if (w === week) return;
    if (w === 1) {
      // Week 1 starts a fresh cycle and resets the cycle start date.
      setConfirmNewCycle(true);
      return;
    }
    saveCurrentWeek(w, programId);
    setWeek(w);
  };

  const confirmStartNewCycle = () => {
    startNewCycle(programId);
    setWeek(1);
    setConfirmNewCycle(false);
  };

  const phase = getPhaseForWeek(week, programId);
  const weekMeta = getWeekMeta(week, programId);
  const todayIdx = DOW_TO_SCHED[new Date().getDay()];

  return (
    <div className="apex-page animate-stagger pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="pb-5">
        <p className="apex-label">Training plan</p>
        <h1 className="mt-1 text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">{getActiveProgram().name}</h1>
      </header>

      <section aria-label="Choose training week" className="surface rounded-3xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="apex-label">Week {week} of 8</p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-[-0.02em]">{phase.label}</h2>
          </div>
          {(isDeloadWeek(week) || isTestWeek(week)) && (
            <span
              className="shrink-0 pt-0.5 text-xs font-semibold"
              style={{ color: phaseColor(phase.key) }}
            >
              {isDeloadWeek(week) ? 'Lighter week' : 'Test week'}
            </span>
          )}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{weekMeta.note}</p>

        <div className="mt-4 grid grid-cols-8 gap-1.5">
          {Array.from({ length: 8 }, (_, i) => i + 1).map((w) => {
            const selected = w === week;
            const past = w < week;
            const wm = getWeekMeta(w, programId);
            return (
              <button
                key={w}
                type="button"
                onClick={() => selectWeek(w)}
                aria-pressed={selected}
                aria-label={`Week ${w}: ${wm.phase}`}
                className={`apex-press flex h-12 flex-col items-center justify-center rounded-xl text-[15px] font-semibold tabular-nums ${
                  selected
                    ? 'text-[var(--accent-ink)]'
                    : past
                      ? 'bg-secondary text-foreground'
                      : 'bg-secondary/50 text-muted-foreground hover:text-foreground'
                }`}
                style={selected ? { background: phaseColor(wm.phase) } : undefined}
              >
                {w}
                <span
                  aria-hidden="true"
                  className="mt-1 h-1 w-1 rounded-full"
                  style={{ background: selected ? 'currentColor' : phaseColor(wm.phase), opacity: selected ? 0.6 : 0.9 }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          <Legend color={phaseColor('base')} label="Build" />
          <Legend color={phaseColor('deload')} label="Deload" />
          <Legend color={phaseColor('test')} label="Test" />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="apex-label mb-4 px-0.5">This week · {availableMinutes} min sessions</h2>
        <div className="space-y-2">
          {getSchedule().map((d, i) => {
            const isToday = i === todayIdx;
            const workout = d.workoutId ? getWorkout(d.workoutId) : null;
            const isActiveWorkout = active && workout && active.workoutId === workout.id;
            const expanded = selectedDay === d.day;
            if (!workout) {
              return (
                <div key={d.day} className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 ${isToday ? 'surface' : ''}`}>
                  <DayLabel short={d.short} isToday={isToday} />
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary/60 text-muted-foreground">
                    <Moon size={16} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-muted-foreground">Rest day</span>
                  {isToday && <TodayBadge />}
                </div>
              );
            }
            const accent = categoryColor(workout.category);
            const dayPlan = expanded
              ? planSessionForTimeBudget(workout, week, availableMinutes, planContext)
              : null;
            const dayWarmup = dayPlan
              ? getWarmupPlan(dayPlan.exerciseIds, { equipment: planContext.equipment })
              : null;
            const warmupOpen = warmupPreviewDay === d.day;
            return (
              <div key={d.day} className={`surface rounded-2xl ${isToday ? 'ring-1 ring-brand-soft' : ''}`}>
                <button
                  type="button"
                  onClick={() => {
                    const nextDay = expanded ? null : d.day;
                    setSelectedDay(nextDay);
                    if (!nextDay) setWarmupPreviewDay(null);
                  }}
                  aria-expanded={expanded}
                  className="flex w-full items-center gap-3 p-3.5 text-left"
                >
                  <DayLabel short={d.short} isToday={isToday} />
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground">
                    <Dumbbell size={16} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} aria-hidden="true" />
                      <span className="truncate text-sm font-semibold">{workout.name}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">{workout.subtitle}</span>
                  </span>
                  {isActiveWorkout ? (
                    <span className="shrink-0 text-xs font-semibold text-[var(--brand)]">Active</span>
                  ) : isToday ? <TodayBadge /> : null}
                </button>
                {expanded && (
                  <div className="animate-drawer border-t border-border/60 px-3.5 pt-2.5 pb-3.5">
                    {dayWarmup && (
                      <div className="mb-2 border-b border-border/60 pb-2">
                        <button
                          type="button"
                          onClick={() => setWarmupPreviewDay(warmupOpen ? null : d.day)}
                          aria-expanded={warmupOpen}
                          className="flex min-h-[40px] w-full items-center justify-between gap-2 py-1 text-left text-xs transition-colors hover:text-foreground"
                        >
                          <span className="min-w-0 flex-1 truncate">
                            <span className="font-semibold text-foreground">Warm-up</span>
                            <span className="mx-1.5 text-muted-foreground" aria-hidden="true">·</span>
                            <span className="tabular-nums text-muted-foreground">{dayWarmup.minutes} min</span>
                          </span>
                          <ChevronDown
                            size={14}
                            aria-hidden="true"
                            className={`shrink-0 text-muted-foreground transition-transform duration-200 ${warmupOpen ? 'rotate-180' : ''}`}
                          />
                        </button>
                        {warmupOpen && (
                          <ul className="mt-1 divide-y divide-border/40 pb-1">
                            {dayWarmup.items.map((item) => (
                              <li key={`${item.name}::${item.detail}`} className="flex items-center justify-between gap-3 py-1.5 text-[12px]">
                                <span className="min-w-0 flex-1 truncate font-medium text-foreground/90">{item.name}</span>
                                <span className="shrink-0 tabular-nums text-muted-foreground">{item.detail}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    {dayPlan?.exercisePlan?.length > 0 && (
                      <ul className="mb-3 divide-y divide-border/50">
                        {dayPlan.exercisePlan.map((item) => {
                          const ex = getExercise(item.id);
                          if (!ex) return null;
                          return (
                            <li key={item.id}>
                              <Link
                                to={`/exercise/${ex.id}`}
                                className="flex min-h-[44px] items-center gap-2.5 py-1.5 text-xs transition-colors hover:text-foreground"
                              >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/70 p-0.5">
                                  <ExerciseVisual visualId={ex.visualId} category={ex.category} animate={false} />
                                </span>
                                <span className="min-w-0 flex-1 truncate font-medium text-foreground/90">{ex.name}</span>
                                <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                                  {item.sets} {item.sets === 1 ? 'set' : 'sets'}
                                </span>
                                <ChevronRight size={13} className="shrink-0 text-muted-foreground/70" aria-hidden="true" />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={() => startWorkout(d.workoutId)}
                      className="apex-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] text-sm font-bold text-[var(--brand-fg)]"
                    >
                      <Play size={14} fill="currentColor" />
                      {active ? (isActiveWorkout ? 'Resume workout' : 'Resume current workout') : `Start ${workout.name} · ${availableMinutes} min`}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <p className="mt-6 border-t border-border pt-3.5 text-[12px] leading-relaxed text-muted-foreground">
        This is your structure, not a checklist to catch up on. Missed a day? Just follow the next session.
      </p>

      <ConfirmSheet
        open={confirmNewCycle}
        title="Start a new 8-week cycle?"
        description="Week 1 begins today. Your logged sessions and personal records are kept."
        confirmLabel="Start Week 1"
        onCancel={() => setConfirmNewCycle(false)}
        onConfirm={confirmStartNewCycle}
      />
    </div>
  );
}

function DayLabel({ short, isToday }) {
  return (
    <span className={`w-9 shrink-0 text-[12px] font-bold ${isToday ? 'text-foreground' : 'text-muted-foreground'}`}>{short}</span>
  );
}

function TodayBadge() {
  return <span className="shrink-0 text-xs font-semibold text-foreground">Today</span>;
}

function Legend({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

function phaseColor(key) {
  if (key === 'deload') return 'var(--success)';
  if (key === 'test' || key === 'comparison') return 'var(--data-alt)';
  return 'var(--brand)';
}
