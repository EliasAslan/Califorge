import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, HeartPulse, Moon, Play, RotateCcw, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, WARMUPS, COOLDOWNS, RECOVERY } from '@/lib/programData';
import { getPhaseForWeek, buildSession, buildCustomSession, isSameDay, formatDuration, getProgramSessions, getPlanLedWorkoutRecommendation, planWorkoutForTimeBudget } from '@/lib/trainingLogic';
import { loadCurrentWeek, loadActiveSession, saveActiveSession, clearActiveSession, getEnjoyment, loadSettings, loadWarmupProgress, saveWarmupProgress } from '@/lib/storage';
import { useCustomWorkouts, useSessions } from '@/hooks/useTrainingData';
import { withViewTransition } from '@/lib/viewTransition';

const TIME_PRESETS = [15, 25, 40, 60];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Home() {
  const navigate = useNavigate();
  const [week, setWeek] = useState(1);
  const [active, setActive] = useState(null);
  const [availableMinutes, setAvailableMinutes] = useState(30);
  const [workoutOverride, setWorkoutOverride] = useState(null);
  const [customWorkoutOverride, setCustomWorkoutOverride] = useState(null);
  const [showWorkoutOptions, setShowWorkoutOptions] = useState(false);
  const [trainOnRestDay, setTrainOnRestDay] = useState(false);
  const { data: sessions = [] } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();

  useEffect(() => { setWeek(loadCurrentWeek()); setActive(loadActiveSession()); }, []);

  const now = new Date();
  const programId = getActiveProgramId();
  const program = getActiveProgram();
  const settings = loadSettings();
  const athleteName = settings.athleteName && settings.athleteName !== 'Athlete' ? settings.athleteName.trim().split(/\s+/)[0] : '';
  const timeBudget = Math.max(10, Math.min(120, Number(availableMinutes) || 30));
  const phase = getPhaseForWeek(week, programId);
  const context = { sessions, enjoyment: getEnjoyment(), equipment: settings.equipment };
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
    subtitle: `${selectedCustomWorkout.exercises.length} exercises · Created by you`,
    category: getExercise(selectedCustomWorkout.exercises[0])?.category || 'push',
    exercises: selectedCustomWorkout.exercises,
    isCustom: true,
  } : plannedWorkout;
  const isRestDay = !!recommendation?.isRestDay && !trainOnRestDay && !workoutOverride && !customWorkoutOverride;
  const timePlan = workout
    ? planWorkoutForTimeBudget(workout, week, timeBudget, context)
    : { exercisePlan: [], exerciseIds: [], estimatedMinutes: 0 };
  const exerciseIds = timePlan.exerciseIds;
  const duration = timePlan.estimatedMinutes;
  const todaySession = sessions.filter((session) => isSameDay(new Date(session.date), now) && getProgramSessions([session], programId).length > 0)
    .sort((a, b) => new Date(b.date) - new Date(a.date)).find((session) => completedCount(session) >= 2);
  const doneToday = !!todaySession && !active;

  const warmupSourceExercises = active
    ? (active.exercises || []).map((e) => e.exerciseId || e.id).filter(Boolean)
    : doneToday
      ? todaySession.exercises
      : exerciseIds;
  const warmupKey = active
    ? (active.workoutId || 'workout-warmup')
    : doneToday
      ? (todaySession.workoutId || todaySession.id || 'workout-warmup')
      : (workout?.id || 'workout-warmup');
  const warmupItems = getRoutineForExercises(warmupSourceExercises, WARMUPS);
  const [warmupCompleted, setWarmupCompleted] = useState(() => loadWarmupProgress(warmupKey));

  useEffect(() => {
    setWarmupCompleted(loadWarmupProgress(warmupKey));
    const syncFromStorage = () => setWarmupCompleted(loadWarmupProgress(warmupKey));
    window.addEventListener('focus', syncFromStorage);
    document.addEventListener('visibilitychange', syncFromStorage);
    return () => {
      window.removeEventListener('focus', syncFromStorage);
      document.removeEventListener('visibilitychange', syncFromStorage);
    };
  }, [warmupKey]);

  useEffect(() => {
    saveWarmupProgress(warmupKey, warmupCompleted);
  }, [warmupKey, warmupCompleted]);

  const toggleWarmupItem = (key) => {
    setWarmupCompleted((current) =>
      current.includes(key) ? current.filter((value) => value !== key) : [...current, key]
    );
  };

  const allWarmupChecked = warmupItems.length === 0 || warmupItems.every((item) => warmupCompleted.includes(routineItemKey(item)));

  // Real Mon–Sun weekly analytics derived from logged sessions
  const weeklyAnalytics = useMemo(() => {
    const mondayIdx = (now.getDay() + 6) % 7; // 0 = Mon ... 6 = Sun
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - mondayIdx);

    const dailyValues = DAY_SHORT.map((_, idx) => {
      const dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + idx);
      const daySessions = sessions.filter((s) => isSameDay(new Date(s.date), dayDate));
      return daySessions.reduce((sum, s) => sum + completedCount(s), 0);
    });

    return { todayIdx: mondayIdx, dailyValues };
  }, [sessions, now]);

  const startWorkout = () => {
    if (active) { withViewTransition(() => navigate('/workout'), 'console-in'); return; }
    if (!workout || !exerciseIds.length) return;
    const sessionWeek = loadCurrentWeek(programId);
    const sessionPlan = planWorkoutForTimeBudget(workout, sessionWeek, timeBudget, context);
    if (!sessionPlan.exercisePlan.length) return;
    const session = workout.isCustom
      ? buildCustomSession(workout.name, sessionPlan.exerciseIds, sessionWeek, sessionPlan.mode, programId, {
          exercisePlan: sessionPlan.exercisePlan,
          timeBudgetMin: timeBudget,
        })
      : buildSession(workout.id, sessionWeek, sessionPlan.mode, {
          ...context,
          programId,
          exercisePlan: sessionPlan.exercisePlan,
          timeBudgetMin: timeBudget,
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

  const badgeText = active
    ? `${completedCount(active)} sets active`
    : doneToday
      ? `${completedCount(todaySession)} sets done`
      : isRestDay
        ? 'Rest day'
        : `~${duration} min · ${exerciseIds.length} ex`;

  return (
    <div className="apex-page animate-stagger px-5 pt-[max(1.35rem,env(safe-area-inset-top))] pb-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-bold leading-[1.12] tracking-[-0.025em]">
            {greeting(now)}{athleteName ? `,\n${athleteName}` : ''}
          </h1>
          <p className="mt-1.5 text-xs text-muted-foreground">{formatDate(now)}</p>
        </div>

        {/* Dual Pastel Pill (Settings + Week) */}
        <div className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--pastel-pink)] p-1">
          <Link
            to="/profile"
            aria-label="Open settings"
            className="apex-press grid h-9 w-9 place-items-center rounded-full bg-background text-foreground"
          >
            <Settings2 size={16} />
          </Link>
          <Link
            to="/plan"
            aria-label={`Week ${week} plan`}
            className="apex-press grid h-9 w-9 place-items-center rounded-full bg-white text-[12px] font-extrabold text-[#1E1A2E]"
          >
            W{week}
          </Link>
        </div>
      </header>

      {/* Weekly Activity Wave (Real Analytics) */}
      <WeeklyWave
        dailyValues={weeklyAnalytics.dailyValues}
        todayIdx={weeklyAnalytics.todayIdx}
        badgeText={badgeText}
      />

      {/* Schedule Header */}
      <section className="mt-6 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[1.3rem] font-bold leading-tight tracking-tight">Your Schedule</h2>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {program.name} <span className="mx-1 opacity-40">·</span> Week {week}/8 <span className="mx-1 opacity-40">·</span> {phase.label}
          </p>
        </div>
        {(!active && !doneToday) ? (
          <button
            type="button"
            onClick={() => setShowWorkoutOptions((v) => !v)}
            aria-label={showWorkoutOptions ? 'Hide workout options' : 'Choose another workout'}
            aria-expanded={showWorkoutOptions}
            className="apex-press grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[var(--pastel-mint)] text-[#1E1A2E]"
          >
            <SlidersHorizontal size={17} />
          </button>
        ) : (
          <Link
            to="/plan"
            aria-label="View plan"
            className="apex-press grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[var(--pastel-mint)] text-[#1E1A2E]"
          >
            <ArrowRight size={17} />
          </Link>
        )}
      </section>

      {/* Time Budget Strip (Workout Mode) */}
      {!active && !doneToday && !isRestDay && workout && (
        <div className="mt-3.5 flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-4 gap-1.5" role="group" aria-label="Time presets">
            {TIME_PRESETS.map((minutes) => {
              const selected = Number(availableMinutes) === minutes;
              return (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => setAvailableMinutes(String(minutes))}
                  aria-pressed={selected}
                  className={`apex-press h-9 rounded-[10px] text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-[var(--pastel-pink)] font-bold text-[#1E1A2E]'
                      : 'bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {minutes}m
                </button>
              );
            })}
          </div>
          <label className="flex h-9 items-center gap-1 rounded-[10px] border border-border/60 bg-card px-2.5 text-[11px] text-muted-foreground">
            <input
              aria-label="Available training minutes"
              type="number"
              min="10"
              max="120"
              value={availableMinutes}
              onChange={(event) => setAvailableMinutes(event.target.value)}
              onBlur={() => setAvailableMinutes(String(Math.max(10, Math.min(120, Number(availableMinutes) || 30))))}
              className="w-8 bg-transparent text-right text-xs font-bold tabular-nums text-foreground outline-none"
            />
            <span>m</span>
          </label>
        </div>
      )}

      {/* Alternative / Custom Workouts Drawer */}
      {showWorkoutOptions && !active && !doneToday && (
        <div className="animate-drawer mt-3 space-y-3 rounded-2xl bg-card p-3">
          <div className="grid grid-cols-2 gap-2">
            {Object.values(programWorkouts).filter((item) => item.id !== workout?.id).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setWorkoutOverride(item.id);
                  setCustomWorkoutOverride(null);
                  setTrainOnRestDay(true);
                  setShowWorkoutOptions(false);
                }}
                className="apex-press rounded-xl bg-secondary/80 p-2.5 text-left transition-colors hover:bg-secondary"
              >
                <span className="block text-xs font-bold text-foreground">{item.name}</span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{item.subtitle}</span>
              </button>
            ))}
          </div>
          {customWorkouts.length > 0 && (
            <section aria-label="Your custom workouts">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Your workouts</p>
              <div className="grid grid-cols-2 gap-2">
                {customWorkouts.filter((item) => item.id !== selectedCustomWorkout?.id).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCustomWorkoutOverride(item.id);
                      setWorkoutOverride(null);
                      setTrainOnRestDay(true);
                      setShowWorkoutOptions(false);
                    }}
                    className="apex-press rounded-xl bg-secondary/80 p-2.5 text-left transition-colors hover:bg-secondary"
                  >
                    <span className="block text-xs font-bold text-foreground">{item.name}</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {item.exercises.length} {item.exercises.length === 1 ? 'exercise' : 'exercises'} · Custom
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {(workoutOverride || customWorkoutOverride) && (
            <button
              type="button"
              onClick={() => { setWorkoutOverride(null); setCustomWorkoutOverride(null); setTrainOnRestDay(false); setShowWorkoutOptions(false); }}
              className="text-xs font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Restore planned workout
            </button>
          )}
        </div>
      )}

      {/* Timeline Content */}
      <div className="relative mt-5 space-y-4">
        {isRestDay && !active && !doneToday ? (
          <>
            <div className="rounded-[22px] bg-card p-5">
              <div className="flex items-start gap-3.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--pastel-pink)] text-[#1E1A2E]">
                  <Moon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-muted-foreground">Planned recovery</p>
                  <h3 className="mt-0.5 text-xl font-bold">Take the space.</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Rest is part of the plan. Next: {workout?.name || 'Upcoming session'}</p>
                </div>
              </div>
              <div className="mt-4 flex justify-end border-t border-border/60 pt-3">
                <button
                  type="button"
                  onClick={() => setTrainOnRestDay(true)}
                  className="apex-press rounded-full bg-[var(--pastel-butter)] px-4 py-2 text-xs font-bold text-[#1E1A2E] transition-opacity hover:opacity-90"
                >
                  Train anyway
                </button>
              </div>
            </div>
            <RoutineCard
              key="recovery"
              title="Recovery"
              subtitle="A gentle reset for your rest day."
              items={RECOVERY}
              routineKey="recovery"
              large
              icon={HeartPulse}
            />
          </>
        ) : (active || doneToday || workout) ? (
          <div className="relative space-y-4">
            {/* Vertical timeline connector */}
            <span aria-hidden="true" className="pointer-events-none absolute bottom-5 left-[17px] top-5 w-[2px] bg-border/60" />

            {/* Step 1: Warm-up */}
            <RoutineCard
              key={warmupKey}
              title="Warm-up"
              subtitle={(!active && !doneToday && !allWarmupChecked) ? 'Prepare joints & movements' : 'Warm-up complete'}
              items={warmupItems}
              routineKey={warmupKey}
              persist
              timeline
              accent="pink"
              nodeState={(!active && !doneToday && !allWarmupChecked) ? 'big' : 'done'}
              controlledCompleted={warmupCompleted}
              onToggleItem={toggleWarmupItem}
            />

            {/* Step 2: Workout */}
            {active ? (
              <div className="relative z-10 flex items-start gap-3.5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] -translate-y-0.5">
                <div className="grid w-9 shrink-0 place-items-center pt-0.5">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-[var(--pastel-butter)] text-[#1E1A2E] shadow-[0_0_0_4px_rgba(242,240,168,0.12)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                    <RotateCcw size={16} />
                  </div>
                </div>
                <div className="liquid-glass-subtle min-w-0 flex-1 rounded-[20px] p-4">
                  <p className="text-[11px] font-semibold text-muted-foreground">Session in progress</p>
                  <h3 className="mt-0.5 text-base font-bold text-foreground">{active.workoutName}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {completedCount(active)} sets logged · {active.paused ? 'Paused' : 'Ready to continue'}
                  </p>
                  <div className="mt-3.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={discardActive}
                      className="apex-press inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Trash2 size={14} /> Discard
                    </button>
                    <button
                      type="button"
                      onClick={() => withViewTransition(() => navigate('/workout'), 'console-in')}
                      className="apex-press inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--pastel-butter)] text-xs font-bold text-[#1E1A2E] transition-opacity hover:opacity-90"
                    >
                      <Play size={14} fill="currentColor" /> Resume
                    </button>
                  </div>
                </div>
              </div>
            ) : doneToday ? (
              <div className="relative z-10 flex items-center justify-between gap-3 py-1 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="grid w-9 shrink-0 place-items-center">
                    <div className="grid h-5 w-5 place-items-center rounded-full bg-[var(--pastel-mint)] text-[#1E1A2E] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                      <Check size={11} strokeWidth={3} />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-muted-foreground">Workout</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {`${todaySession.workoutName} · ${completedCount(todaySession)} sets · ${formatDuration(todaySession.durationSec) || '—'}`}
                    </p>
                  </div>
                </div>
              </div>
            ) : workout ? (
              <div className={`relative z-10 flex items-center justify-between gap-3 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${allWarmupChecked ? '-translate-y-0.5' : ''}`}>
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="grid w-9 shrink-0 place-items-center">
                    <div
                      className={`grid place-items-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        allWarmupChecked
                          ? 'h-9 w-9 bg-[var(--pastel-butter)] shadow-[0_0_0_4px_rgba(242,240,168,0.12)]'
                          : 'h-5 w-5 bg-[var(--pastel-butter)]/75'
                      }`}
                    >
                      <span
                        className={`rounded-full bg-[#1E1A2E] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          allWarmupChecked ? 'h-2.5 w-2.5' : 'h-1.5 w-1.5'
                        }`}
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className={`truncate font-bold text-foreground transition-all duration-300 ${allWarmupChecked ? 'text-[16px]' : 'text-[14px]'}`}>
                        {workout.name}
                      </h3>
                      {(workoutOverride || customWorkoutOverride || trainOnRestDay) && (
                        <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Optional</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {exerciseIds.length} exercises · ~{duration} min
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={startWorkout}
                  className="apex-press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--pastel-butter)] px-4 py-2.5 text-[13px] font-bold text-[#1E1A2E]"
                >
                  Start <Play size={11} fill="currentColor" />
                </button>
              </div>
            ) : null}

            {/* Step 3: Cooldown */}
            {doneToday ? (
              <RoutineCard
                key={todaySession.id || todaySession.date || 'today-cooldown'}
                title="Quick cooldown"
                subtitle="Choose one or two. No need to do everything."
                items={getRoutineForExercises(todaySession.exercises, COOLDOWNS).slice(0, 2)}
                routineKey={todaySession.id || todaySession.date || 'today-cooldown'}
                persist
                timeline
                accent="mint"
                nodeState="big"
              />
            ) : (
              <div className="relative z-10 flex items-center gap-3.5 py-1 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                <div className="grid w-9 shrink-0 place-items-center">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-background bg-muted-foreground/45 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-muted-foreground">Cooldown</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground/80">After session</p>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <footer className="mt-7 flex items-center justify-between border-t border-border/50 pt-4">
        <Link to="/progress/skills" className="text-xs font-semibold text-muted-foreground hover:text-foreground">
          Skill progress <ArrowRight size={13} className="ml-1 inline" />
        </Link>
        <Link to="/history" className="text-xs font-semibold text-muted-foreground hover:text-foreground">
          Training history <ArrowRight size={13} className="ml-1 inline" />
        </Link>
      </footer>
    </div>
  );
}

function WeeklyWave({ dailyValues, todayIdx, badgeText }) {
  const width = 360;
  const height = 96;
  const padY = 18;
  const maxVal = Math.max(10, ...dailyValues);

  // Map 7 days across width
  const points = dailyValues.map((val, idx) => {
    const x = (idx / 6) * (width - 28) + 14;
    const ratio = val / maxVal;
    const y = height - padY - ratio * (height - padY * 2);
    return { x, y };
  });

  // Smooth cubic bezier path through points
  const linePath = points.reduce((acc, pt, idx, arr) => {
    if (idx === 0) return `M${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    const prev = arr[idx - 1];
    const cx = ((prev.x + pt.x) / 2).toFixed(1);
    return `${acc} C${cx},${prev.y.toFixed(1)} ${cx},${pt.y.toFixed(1)} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }, '');

  const areaPath = `${linePath} L${points[6].x.toFixed(1)},${height} L${points[0].x.toFixed(1)},${height} Z`;
  const activePt = points[todayIdx] || points[0];
  const badgeLeftPct = Math.max(16, Math.min(84, (activePt.x / width) * 100));

  return (
    <section className="mt-5" aria-label="Weekly training rhythm">
      <div className="relative h-[108px] w-full pt-5">
        <div
          style={{ left: `${badgeLeftPct}%` }}
          className="absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[var(--pastel-butter)] px-2.5 py-1 text-[11px] font-bold text-[#1E1A2E]"
        >
          {badgeText}
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full overflow-visible" preserveAspectRatio="none">
          <defs>
            <linearGradient id="homeWaveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D8ECE8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#1E1A2E" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#homeWaveFill)" />
          <path d={linePath} fill="none" stroke="#D8ECE8" strokeWidth="2" strokeLinecap="round" />
          <line
            x1={activePt.x}
            y1={activePt.y}
            x2={activePt.x}
            y2={height}
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1.2"
          />
          <circle cx={activePt.x} cy={activePt.y} r="4.5" fill="#FFFFFF" />
        </svg>
      </div>
      <div className="mt-1 grid grid-cols-7 text-center text-[11px]">
        {DAY_SHORT.map((label, idx) => (
          <span key={label} className={idx === todayIdx ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}>
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}

function greeting(date) { const hour = date.getHours(); if (hour < 12) return 'Good morning'; if (hour < 18) return 'Good afternoon'; return 'Good evening'; }
function formatDate(date) { return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); }
function completedCount(session) { return (session.exercises || []).reduce((count, exercise) => count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0); }

function getRoutineForExercises(exercisesOrIds, routines) {
  const categories = [...new Set((exercisesOrIds || [])
    .map((item) => typeof item === 'string' ? getExercise(item)?.category : item?.category)
    .filter(Boolean))];
  const selected = categories.length ? categories : ['skill'];
  const seen = new Set();
  return selected.flatMap((category) => routines[category] || [])
    .filter((item) => {
      const key = item.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function routineItemKey(item) {
  return `${item.name}::${item.detail}`;
}

function RoutineCard({
  title,
  subtitle,
  items,
  routineKey,
  persist = false,
  large = false,
  icon: Icon = null,
  timeline = false,
  nodeState = 'muted',
  accent = 'pink',
  controlledCompleted = null,
  onToggleItem = null,
}) {
  const [internalCompleted, setInternalCompleted] = React.useState(() => persist ? loadWarmupProgress(routineKey) : []);
  const isControlled = controlledCompleted !== null && typeof onToggleItem === 'function';
  const completed = isControlled ? controlledCompleted : internalCompleted;

  useEffect(() => {
    if (!persist || isControlled) return undefined;
    const syncFromStorage = () => setInternalCompleted(loadWarmupProgress(routineKey));
    window.addEventListener('focus', syncFromStorage);
    document.addEventListener('visibilitychange', syncFromStorage);
    return () => {
      window.removeEventListener('focus', syncFromStorage);
      document.removeEventListener('visibilitychange', syncFromStorage);
    };
  }, [persist, routineKey, isControlled]);

  useEffect(() => {
    if (persist && !isControlled) saveWarmupProgress(routineKey, internalCompleted);
  }, [internalCompleted, persist, routineKey, isControlled]);

  if (!items?.length) return null;
  const doneCount = items.filter((item) => completed.includes(routineItemKey(item))).length;

  const handleToggle = (key) => {
    if (isControlled) {
      onToggleItem(key);
    } else {
      setInternalCompleted((current) =>
        current.includes(key) ? current.filter((value) => value !== key) : [...current, key]
      );
    }
  };

  return (
    <details className={`group relative z-10 ${timeline ? '' : `overflow-hidden border bg-card ${large ? 'mt-4 rounded-[22px] border-border/70' : 'mt-3 rounded-2xl border-border/60'}`}`}>
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden ${timeline ? 'py-1' : large ? 'px-4 py-4' : 'px-3.5 py-3'}`}>
        <div className="flex min-w-0 items-center gap-3.5">
          {timeline ? (
            <div className="grid w-9 shrink-0 place-items-center">
              <span
                className={`grid place-items-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  nodeState === 'big'
                    ? 'h-9 w-9 bg-[var(--pastel-butter)] text-[#1E1A2E] shadow-[0_0_0_4px_rgba(242,240,168,0.12)]'
                    : nodeState === 'done'
                      ? 'h-5 w-5 bg-[var(--pastel-mint)] text-[#1E1A2E]'
                      : 'h-3.5 w-3.5 border-2 border-background bg-muted-foreground/50'
                }`}
              >
                {nodeState === 'big' && <span className="h-2.5 w-2.5 rounded-full bg-[#1E1A2E]" />}
                {nodeState === 'done' && <Check size={11} strokeWidth={3} />}
              </span>
            </div>
          ) : Icon ? (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--pastel-mint)] text-[#1E1A2E]" aria-hidden="true">
              <Icon size={18} />
            </span>
          ) : null}
          <div className="min-w-0">
            <p className={
              large
                ? 'text-[15px] font-bold'
                : timeline && nodeState === 'big'
                  ? 'text-[15px] font-bold text-foreground transition-colors'
                  : timeline && nodeState === 'done'
                    ? 'text-[13px] font-semibold text-muted-foreground transition-colors'
                    : 'text-[14px] font-semibold text-foreground/90'
            }>
              {title}
            </p>
            <p className={`mt-0.5 text-muted-foreground ${large ? 'text-xs' : 'text-[11px]'}`}>{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground">
            {doneCount}/{items.length}
          </span>
          <ChevronDown size={15} className="text-muted-foreground transition-transform group-open:rotate-180" />
        </div>
      </summary>

      <div className={`${timeline ? 'animate-drawer liquid-glass-subtle ml-[50px] mt-2.5 rounded-[18px] p-2 text-foreground' : 'animate-drawer border-t border-border/50 px-3.5 py-1.5'}`}>
        {items.map((item) => {
          const key = routineItemKey(item);
          const checked = completed.includes(key);
          return (
            <label
              key={item.name}
              className={`group/item flex cursor-pointer items-center gap-2.5 ${
                timeline
                  ? `rounded-xl px-2.5 py-2 transition-colors ${checked ? 'opacity-55' : 'hover:bg-foreground/[0.05]'}`
                  : `border-b border-border/35 last:border-0 ${large ? 'min-h-11 py-2.5' : 'min-h-10 py-2'}`
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => handleToggle(key)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition-all ${
                  checked
                    ? accent === 'mint'
                      ? 'border-[var(--pastel-mint)] bg-[var(--pastel-mint)] text-[#1E1A2E]'
                      : 'border-[var(--pastel-pink)] bg-[var(--pastel-pink)] text-[#1E1A2E]'
                    : 'border-border/80 bg-transparent'
                }`}
              >
                {checked && <Check size={11} strokeWidth={3} />}
              </span>
              <span className={`min-w-0 flex-1 text-[12px] font-semibold ${checked ? 'line-through opacity-60' : ''}`}>{item.name}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">{item.detail}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}
