import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import {
  ArrowRight, Check, ChevronDown, HeartPulse, Moon, Play, RotateCcw,
  Settings2, SlidersHorizontal, Trash2,
} from 'lucide-react';
import {
  getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts,
  categoryColor, WARMUPS, COOLDOWNS, RECOVERY,
} from '@/lib/programData';
import ExerciseVisual from '@/components/ExerciseVisual';
import WheelSheet from '@/components/workout/WheelSheet';
import {
  getPhaseForWeek, buildSession, buildCustomSession, isSameDay, formatDuration,
  formatTarget, getProgramSessions, getPlanLedWorkoutRecommendation,
  planWorkoutForTimeBudget, getModeForTimeBudget,
} from '@/lib/trainingLogic';
import {
  loadCurrentWeek, loadActiveSession, saveActiveSession, clearActiveSession,
  getEnjoyment, loadSettings, loadWarmupProgress, saveWarmupProgress,
} from '@/lib/storage';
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
  const [previewIndex, setPreviewIndex] = useState(0);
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
  const selectedWorkoutId = workoutOverride && programWorkouts[workoutOverride]
    ? workoutOverride
    : recommendation?.workoutId;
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

  const safePreviewIdx = exerciseIds.length ? Math.min(previewIndex, exerciseIds.length - 1) : 0;
  const previewExerciseId = exerciseIds[safePreviewIdx];
  const previewExercise = previewExerciseId ? getExercise(previewExerciseId) : null;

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

  const visibleExercises = showAll ? exerciseIds : exerciseIds.slice(0, 6);
  const isCustomTime = !TIME_PRESETS.includes(timeBudget);

  // Resolve active session lead exercise visual
  const activeEx = active?.exercises?.[active.currentExerciseIndex || 0];
  const activeExDef = activeEx ? getExercise(activeEx.exerciseId) : null;

  return (
    <div className="min-h-full bg-[#111317] text-[#F4F5F7]">
      {/* =========================================================
          UPPER STAGE: WARM CHALK (#F2EFE9) — IDENTITY & POSE
          ========================================================= */}
      <header className="bg-[#F2EFE9] text-[#141517] px-4 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 border-b border-[#D6D0C4]">
        {/* Top Meta Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF5630]" aria-hidden="true" />
            <Link
              to="/plan"
              className="truncate text-xs font-semibold text-[#5E5A52] hover:text-[#141517] transition-colors"
            >
              W{week}/8 · {phase.label} · {program.name} →
            </Link>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {view === 'planned' && (
              <button
                type="button"
                onClick={() => setShowWorkoutOptions((value) => !value)}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#D4CEC3] bg-[#EAE5DC] px-2 text-xs font-semibold text-[#141517] hover:bg-[#DFD9CE] transition-colors"
              >
                <span>Swap</span>
                <ChevronDown size={13} className={showWorkoutOptions ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
            )}
            <Link
              to="/profile"
              aria-label="Open settings"
              className="flex h-7 w-7 items-center justify-center rounded border border-[#D4CEC3] bg-[#EAE5DC] text-[#5E5A52] hover:text-[#141517] transition-colors"
            >
              <Settings2 size={15} />
            </Link>
          </div>
        </div>

        {/* Inline Swap Drawer (Planned view) */}
        {view === 'planned' && showWorkoutOptions && workout && (
          <div className="mt-3 rounded-lg border border-[#D4CEC3] bg-[#EAE5DC] p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {Object.values(programWorkouts)
                .filter((item) => item.id !== workout.id)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setWorkoutOverride(item.id);
                      setCustomWorkoutOverride(null);
                      setShowWorkoutOptions(false);
                      setPreviewIndex(0);
                    }}
                    className="rounded border border-[#D4CEC3] bg-[#F2EFE9] px-2.5 py-2 text-left hover:border-[#141517]/40 transition-colors"
                  >
                    <span className="block text-xs font-bold text-[#141517] truncate">{item.name}</span>
                    <span className="block text-[11px] text-[#5E5A52] truncate">{item.category}</span>
                  </button>
                ))}
            </div>
            {customWorkouts.length > 0 && (
              <div className="pt-1 border-t border-[#D4CEC3]">
                <p className="mb-1.5 text-[11px] font-semibold text-[#5E5A52]">Custom workouts</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {customWorkouts
                    .filter((item) => item.id !== selectedCustomWorkout?.id)
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setCustomWorkoutOverride(item.id);
                          setWorkoutOverride(null);
                          setShowWorkoutOptions(false);
                          setPreviewIndex(0);
                        }}
                        className="rounded border border-[#D4CEC3] bg-[#F2EFE9] px-2.5 py-2 text-left hover:border-[#141517]/40 transition-colors"
                      >
                        <span className="block text-xs font-bold text-[#141517] truncate">{item.name}</span>
                        <span className="block text-[11px] text-[#5E5A52]">{item.exercises.length} exercises</span>
                      </button>
                    ))}
                </div>
              </div>
            )}
            {(workoutOverride || customWorkoutOverride) && (
              <button
                type="button"
                onClick={() => {
                  setWorkoutOverride(null);
                  setCustomWorkoutOverride(null);
                  setShowWorkoutOptions(false);
                  setPreviewIndex(0);
                }}
                className="text-xs font-bold text-[#E04826] hover:underline"
              >
                Restore planned session
              </button>
            )}
          </div>
        )}

        {/* Stage Hero Content by View */}
        {view === 'planned' && workout && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[#E04826]">
                <span className="capitalize">{workout.category}</span>
                <span>·</span>
                <span>{recommendation?.scheduledDay || todayLabel}</span>
                {(workoutOverride || customWorkoutOverride || trainOnRestDay) && (
                  <span className="rounded bg-[#141517]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#141517]">
                    Optional
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-[26px] sm:text-3xl font-black tracking-[-0.035em] leading-[1.06] text-[#141517]">
                {workout.name}
              </h1>
              <p className="mt-1.5 text-xs font-semibold text-[#5E5A52] truncate">
                {previewExercise ? `Preview: ${previewExercise.name}` : workout.subtitle}
              </p>
            </div>

            <div className="h-[94px] w-[94px] shrink-0 rounded-xl border border-[#D6D0C4] bg-[#EAE5DC] p-1.5 flex items-center justify-center">
              <ExerciseVisual
                visualId={previewExercise?.visualId || 'handstand'}
                category={previewExercise?.category || category}
                color="#141517"
                className="w-full h-full text-[#141517]"
              />
            </div>
          </div>
        )}

        {view === 'active' && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#E04826]">
                <RotateCcw size={13} />
                <span>Session in progress</span>
              </div>
              <h1 className="mt-1 text-[26px] font-black tracking-[-0.035em] leading-[1.06]">
                {active.workoutName}
              </h1>
              <p className="mt-1.5 text-xs font-semibold text-[#5E5A52] tnum">
                {completedCount(active)} sets logged · {active.paused ? 'Paused' : 'Active'}
              </p>
            </div>
            <div className="h-[88px] w-[88px] shrink-0 rounded-xl border border-[#D6D0C4] bg-[#EAE5DC] p-1.5 flex items-center justify-center">
              <ExerciseVisual
                visualId={activeExDef?.visualId || 'handstand'}
                category={activeExDef?.category || 'skill'}
                color="#141517"
                className="w-full h-full text-[#141517]"
              />
            </div>
          </div>
        )}

        {view === 'done' && (
          <div className="mt-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Check size={14} strokeWidth={2.75} />
              <span>Session complete</span>
            </div>
            <h1 className="mt-1 text-[26px] font-black tracking-[-0.035em] leading-[1.06]">
              {todaySession.workoutName}
            </h1>
            <div className="mt-3 grid grid-cols-2 divide-x divide-[#D6D0C4] border-t border-[#D6D0C4] pt-2.5">
              <div className="pr-3">
                <p className="text-xs text-[#5E5A52]">Working sets</p>
                <p className="text-xl font-black tnum">{completedCount(todaySession)}</p>
              </div>
              <div className="pl-3">
                <p className="text-xs text-[#5E5A52]">Duration</p>
                <p className="text-xl font-black tnum">{formatDuration(todaySession.durationSec) || '—'}</p>
              </div>
            </div>
          </div>
        )}

        {view === 'rest' && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#5E5A52]">
                <Moon size={13} />
                <span>Rest day</span>
              </div>
              <h1 className="mt-1 text-[26px] font-black tracking-[-0.035em] leading-[1.06]">
                Scheduled recovery
              </h1>
              <p className="mt-1.5 text-xs font-semibold text-[#5E5A52]">
                Next: {workout?.name || 'Upcoming session'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTrainOnRestDay(true)}
              className="shrink-0 rounded-md border border-[#141517] bg-[#141517] px-3 py-2 text-xs font-bold text-[#F2EFE9] hover:opacity-90 transition-opacity"
            >
              Train anyway
            </button>
          </div>
        )}
      </header>

      {/* =========================================================
          LOWER CONSOLE: DEEP CARBON (#111317) — CONTROLS & LIST
          ========================================================= */}
      <div className="bg-[#111317] text-[#F4F5F7]">
        {view === 'active' && (
          <div className="px-4 sm:px-5 py-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={discardActive}
              className="flex h-11 items-center justify-center gap-2 rounded-md border border-[#262B35] bg-[#16191F] text-sm font-semibold text-[#F4F5F7] hover:bg-[#1E222B] transition-colors"
            >
              <Trash2 size={15} /> Discard
            </button>
            <button
              type="button"
              onClick={() => withViewTransition(() => navigate('/workout'), 'console-in')}
              className="flex h-11 items-center justify-center gap-2 rounded-md bg-[#FF5630] text-sm font-extrabold text-[#111317] hover:opacity-95 transition-opacity"
            >
              <Play size={15} fill="currentColor" /> Resume
            </button>
          </div>
        )}

        {view === 'done' && (
          <div className="px-4 sm:px-5 py-4">
            <RoutineAccordion
              key={todaySession.id || todaySession.date || 'today-cooldown'}
              title="Cooldown"
              subtitle="Optional mobility after today's work"
              items={getRoutineForExercises(todaySession.exercises, COOLDOWNS).slice(0, 2)}
              routineKey={todaySession.id || todaySession.date || 'today-cooldown'}
            />
          </div>
        )}

        {view === 'rest' && (
          <div className="px-4 sm:px-5 py-4">
            <RoutineAccordion
              key="recovery"
              title="Recovery"
              subtitle="Light mobility & tissue work"
              items={RECOVERY}
              routineKey="recovery"
              icon={HeartPulse}
            />
          </div>
        )}

        {view === 'planned' && workout && (
          <>
            {/* Interactive Time Budget Strip */}
            <div className="bg-[#16191F] border-b border-[#22262E] px-4 sm:px-5 py-2.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#9BA3B0]">Time available</span>
                <span className="text-xs font-bold tnum text-[#F4F5F7]">
                  ~{duration} min · {exerciseIds.length} {exerciseIds.length === 1 ? 'movement' : 'movements'}
                </span>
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
                      className={`h-8 rounded border text-xs font-bold tnum transition-colors ${
                        selected
                          ? 'border-[#FF5630] bg-[#FF5630]/15 text-[#F4F5F7]'
                          : 'border-[#262B35] bg-[#111317] text-[#9BA3B0] hover:text-[#F4F5F7]'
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
                  className={`flex h-8 items-center justify-center gap-1 rounded border text-xs font-bold tnum transition-colors ${
                    isCustomTime
                      ? 'border-[#FF5630] bg-[#FF5630]/15 text-[#F4F5F7]'
                      : 'border-[#262B35] bg-[#111317] text-[#9BA3B0] hover:text-[#F4F5F7]'
                  }`}
                >
                  <SlidersHorizontal size={12} />
                  <span>{isCustomTime ? `${timeBudget}m` : 'Custom'}</span>
                </button>
              </div>
            </div>

            {/* Interactive Exercise List (tap to preview ExerciseVisual above) */}
            {visibleExercises.length > 0 && (
              <div className="px-4 sm:px-5 divide-y divide-[#1E222A]">
                {visibleExercises.map((id, i) => {
                  const ex = getExercise(id);
                  if (!ex) return null;
                  const planItem = timePlan.exercisePlan?.[i];
                  const isSelected = i === safePreviewIdx;
                  const target = formatTarget(ex);
                  const accent = categoryColor(ex.category);

                  return (
                    <button
                      key={`${id}-${i}`}
                      type="button"
                      onClick={() => setPreviewIndex(i)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-4 w-1 shrink-0 rounded-full transition-opacity"
                          style={{ background: accent, opacity: isSelected ? 1 : 0.4 }}
                        />
                        <span className={`truncate text-xs sm:text-sm ${isSelected ? 'font-bold text-[#F4F5F7]' : 'font-medium text-[#C8CDD5]'}`}>
                          {ex.name}
                        </span>
                      </div>
                      <span className={`shrink-0 text-xs font-mono tnum ${isSelected ? 'font-bold text-[#FF5630]' : 'text-[#8B95A5]'}`}>
                        {planItem?.sets ? `${planItem.sets} × ${target}` : target}
                      </span>
                    </button>
                  );
                })}
                {exerciseIds.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAll((v) => !v)}
                    className="w-full py-2.5 text-left text-xs font-semibold text-[#9BA3B0] hover:text-[#F4F5F7]"
                  >
                    {showAll ? 'Show fewer movements' : `Show all ${exerciseIds.length} movements`}
                  </button>
                )}
              </div>
            )}

            {/* Warm-up Accordion */}
            <div className="px-4 sm:px-5 pt-2">
              <RoutineAccordion
                key={workout.id || 'workout-warmup'}
                title="Warm-up prep"
                subtitle="Joint prep for today's movements"
                items={getRoutineForExercises(exerciseIds, WARMUPS)}
                routineKey={workout.id || 'workout-warmup'}
                persist
              />
            </div>

            {/* Grounded Primary CTA */}
            <div className="px-4 sm:px-5 pt-3 pb-4">
              <button
                type="button"
                onClick={startWorkout}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#FF5630] text-sm font-extrabold tracking-tight text-[#111317] hover:opacity-95 active:opacity-85 transition-opacity"
              >
                <Play size={15} fill="currentColor" />
                <span>Start Session</span>
                <ArrowRight size={15} />
              </button>
            </div>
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
    <details className="group overflow-hidden rounded-lg border border-[#22262E] bg-[#16191F]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon && <Icon size={15} className="shrink-0 text-[#9BA3B0]" />}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F4F5F7]">{title}</p>
            <p className="text-[11px] text-[#8B95A5] truncate">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-xs tnum text-[#9BA3B0]">
            {doneCount}/{items.length}
          </span>
          <ChevronDown size={14} className="text-[#8B95A5] transition-transform group-open:rotate-180" />
        </div>
      </summary>
      <div className="border-t border-[#22262E] px-3.5 divide-y divide-[#1E222A]">
        {items.map((item) => {
          const key = routineItemKey(item);
          const checked = completed.includes(key);
          return (
            <label key={key} className="flex cursor-pointer items-center gap-2.5 py-2">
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
                    ? 'border-[#FF5630] bg-[#FF5630] text-[#111317]'
                    : 'border-[#343A46] bg-[#111317]'
                }`}
              >
                {checked && <Check size={11} strokeWidth={3} />}
              </span>
              <span className={`min-w-0 flex-1 text-xs ${checked ? 'text-[#6E7684] line-through' : 'text-[#D0D5DD]'}`}>
                {item.name}
              </span>
              <span className="shrink-0 text-[11px] font-mono text-[#8B95A5]">{item.detail}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}
