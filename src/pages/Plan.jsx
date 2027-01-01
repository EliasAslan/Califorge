import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { getSchedule, getActiveProgram, getWorkout, getExercise, categoryColor, registerUserPrograms } from '@/lib/programData';
import { getPhaseForWeek, getWeekMeta, isDeloadWeek, isTestWeek, buildSession, getProgramDurationWeeks } from '@/lib/trainingLogic';
import { planSessionForTimeBudget, getWarmupPlan } from '@/lib/routines';
import {
  loadCurrentWeek, saveCurrentWeek, startNewCycle, loadActiveSession, saveActiveSession, getEnjoyment, loadSettings,
  loadTimeBudget, loadWeekdayBudgets,
} from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import { useWeeklyProgression } from '@/hooks/useWeeklyProgression';
import { buildBuiltinProgramTemplates, cloneProgramForEditing, bumpProgramVersion } from '@/domain/programs';
import { activateProgram } from '@/lib/programEnrollment';
import {
  listPrograms, putProgram, putProgramVersion,
} from '@/lib/localDatabase';
import { toast } from '@/components/ui/use-toast';
import { withViewTransition } from '@/lib/viewTransition';
import ConfirmSheet from '@/components/ConfirmSheet';
import ProgramManagerSheet from '@/components/ProgramManagerSheet';
import ExerciseVisual from '@/components/ExerciseVisual';
import SettingsButton from '@/components/SettingsButton';
import { Check, ChevronDown, ChevronRight, Copy, Dumbbell, Layers, Moon, Play, Plus, SkipForward } from 'lucide-react';

const DOW_TO_SCHED = [6, 0, 1, 2, 3, 4, 5];

