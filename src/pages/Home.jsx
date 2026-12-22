import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { haptic, triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, ChevronRight, Flag, Play, Shuffle, SlidersHorizontal, X } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, getSchedule, RECOVERY } from '@/lib/programData';
import { routineMinutes, getWarmupPlan, getCooldownItems, planSessionForTimeBudget } from '@/lib/routines';
import { getPhaseForWeek, getProgramDurationWeeks, buildSession, buildCustomSession, isSameDay, formatDuration, formatTarget, getProgramSessions, getPlanLedWorkoutRecommendation, estimateRemainingSessionSeconds } from '@/lib/trainingLogic';
import {
  loadCurrentWeek, loadActiveSession, saveActiveSession, clearActiveSession, getEnjoyment, loadSettings,
  loadWarmupProgress, saveWarmupProgress, loadEffectiveTimeBudget, saveTodayTimeOverride, clampTimeBudget, TIME_PRESETS,
  hasDismissedEquipmentNudge, dismissEquipmentNudge, loadAllProgramWeeks, loadProgramCycleStarts,
} from '@/lib/storage';
import { getMeta, putMeta, getAthleteProfile, putAthleteProfile } from '@/lib/localDatabase';
import { evaluateReleaseOnboarding, buildAcknowledgedReleaseState } from '@/domain/releases';
import { normalizeAthleteProfile, sanitizeAthleteGoals } from '@/domain/athleteProfile';
import { useCustomWorkouts, useSessions } from '@/hooks/useTrainingData';
import { useWeeklyProgression } from '@/hooks/useWeeklyProgression';
import { withViewTransition } from '@/lib/viewTransition';
import ExerciseVisual from '@/components/ExerciseVisual';
import WheelSheet from '@/components/workout/WheelSheet';
import ConfirmSheet from '@/components/ConfirmSheet';
import WeeklyReviewSheet from '@/components/WeeklyReviewSheet';
import ReleaseIntroSheet from '@/components/ReleaseIntroSheet';
import RoutineChecklist, { routineItemKey } from '@/components/RoutineChecklist';
import { DataErrorBanner, DataLoadingCard } from '@/components/DataState';

const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MINUTE = 60 * 1000;
const RECOVER_ITEMS = [
  { name: 'Hydrate', detail: '500 ml+ water' },
  { name: 'Protein & meal', detail: 'Within 2 hours' },
  { name: 'Prioritize sleep', detail: '7–9 hours' },
];

