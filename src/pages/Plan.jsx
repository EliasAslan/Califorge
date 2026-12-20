import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { getSchedule, getActiveProgram, getWorkout, getExercise, categoryColor, registerUserPrograms } from '@/lib/programData';
import { getPhaseForWeek, getWeekMeta, isDeloadWeek, isTestWeek, buildSession, getProgramDurationWeeks } from '@/lib/trainingLogic';
import { planSessionForTimeBudget, getWarmupPlan } from '@/lib/routines';
import {
  loadCurrentWeek, saveCurrentWeek, startNewCycle, loadActiveSession, saveActiveSession, getEnjoyment, loadSettings, saveSettings,
  loadTimeBudget, loadWeekdayBudgets,
} from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import { useWeeklyProgression } from '@/hooks/useWeeklyProgression';
import { buildBuiltinProgramTemplates, cloneProgramForEditing, bumpProgramVersion } from '@/domain/programs';
import { pauseEnrollment, resumeEnrollment, createTrainingWeekInstance } from '@/engine/weeklyProgression';
import {
  getAthleteProfile, listPrograms, putProgram, putProgramVersion,
  listEnrollments, getWeekInstance, putEnrollment, putWeekInstance,
} from '@/lib/localDatabase';
import { toast } from '@/components/ui/use-toast';
import { withViewTransition } from '@/lib/viewTransition';
import ConfirmSheet from '@/components/ConfirmSheet';
import ProgramAdapterSheet from '@/components/ProgramAdapterSheet';
import ProgramManagerSheet from '@/components/ProgramManagerSheet';
import ExerciseVisual from '@/components/ExerciseVisual';
import { Check, ChevronDown, ChevronRight, Copy, Dumbbell, Layers, Moon, Play, SkipForward, SlidersHorizontal } from 'lucide-react';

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
  const [adapterOpen, setAdapterOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [programBusy, setProgramBusy] = useState(false);
  const [userPrograms, setUserPrograms] = useState([]);
  const [athleteProfile, setAthleteProfile] = useState(null);
  const { data: sessions = [] } = useSessions();
  const weekly = useWeeklyProgression(programId);
  const totalWeeks = getProgramDurationWeeks(programId);

  const loadProgramsState = async () => {
    try {
      const [saved, prof] = await Promise.all([listPrograms(), getAthleteProfile('default')]);
      registerUserPrograms(saved);
      setUserPrograms(saved);
      setAthleteProfile(prof);
    } catch { /* non-fatal */ }
  };

  useEffect(() => {
    loadProgramsState();
    const onSync = () => { loadProgramsState(); };
    window.addEventListener('califorge:migrations-complete', onSync);
    return () => window.removeEventListener('califorge:migrations-complete', onSync);
  }, []);

  const handleSaveDraftProgram = async ({ program: draft, versionRecord }) => {
    setProgramBusy(true);
    try {
      await putProgram(draft);
      await putProgramVersion(versionRecord);
      await loadProgramsState();
      setAdapterOpen(false);
      toast({
        title: 'Personalized draft saved',
        description: `${draft.name} (${draft.durationWeeks} weeks) saved. Switch to it anytime in Manage programs.`,
      });
    } catch (error) {
      toast({ title: 'Could not save draft', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setProgramBusy(false);
    }
  };

  const handleSwitchProgram = async (targetProgram) => {
    if (!targetProgram?.id || targetProgram.id === programId) return;
    setProgramBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const d = new Date();
      const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const enrollments = await listEnrollments();
      // Pause currently active enrollment cleanly
      const outgoing = enrollments.find((e) => e.status === 'active');
      if (outgoing) {
        const outWeek = outgoing.activeWeekInstanceId ? await getWeekInstance(outgoing.activeWeekInstanceId) : null;
        const paused = pauseEnrollment(outgoing, outWeek, nowIso);
        await putEnrollment(paused.enrollment);
        if (paused.weekInstance) await putWeekInstance(paused.weekInstance);
      }
      // Resume existing paused enrollment for target program, or start a fresh enrollment
      const existingTarget = enrollments.find((e) => e.programId === targetProgram.id && e.status === 'paused');
      let targetWeekNum = 1;
      if (existingTarget) {
        const targetWeek = existingTarget.activeWeekInstanceId ? await getWeekInstance(existingTarget.activeWeekInstanceId) : null;
        const resumed = resumeEnrollment(existingTarget, targetWeek);
        await putEnrollment(resumed.enrollment);
        if (resumed.weekInstance) {
          await putWeekInstance(resumed.weekInstance);
          targetWeekNum = resumed.weekInstance.weekNumber || 1;
        }
      } else {
        const enrId = `enr_${targetProgram.id}_${Date.now()}`;
        const freshEnrollment = {
          id: enrId,
          programId: targetProgram.id,
          programVersion: targetProgram.version || 1,
          cycleNumber: 1,
          status: 'active',
          startedAt: nowIso,
          pausedAt: null,
          completedAt: null,
          activeWeekInstanceId: null,
          phaseProgress: {
            currentPhaseId: targetProgram.phases?.[0]?.id || null,
            completedWeeksInPhase: 0,
            totalPlannedSlotsInPhase: 0,
            completedSlotsInPhase: 0,
          },
        };
        const wk1 = createTrainingWeekInstance({
          enrollment: freshEnrollment,
          program: targetProgram,
          weekNumber: 1,
          startDateKey: todayKey,
        });
        freshEnrollment.activeWeekInstanceId = wk1.id;
        await putWeekInstance(wk1);
        await putEnrollment(freshEnrollment);
      }

      const currentSettings = loadSettings();
      saveCurrentWeek(targetWeekNum, targetProgram.id, targetProgram.durationWeeks || 8);
      saveSettings({ ...currentSettings, activeProgram: targetProgram.id });
      setProgramId(targetProgram.id);
      setWeek(targetWeekNum);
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
  const weekMeta = getWeekMeta(week, programId);
  const todayIdx = DOW_TO_SCHED[new Date().getDay()];

  return (
    <div className="cf-page animate-stagger pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-5">
        <div className="min-w-0 flex-1">
          <p className="cf-label">Training plan</p>
          <h1 className="mt-1 text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">{getActiveProgram().name}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAdapterOpen(true)}
            className="cf-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-secondary/40 px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <SlidersHorizontal size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Personalize</span>
          </button>
          <button
            type="button"
            onClick={() => setManagerOpen(true)}
            className="cf-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-secondary/40 px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Layers size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Programs</span>
          </button>
        </div>
      </header>

      <section aria-label="Choose training week" className="surface rounded-3xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="cf-label">Week {week} of {totalWeeks}</p>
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
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{weekMeta.note}</p>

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
                className={`cf-press flex h-12 flex-col items-center justify-center rounded-xl text-[15px] font-semibold tabular-nums ${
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
        <h2 className="cf-label mb-4 px-0.5">This week · {availableMinutes} min sessions</h2>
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
                    <span className="mt-0.5 block truncate text-[12px] text-muted-foreground tabular-nums">
                      {exerciseCount} {exerciseCount === 1 ? 'exercise' : 'exercises'} · {dayBudget} min
                      {workout.subtitle ? ` · ${workout.subtitle}` : ''}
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
                      className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] text-sm font-bold text-[var(--brand-fg)]"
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
                        className="cf-press mt-2 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-transparent text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/40 hover:text-foreground disabled:opacity-45"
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
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-3.5">
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          This is your structure, not a checklist to catch up on. Missed a day? Just follow the next session.
        </p>
        <button
          type="button"
          onClick={() => handleCloneProgram()}
          className="cf-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-secondary/40 px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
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

      <ProgramAdapterSheet
        open={adapterOpen}
        athleteProfile={athleteProfile}
        settings={loadSettings()}
        sessions={sessions}
        busy={programBusy}
        onClose={() => setAdapterOpen(false)}
        onSaveDraft={handleSaveDraftProgram}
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
