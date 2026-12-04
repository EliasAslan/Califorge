import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, Clock, Dumbbell, HeartPulse, Moon, Play, RotateCcw, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, categoryColor, WARMUPS, COOLDOWNS, RECOVERY } from '@/lib/programData';
import WheelSheet from '@/components/workout/WheelSheet';
import { getPhaseForWeek, buildSession, buildCustomSession, isSameDay, formatDuration, getProgramSessions, getPlanLedWorkoutRecommendation, planWorkoutForTimeBudget, getModeForTimeBudget } from '@/lib/trainingLogic';
import { loadCurrentWeek, loadActiveSession, saveActiveSession, clearActiveSession, getEnjoyment, loadSettings, loadWarmupProgress, saveWarmupProgress } from '@/lib/storage';
import { useCustomWorkouts, useSessions } from '@/hooks/useTrainingData';
import { withViewTransition } from '@/lib/viewTransition';

const TIME_PRESETS = [15, 25, 40, 60];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Home() {
  const navigate = useNavigate();
  const [week, setWeek] = useState(1);
  const [active, setActive] = useState(null);
  const [availableMinutes, setAvailableMinutes] = useState(30);
  const [workoutOverride, setWorkoutOverride] = useState(null);
  const [customWorkoutOverride, setCustomWorkoutOverride] = useState(null);
  const [showWorkoutOptions, setShowWorkoutOptions] = useState(false);
  const [trainOnRestDay, setTrainOnRestDay] = useState(false);
  const [showTimeWheel, setShowTimeWheel] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { data: sessions = [] } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();

  useEffect(() => {
    setWeek(loadCurrentWeek());
    setActive(loadActiveSession());
  }, []);

  const now = new Date();
  const programId = getActiveProgramId();
  const program = getActiveProgram();
  const settings = loadSettings();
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
    subtitle: `${selectedCustomWorkout.exercises.length} exercises · Custom`,
    category: getExercise(selectedCustomWorkout.exercises[0])?.category || 'push',
    exercises: selectedCustomWorkout.exercises,
    isCustom: true,
  } : plannedWorkout;

  const isRestDay = !!recommendation?.isRestDay && !trainOnRestDay && !workoutOverride && !customWorkoutOverride;
  const category = workout?.category || 'skill';
  const categoryAccent = categoryColor(category);
  const mode = getModeForTimeBudget(timeBudget);
  const timePlan = workout
    ? planWorkoutForTimeBudget(workout, week, timeBudget, context)
    : { exercisePlan: [], exerciseIds: [], estimatedMinutes: 0, mode };
  const exerciseIds = timePlan.exerciseIds;
  const duration = timePlan.estimatedMinutes;
  const todaySession = sessions
    .filter((session) => isSameDay(new Date(session.date), now) && getProgramSessions([session], programId).length > 0)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .find((session) => completedCount(session) >= 2);
  const doneToday = !!todaySession && !active;
  const todayLabel = DAY_NAMES[now.getDay()];

  const view = active ? 'active' : doneToday ? 'done' : isRestDay ? 'rest' : 'planned';

  const startWorkout = () => {
    if (active) {
      withViewTransition(() => navigate('/workout'), 'console-in');
      return;
    }
    if (!workout || !exerciseIds.length || !timePlan.exercisePlan.length) return;
    const sessionWeek = loadCurrentWeek(programId);
    const session = workout.isCustom
      ? buildCustomSession(workout.name, timePlan.exerciseIds, sessionWeek, timePlan.mode, programId, {
          exercisePlan: timePlan.exercisePlan,
          timeBudgetMin: timeBudget,
        })
      : buildSession(workout.id, sessionWeek, timePlan.mode, {
          ...context,
          programId,
          exercisePlan: timePlan.exercisePlan,
          timeBudgetMin: timeBudget,
        });
    if (!session) return;
    saveActiveSession(session);
    triggerFeedback('workoutStart');
    withViewTransition(() => navigate('/workout'), 'console-in');
  };

  const discardActive = () => {
    if (!window.confirm('Discard the unfinished workout? Its progress will be lost.')) return;
    clearActiveSession();
    setActive(null);
  };

  const visibleExercises = showAll ? exerciseIds : exerciseIds.slice(0, 5);
  const isCustomTime = !TIME_PRESETS.includes(timeBudget);

  return (
    <div className="px-4 sm:px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
      <header className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            <span>{formatShortDate(now)}</span>
            <span>·</span>
            <span>W{week}/8</span>
            <span>·</span>
            <span className="truncate">{phase.label}</span>
          </div>
          <Link to="/plan" className="mt-1 inline-flex items-center gap-1.5 text-lg font-bold tracking-tight hover:text-[var(--brand)] transition-colors">
            <span className="truncate">{program.name}</span>
            <ArrowRight size={15} className="shrink-0 text-muted-foreground" />
          </Link>
        </div>
        <Link
          to="/profile"
          aria-label="Open settings"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
        >
          <Settings2 size={17} />
        </Link>
      </header>

      <div className="mt-5 space-y-4">
        {view === 'active' && (
          <section className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--brand)]/15 text-[var(--brand)]">
                <RotateCcw size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--brand)]">Session in progress</p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight">{active.workoutName}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {completedCount(active)} sets logged · {active.paused ? 'Paused' : 'Active'}
                </p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={discardActive}
                className="flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-secondary text-sm font-semibold text-foreground hover:bg-secondary/80 transition-colors"
              >
                <Trash2 size={15} /> Discard
              </button>
              <button
                type="button"
                onClick={() => withViewTransition(() => navigate('/workout'), 'console-in')}
                className="flex h-11 items-center justify-center gap-2 rounded-md bg-[var(--brand)] text-sm font-bold text-[var(--brand-fg)] hover:opacity-90 transition-opacity"
              >
                <Play size={15} fill="currentColor" /> Resume
              </button>
            </div>
          </section>
        )}

        {view === 'done' && (
          <>
            <section className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-400">
                  <Check size={18} strokeWidth={2.5} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">Session complete</p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight">{todaySession.workoutName}</h1>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 divide-x divide-border border-t border-border pt-4">
                <div className="pr-4">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Working sets</p>
                  <p className="mt-1 text-2xl font-bold tnum">{completedCount(todaySession)}</p>
                </div>
                <div className="pl-4">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Duration</p>
                  <p className="mt-1 text-2xl font-bold tnum">{formatDuration(todaySession.durationSec) || '—'}</p>
                </div>
              </div>
            </section>
            <RoutineAccordion
              key={todaySession.id || todaySession.date || 'today-cooldown'}
              title="Cooldown"
              subtitle="Optional mobility after today's work"
              items={getRoutineForExercises(todaySession.exercises, COOLDOWNS).slice(0, 2)}
              routineKey={todaySession.id || todaySession.date || 'today-cooldown'}
            />
          </>
        )}

        {view === 'rest' && (
          <>
            <section className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                  <Moon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Rest day</p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight">Scheduled recovery</h1>
                  <p className="mt-1 text-sm text-muted-foreground">Next session: {workout?.name || 'Upcoming'}</p>
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-4 flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">Want to train anyway?</span>
                <button
                  type="button"
                  onClick={() => setTrainOnRestDay(true)}
                  className="rounded-md border border-border bg-secondary px-3 py-1.5 text-xs font-semibold hover:bg-secondary/80 transition-colors"
                >
                  Load workout
                </button>
              </div>
            </section>
            <RoutineAccordion
              key="recovery"
              title="Recovery"
              subtitle="Light mobility & tissue work"
              items={RECOVERY}
              routineKey="recovery"
              icon={HeartPulse}
            />
          </>
        )}

        {view === 'planned' && workout && (
          <>
            <section className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="text-[11px] font-mono font-semibold uppercase tracking-wider"
                    style={{ color: categoryAccent }}
                  >
                    {workout.category} · {recommendation?.scheduledDay || todayLabel}
                  </span>
                  <span className="rounded border border-border bg-secondary px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                    {workoutOverride || customWorkoutOverride || trainOnRestDay ? 'Optional' : 'On plan'}
                  </span>
                </div>

                <h1 className="mt-2.5 text-3xl font-bold tracking-tight leading-tight">{workout.name}</h1>
                {workout.subtitle && (
                  <p className="mt-1 text-sm text-muted-foreground">{workout.subtitle}</p>
                )}

                <div className="mt-4 flex items-center gap-5 border-t border-border pt-4 text-sm font-semibold tnum">
                  <div className="flex items-center gap-1.5">
                    <Clock size={15} className="text-muted-foreground" />
                    <span>~{duration} min</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Dumbbell size={15} className="text-muted-foreground" />
                    <span>{exerciseIds.length} exercises</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-border bg-background/40 px-5 py-3">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Time budget</span>
                  <span className="text-xs font-mono font-semibold tnum text-foreground">{timeBudget} min</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {TIME_PRESETS.map((minutes) => {
                    const selected = Number(availableMinutes) === minutes;
                    return (
                      <button
                        key={minutes}
                        type="button"
                        onClick={() => setAvailableMinutes(String(minutes))}
                        aria-pressed={selected}
                        className={`h-9 rounded-md border text-xs font-semibold tnum transition-colors ${
                          selected
                            ? 'border-[var(--brand)] bg-[var(--brand)]/15 text-foreground'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {minutes}m
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowTimeWheel(true)}
                    aria-label="Set custom training time"
                    className={`flex h-9 items-center justify-center gap-1 rounded-md border text-xs font-semibold transition-colors ${
                      isCustomTime
                        ? 'border-[var(--brand)] bg-[var(--brand)]/15 text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <SlidersHorizontal size={12} />
                    <span>{isCustomTime ? `${timeBudget}m` : 'Custom'}</span>
                  </button>
                </div>
              </div>

              {visibleExercises.length > 0 && (
                <div className="border-t border-border px-5 divide-y divide-border/60">
                  {visibleExercises.map((id, i) => {
                    const ex = getExercise(id);
                    if (!ex) return null;
                    const planItem = timePlan.exercisePlan?.[i];
                    return (
                      <div key={`${id}-${i}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-4 text-xs font-mono text-muted-foreground tnum">{i + 1}</span>
                          <span className="truncate font-medium">{ex.name}</span>
                        </div>
                        {planItem?.sets && (
                          <span className="shrink-0 text-xs font-mono text-muted-foreground tnum">
                            {planItem.sets} sets
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {exerciseIds.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      className="w-full py-2.5 text-left text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      {showAll ? 'Show fewer exercises' : `Show all ${exerciseIds.length} exercises`}
                    </button>
                  )}
                </div>
              )}

              <div className="border-t border-border p-5 space-y-3">
                <button
                  onClick={startWorkout}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[var(--brand)] text-sm font-bold text-[var(--brand-fg)] hover:opacity-90 active:opacity-80 transition-opacity"
                >
                  <Play size={16} fill="currentColor" />
                  <span>Start Session</span>
                  <ArrowRight size={16} />
                </button>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowWorkoutOptions((value) => !value)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <span>{showWorkoutOptions ? 'Hide alternatives' : 'Swap workout'}</span>
                    <ChevronDown size={14} className={showWorkoutOptions ? 'rotate-180 transition-transform' : 'transition-transform'} />
                  </button>
                  {(workoutOverride || customWorkoutOverride) && (
                    <button
                      type="button"
                      onClick={() => { setWorkoutOverride(null); setCustomWorkoutOverride(null); }}
                      className="text-xs font-semibold text-[var(--brand)] hover:underline"
                    >
                      Restore planned
                    </button>
                  )}
                </div>

                {showWorkoutOptions && (
                  <div className="pt-2 space-y-3 border-t border-border/60">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.values(programWorkouts).filter((item) => item.id !== workout.id).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => { setWorkoutOverride(item.id); setCustomWorkoutOverride(null); setShowWorkoutOptions(false); }}
                          className="rounded-md border border-border bg-secondary/40 p-3 text-left hover:border-foreground/30 transition-colors"
                        >
                          <span className="block text-sm font-semibold">{item.name}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground truncate">{item.subtitle}</span>
                        </button>
                      ))}
                    </div>
                    {customWorkouts.length > 0 && (
                      <div>
                        <p className="mb-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Custom workouts</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {customWorkouts.filter((item) => item.id !== selectedCustomWorkout?.id).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => { setCustomWorkoutOverride(item.id); setWorkoutOverride(null); setShowWorkoutOptions(false); }}
                              className="rounded-md border border-border bg-secondary/40 p-3 text-left hover:border-foreground/30 transition-colors"
                            >
                              <span className="block text-sm font-semibold">{item.name}</span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">{item.exercises.length} exercises</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            <RoutineAccordion
              key={workout.id || 'workout-warmup'}
              title="Warm-up"
              subtitle="Joint prep for today's movements"
              items={getRoutineForExercises(exerciseIds, WARMUPS)}
              routineKey={workout.id || 'workout-warmup'}
              persist
            />
          </>
        )}
      </div>

      <WheelSheet
        open={showTimeWheel}
        onOpenChange={setShowTimeWheel}
        title="Training time"
        description="How long do you have for this session?"
        unit="min"
        value={timeBudget}
        seed={timeBudget}
        min={10}
        max={120}
        step={1}
        presets={TIME_PRESETS.map((minutes) => ({ label: `${minutes} min`, value: minutes }))}
        onCommit={(value) => {
          const next = Math.max(10, Math.min(120, Number(value) || 30));
          setAvailableMinutes(String(next));
        }}
      />
    </div>
  );
}

function formatShortDate(date) {
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function completedCount(session) {
  return (session.exercises || []).reduce(
    (count, exercise) => count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length,
    0
  );
}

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

function RoutineAccordion({ title, subtitle, items, routineKey, persist = false, icon: Icon = null }) {
  const routineItemKey = (item) => `${item.name}::${item.detail}`;
  const [completed, setCompleted] = React.useState(() => persist ? loadWarmupProgress(routineKey) : []);

  useEffect(() => {
    if (!persist) return undefined;
    const syncFromStorage = () => setCompleted(loadWarmupProgress(routineKey));
    window.addEventListener('focus', syncFromStorage);
    document.addEventListener('visibilitychange', syncFromStorage);
    return () => {
      window.removeEventListener('focus', syncFromStorage);
      document.removeEventListener('visibilitychange', syncFromStorage);
    };
  }, [persist, routineKey]);

  useEffect(() => {
    if (persist) saveWarmupProgress(routineKey, completed);
  }, [completed, persist, routineKey]);

  if (!items?.length) return null;
  const doneCount = items.filter((item) => completed.includes(routineItemKey(item))).length;

  return (
    <details className="group overflow-hidden rounded-lg border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 items-center gap-3">
          {Icon && <Icon size={17} className="shrink-0 text-muted-foreground" />}
          <div className="min-w-0">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="rounded border border-border bg-secondary px-2 py-0.5 text-[11px] font-mono tnum text-muted-foreground">
            {doneCount}/{items.length}
          </span>
          <ChevronDown size={16} className="text-muted-foreground transition-transform group-open:rotate-180" />
        </div>
      </summary>
      <div className="border-t border-border px-4 divide-y divide-border/60">
        {items.map((item) => {
          const key = routineItemKey(item);
          const checked = completed.includes(key);
          return (
            <label key={key} className="flex cursor-pointer items-center gap-3 py-2.5">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => setCompleted((current) => checked ? current.filter((value) => value !== key) : [...current, key])}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                  checked
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-fg)]'
                    : 'border-border bg-background'
                }`}
              >
                {checked && <Check size={12} strokeWidth={3} />}
              </span>
              <span className={`min-w-0 flex-1 text-xs ${checked ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                {item.name}
              </span>
              <span className="shrink-0 text-[11px] font-mono text-muted-foreground">{item.detail}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}
