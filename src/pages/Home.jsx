import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, Clock3, Ellipsis, HeartPulse, Moon, Play, RotateCcw, Settings2, Trash2 } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getExerciseAlternatives, getWorkout, getProgramWorkouts, categoryColor, WARMUPS, COOLDOWNS, RECOVERY } from '@/lib/programData';
import { getPhaseForWeek, buildSession, buildCustomSession, isSameDay, formatDuration, getProgramSessions, getPlanLedWorkoutRecommendation, planWorkoutForTimeBudget } from '@/lib/trainingLogic';
import { loadCurrentWeek, loadActiveSession, saveActiveSession, clearActiveSession, getEnjoyment, loadSettings, loadWarmupProgress, saveWarmupProgress } from '@/lib/storage';
import { useCustomWorkouts, useSessions } from '@/hooks/useTrainingData';
import { withViewTransition } from '@/lib/viewTransition';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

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
  const [showAllExercises, setShowAllExercises] = useState(false);
  const [showTimeOptions, setShowTimeOptions] = useState(false);
  const [exerciseOverrides, setExerciseOverrides] = useState({});
  const [alternativeFor, setAlternativeFor] = useState(null);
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
  const selectedWorkout = selectedCustomWorkout ? {
    id: selectedCustomWorkout.id,
    name: selectedCustomWorkout.name,
    subtitle: `${selectedCustomWorkout.exercises.length} exercises · Created by you`,
    category: getExercise(selectedCustomWorkout.exercises[0])?.category || 'push',
    exercises: selectedCustomWorkout.exercises,
    isCustom: true,
  } : plannedWorkout;
  const workout = selectedWorkout ? {
    ...selectedWorkout,
    exercises: selectedWorkout.exercises.map((id) => exerciseOverrides[id] || id),
  } : null;
  const isRestDay = !!recommendation?.isRestDay && !trainOnRestDay && !workoutOverride && !customWorkoutOverride;
  const category = workout?.category || 'skill';
  const categoryAccent = categoryColor(category);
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
    const sessionWeek = week;
    const sessionPlan = timePlan;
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

  const getExerciseSourceId = (item) => Object.entries(exerciseOverrides).find(([, selectedId]) => selectedId === item.originalId)?.[0] || item.originalId;
  const selectAlternative = (exercise, alternative) => {
    setExerciseOverrides((current) => ({ ...current, [getExerciseSourceId(exercise)]: alternative.id }));
    setAlternativeFor(null);
    setShowAllExercises(true);
  };

  const visibleExercisePlan = showAllExercises ? timePlan.exercisePlan : timePlan.exercisePlan.slice(0, 3);

  return (
    <Sheet open={!!alternativeFor} onOpenChange={(open) => { if (!open) setAlternativeFor(null); }}>
      <div className="apex-page cockpit-page px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-6">
        <header className="cockpit-header">
          <div className="min-w-0">
            <p className="apex-overline">APEX <span>/</span> TRAINING</p>
            <h1>{greeting(now)}{athleteName ? `, ${athleteName}` : ''}</h1>
            <p className="cockpit-date">{formatDate(now)}</p>
          </div>
          <Link to="/profile" aria-label="Open settings" className="apex-icon-button shrink-0"><Settings2 size={19} /></Link>
        </header>

        <div className="cockpit-programline">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{program.name}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Week {week} / 8 <span className="mx-1 opacity-40">·</span> {phase.label}</p>
          </div>
          <Link to="/plan" className="shrink-0 text-xs font-semibold text-muted-foreground hover:text-foreground">View plan <ArrowRight size={13} className="ml-1 inline" /></Link>
        </div>

        {active ? (
          <section className="cockpit-state cockpit-active">
            <p className="cockpit-kicker"><span className="cockpit-live-dot" /> SESSION IN PROGRESS</p>
            <h2>{active.workoutName}</h2>
            <p className="cockpit-state-copy">{completedCount(active)} sets logged <span>·</span> {active.paused ? 'Paused' : 'Ready to continue'}</p>
            <div className="cockpit-state-actions">
              <button type="button" onClick={discardActive} className="apex-button-secondary"><Trash2 size={15} /> Discard</button>
              <button type="button" onClick={() => withViewTransition(() => navigate('/workout'), 'console-in')} className="apex-button-primary"><Play size={16} fill="currentColor" /> Continue session <ArrowRight size={16} /></button>
            </div>
          </section>
        ) : doneToday ? (
          <>
            <section className="cockpit-state cockpit-complete">
              <p className="cockpit-kicker"><Check size={14} /> SESSION SAVED</p>
              <h2>That's today's work.</h2>
              <p className="cockpit-state-copy">{todaySession.workoutName}</p>
              <div className="cockpit-completion-metrics">
                <div><span>Sets logged</span><strong>{completedCount(todaySession)}</strong></div>
                <div><span>Time training</span><strong>{formatDuration(todaySession.durationSec) || '—'}</strong></div>
              </div>
              <p className="cockpit-reassurance">Take the win. The rest can wait until next time.</p>
            </section>
            <RoutineCard key={todaySession.id || todaySession.date || 'today-cooldown'} title="Quick cooldown" subtitle="Choose one or two. No need to do everything." items={getRoutineForExercises(todaySession.exercises, COOLDOWNS).slice(0, 2)} routineKey={todaySession.id || todaySession.date || 'today-cooldown'} />
          </>
        ) : isRestDay ? (
          <>
            <section className="cockpit-state cockpit-recovery">
              <p className="cockpit-kicker"><Moon size={14} /> PLANNED RECOVERY</p>
              <h2>Take the space.</h2>
              <p className="cockpit-state-copy">Rest is part of the plan. Nothing is waiting to be caught up.</p>
              <div className="cockpit-recovery-next"><div><span>UP NEXT</span><strong>{workout?.name || 'Upcoming session'}</strong></div><button type="button" onClick={() => setTrainOnRestDay(true)} className="apex-button-secondary">Train anyway</button></div>
            </section>
            <RoutineCard key="recovery" title="Recovery" subtitle="A gentle reset for your rest day." items={RECOVERY} routineKey="recovery" large icon={HeartPulse} />
          </>
        ) : workout ? (
          <>
            <section className="cockpit-session" style={{ '--session-accent': categoryAccent }}>
              <div className="cockpit-session-meta">
                <p className="cockpit-kicker">{workoutOverride || customWorkoutOverride ? 'OPTIONAL ALTERNATIVE' : trainOnRestDay ? 'OPTIONAL SESSION' : "TODAY'S SESSION"}</p>
                <span className="cockpit-schedule">{workoutOverride || customWorkoutOverride || trainOnRestDay ? 'Optional' : 'On plan'}</span>
              </div>
              <p className="cockpit-category">{workout.category} <span>/</span> {recommendation?.scheduledDay || todayLabel}</p>
              <div className="cockpit-title-row">
                <div className="min-w-0"><h2>{workout.name}</h2><p>{workout.subtitle}</p></div>
                <div className="cockpit-duration"><Clock3 size={15} /><strong>~{duration}</strong><span>min</span></div>
              </div>
              <div className="cockpit-session-divider" />
              <div className="cockpit-preview-head">
                <div><p className="cockpit-kicker">SESSION PREVIEW</p><span>{timePlan.exercisePlan.length} movements <i>·</i> about {duration} min</span></div>
                {timePlan.exercisePlan.length > 3 && <button type="button" className="cockpit-text-button" onClick={() => setShowAllExercises((value) => !value)} aria-expanded={showAllExercises}>{showAllExercises ? 'Show less' : 'Show all'} <ChevronDown size={14} className={showAllExercises ? 'rotate-180' : ''} /></button>}
              </div>
              <ol className="cockpit-exercises">
                {visibleExercisePlan.map((item, index) => {
                  const exercise = getExercise(item.id);
                  if (!exercise) return null;
                  const alternatives = getExerciseAlternatives(item.id);
                  const sourceId = getExerciseSourceId(item);
                  const swapped = item.originalId !== item.id || exerciseOverrides[sourceId];
                  return <li key={`${item.originalId}-${item.id}`}>
                    <span className="cockpit-exercise-index">{String(index + 1).padStart(2, '0')}</span>
                    <div className="cockpit-exercise-copy"><strong>{exercise.name}</strong><span>{formatPrescription(exercise, item.sets)}</span></div>
                    {swapped && <span className="cockpit-swapped">SWAPPED</span>}
                    {(alternatives.length > 0 || swapped) && <button type="button" className="cockpit-swap-button" aria-label={`Alternatives for ${exercise.name}`} onClick={() => setAlternativeFor({ item, exercise, alternatives })}><Ellipsis size={17} /><span>Swap</span></button>}
                  </li>;
                })}
              </ol>
              {timePlan.omitted.length > 0 && <p className="cockpit-omitted">{timePlan.omitted.length} {timePlan.omitted.length === 1 ? 'movement needs' : 'movements need'} equipment not in your current setup.</p>}
              <button type="button" onClick={() => setShowWorkoutOptions((value) => !value)} className="cockpit-text-button cockpit-workout-picker" aria-expanded={showWorkoutOptions}>{showWorkoutOptions ? 'Close workout options' : 'Choose another workout'} <ChevronDown size={14} className={showWorkoutOptions ? 'rotate-180' : ''} /></button>
              {showWorkoutOptions && <div className="cockpit-workout-options">
                <div className="grid grid-cols-2 gap-2">{Object.values(programWorkouts).filter((item) => item.id !== workout.id).map((item) => <button key={item.id} type="button" onClick={() => { setWorkoutOverride(item.id); setCustomWorkoutOverride(null); setExerciseOverrides({}); setShowWorkoutOptions(false); }} className="apex-option-card text-left"><span className="block text-sm font-semibold">{item.name}</span><span className="mt-1 block text-[11px] text-muted-foreground">{item.subtitle}</span></button>)}</div>
                {customWorkouts.length > 0 && <section aria-label="Your custom workouts"><p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Your workouts</p><div className="grid grid-cols-2 gap-2">{customWorkouts.filter((item) => item.id !== selectedCustomWorkout?.id).map((item) => <button key={item.id} type="button" onClick={() => { setCustomWorkoutOverride(item.id); setWorkoutOverride(null); setExerciseOverrides({}); setShowWorkoutOptions(false); }} className="apex-option-card text-left"><span className="block text-sm font-semibold">{item.name}</span><span className="mt-1 block text-[11px] text-muted-foreground">{item.exercises.length} {item.exercises.length === 1 ? 'exercise' : 'exercises'} · Custom</span></button>)}</div></section>}
              </div>}
              {(workoutOverride || customWorkoutOverride) && <button type="button" onClick={() => { setWorkoutOverride(null); setCustomWorkoutOverride(null); setExerciseOverrides({}); }} className="cockpit-restore">Restore planned workout</button>}
            </section>

            <RoutineCard key={workout.id || 'workout-warmup'} title="Warm-up" subtitle="Prepare the joints and movements you'll use today." items={getRoutineForExercises(exerciseIds, WARMUPS)} routineKey={workout.id || 'workout-warmup'} persist />

            <details className="cockpit-time" open={showTimeOptions} onToggle={(event) => setShowTimeOptions(event.currentTarget.open)}>
              <summary><div><p className="cockpit-kicker">TIME AVAILABLE</p><span>{timeBudget} min <i>·</i> adjust session length</span></div><ChevronDown size={17} /></summary>
              <div className="cockpit-time-controls">
                <div className="grid grid-cols-4 gap-2">{TIME_PRESETS.map((minutes) => { const selected = Number(availableMinutes) === minutes; return <button key={minutes} type="button" onClick={() => setAvailableMinutes(String(minutes))} className={`apex-time-choice ${selected ? 'is-selected' : ''}`} aria-pressed={selected}>{minutes}<span>m</span></button>; })}</div>
                <label className="cockpit-custom-time">Custom duration <span><input aria-label="Available training minutes" type="number" min="10" max="120" value={availableMinutes} onChange={(event) => setAvailableMinutes(event.target.value)} onBlur={() => setAvailableMinutes(String(Math.max(10, Math.min(120, Number(availableMinutes) || 30))))} /> min</span></label>
              </div>
            </details>
            <button onClick={startWorkout} className="apex-button-primary cockpit-start"><Play size={17} fill="currentColor" /><span>Start session<small>~{duration} min · {timePlan.exercisePlan.length} movements</small></span><ArrowRight size={18} /></button>
          </>
        ) : null}

        <footer className="cockpit-footer"><Link to="/progress/skills">Skill progress <ArrowRight size={13} /></Link><Link to="/history">Training history <ArrowRight size={13} /></Link></footer>
      </div>
      <SheetContent side="bottom" className="cockpit-alternative-sheet">
        {alternativeFor && <>
          <SheetHeader className="cockpit-sheet-header"><p className="cockpit-kicker">MOVEMENT OPTIONS</p><SheetTitle>Swap {alternativeFor.exercise.name}</SheetTitle><SheetDescription>Choose a related movement for this session. Your weekly plan stays the same.</SheetDescription></SheetHeader>
          <div className="cockpit-alternative-list">
            {alternativeFor.alternatives.map((alternative) => <button key={alternative.id} type="button" onClick={() => selectAlternative(alternativeFor.item, alternative)}><span><strong>{alternative.name}</strong><small>{alternative.variation || alternative.progression || alternative.category}</small></span><ArrowRight size={16} /></button>)}
            {exerciseOverrides[getExerciseSourceId(alternativeFor.item)] && <button type="button" onClick={() => { setExerciseOverrides((current) => { const next = { ...current }; delete next[getExerciseSourceId(alternativeFor.item)]; return next; }); setAlternativeFor(null); }}><span><strong>Restore original</strong><small>Use the program movement again</small></span><RotateCcw size={16} /></button>}
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}

function greeting(date) { const hour = date.getHours(); if (hour < 12) return 'Good morning'; if (hour < 18) return 'Good afternoon'; return 'Good evening'; }
function formatDate(date) { return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); }
function completedCount(session) { return (session.exercises || []).reduce((count, exercise) => count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0); }
function formatPrescription(exercise, sets) {
  if (exercise.type === 'skill') return `${sets} practice block${sets === 1 ? '' : 's'} · ${exercise.durationMin || 'technique'}`;
  if (exercise.type === 'hold') return `${sets} sets · ${formatRange(exercise.targetSec, 's')}`;
  if (exercise.type === 'reps_hold') return `${sets} sets · ${formatRange(exercise.targetReps, ' reps')} + ${formatRange(exercise.targetSec, 's')}`;
  if (exercise.type === 'weighted') return `${sets} sets · ${formatRange(exercise.targetReps, ' reps')} weighted`;
  return `${sets} sets · ${formatRange(exercise.targetReps, ' reps')}`;
}
function formatRange(value, suffix) {
  if (!Array.isArray(value) || value.length < 2) return `${value ?? '—'}${suffix}`;
  return `${value[0]}–${value[1]}${suffix}`;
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