// Home is a run sheet for today: warm-up → workout → cooldown, in order, with
// real clock times so "how long" becomes "done by when".
export default function Home() {
  const navigate = useNavigate();
  const now = useNow();
  const [week, setWeek] = useState(1);
  const [active, setActive] = useState(null);
  const [timeBudget, setTimeBudgetState] = useState(loadEffectiveTimeBudget);
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
  const [releaseState, setReleaseState] = useState(null);
  const [releaseOnboarding, setReleaseOnboarding] = useState(null);
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [workoutOverride, setWorkoutOverride] = useState(null);
  const [customWorkoutOverride, setCustomWorkoutOverride] = useState(null);
  const [showWorkoutOptions, setShowWorkoutOptions] = useState(false);
  const [trainOnRestDay, setTrainOnRestDay] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(hasDismissedEquipmentNudge);
  const [, setSettingsTick] = useState(0);
  const {
    data: sessions = [],
    isLoading: sessionsLoading,
    isError: sessionsError,
    error: sessionsErrObj,
    refetch: refetchSessions,
  } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();

  const programId = getActiveProgramId();
  const totalWeeks = getProgramDurationWeeks(programId);
  const weekly = useWeeklyProgression(programId);
  const hasPendingReview = !active && weekly.review?.status === 'pending' && Boolean(weekly.weekInstance);
  useEffect(() => {
    const syncState = () => {
      const pid = getActiveProgramId();
      setWeek(loadCurrentWeek(pid));
      setActive(loadActiveSession());
      setSettingsTick((t) => t + 1);
    };
    syncState();
    window.addEventListener('califorge:settings-changed', syncState);
    window.addEventListener('califorge:session-changed', syncState);
    return () => {
      window.removeEventListener('califorge:settings-changed', syncState);
      window.removeEventListener('califorge:session-changed', syncState);
    };
  }, [programId]);

  const setTimeBudget = (minutes) => {
    const next = clampTimeBudget(minutes);
    setTimeBudgetState(next);
    saveTodayTimeOverride(next);
  };

  useEffect(() => {
    if (sessionsLoading || sessionsError) return;
    let cancelled = false;
    (async () => {
      try {
        const storedState = await getMeta('release_state');
        if (cancelled) return;
        const currentSettings = loadSettings();
        const hasHistory = sessions.length > 0 || customWorkouts.length > 0;
        const hasExistingProfile = Boolean(
          (currentSettings.athleteName && currentSettings.athleteName !== 'Athlete')
          || currentSettings.lastBackupAt
          || Object.keys(loadAllProgramWeeks() || {}).length > 0
          || Object.keys(loadProgramCycleStarts() || {}).length > 0
          || Object.keys(currentSettings.coachRest || {}).length > 0,
        );
        const decision = evaluateReleaseOnboarding({
          releaseState: storedState,
          hasHistory,
          hasExistingProfile,
          hasActiveSession: Boolean(active),
          displayName: currentSettings.athleteName,
          counts: { sessions: sessions.length, customWorkouts: customWorkouts.length },
        });
        setReleaseState(storedState);
        if (decision.mode === 'welcome') {
          navigate('/onboarding', { replace: true });
          return;
        }
        setReleaseOnboarding(decision.mode === 'upgrade' ? decision : null);
      } catch { /* keep Home resilient */ }
    })();
    return () => { cancelled = true; };
  }, [active, customWorkouts.length, sessions.length, sessionsError, sessionsLoading]);

  const acknowledgeRelease = async ({ action, primaryGoals = null, navigateTo = null }) => {
    if (!releaseOnboarding) return;
    setReleaseBusy(true);
    try {
      const nowIso = new Date().toISOString();
      if (Array.isArray(primaryGoals) && primaryGoals.length > 0) {
        const existingProfile = normalizeAthleteProfile(await getAthleteProfile('default'));
        await putAthleteProfile({
          ...existingProfile,
          goals: sanitizeAthleteGoals({ primary: primaryGoals, secondary: existingProfile.goals.secondary }),
          updatedAt: nowIso,
        });
      }
      const nextState = buildAcknowledgedReleaseState({
        previous: releaseState,
        cohort: releaseOnboarding.cohort,
        action,
        nowIso,
      });
      await putMeta(nextState);
      setReleaseState(nextState);
      setReleaseOnboarding(null);
      if (navigateTo) navigate(navigateTo);
    } finally {
      setReleaseBusy(false);
    }
  };

  const program = getActiveProgram();
  const settings = loadSettings();
  const phase = getPhaseForWeek(week, programId);
  const context = { sessions, enjoyment: getEnjoyment(), equipment: settings.equipment, programId };
  const recommendation = getPlanLedWorkoutRecommendation(programId, now);
  const programWorkouts = getProgramWorkouts(programId);
  const selectedCustomWorkout = customWorkoutOverride
    ? customWorkouts.find((item) => item.id === customWorkoutOverride) || null
    : null;
  const selectedWorkoutId = workoutOverride && programWorkouts[workoutOverride] ? workoutOverride : recommendation?.workoutId;
  const plannedWorkout = getWorkout(selectedWorkoutId);
  const workout = selectedCustomWorkout ? {
    id: selectedCustomWorkout.id,
    name: selectedCustomWorkout.name,
    subtitle: 'Created by you',
    category: getExercise(selectedCustomWorkout.exercises[0])?.category || 'push',
    exercises: selectedCustomWorkout.exercises,
    isCustom: true,
  } : plannedWorkout;
  const isOptional = !!(workoutOverride || customWorkoutOverride || (recommendation?.isRestDay && trainOnRestDay));
  const isRestDay = !!recommendation?.isRestDay && !trainOnRestDay && !workoutOverride && !customWorkoutOverride;
  const timePlan = workout
    ? planSessionForTimeBudget(workout, week, timeBudget, context)
    : { exercisePlan: [], exerciseIds: [], estimatedMinutes: 0 };
  const exerciseIds = timePlan.exerciseIds;
  const todaySession = getProgramSessions(sessions, programId)
    .filter((session) => isSameDay(new Date(session.date), now))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .find((session) => completedCount(session) >= 1);
  const doneToday = !!todaySession && !active;
  const mode = active ? 'active' : doneToday ? 'done' : isRestDay ? 'rest' : workout ? 'planned' : 'empty';
  const showEquipmentNudge = !sessionsLoading && !sessionsError && sessions.length === 0 && !active && !nudgeDismissed;

  // Routines for each stop of the run sheet; checklists persist for the day.
  const sessionExercises = active
    ? (active.exercises || []).map((e) => e.exerciseId).filter(Boolean)
    : doneToday ? todaySession.exercises : exerciseIds;
  const warmupKey = active ? (active.workoutId || 'workout-warmup') : (workout?.id || 'workout-warmup');
  const warmupPlan = getWarmupPlan(sessionExercises, { equipment: settings.equipment });
  const warmupItems = warmupPlan.items;
  const warmup = usePersistedChecklist(warmupKey);
  const cooldownKey = todaySession ? (todaySession.id || todaySession.date || 'today-cooldown') : 'today-cooldown';
  const cooldownItems = getCooldownItems(sessionExercises);
  const cooldown = usePersistedChecklist(cooldownKey);
  const recovery = usePersistedChecklist('recovery');
  const recoverRefuel = usePersistedChecklist('recover-refuel');

  const warmupMin = warmupPlan.minutes;
  const rawCooldownMin = routineMinutes(cooldownItems);
  const cooldownMin = timePlan.includeCooldown === false ? 0 : rawCooldownMin;
  const warmupDone = warmupItems.length > 0 && warmupItems.every((item) => warmup.completed.includes(routineItemKey(item)));
  const cooldownDone = cooldownItems.length > 0 && cooldownItems.every((item) => cooldown.completed.includes(routineItemKey(item)));
  const recoveryDone = RECOVERY.every((item) => recovery.completed.includes(routineItemKey(item)));
  const recoverRefuelDone = RECOVER_ITEMS.every((item) => recoverRefuel.completed.includes(routineItemKey(item)));
  const recoverState = recoverRefuelDone
    ? 'done'
    : (mode === 'done' && (cooldownDone || cooldownItems.length === 0)) || (mode === 'rest' && recoveryDone)
      ? 'current'
      : 'finish';
  const recoverMeta = recoverRefuelDone
    ? 'All set for today'
    : countDone(RECOVER_ITEMS, recoverRefuel) > 0
      ? `${countDone(RECOVER_ITEMS, recoverRefuel)}/${RECOVER_ITEMS.length} checked · Protein, water, sleep`
      : 'Protein, water, sleep';

  const weekDays = useMemo(() => buildWeekDays(now, getSchedule(programId), sessions), [now, programId, sessions]);

  const startWorkout = () => {
    if (active) { withViewTransition(() => navigate('/workout'), 'console-in'); return; }
    if (!workout || !exerciseIds.length) return;
    const sessionWeek = loadCurrentWeek(programId);
    const sessionPlan = planSessionForTimeBudget(workout, sessionWeek, timeBudget, context);
    if (!sessionPlan.exercisePlan.length) return;
    const session = workout.isCustom
      ? buildCustomSession(workout.name, sessionPlan.exerciseIds, sessionWeek, sessionPlan.mode, programId, {
          exercisePlan: sessionPlan.exercisePlan,
          timeBudgetMin: timeBudget,
          workoutBudgetMin: sessionPlan.workoutBudgetMin,
        })
      : buildSession(workout.id, sessionWeek, sessionPlan.mode, {
          ...context,
          exercisePlan: sessionPlan.exercisePlan,
          timeBudgetMin: timeBudget,
          workoutBudgetMin: sessionPlan.workoutBudgetMin,
        });
    if (!session) return;
    saveActiveSession(session);
    triggerFeedback('workoutStart');
    withViewTransition(() => navigate('/workout'), 'console-in');
  };

  const discardActive = () => {
    setConfirmDiscardOpen(true);
  };

  const confirmDiscardActive = () => {
    clearActiveSession();
    setActive(null);
    setConfirmDiscardOpen(false);
  };

  const chooseWorkout = (id, isCustom) => {
    setWorkoutOverride(isCustom ? null : id);
    setCustomWorkoutOverride(isCustom ? id : null);
    setTrainOnRestDay(true);
    setShowWorkoutOptions(false);
  };

  const restorePlan = () => {
    setWorkoutOverride(null); setCustomWorkoutOverride(null); setTrainOnRestDay(false); setShowWorkoutOptions(false);
  };

  // ── Clock times for each stop ──
  const t0 = now.getTime();
  const planned = {
    warmup: t0,
    workout: t0 + warmupMin * MINUTE,
    cooldown: t0 + (warmupMin + timePlan.estimatedMinutes) * MINUTE,
    end: t0 + (warmupMin + timePlan.estimatedMinutes + cooldownMin) * MINUTE,
  };
  const activeStart = active ? Number(active.startedAt) || t0 : t0;
  // What is left of a running workout, at your own pace, from now.
  const activeRemainingMs = active ? estimateRemainingSessionSeconds(active, sessions) * 1000 : 0;
  const activeTimes = {
    workout: activeStart,
    cooldown: t0 + activeRemainingMs,
  };
  activeTimes.end = activeTimes.cooldown + cooldownMin * MINUTE;
  const doneTimes = todaySession ? (() => {
    const finished = new Date(todaySession.finishedAt || todaySession.date).getTime();
    const started = todaySession.startedAt ? new Date(todaySession.startedAt).getTime() : finished - (todaySession.durationSec || 0) * 1000;
    return { workout: started, cooldown: finished, end: finished + cooldownMin * MINUTE };
  })() : null;

  const isPreset = TIME_PRESETS.includes(timeBudget);
  const activeDone = active ? completedCount(active) : 0;
  const activeTotal = active ? (active.exercises || []).reduce((n, e) => n + (e.sets || []).length, 0) : 0;

  return (
    <div className="cf-page animate-stagger pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      {/* Header */}
      <header>
        <p className="cf-label">Today</p>
        <h1 className="mt-1 text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em] text-balance">
          {formatDate(now)}
        </h1>
        <Link to="/plan" className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
          <span className="font-medium text-foreground">{program.name}</span>
          <span aria-hidden="true">·</span>
          <span>Week {week} of {totalWeeks}</span>
          <span aria-hidden="true">·</span>
          <span>{phase.label}</span>
        </Link>
      </header>

      <WeekStrip days={weekDays} />

      {hasPendingReview && (
        <section
          aria-label="Weekly review ready"
          className="surface mt-5 flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              Week {weekly.weekInstance.weekNumber} ready to review
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {weekly.review.summary.completedSlotIds.length} of {weekly.weekInstance.slots.length} planned sessions completed
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReviewSheetOpen(true)}
            className="cf-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
            style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
          >
            <span>Review</span>
            <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </section>
      )}

      {sessionsError && (
        <DataErrorBanner error={sessionsErrObj} onRetry={refetchSessions} className="mt-5" />
      )}

      {showEquipmentNudge && (
        <div className="surface mt-5 flex items-center gap-3 rounded-2xl px-4 py-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground">
            <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-foreground">Tailor your equipment</p>
            <p className="text-[12px] leading-snug text-muted-foreground">
              {settings.equipment?.length || 0} items selected — exercises adapt to your gear
            </p>
          </div>
          <Link
            to="/profile"
            onClick={() => { dismissEquipmentNudge(); setNudgeDismissed(true); }}
            className="surface-subtle cf-press inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-3 text-xs font-medium text-foreground"
          >
            Review
          </Link>
          <button
            type="button"
            onClick={() => { dismissEquipmentNudge(); setNudgeDismissed(true); }}
            aria-label="Dismiss equipment tip"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {sessionsLoading && !active && sessions.length === 0 ? (
        <DataLoadingCard label="Loading today's session…" className="mt-6" />
      ) : (
      <>
      {/* ── Session clock: what, how long, done by when ── */}
      {mode === 'planned' && (
        <section aria-label="Today's session" className="surface mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="cf-label">
              {isOptional ? 'Your pick for today' : `Today · ${recommendation?.scheduledDay || 'Planned'}`}
            </p>
            {isOptional ? (
              <button type="button" onClick={restorePlan} className="text-[12px] font-semibold text-muted-foreground hover:text-foreground">
                Back to plan
              </button>
            ) : (
              <SwapButton open={showWorkoutOptions} onClick={() => setShowWorkoutOptions((v) => !v)} />
            )}
          </div>
          <h2 className="mt-1 text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.025em]">{workout.name}</h2>
          {workout.subtitle && <p className="mt-1 truncate text-sm text-muted-foreground">{workout.subtitle}</p>}

          <div className="mt-6 flex items-end justify-between gap-3">
            <BigFigure label="Total session" value={`~${warmupMin + timePlan.estimatedMinutes + cooldownMin}`} unit="min" />
            <BigFigure label="Done by" value={formatTime(planned.end)} align="right" />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
            {warmupMin}m warm-up · {timePlan.estimatedMinutes}m workout
            {cooldownMin > 0 ? ` · ${cooldownMin}m cooldown` : ''}
            {timePlan.paceSummary?.label ? ` · ${timePlan.paceSummary.label}` : ''}
          </p>

          <div className="mt-5">
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Training time">
              {TIME_PRESETS.map((minutes) => {
                const selected = timeBudget === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => { haptic('selection'); setTimeBudget(minutes); }}
                    aria-pressed={selected}
                    className={`cf-press h-10 rounded-xl text-[13px] font-semibold tabular-nums ${
                      selected ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {minutes}′
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => { haptic('selection'); setTimeSheetOpen(true); }}
                aria-pressed={!isPreset}
                className={`cf-press h-10 rounded-xl px-1.5 text-[13px] font-semibold tabular-nums ${
                  !isPreset ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground hover:text-foreground'
                }`}
              >
                {isPreset ? 'Other' : `${timeBudget}′`}
              </button>
            </div>
          </div>
          <PrimaryButton onClick={startWorkout} disabled={!exerciseIds.length}>
            <Play size={16} fill="currentColor" /> Start workout
          </PrimaryButton>
        </section>
      )}

      {mode === 'active' && (
        <section aria-label="Session in progress" className="surface mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="cf-label flex items-center gap-2">
              <LiveDot paused={active.paused} />
              {active.paused ? 'Paused' : 'In progress'}
            </p>
            <button type="button" onClick={discardActive} className="text-[12px] font-semibold text-muted-foreground hover:text-destructive">
              Discard
            </button>
          </div>
          <h2 className="mt-1 text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.025em]">{active.workoutName}</h2>
          <div className="mt-6 flex items-end justify-between gap-3">
            <BigFigure label="Sets" value={`${activeDone}`} unit={`/ ${activeTotal}`} />
            <BigFigure label="Done by" value={formatTime(activeTimes.end)} align="right" />
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full w-full origin-left rounded-full bg-[var(--brand)] transition-transform duration-300"
              style={{ transform: `scaleX(${activeTotal ? activeDone / activeTotal : 0})` }}
            />
          </div>
          <PrimaryButton onClick={startWorkout}>
            <Play size={16} fill="currentColor" /> Resume workout
          </PrimaryButton>
        </section>
      )}

      {mode === 'done' && (
        <section aria-label="Done for today" className="surface mt-6 rounded-3xl p-5">
          <p className="cf-label flex items-center gap-2">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--success)] text-[var(--accent-ink)]"><Check size={10} strokeWidth={3.5} /></span>
            Done for today
          </p>
          <h2 className="mt-1 text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.025em]">{todaySession.workoutName}</h2>
          <div className="mt-6 flex items-end justify-between gap-3">
            <BigFigure label="Sets" value={`${completedCount(todaySession)}`} />
            <BigFigure label="Trained" value={formatDuration(todaySession.durationSec) || '—'} align="right" />
          </div>
          <Link
            to={todaySession.id ? `/history/${todaySession.id}` : '/history'}
            className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
          >
            View session <ArrowRight size={14} />
          </Link>
        </section>
      )}

      {mode === 'rest' && (
        <section aria-label="Rest day" className="surface mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="cf-label">Planned recovery</p>
          </div>
          <h2 className="mt-1 text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.025em]">Rest day</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Muscles grow between sessions.{workout ? <> Next up: <span className="font-semibold text-foreground">{workout.name}</span>{recommendation?.nextWorkoutDay ? ` on ${recommendation.nextWorkoutDay}` : ''}.</> : null}
          </p>
          <div className="mt-6 flex items-end justify-between gap-3">
            <BigFigure label="Recovery" value={`${routineMinutes(RECOVERY)}`} unit="min" />
            {workout && (
              <BigFigure
                label="Next up"
                value={recommendation?.nextWorkoutDay ? recommendation.nextWorkoutDay.slice(0, 3) : 'Plan'}
                align="right"
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowWorkoutOptions((v) => !v)}
            aria-expanded={showWorkoutOptions}
            className="cf-press mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-secondary text-[14px] font-semibold text-foreground transition-colors hover:bg-secondary/80"
          >
            {showWorkoutOptions ? 'Hide workouts' : 'Train anyway'}
          </button>
        </section>
      )}

      {mode === 'empty' && (
        <section aria-label="No workout scheduled" className="surface mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="cf-label">Open day</p>
            <Link to="/plan" className="text-[12px] font-semibold text-muted-foreground hover:text-foreground">
              View plan <ArrowRight size={12} className="ml-0.5 inline" />
            </Link>
          </div>
          <h2 className="mt-1 text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.025em]">Nothing scheduled</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Pick any session below to train today, or take it as a recovery day.
          </p>
        </section>
      )}

      {/* Choose another workout */}
      {showWorkoutOptions && (mode === 'planned' || mode === 'rest') && (
        <WorkoutOptions
          programWorkouts={programWorkouts}
          customWorkouts={customWorkouts}
          currentId={mode === 'rest' ? null : workout?.id}
          onChoose={chooseWorkout}
        />
      )}
      {mode === 'empty' && (
        <WorkoutOptions programWorkouts={programWorkouts} customWorkouts={customWorkouts} currentId={null} onChoose={chooseWorkout} />
      )}

      {/* ── Run sheet: the order of today, with unbroken rail & clock times ── */}
      {mode !== 'empty' && (
        <section aria-label="Today, step by step" className="mt-8">
          <div className="mb-4 flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="cf-label">{mode === 'rest' ? 'Recovery' : 'Today'}</h2>
          </div>
          <ol className="relative">
            {mode === 'planned' && (
              <>
                {warmupItems.length > 0 && (
                  <ChecklistStop
                    time={formatTime(planned.warmup)}
                    state={warmupDone ? 'done' : 'current'}
                    title="Warm-up"
                    meta={`${warmupMin} min · ${countDone(warmupItems, warmup)}/${warmupItems.length}`}
                    items={warmupItems}
                    checklistState={warmup}
                    defaultOpen={false}
                  />
                )}
                <CollapsibleStop
                  time={formatTime(planned.workout)}
                  state={warmupDone || !warmupItems.length ? 'current' : 'next'}
                  title={workout.name}
                  meta={`~${timePlan.estimatedMinutes} min · ${exerciseIds.length} ${exerciseIds.length === 1 ? 'exercise' : 'exercises'}`}
                  defaultOpen
                >
                  <Lineup plan={timePlan.exercisePlan} />
                </CollapsibleStop>
                {cooldownItems.length > 0 && (
                  <ChecklistStop
                    time={formatTime(planned.cooldown)}
                    state={cooldownDone ? 'done' : 'next'}
                    title="Cooldown"
                    meta={`${cooldownMin} min · ${countDone(cooldownItems, cooldown)}/${cooldownItems.length}`}
                    items={cooldownItems}
                    checklistState={cooldown}
                    defaultOpen={false}
                  />
                )}
                <ChecklistStop
                  time={formatTime(planned.end)}
                  state={recoverState}
                  title="Recover & refuel"
                  meta={recoverMeta}
                  items={RECOVER_ITEMS}
                  checklistState={recoverRefuel}
                  defaultOpen={false}
                  last
                />
              </>
            )}

            {mode === 'active' && (
              <>
                {warmupItems.length > 0 && (
                  <ChecklistStop
                    time=""
                    state={warmupDone ? 'done' : 'next'}
                    title="Warm-up"
                    meta={warmupDone ? 'Done' : `${countDone(warmupItems, warmup)}/${warmupItems.length}`}
                    items={warmupItems}
                    checklistState={warmup}
                    defaultOpen={false}
                  />
                )}
                <CollapsibleStop
                  time={formatTime(activeTimes.workout)}
                  state="current"
                  title={active.workoutName}
                  meta={`${activeDone} of ${activeTotal} sets logged`}
                  defaultOpen={false}
                >
                  <ActiveLineup exercises={active.exercises || []} />
                </CollapsibleStop>
                {cooldownItems.length > 0 && (
                  <ChecklistStop
                    time={formatTime(activeTimes.cooldown)}
                    state={cooldownDone ? 'done' : 'next'}
                    title="Cooldown"
                    meta={`${cooldownMin} min · ${countDone(cooldownItems, cooldown)}/${cooldownItems.length}`}
                    items={cooldownItems}
                    checklistState={cooldown}
                    defaultOpen={false}
                  />
                )}
                <ChecklistStop
                  time={formatTime(activeTimes.end)}
                  state={recoverState}
                  title="Recover & refuel"
                  meta={recoverMeta}
                  items={RECOVER_ITEMS}
                  checklistState={recoverRefuel}
                  defaultOpen={false}
                  last
                />
              </>
            )}

            {mode === 'done' && (
              <>
                {warmupItems.length > 0 && (
                  <ChecklistStop
                    time=""
                    state="done"
                    title="Warm-up"
                    meta={warmupDone ? 'Done' : `${warmupMin} min`}
                    items={warmupItems}
                    checklistState={warmup}
                    defaultOpen={false}
                  />
                )}
                <Stop
                  time={formatTime(doneTimes.workout)}
                  state="done"
                  title={todaySession.workoutName}
                  meta={`${completedCount(todaySession)} sets · ${formatDuration(todaySession.durationSec) || '—'}`}
                />
                {cooldownItems.length > 0 && (
                  <ChecklistStop
                    time={formatTime(doneTimes.cooldown)}
                    state={cooldownDone ? 'done' : 'current'}
                    title="Cooldown"
                    meta={`${cooldownMin} min · ${countDone(cooldownItems, cooldown)}/${cooldownItems.length}`}
                    items={cooldownItems}
                    checklistState={cooldown}
                    defaultOpen={!cooldownDone}
                  />
                )}
                <ChecklistStop
                  time={formatTime(doneTimes.end)}
                  state={recoverState}
                  title="Recover & refuel"
                  meta={recoverMeta}
                  items={RECOVER_ITEMS}
                  checklistState={recoverRefuel}
                  defaultOpen={cooldownDone && !recoverRefuelDone}
                  last
                />
              </>
            )}

            {mode === 'rest' && (
              <>
                <ChecklistStop
                  time={formatTime(t0)}
                  state={recoveryDone ? 'done' : 'current'}
                  title="Recovery flow"
                  meta={`${routineMinutes(RECOVERY)} min · ${countDone(RECOVERY, recovery)}/${RECOVERY.length}`}
                  items={RECOVERY}
                  checklistState={recovery}
                  defaultOpen={!recoveryDone}
                />
                <ChecklistStop
                  time={formatTime(t0 + routineMinutes(RECOVERY) * MINUTE)}
                  state={recoverState}
                  title="Rest & refuel"
                  meta={recoverMeta}
                  items={RECOVER_ITEMS}
                  checklistState={recoverRefuel}
                  defaultOpen={recoveryDone && !recoverRefuelDone}
                  last
                />
              </>
            )}
          </ol>
        </section>
      )}
      </>
      )}
      <WheelSheet
        open={timeSheetOpen}
        onOpenChange={setTimeSheetOpen}
        title="Session time"
        description="Warm-up, workout, and cooldown fit your time"
        unit="min"
        value={timeBudget}
        min={10}
        max={120}
        step={1}
        presets={[15, 25, 40, 60, 75, 90]}
        onCommit={(value) => setTimeBudget(value)}
      />
      <ConfirmSheet
        open={confirmDiscardOpen}
        title="Discard unfinished workout?"
        description="Your logged sets in this active session will be lost."
        confirmLabel="Discard workout"
        destructive
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={confirmDiscardActive}
      />
      <WeeklyReviewSheet
        open={reviewSheetOpen && hasPendingReview && !releaseOnboarding}
        weekInstance={weekly.weekInstance}
        review={weekly.review}
        program={weekly.program}
        busy={weekly.busy}
        onClose={() => setReviewSheetOpen(false)}
        onResolve={async (decision) => {
          const res = await weekly.resolveReview(decision);
          if (res.applied) {
            setReviewSheetOpen(false);
            if (res.isCycleComplete) {
              withViewTransition(() => navigate('/phase-complete'), 'console-out');
            }
          }
        }}
      />
      <ReleaseIntroSheet
        open={Boolean(releaseOnboarding) && !active}
        onboarding={releaseOnboarding}
        busy={releaseBusy}
        onCompleteWelcome={({ action, primaryGoals }) => acknowledgeRelease({ action, primaryGoals })}
        onAcknowledgeUpgrade={(action) => acknowledgeRelease({ action })}
        onOpenChangelog={() => acknowledgeRelease({ action: 'dismissed', navigateTo: '/profile/updates' })}
      />
    </div>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────

function WeekStrip({ days }) {
  return (
    <section aria-label="This week" className="mt-5 grid grid-cols-7 gap-1.5">
      {days.map((day) => (
        <div key={day.index} className="flex flex-col items-center gap-1.5" aria-label={day.label}>
          <span className={`text-[11px] font-semibold ${day.isToday ? 'text-foreground' : 'text-muted-foreground'}`}>{DAY_SHORT[day.index]}</span>
          <span
            className={`grid h-9 w-9 place-items-center rounded-full text-[12px] font-bold tabular-nums transition-colors ${
              day.trained
                ? 'bg-[var(--success)] text-[var(--accent-ink)]'
                : day.isToday
                  ? 'border-2 border-[var(--brand)] text-foreground'
                  : day.planned
                    ? 'border border-border text-muted-foreground'
                    : 'text-muted-foreground/60'
            }`}
          >
            {day.trained ? <Check size={15} strokeWidth={3} /> : day.planned || day.isToday ? day.date : <span className="h-1 w-1 rounded-full bg-current" />}
          </span>
        </div>
      ))}
    </section>
  );
}

function BigFigure({ label, value, unit, align = 'left' }) {
  return (
    <div className={align === 'right' ? 'text-right' : ''}>
      <p className="cf-label">{label}</p>
      <p className="mt-1 text-[2rem] font-semibold leading-none tracking-[-0.03em] tabular-nums">
        {value}
        {unit && <span className="ml-1 text-[14px] font-medium tracking-normal text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

// One stop on the run sheet: unbroken left rail + node · right content column.
// Because the rail spans the entire <li> height (top: 14px to bottom: -14px),
// it connects seamlessly center-to-center whether the step is collapsed or open.
function Stop({
  time,
  state,
  title,
  meta,
  last = false,
  expandable = false,
  open = false,
  onToggleOpen = null,
  children,
}) {
  const railColor = state === 'done'
    ? 'color-mix(in srgb, var(--success) 62%, transparent)'
    : 'hsl(var(--border))';
  const titleTone = state === 'next' || state === 'finish'
    ? 'text-muted-foreground'
    : 'text-foreground';

  const headerContent = (
    <div className="flex min-h-[28px] items-start justify-between gap-3">
      <div className="min-w-0 flex-1 pt-[2px]">
        <p className={`text-[15px] font-semibold leading-snug ${titleTone}`}>{title}</p>
        {meta && <p className="mt-0.5 truncate text-[12px] text-muted-foreground tabular-nums">{meta}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 pt-[3px]">
        {time && (
          <span
            className={`whitespace-nowrap text-[12px] tabular-nums ${
              state === 'current' ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'
            }`}
          >
            {time}
          </span>
        )}
        {expandable && (
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className={`text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        )}
      </div>
    </div>
  );

  return (
    <li className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-3">
      <div className="relative flex justify-center">
        {!last && (
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-[14px] -bottom-[14px] w-[2px] -translate-x-1/2 rounded-full transition-colors duration-300"
            style={{ background: railColor }}
          />
        )}
        <div className="relative z-10 grid h-7 w-7 shrink-0 place-items-center">
          <StopNode state={state} />
        </div>
      </div>

      <div className={`min-w-0 ${last ? '' : 'pb-5'}`}>
        {expandable && onToggleOpen ? (
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={open}
            className="block w-full rounded-xl text-left outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
          >
            {headerContent}
          </button>
        ) : (
          headerContent
        )}
        {children && (
          <div className="mt-2.5">
            {children}
          </div>
        )}
      </div>
    </li>
  );
}

function CollapsibleStop({ time, state, title, meta, defaultOpen = false, last = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Stop
      time={time}
      state={state}
      title={title}
      meta={meta}
      last={last}
      expandable
      open={open}
      onToggleOpen={() => {
        haptic('selection');
        setOpen((v) => !v);
      }}
    >
      {open ? children : null}
    </Stop>
  );
}

function ChecklistStop({
  time,
  state,
  title,
  meta,
  items,
  checklistState,
  defaultOpen = false,
  last = false,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const allDone = items?.length > 0 && items.every((item) => checklistState.completed.includes(routineItemKey(item)));
  const prevAllDone = React.useRef(allDone);

  useEffect(() => {
    if (!prevAllDone.current && allDone && open) {
      haptic('stepComplete');
      const timer = setTimeout(() => setOpen(false), 260);
      prevAllDone.current = allDone;
      return () => clearTimeout(timer);
    }
    prevAllDone.current = allDone;
    return undefined;
  }, [allDone, open]);

  return (
    <Stop
      time={time}
      state={state}
      title={title}
      meta={meta}
      last={last}
      expandable={Boolean(items?.length)}
      open={open}
      onToggleOpen={() => {
        haptic('selection');
        setOpen((v) => !v);
      }}
    >
      {open && (
        <RoutineChecklist
          items={items}
          state={checklistState}
        />
      )}
    </Stop>
  );
}

function StopNode({ state }) {
  if (state === 'done') {
    return (
      <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--success)] text-[var(--accent-ink)] ring-4 ring-background transition-colors duration-200">
        <Check size={12} strokeWidth={2.5} />
      </span>
    );
  }
  if (state === 'current') {
    return (
      <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--brand)] ring-4 ring-background transition-colors duration-200">
        <span className="h-2 w-2 rounded-full bg-[var(--brand-fg)]" />
      </span>
    );
  }
  if (state === 'finish') {
    return (
      <span className="grid h-5 w-5 place-items-center rounded-full border border-border bg-card text-muted-foreground ring-4 ring-background transition-colors duration-200">
        <Flag size={11} strokeWidth={1.75} />
      </span>
    );
  }
  return (
    <span className="h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/45 bg-background ring-4 ring-background transition-colors duration-200" />
  );
}

function Lineup({ plan }) {
  return (
    <ol className="animate-drawer surface-subtle divide-y divide-border/50 overflow-hidden rounded-2xl">
      {plan.map((item) => {
        const exercise = getExercise(item.id);
        if (!exercise) return null;
        const isPractice = exercise.type === 'skill' || exercise.type === 'prehab';
        return (
          <li key={item.id}>
            <Link
              to={`/progress/exercise/${exercise.id}`}
              className="flex min-h-[48px] items-center gap-2.5 px-3 py-2 transition-colors hover:bg-foreground/[0.03]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/70 p-0.5">
                <ExerciseVisual visualId={exercise.visualId} category={exercise.category} animate={false} />
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground">{exercise.name}</span>
              <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                {isPractice ? formatTarget(exercise) : `${item.sets} × ${formatTarget(exercise)}`}
              </span>
              <ChevronRight size={13} className="shrink-0 text-muted-foreground/70" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function ActiveLineup({ exercises }) {
  if (!exercises?.length) return null;
  return (
    <ol className="animate-drawer surface-subtle divide-y divide-border/50 overflow-hidden rounded-2xl">
      {exercises.map((exercise, idx) => {
        const setsDone = (exercise.sets || []).filter((s) => s.completed && !s.skipped).length;
        const setsTotal = (exercise.sets || []).length;
        const allDone = setsTotal > 0 && setsDone >= setsTotal;
        const exDef = getExercise(exercise.exerciseId);
        const visualId = exDef?.visualId || exercise.visualId;
        const rowInner = (
          <>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/70 p-0.5">
              <ExerciseVisual visualId={visualId} category={exercise.category || exDef?.category} animate={false} />
            </span>
            <span
              className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${
                allDone ? 'text-muted-foreground line-through' : 'text-foreground'
              }`}
            >
              {exercise.name}
            </span>
            <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
              {setsDone}/{setsTotal} sets
            </span>
            {exDef && <ChevronRight size={13} className="shrink-0 text-muted-foreground/70" aria-hidden="true" />}
          </>
        );
        return (
          <li key={`${exercise.exerciseId || idx}-${idx}`}>
            {exDef ? (
              <Link
                to={`/progress/exercise/${exDef.id}`}
                className="flex min-h-[48px] items-center gap-2.5 px-3 py-2 transition-colors hover:bg-foreground/[0.03]"
              >
                {rowInner}
              </Link>
            ) : (
              <div className="flex min-h-[48px] items-center gap-2.5 px-3 py-2">{rowInner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}


function SwapButton({ open, onClick, label = 'Swap' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground hover:text-foreground"
    >
      <Shuffle size={13} /> {label}
    </button>
  );
}

function PrimaryButton({ onClick, disabled = false, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="cf-press mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand)] text-[15px] font-semibold text-[var(--brand-fg)] disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function WorkoutOptions({ programWorkouts, customWorkouts, currentId, onChoose }) {
  return (
    <div className="animate-drawer mt-3 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {Object.values(programWorkouts).filter((item) => item.id !== currentId).map((item) => (
          <OptionButton key={item.id} title={item.name} subtitle={item.subtitle} onClick={() => onChoose(item.id, false)} />
        ))}
      </div>
      {customWorkouts.length > 0 && (
        <div>
          <p className="cf-label mb-2 mt-1">Your workouts</p>
          <div className="grid grid-cols-2 gap-2">
            {customWorkouts.filter((item) => item.id !== currentId).map((item) => (
              <OptionButton
                key={item.id}
                title={item.name}
                subtitle={`${item.exercises.length} ${item.exercises.length === 1 ? 'exercise' : 'exercises'}`}
                onClick={() => onChoose(item.id, true)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function OptionButton({ title, subtitle, onClick }) {
  return (
    <button type="button" onClick={onClick} className="surface-subtle cf-press rounded-2xl p-3 text-left">
      <span className="block truncate text-[13px] font-bold text-foreground">{title}</span>
      {subtitle && <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">{subtitle}</span>}
    </button>
  );
}

function LiveDot({ paused }) {
  return (
    <span
      className={`inline-block h-1.5 w-1.5 rounded-full ${paused ? 'bg-muted-foreground' : 'bg-[var(--brand)]'}`}
      aria-hidden="true"
    />
  );
}

// ── Hooks ────────────────────────────────────────────────────────────────────

// A clock that ticks every 30 s so the run-sheet times stay current.
function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

// Checklist state that survives reloads and tab switches for the current day.
function usePersistedChecklist(routineKey) {
  const [completed, setCompleted] = useState(() => loadWarmupProgress(routineKey));

  useEffect(() => {
    setCompleted(loadWarmupProgress(routineKey));
    const sync = () => setCompleted(loadWarmupProgress(routineKey));
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [routineKey]);

  const toggle = (key) => {
    setCompleted((current) => {
      const next = current.includes(key) ? current.filter((value) => value !== key) : [...current, key];
      saveWarmupProgress(routineKey, next);
      return next;
    });
  };

  const setAll = (keys) => {
    setCompleted((current) => {
      const next = [...new Set([...current, ...keys])];
      saveWarmupProgress(routineKey, next);
      return next;
    });
  };

  return { completed, toggle, setAll };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildWeekDays(now, schedule, sessions) {
  const todayIdx = (now.getDay() + 6) % 7; // 0 = Mon
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - todayIdx);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const trained = sessions.some((s) => isSameDay(new Date(s.date), date) && completedCount(s) > 0);
    const planned = !!schedule?.[index]?.workoutId;
    return {
      index,
      date: date.getDate(),
      isToday: index === todayIdx,
      trained,
      planned,
      label: `${date.toLocaleDateString(undefined, { weekday: 'long' })}: ${trained ? 'trained' : planned ? 'planned session' : 'rest day'}`,
    };
  });
}

function formatDate(date) { return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); }
function formatTime(ms) { return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function completedCount(session) { return (session.exercises || []).reduce((count, exercise) => count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0); }
function countDone(items, state) { return items.filter((item) => state.completed.includes(routineItemKey(item))).length; }