export default function Plan() {
  const navigate = useNavigate();
  const [programId, setProgramId] = useState(() => getActiveProgram().id);
  const [week, setWeek] = useState(() => loadCurrentWeek(getActiveProgram().id));
  const [active, setActive] = useState(() => loadActiveSession());
  // Session length is chosen on Home; the plan just follows it.
  const [availableMinutes, setAvailableMinutes] = useState(loadTimeBudget);
  const [weekdayBudgets, setWeekdayBudgets] = useState(loadWeekdayBudgets);
  const [selectedDay, setSelectedDay] = useState(null);
  const [warmupPreviewDay, setWarmupPreviewDay] = useState(null);
  const [confirmNewCycle, setConfirmNewCycle] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [programBusy, setProgramBusy] = useState(false);
  const [userPrograms, setUserPrograms] = useState([]);
  const { data: sessions = [] } = useSessions();
  const weekly = useWeeklyProgression(programId);
  const totalWeeks = getProgramDurationWeeks(programId);

  const loadProgramsState = async () => {
    try {
      const saved = await listPrograms();
      registerUserPrograms(saved);
      setUserPrograms(saved);
    } catch { /* non-fatal */ }
  };

  useEffect(() => {
    loadProgramsState();
    const onSync = () => { loadProgramsState(); };
    window.addEventListener('califorge:migrations-complete', onSync);
    return () => window.removeEventListener('califorge:migrations-complete', onSync);
  }, []);

  const handleSwitchProgram = async (targetProgram) => {
    if (!targetProgram?.id || targetProgram.id === programId) return;
    setProgramBusy(true);
    try {
      const { weekNumber } = await activateProgram({ targetProgram });
      setProgramId(targetProgram.id);
      setWeek(weekNumber);
      setManagerOpen(false);
      toast({ title: 'Active program updated', description: `Switched to ${targetProgram.name}. Previous cycle was paused safely.` });
    } catch (error) {
      toast({ title: 'Could not switch program', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setProgramBusy(false);
    }
  };

  const handleEditUserProgram = async (targetProgram, patch) => {
    setProgramBusy(true);
    try {
      const { program: nextProgram, versionRecord } = bumpProgramVersion(targetProgram, patch);
      await putProgram(nextProgram);
      await putProgramVersion(versionRecord);
      await loadProgramsState();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
      toast({ title: 'Program updated', description: `Saved ${nextProgram.name} (v${nextProgram.version}). Prior version kept in history.` });
    } catch (error) {
      toast({ title: 'Could not save edit', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setProgramBusy(false);
    }
  };

  const handleCloneProgram = async (sourceOverride = null) => {
    setProgramBusy(true);
    try {
      const templates = buildBuiltinProgramTemplates();
      const source = sourceOverride || weekly.program || templates[programId] || templates.skill;
      const clonedId = `prog_${source.id}_${Date.now()}`;
      const { program: cloned, versionRecord } = cloneProgramForEditing(source, { id: clonedId });
      await putProgram(cloned);
      await putProgramVersion(versionRecord);
      await loadProgramsState();
      toast({ title: 'Editable copy saved', description: `${cloned.name} was saved locally without changing your active cycle.` });
    } catch (error) {
      toast({ title: 'Could not copy program', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setProgramBusy(false);
    }
  };

  useEffect(() => {
    const sync = () => {
      const nextProgramId = getActiveProgram().id;
      setProgramId(nextProgramId);
      setWeek(loadCurrentWeek(nextProgramId));
      setActive(loadActiveSession());
      setAvailableMinutes(loadTimeBudget());
      setWeekdayBudgets(loadWeekdayBudgets());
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
  const todayIdx = DOW_TO_SCHED[new Date().getDay()];

  return (
    <div className="cf-page-wide animate-stagger pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex flex-col gap-3.5 pb-5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.025em] sm:text-[1.875rem]">{getActiveProgram().name}</h1>
          <SettingsButton className="mt-0.5" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setManagerOpen(true)}
            className="cf-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary/65 px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Layers size={15} strokeWidth={1.85} aria-hidden="true" className="text-muted-foreground" />
            <span className="truncate">Programs</span>
          </button>
          <Link
            to="/build"
            className="cf-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary/65 px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Dumbbell size={15} strokeWidth={1.85} aria-hidden="true" className="text-muted-foreground" />
            <span className="truncate">Routines</span>
          </Link>
          <button
            type="button"
            onClick={() => navigate('/programs/create')}
            className="cf-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary/65 px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Plus size={15} strokeWidth={2} aria-hidden="true" className="text-muted-foreground" />
            <span className="truncate">New plan</span>
          </button>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-7">
      <section aria-label="Choose training week" className="surface rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="cf-label tabular-nums">Week {week} of {totalWeeks}</p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-[-0.02em]">{phase.label}</h2>
          </div>
          {(isDeloadWeek(week, programId) || isTestWeek(week, programId)) && (
            <span
              className="shrink-0 pt-0.5 text-xs font-semibold"
              style={{ color: phaseColor(phase.key) }}
            >
              {isDeloadWeek(week, programId) ? 'Lighter week' : 'Test week'}
            </span>
          )}
        </div>

        <div
          className={`mt-4 grid gap-1.5 ${
            totalWeeks <= 4
              ? 'grid-cols-4'
              : totalWeeks <= 6
                ? 'grid-cols-6'
                : 'grid-cols-4 sm:grid-cols-8'
          }`}
        >
          {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((w) => {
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
                className={`cf-press flex h-[52px] flex-col items-center justify-center rounded-xl text-[16px] font-semibold tabular-nums ${
                  selected
                    ? ''
                    : past
                      ? 'bg-secondary text-foreground'
                      : 'bg-secondary/50 text-muted-foreground hover:text-foreground'
                }`}
                style={selected ? { background: phaseColor(wm.phase), color: phaseFgColor(wm.phase) } : undefined}
              >
                {w}
                <span
                  aria-hidden="true"
                  className="mt-1 h-1 w-1 rounded-full"
                  style={{ background: selected ? 'currentColor' : phaseColor(wm.phase), opacity: selected ? 0.65 : 0.95 }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          <Legend color={phaseColor('base')} label="Build" />
          {Array.from({ length: totalWeeks }, (_, i) => i + 1).some((w) => isDeloadWeek(w, programId)) && (
            <Legend color={phaseColor('deload')} label="Deload" />
          )}
          {Array.from({ length: totalWeeks }, (_, i) => i + 1).some((w) => isTestWeek(w, programId)) && (
            <Legend color={phaseColor('test')} label="Test" />
          )}
        </div>
      </section>

      <section className="mt-8 lg:mt-0">
        <h2 className="cf-label mb-4 px-0.5 tabular-nums">This week · {availableMinutes} min sessions</h2>
        <div className="space-y-2">
          {getSchedule().map((d, i) => {
            const isToday = i === todayIdx;
            const workout = d.workoutId ? getWorkout(d.workoutId) : null;
            const isActiveWorkout = active && workout && active.workoutId === workout.id;
            const expanded = selectedDay === d.day;
            if (!workout) {
              return (
                <div key={d.day} className={`flex items-center gap-3.5 rounded-2xl px-4 py-3.5 ${isToday ? 'surface' : ''}`}>
                  <DayLabel short={d.short} isToday={isToday} />
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary/65 text-muted-foreground">
                    <Moon size={19} strokeWidth={1.85} />
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-semibold text-muted-foreground">Rest day</span>
                  {isToday && <TodayBadge />}
                </div>
              );
            }
            const accent = categoryColor(workout.category);
            const matchingSlot = (weekly.weekInstance?.weekNumber === week ? weekly.weekInstance.slots : [])
              .find((s) => s.workoutId === d.workoutId) || null;
            const isCompletedSlot = matchingSlot?.status === 'completed';
            const isSkippedSlot = matchingSlot?.status === 'skipped';
            const dayBudget = weekdayBudgets[d.short.toLowerCase()] ?? availableMinutes;
            const exerciseCount = Array.isArray(workout.exercises) ? workout.exercises.length : 0;
            const dayPlan = expanded
              ? planSessionForTimeBudget(workout, week, dayBudget, planContext)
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
                  className="cf-press flex w-full items-center gap-3.5 p-4 text-left"
                >
                  <DayLabel short={d.short} isToday={isToday} />
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-foreground/85">
                    <Dumbbell size={20} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} aria-hidden="true" />
                      <span className="truncate text-[15px] font-semibold">{workout.name}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground tabular-nums">
                      {exerciseCount} {exerciseCount === 1 ? 'exercise' : 'exercises'} · {dayBudget} min
                    </span>
                  </span>
                  {isActiveWorkout ? (
                    <span className="shrink-0 text-xs font-semibold text-[var(--brand)]">Active</span>
                  ) : isCompletedSlot ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--success)]">
                      <Check size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Done</span>
                    </span>
                  ) : isSkippedSlot ? (
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">Skipped</span>
                  ) : isToday ? <TodayBadge /> : null}
                  <ChevronDown
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className={`shrink-0 text-muted-foreground/70 transition-transform duration-200 ease-out ${
                      expanded ? 'rotate-180 text-foreground' : ''
                    }`}
                  />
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
                    {dayPlan?.adjustments?.reasons?.length > 0 && (
                      <div className="mb-2.5 rounded-xl border border-foreground/[0.06] bg-secondary/45 px-3 py-2 text-[11.5px] leading-snug text-muted-foreground">
                        {dayPlan.adjustments.reasons.join(' ')}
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
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium text-foreground/90">{ex.name}</span>
                                  {item.substitutedFrom && (
                                    <span className="block truncate text-[10.5px] text-muted-foreground">
                                      Adapted from {item.substitutedFrom}
                                    </span>
                                  )}
                                </span>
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
                      className="cf-press inline-flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand)] text-[15.5px] font-semibold text-[var(--brand-fg)]"
                    >
                      <Play size={14} fill="currentColor" />
                      {active ? (isActiveWorkout ? 'Resume workout' : 'Resume current workout') : `Start ${workout.name} · ${dayBudget} min`}
                    </button>
                    {matchingSlot && matchingSlot.status === 'planned' && !active && (
                      <button
                        type="button"
                        disabled={weekly.busy}
                        onClick={async () => {
                          const ok = await weekly.skipSlot(matchingSlot.slotId, 'rest');
                          if (ok) {
                            toast({ title: 'Session skipped', description: `${workout.name} marked as skipped for Week ${week}.` });
                          }
                        }}
                        className="cf-press mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-transparent text-[13px] font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground disabled:opacity-45"
                      >
                        <SkipForward size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>Skip this session</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      </div>
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={() => handleCloneProgram()}
          className="cf-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-transparent px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
        >
          <Copy size={14} strokeWidth={1.85} aria-hidden="true" />
          <span>Save copy</span>
        </button>
      </div>

      <ConfirmSheet
        open={confirmNewCycle}
        title={`Start a new ${totalWeeks}-week cycle?`}
        description="Week 1 begins today. Your logged sessions and personal records are kept."
        confirmLabel="Start Week 1"
        onCancel={() => setConfirmNewCycle(false)}
        onConfirm={confirmStartNewCycle}
      />

      <ProgramManagerSheet
        open={managerOpen}
        activeProgramId={programId}
        builtinPrograms={Object.values(buildBuiltinProgramTemplates())}
        userPrograms={userPrograms}
        busy={programBusy}
        onClose={() => setManagerOpen(false)}
        onSelectProgram={handleSwitchProgram}
        onCloneProgram={handleCloneProgram}
        onSaveEdit={handleEditUserProgram}
        onCreateNew={() => {
          setManagerOpen(false);
          navigate('/programs/create');
        }}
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
      <span className="h-2 w-2 rounded-full ring-1 ring-foreground/10" style={{ background: color }} />
      {label}
    </span>
  );
}

function phaseColor(key) {
  if (key === 'deload') return 'var(--phase-deload)';
  if (key === 'test' || key === 'comparison') return 'var(--phase-test)';
  return 'var(--brand)';
}

function phaseFgColor(key) {
  if (key === 'deload') return 'var(--phase-deload-fg)';
  if (key === 'test' || key === 'comparison') return 'var(--phase-test-fg)';
  return 'var(--brand-fg)';
}
