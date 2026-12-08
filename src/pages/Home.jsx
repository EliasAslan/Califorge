import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { haptic, triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, Flag, Play, Shuffle } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, getSchedule, RECOVERY } from '@/lib/programData';
import { routineMinutes, getWarmupItems, getCooldownItems, planSessionForTimeBudget } from '@/lib/routines';
import { getPhaseForWeek, buildSession, buildCustomSession, isSameDay, formatDuration, formatTarget, getProgramSessions, getPlanLedWorkoutRecommendation, estimateRemainingSessionSeconds } from '@/lib/trainingLogic';
import {
  loadCurrentWeek, loadActiveSession, saveActiveSession, clearActiveSession, getEnjoyment, loadSettings,
  loadWarmupProgress, saveWarmupProgress, loadTimeBudget, saveTimeBudget, clampTimeBudget, TIME_PRESETS,
} from '@/lib/storage';
import { useCustomWorkouts, useSessions } from '@/hooks/useTrainingData';
import { withViewTransition } from '@/lib/viewTransition';
import WheelSheet from '@/components/workout/WheelSheet';

const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MINUTE = 60 * 1000;

// Home is a run sheet for today: warm-up → workout → cooldown, in order, with
// real clock times so "how long" becomes "done by when".
export default function Home() {
  const navigate = useNavigate();
  const now = useNow();
  const [week, setWeek] = useState(1);
  const [active, setActive] = useState(null);
  const [timeBudget, setTimeBudgetState] = useState(loadTimeBudget);
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [workoutOverride, setWorkoutOverride] = useState(null);
  const [customWorkoutOverride, setCustomWorkoutOverride] = useState(null);
  const [showWorkoutOptions, setShowWorkoutOptions] = useState(false);
  const [trainOnRestDay, setTrainOnRestDay] = useState(false);
  const { data: sessions = [] } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();

  const programId = getActiveProgramId();
  useEffect(() => { setWeek(loadCurrentWeek(programId)); setActive(loadActiveSession()); }, [programId]);

  const setTimeBudget = (minutes) => {
    const next = clampTimeBudget(minutes);
    setTimeBudgetState(next);
    saveTimeBudget(next);
  };

  const program = getActiveProgram();
  const settings = loadSettings();
  const athleteName = settings.athleteName && settings.athleteName !== 'Athlete' ? settings.athleteName.trim().split(/\s+/)[0] : '';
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
    .find((session) => completedCount(session) >= 2);
  const doneToday = !!todaySession && !active;
  const mode = active ? 'active' : doneToday ? 'done' : isRestDay ? 'rest' : workout ? 'planned' : 'empty';

  // Routines for each stop of the run sheet; checklists persist for the day.
  const sessionExercises = active
    ? (active.exercises || []).map((e) => e.exerciseId).filter(Boolean)
    : doneToday ? todaySession.exercises : exerciseIds;
  const warmupKey = active ? (active.workoutId || 'workout-warmup') : (workout?.id || 'workout-warmup');
  const warmupItems = getWarmupItems(sessionExercises);
  const warmup = usePersistedChecklist(warmupKey);
  const cooldownKey = todaySession ? (todaySession.id || todaySession.date || 'today-cooldown') : 'today-cooldown';
  const cooldownItems = getCooldownItems(sessionExercises);
  const cooldown = usePersistedChecklist(cooldownKey);
  const recovery = usePersistedChecklist('recovery');

  const warmupMin = routineMinutes(warmupItems);
  const cooldownMin = routineMinutes(cooldownItems);
  const warmupDone = warmupItems.length > 0 && warmupItems.every((item) => warmup.completed.includes(routineItemKey(item)));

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
    if (!window.confirm('Discard the unfinished workout? Its progress will be lost.')) return;
    clearActiveSession(); setActive(null);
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
    <div className="apex-page animate-stagger pb-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
      {/* Header */}
      <header>
        <p className="apex-label">{formatDate(now)}</p>
        <h1 className="mt-1 text-[1.9rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-balance">
          {greeting(now)}{athleteName ? `, ${athleteName}` : ''}
        </h1>
        <Link to="/plan" className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
          <span className="font-semibold text-foreground">{program.name}</span>
          <span aria-hidden="true">·</span>
          <span>Week {week} of 8</span>
          <span aria-hidden="true">·</span>
          <span>{phase.label}</span>
        </Link>
      </header>

      <WeekStrip days={weekDays} />

      {/* ── Session clock: what, how long, done by when ── */}
      {mode === 'planned' && (
        <section aria-label="Today's session" className="liquid-glass mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="apex-label">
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
          <h2 className="mt-1 text-[1.85rem] font-extrabold leading-[1.05] tracking-[-0.035em]">{workout.name}</h2>
          {workout.subtitle && <p className="mt-1 truncate text-sm text-muted-foreground">{workout.subtitle}</p>}

          <div className="mt-6 flex items-end justify-between gap-3">
            <BigFigure label="Total session" value={`~${warmupMin + timePlan.estimatedMinutes + cooldownMin}`} unit="min" />
            <BigFigure label="Done by" value={formatTime(planned.end)} align="right" />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
            {warmupMin}m warm-up · {timePlan.estimatedMinutes}m workout · {cooldownMin}m cooldown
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
                    className={`apex-press h-10 rounded-xl text-[13px] font-semibold tabular-nums ${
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
                className={`apex-press h-10 rounded-xl px-1.5 text-[13px] font-semibold tabular-nums ${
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
        <section aria-label="Session in progress" className="liquid-glass mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="apex-label flex items-center gap-2">
              <LiveDot paused={active.paused} />
              {active.paused ? 'Paused' : 'In progress'}
            </p>
            <button type="button" onClick={discardActive} className="text-[12px] font-semibold text-muted-foreground hover:text-destructive">
              Discard
            </button>
          </div>
          <h2 className="mt-1 text-[1.85rem] font-extrabold leading-[1.05] tracking-[-0.035em]">{active.workoutName}</h2>
          <div className="mt-6 flex items-end justify-between gap-3">
            <BigFigure label="Sets" value={`${activeDone}`} unit={`/ ${activeTotal}`} />
            <BigFigure label="Done by" value={formatTime(activeTimes.end)} align="right" />
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-[var(--brand)] transition-[width] duration-500" style={{ width: `${activeTotal ? (activeDone / activeTotal) * 100 : 0}%` }} />
          </div>
          <PrimaryButton onClick={startWorkout}>
            <Play size={16} fill="currentColor" /> Resume workout
          </PrimaryButton>
        </section>
      )}

      {mode === 'done' && (
        <section aria-label="Done for today" className="liquid-glass mt-6 rounded-3xl p-5">
          <p className="apex-label flex items-center gap-2">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--success)] text-[var(--accent-ink)]"><Check size={10} strokeWidth={3.5} /></span>
            Done for today
          </p>
          <h2 className="mt-1 text-[1.85rem] font-extrabold leading-[1.05] tracking-[-0.035em]">{todaySession.workoutName}</h2>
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
        <section aria-label="Rest day" className="liquid-glass mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="apex-label">Planned recovery</p>
            <SwapButton label="Train anyway" open={showWorkoutOptions} onClick={() => setShowWorkoutOptions((v) => !v)} />
          </div>
          <h2 className="mt-1 text-[1.85rem] font-extrabold leading-[1.05] tracking-[-0.035em]">Rest day</h2>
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
            className="apex-press mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--pastel-mint)] text-[14px] font-bold text-[#1E1A2E]"
          >
            {showWorkoutOptions ? 'Hide workouts' : 'Train anyway · Pick a workout'}
          </button>
        </section>
      )}

      {mode === 'empty' && (
        <section aria-label="No workout scheduled" className="liquid-glass mt-6 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="apex-label">Open day</p>
            <Link to="/plan" className="text-[12px] font-semibold text-muted-foreground hover:text-foreground">
              View plan <ArrowRight size={12} className="ml-0.5 inline" />
            </Link>
          </div>
          <h2 className="mt-1 text-[1.75rem] font-extrabold leading-[1.08] tracking-[-0.03em]">Nothing scheduled</h2>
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

      {/* ── Run sheet: the order of today, with clock times ── */}
      {mode !== 'empty' && (
        <section aria-label="Today, step by step" className="mt-8">
          <h2 className="apex-label mb-4 px-0.5">{mode === 'rest' ? 'Recovery' : 'Today in order'}</h2>
          <ol>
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
                    defaultOpen={!warmupDone}
                  />
                )}
                <Stop
                  time={formatTime(planned.workout)}
                  state={warmupDone || !warmupItems.length ? 'current' : 'next'}
                  title={workout.name}
                  meta={`~${timePlan.estimatedMinutes} min · ${exerciseIds.length} exercises`}
                  hideRail
                >
                  <Lineup plan={timePlan.exercisePlan} />
                  {(warmupDone || !warmupItems.length) && (
                    <button
                      type="button"
                      onClick={startWorkout}
                      disabled={!exerciseIds.length}
                      className="apex-press animate-drawer mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] text-[14px] font-bold text-[var(--brand-fg)] disabled:opacity-50"
                    >
                      <Play size={14} fill="currentColor" /> Start workout
                    </button>
                  )}
                </Stop>
                {cooldownItems.length > 0 && (
                  <Stop time={formatTime(planned.cooldown)} state="next" title="Cooldown" meta={`${cooldownMin} min`} />
                )}
                <Stop time={formatTime(planned.end)} state="finish" title="Done" last />
              </>
            )}

            {mode === 'active' && (
              <>
                {warmupItems.length > 0 && (
                  <Stop
                    time=""
                    state={warmupDone ? 'done' : 'next'}
                    title="Warm-up"
                    meta={warmupDone ? 'Done' : `${countDone(warmupItems, warmup)}/${warmupItems.length} checked`}
                  />
                )}
                <Stop
                  time={formatTime(activeTimes.workout)}
                  state="current"
                  title={active.workoutName}
                  meta={`${activeDone} of ${activeTotal} sets`}
                />
                {cooldownItems.length > 0 && (
                  <Stop time={formatTime(activeTimes.cooldown)} state="next" title="Cooldown" meta={`${cooldownMin} min`} />
                )}
                <Stop time={formatTime(activeTimes.end)} state="finish" title="Done" last />
              </>
            )}

            {mode === 'done' && (
              <>
                <Stop
                  time={formatTime(doneTimes.workout)}
                  state="done"
                  title={todaySession.workoutName}
                  meta={`${completedCount(todaySession)} sets · ${formatDuration(todaySession.durationSec) || '—'}`}
                />
                {cooldownItems.length > 0 && (
                  <ChecklistStop
                    time={formatTime(doneTimes.cooldown)}
                    state={cooldownItems.every((item) => cooldown.completed.includes(routineItemKey(item))) ? 'done' : 'current'}
                    title="Cooldown"
                    meta={`${cooldownMin} min · pick one or two`}
                    items={cooldownItems}
                    checklistState={cooldown}
                    defaultOpen
                  />
                )}
                <Stop time={formatTime(doneTimes.end)} state="finish" title="Recover & refuel" meta="Protein, water, sleep" last />
              </>
            )}

            {mode === 'rest' && (
              <>
                <ChecklistStop
                  time={formatTime(t0)}
                  state={RECOVERY.every((item) => recovery.completed.includes(routineItemKey(item))) ? 'done' : 'current'}
                  title="Recovery flow"
                  meta={`${routineMinutes(RECOVERY)} min · ${countDone(RECOVERY, recovery)}/${RECOVERY.length}`}
                  items={RECOVERY}
                  checklistState={recovery}
                  defaultOpen
                />
                <Stop
                  time={formatTime(t0 + routineMinutes(RECOVERY) * MINUTE)}
                  state="finish"
                  title="Rest & refuel"
                  meta="Hydrate, stretch, sleep"
                  last
                />
              </>
            )}
          </ol>
        </section>
      )}
      <WheelSheet
        open={timeSheetOpen}
        onOpenChange={setTimeSheetOpen}
        title="Session time"
        description="Warm-up, workout, and cooldown fit your time."
        unit="min"
        value={timeBudget}
        min={10}
        max={120}
        step={1}
        presets={[15, 25, 40, 60, 75, 90]}
        onCommit={(value) => setTimeBudget(value)}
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
      <p className="apex-label">{label}</p>
      <p className="mt-1 text-[2.1rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
        {value}
        {unit && <span className="ml-1 text-[15px] font-bold tracking-normal text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

// One stop on the run sheet: clock time · node on the rail · content.
function Stop({ time, state, title, meta, last = false, hideRail = false, children }) {
  const railColor = state === 'done'
    ? 'color-mix(in srgb, var(--success) 55%, transparent)'
    : 'hsl(var(--border))';
  return (
    <li className={last ? '' : 'pb-5'}>
      <div className="grid grid-cols-[56px_28px_minmax(0,1fr)] gap-x-2">
        <span className={`whitespace-nowrap pt-[3px] text-right text-[11.5px] tabular-nums ${state === 'current' ? 'font-bold text-foreground' : 'font-semibold text-muted-foreground'}`}>
          {time}
        </span>
        <span className="relative flex justify-center">
          {!last && !hideRail && (
            <span aria-hidden="true" className="absolute -bottom-5 top-7 w-[2px] rounded-full transition-opacity duration-200" style={{ background: railColor }} />
          )}
          <StopNode state={state} />
        </span>
        <div className="min-w-0">
          <p className={`text-[15px] font-bold leading-snug tracking-[-0.01em] ${state === 'next' || state === 'finish' ? 'text-muted-foreground' : 'text-foreground'}`}>{title}</p>
          {meta && <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{meta}</p>}
        </div>
      </div>
      {children && (
        <div className="mt-2">
          {children}
        </div>
      )}
    </li>
  );
}

function ChecklistStop({ time, state, title, meta, items, checklistState, defaultOpen = false, last = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const allDone = items?.length > 0 && items.every((item) => checklistState.completed.includes(routineItemKey(item)));
  const prevAllDone = React.useRef(allDone);

  useEffect(() => {
    if (!prevAllDone.current && allDone && open) {
      haptic('stepComplete');
      const timer = setTimeout(() => setOpen(false), 220);
      prevAllDone.current = allDone;
      return () => clearTimeout(timer);
    }
    prevAllDone.current = allDone;
    return undefined;
  }, [allDone, open]);

  return (
    <Stop time={time} state={state} title={title} meta={meta} last={last} hideRail={open}>
      <ChecklistBody items={items} state={checklistState} open={open} onToggleOpen={() => setOpen((v) => !v)} />
    </Stop>
  );
}

function StopNode({ state }) {
  if (state === 'done') {
    return (
      <span className="relative z-10 mt-0.5 grid h-5 w-5 place-items-center rounded-full bg-[var(--success)] text-[var(--accent-ink)] transition-all duration-300">
        <Check size={11} strokeWidth={3} />
      </span>
    );
  }
  if (state === 'current') {
    return (
      <span
        className="relative z-10 grid h-7 w-7 place-items-center rounded-full bg-[var(--brand)] transition-all duration-300"
        style={{ boxShadow: '0 0 0 4px color-mix(in srgb, var(--brand) 16%, transparent)' }}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-fg)]" />
      </span>
    );
  }
  if (state === 'finish') {
    return (
      <span className="relative z-10 grid h-5 w-5 place-items-center rounded-full bg-secondary text-muted-foreground transition-all duration-300">
        <Flag size={11} />
      </span>
    );
  }
  return (
    <span className="relative z-10 mt-[5px] h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/40 bg-background transition-all duration-300" />
  );
}

