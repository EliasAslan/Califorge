import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, Clock, Dumbbell, HeartPulse, Moon, Play, RotateCcw, Settings2, Trash2 } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, categoryColor, WARMUPS, COOLDOWNS, RECOVERY } from '@/lib/programData';
import { getPhaseForWeek, getWeekMeta, buildSession, buildCustomSession, isSameDay, formatDuration, getProgramSessions, getPlanLedWorkoutRecommendation, planWorkoutForTimeBudget, getModeForTimeBudget } from '@/lib/trainingLogic';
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
  const [showTimePanel, setShowTimePanel] = useState(false);
  const [draftAvailableMinutes, setDraftAvailableMinutes] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { data: sessions = [] } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();

  useEffect(() => { setWeek(loadCurrentWeek()); setActive(loadActiveSession()); }, []);
  useEffect(() => {
    if (showTimePanel) {
      const handleKeydown = (e) => { if (e.key === 'Escape') setShowTimePanel(false); };
      const handleMousedown = (e) => {
        const modal = document.querySelector('.fixed[data-show-time-panel]');
        if (modal && !modal.contains(e.target)) setShowTimePanel(false);
      };
      document.addEventListener('keydown', handleKeydown);
      document.addEventListener('mousedown', handleMousedown);
      return () => {
        document.removeEventListener('keydown', handleKeydown);
        document.removeEventListener('mousedown', handleMousedown);
      };
    }
  }, [showTimePanel]);

  const now = new Date();
  const programId = getActiveProgramId();
  const program = getActiveProgram();
  const settings = loadSettings();
  const athleteName = settings.athleteName && settings.athleteName !== 'Athlete' ? settings.athleteName.trim().split(/\s+/)[0] : '';
  const timeBudget = Math.max(10, Math.min(120, Number(availableMinutes) || 30));
  const phase = getPhaseForWeek(week, programId);
  const weekMeta = getWeekMeta(week, programId);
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
  const category = workout?.category || 'skill';
  const categoryAccent = categoryColor(category);
  const mode = getModeForTimeBudget(timeBudget);
  const timePlan = workout
    ? planWorkoutForTimeBudget(workout, week, timeBudget, context)
    : { exercisePlan: [], exerciseIds: [], estimatedMinutes: 0 };
  const exerciseIds = timePlan.exerciseIds;
  const duration = timePlan.estimatedMinutes;
  const todaySession = sessions.filter((session) => isSameDay(new Date(session.date), now) && getProgramSessions([session], programId).length > 0)
    .sort((a, b) => new Date(b.date) - new Date(a.date)).find((session) => completedCount(session) >= 2);
  const doneToday = !!todaySession && !active;
  const todayLabel = DAY_NAMES[now.getDay()];

  const startWorkout = () => {
    if (active) { withViewTransition(() => navigate('/workout'), 'console-in'); return; }
    if (!workout || !exerciseIds.length) return;
    const sessionWeek = loadCurrentWeek(programId);
    // Use the already-computed timePlan to ensure the exercise plan used for
    // preview/duration is the exact same plan used to start the workout.
    // This avoids silently recalculating a different plan (which could have
    // different set counts / exercise order).
    if (!timePlan.exercisePlan.length) return;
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
    clearActiveSession(); setActive(null);
  };

  return (
    <div className="apex-page px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
      <header className="flex items-center justify-between gap-4 pb-6">
        <div className="min-w-0">
          <p className="apex-overline">APEX <span>/</span> TRAINING</p>
          <h1 className="mt-1 text-[1.7rem] font-bold leading-none tracking-tight">{greeting(now)}{athleteName ? `, ${athleteName}` : ''}</h1>
          <p className="mt-1.5 text-xs text-muted-foreground">{formatDate(now)}</p>
        </div>
        <Link to="/profile" aria-label="Open settings" className="apex-icon-button shrink-0"><Settings2 size={19} /></Link>
      </header>

      <div className="mb-4 flex items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{program.name}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Week {week} / 8 <span className="mx-1 opacity-40">·</span> {phase.label}</p>
        </div>
        <Link to="/plan" className="shrink-0 text-xs font-semibold text-muted-foreground hover:text-foreground">View plan <ArrowRight size={13} className="ml-1 inline" /></Link>
      </div>

      {active ? (
        <section className="apex-session-state apex-session-active">
          <div className="flex items-start gap-3"><div className="apex-state-icon"><RotateCcw size={20} /></div><div className="min-w-0 flex-1"><p className="apex-overline">SESSION IN PROGRESS</p><h2 className="mt-1 text-xl font-bold">{active.workoutName}</h2><p className="mt-1 text-sm text-muted-foreground">{completedCount(active)} sets logged · {active.paused ? 'Paused' : 'Ready to continue'}</p></div></div>
          <div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={discardActive} className="apex-button-secondary text-sm"><Trash2 size={15} /> Discard</button><button type="button" onClick={() => withViewTransition(() => navigate('/workout'), 'console-in')} className="apex-button-primary text-sm"><Play size={16} fill="currentColor" /> Resume</button></div>
        </section>
      ) : doneToday ? (
        <>
        <section className="apex-session-state apex-session-done relative overflow-hidden">
          <div className="flex items-start gap-3">
            <div className="apex-state-icon"><Check size={21} strokeWidth={2.6} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="apex-overline">SESSION SAVED</p>
                <span className="h-px flex-1 bg-current opacity-15" />
              </div>
              <h2 className="mt-1.5 text-[1.65rem] font-bold leading-tight tracking-tight">That's today's work.</h2>
              <p className="mt-1 text-sm text-muted-foreground">{todaySession.workoutName}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 divide-x divide-border/60 border-t border-border/60 pt-3">
            <div className="pr-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Sets logged</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{completedCount(todaySession)}</p>
            </div>
            <div className="pl-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Time training</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{formatDuration(todaySession.durationSec) || '—'}</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Take the win. A little recovery is plenty; the rest can wait until next time.</p>
        </section>
        <RoutineCard key={todaySession.id || todaySession.date || 'today-cooldown'} title="Quick cooldown" subtitle="Choose one or two. No need to do everything." items={getRoutineForExercises(todaySession.exercises, COOLDOWNS).slice(0, 2)} routineKey={todaySession.id || todaySession.date || 'today-cooldown'} />
        </>
      ) : isRestDay ? (
        <>
        <section className="apex-rest-panel">
          <div className="flex items-start gap-3"><div className="apex-rest-icon"><Moon size={22} /></div><div><p className="apex-overline">PLANNED RECOVERY</p><h2 className="mt-1 text-2xl font-bold">Take the space.</h2><p className="mt-1 text-sm text-muted-foreground">Rest is part of the plan. Nothing is waiting to be caught up.</p></div></div>
          <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3"><p className="text-xs text-muted-foreground">Next: {workout?.name || 'Upcoming session'}</p><button type="button" onClick={() => setTrainOnRestDay(true)} className="apex-button-secondary text-xs">Train anyway</button></div>
        </section>
        <RoutineCard key="recovery" title="Recovery" subtitle="A gentle reset for your rest day." items={RECOVERY} routineKey="recovery" large icon={HeartPulse} />
        </>
      ) : workout ? (
        <>
          <section className="apex-workout-hero" style={{ '--session-accent': categoryAccent }}>
            <div className="flex items-center justify-between gap-3"><p className="apex-overline">{workoutOverride || customWorkoutOverride ? 'OPTIONAL ALTERNATIVE' : trainOnRestDay ? 'OPTIONAL SESSION' : "TODAY'S PLANNED SESSION"}</p><span className="apex-scheduled-badge"><span /> {workoutOverride || customWorkoutOverride || trainOnRestDay ? 'Optional' : 'On plan'}</span></div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.13em]" style={{ color: 'var(--session-accent)' }}>{workout.category} <span className="mx-1 opacity-40">/</span> {recommendation?.scheduledDay || todayLabel}</p>
            <h2 className="mt-2 text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.055em]">{workout.name}</h2>
            <p className="mt-2 max-w-[34ch] text-sm leading-relaxed text-muted-foreground">{workout.subtitle}</p>
            <div className="mt-5 flex items-center gap-5 border-t border-border/70 pt-4">
              <div className="flex items-center gap-2"><Clock size={15} className="text-muted-foreground" /><span className="text-sm font-semibold">~{duration} min</span></div>
<div className="mt-2">{exerciseIds.map((id, i) => {
  if (!showAll && i >= 3) return null;
  return <div key={id} className="text-[10px] leading-relaxed text-muted-foreground">{getExercise(id)?.name}</div>;
})}

{!showAll && exerciseIds.length > 3 && (
  <button onClick={() => setShowAll(true)} className="rounded-sm py-1.5 text-[10px] font-medium hover:text-foreground">
    Show all {exerciseIds.length} exercises
  </button>
)}

{showAll && exerciseIds.length > 3 && (
  <button onClick={() => setShowAll(false)} className="rounded-sm py-1.5 text-[10px] font-medium hover:text-foreground">Show less</button>
)}</div>
            </div>
            {(workoutOverride || customWorkoutOverride) && <p className="mt-3 text-xs text-muted-foreground">Your planned program remains unchanged.</p>}
            <button type="button" onClick={() => setShowWorkoutOptions((value) => !value)} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">{showWorkoutOptions ? 'Hide alternatives' : 'Choose another workout'} <ChevronDown size={14} className={showWorkoutOptions ? 'rotate-180' : ''} /></button>
            {showWorkoutOptions && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(programWorkouts).filter((item) => item.id !== workout.id).map((item) => (
                    <button key={item.id} type="button" onClick={() => { setWorkoutOverride(item.id); setCustomWorkoutOverride(null); setShowWorkoutOptions(false); }} className="apex-option-card text-left">
                      <span className="block text-sm font-semibold">{item.name}</span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">{item.subtitle}</span>
                    </button>
                  ))}
                </div>
                {customWorkouts.length > 0 && (
                  <section aria-label="Your custom workouts">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Your workouts</p>
                    <div className="grid grid-cols-2 gap-2">
                      {customWorkouts.filter((item) => item.id !== selectedCustomWorkout?.id).map((item) => (
                        <button key={item.id} type="button" onClick={() => { setCustomWorkoutOverride(item.id); setWorkoutOverride(null); setShowWorkoutOptions(false); }} className="apex-option-card text-left">
                          <span className="block text-sm font-semibold">{item.name}</span>
                          <span className="mt-1 block text-[11px] text-muted-foreground">{item.exercises.length} {item.exercises.length === 1 ? 'exercise' : 'exercises'} · Custom</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
            {(workoutOverride || customWorkoutOverride) && <button type="button" onClick={() => { setWorkoutOverride(null); setCustomWorkoutOverride(null); }} className="mt-2 block text-xs text-muted-foreground underline underline-offset-4">Restore planned workout</button>}
          </section>

          <RoutineCard key={workout.id || 'workout-warmup'} title="Warm-up" subtitle="Prepare the joints and movements you'll use today." items={getRoutineForExercises(exerciseIds, WARMUPS)} routineKey={workout.id || 'workout-warmup'} persist />

{!showTimePanel && (
  <button
    onClick={() => setShowTimePanel(true)}
    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground border border-border rounded-md bg-background/70 w-full"
  >
    <Clock size={14} className="mr-1" />
    {availableMinutes}m
  </button>
)}

{showTimePanel && (
  <div
    onClick={(e) => e.stopPropagation()}
    className="fixed inset-0 z-50 flex items-center justify-center p-2 backdrop-blur-md"
    data-show-time-panel
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative bg-[var(--card)] rounded-xl p-6 w-full max-w-md mx-4 md:max-w-lg shadow-lg transform overflow-hidden transition-all duration-200"
      style={{ transform: showTimePanel ? 'scale(1)' : 'scale(0.95)', opacity: showTimePanel ? 1 : 0.95 }}
    >
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-semibold text-lg">Training Time</h3>
        <button
          onClick={() => setShowTimePanel(false)}
          className="text-[10px] text-muted-foreground hover:text-foreground"
        >
          <X size={18} />
        </button>
      </div>

      <div className="mb-6">
        <p className="text-xs uppercase tracking-widest mb-1">Quick presets</p>
        <div className="grid grid-cols-4 gap-2">
          {TIME_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => { setAvailableMinutes(String(minutes)); setShowTimePanel(false); }}
              className={`px-3 py-1.5 text-[10px] font-semibold rounded ${
                Number(availableMinutes) === minutes ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-[var(--card-2)]'}
              }`}
            >
              {minutes}<span>m</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6">
        <p className="text-xs uppercase tracking-widest mb-1">Custom time</p>
        <div className="flex gap-2">
          <input
            type="number"
            min="10"
            max="120"
            value={draftAvailableMinutes || availableMinutes}
            onChange={(e) => setDraftAvailableMinutes(e.target.value)}
            className="apex-time-input w-full bg-[var(--input)] text-[10px] rounded-sm py-1.5 pr-8"
            aria-label="Available training minutes"
          />
          <span className="text-[10px] ml-2">min</span>
          <button
            onClick={() => {
              const val = draftAvailableMinutes !== '' ? draftAvailableMinutes : availableMinutes;
              setAvailableMinutes(String(val));
              setShowTimePanel(false);
            }}
            className="ml-2 rounded-sm py-1.5 text-[10px] font-medium text-primary-foreground bg-primary/10 hover:bg-primary/20"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  </div>
)}
          <button onClick={startWorkout} className="apex-button-primary mt-3 h-14 w-full rounded-2xl text-base"><Play size={17} fill="currentColor" /> Start planned session <ArrowRight size={17} /></button>
        </>
      ) : null}


    </div>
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

function RoutineCard({ title, subtitle, items, routineKey, persist = false, large = false, icon: Icon = null }) {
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
  return (
    <details className={`group overflow-hidden border bg-card/25 ${large ? 'mt-4 rounded-2xl border-border/70' : 'mt-3 rounded-xl border-border/60'}`}>
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden ${large ? 'px-4 py-4' : 'px-3.5 py-3'}`}>
        <div className="flex min-w-0 items-center gap-3">
          {Icon && (<span className="apex-state-icon" aria-hidden="true"><Icon size={20} /></span>)}
          <div className="min-w-0">
            <p className={large ? 'text-[15px] font-bold' : 'text-[13px] font-semibold'}>{title}</p>
            <p className={`mt-0.5 text-muted-foreground ${large ? 'text-xs' : 'text-[11px]'}`}>{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <span className={`rounded-full bg-muted/70 font-semibold tabular-nums text-muted-foreground ${large ? 'px-2.5 py-1 text-[11px]' : 'px-2 py-1 text-[10px]'}`}>{items.filter((item) => completed.includes(routineItemKey(item))).length}/{items.length}</span>
          <ChevronDown size={large ? 17 : 15} className="text-muted-foreground transition-transform group-open:rotate-180" />
        </div>
      </summary>
      <div className="border-t border-border/50 px-3.5 py-1.5">
        {items.map((item, index) => {
          const key = routineItemKey(item);
          const checked = completed.includes(key);
          return (
            <label key={item.name} className={`group/item flex cursor-pointer items-center gap-2.5 border-b border-border/35 last:border-0 ${large ? 'min-h-11 py-2.5' : 'min-h-10 py-2'}`}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => setCompleted((current) => checked ? current.filter((value) => value !== key) : [...current, key])}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`routine-check h-[19px] w-[19px] shrink-0 rounded-full border transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background ${checked ? 'is-checked' : 'group-hover/item:border-muted-foreground/65'}`}
              />
              <span className={`${checked ? 'text-muted-foreground/65' : 'text-foreground/90'} min-w-0 flex-1 ${large ? 'text-[13px]' : 'text-[12px]'}`}>{item.name}</span>
              <span className={`${checked ? 'text-muted-foreground/50' : 'text-muted-foreground'} shrink-0 ${large ? 'text-[11px]' : 'text-[10px]'}`}>{item.detail}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}