function Lineup({ plan }) {
  return (
    <ol className="liquid-glass-subtle divide-y divide-border/50 rounded-2xl px-3.5 py-1">
      {plan.map((item) => {
        const exercise = getExercise(item.id);
        if (!exercise) return null;
        const isPractice = exercise.type === 'skill' || exercise.type === 'prehab';
        return (
          <li key={item.id} className="flex items-baseline gap-3 py-2.5">
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{exercise.name}</span>
            <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
              {isPractice ? formatTarget(exercise) : `${item.sets} × ${formatTarget(exercise)}`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ChecklistBody({ items, state, open, onToggleOpen }) {
  if (!items?.length) return null;
  return (
    <div>
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        className="inline-flex items-center gap-1 pl-[100px] text-[12px] font-semibold text-muted-foreground hover:text-foreground"
      >
        {open ? 'Hide list' : 'Show list'}
        <ChevronDown size={13} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="animate-drawer liquid-glass-subtle mt-2.5 divide-y divide-border/50 rounded-2xl px-4 py-1">
          {items.map((item) => {
            const key = routineItemKey(item);
            const checked = state.completed.includes(key);
            return (
              <li key={key}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={checked} onChange={() => { haptic('check'); state.toggle(key); }} className="peer sr-only" />
                  <span
                    aria-hidden="true"
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--brand)] ${
                      checked ? 'border-[var(--success)] bg-[var(--success)] text-[var(--accent-ink)]' : 'border-muted-foreground/50'
                    }`}
                  >
                    {checked && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className={`min-w-0 flex-1 text-[13px] font-semibold ${checked ? 'text-muted-foreground line-through' : ''}`}>{item.name}</span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">{item.detail}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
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
      className="apex-press mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand)] text-[15px] font-bold text-[var(--brand-fg)] disabled:opacity-50"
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
          <p className="apex-label mb-2 mt-1">Your workouts</p>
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
    <button type="button" onClick={onClick} className="surface-subtle apex-press rounded-2xl p-3 text-left">
      <span className="block truncate text-[13px] font-bold text-foreground">{title}</span>
      {subtitle && <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">{subtitle}</span>}
    </button>
  );
}

function LiveDot({ paused }) {
  if (paused) return <span className="h-2 w-2 rounded-full bg-muted-foreground" />;
  return (
    <span className="relative flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--brand)] opacity-60" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--brand)]" />
    </span>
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

  return { completed, toggle };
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
      label: `${date.toLocaleDateString('en-US', { weekday: 'long' })}: ${trained ? 'trained' : planned ? 'planned session' : 'rest day'}`,
    };
  });
}

function greeting(date) { const hour = date.getHours(); if (hour < 12) return 'Good morning'; if (hour < 18) return 'Good afternoon'; return 'Good evening'; }
function formatDate(date) { return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); }
function formatTime(ms) { return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function completedCount(session) { return (session.exercises || []).reduce((count, exercise) => count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0); }
function countDone(items, state) { return items.filter((item) => state.completed.includes(routineItemKey(item))).length; }

// Rough minutes for a routine from its "2 min" / "30s / side" / "10 reps" details.
function routineItemKey(item) {
  return `${item.name}::${item.detail}`;
}
