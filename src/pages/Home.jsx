import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, Clock, Dumbbell, HeartPulse, Moon, Play, RotateCcw, Settings2, Trash2, X } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, categoryColor, WARMUPS, COOLDOWNS, RECOVERY } from '@/lib/programData';
import WheelSheet from '@/components/workout/WheelSheet';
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
  const [showTimeWheel, setShowTimeWheel] = useState(false);
  const [draftAvailableMinutes, setDraftAvailableMinutes] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { data: sessions = [] } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();

  useEffect(() => { setWeek(loadCurrentWeek()); setActive(loadActiveSession()); }, []);
  useEffect(() => {
    if (showTimePanel) {
      setDraftAvailableMinutes(String(availableMinutes));
      const handleKeydown = (e) => { if (e.key === 'Escape') setShowTimePanel(false); };
      const handleMousedown = (e) => {
        const modal = document.querySelector('[data-show-time-panel]');
        if (modal && !modal.contains(e.target)) setShowTimePanel(false);
      };
      document.addEventListener('keydown', handleKeydown);
      document.addEventListener('mousedown', handleMousedown);
      return () => {
        document.removeEventListener('keydown', handleKeydown);
        document.removeEventListener('mousedown', handleMousedown);
      };
    }
  }, [showTimePanel, availableMinutes]);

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
  const category = workout?.category || 'skill';
  const categoryAccent = categoryColor(category);
  const mode = getModeForTimeBudget(timeBudget);
  const timePlan = workout
    ? planWorkoutForTimeBudget(workout, week, timeBudget, context)
    : { exercisePlan: [], exerciseIds: [], estimatedMinutes: 0, mode };
  const exerciseIds = timePlan.exerciseIds;
  const duration = timePlan.estimatedMinutes;
  const todaySession = sessions.filter((session) => isSameDay(new Date(session.date), now) && getProgramSessions([session], programId).length > 0)
    .sort((a, b) => new Date(b.date) - new Date(a.date)).find((session) => completedCount(session) >= 2);
  const doneToday = !!todaySession && !active;
  const todayLabel = DAY_NAMES[now.getDay()];

  const view = active ? 'active' : doneToday ? 'done' : isRestDay ? 'rest' : 'planned';

  const startWorkout = () => {
    if (active) { withViewTransition(() => navigate('/workout'), 'console-in'); return; }
    if (!workout || !exerciseIds.length) return;
    if (!timePlan.exercisePlan.length) return;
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
    clearActiveSession(); setActive(null);
  };

  const openTimePanel = () => { setDraftAvailableMinutes(String(availableMinutes)); setShowTimePanel(true); };

  const exerciseNames = exerciseIds.map((id, i) => {
    if (!showAll && i >= 3) return null;
    const ex = getExercise(id);
    return ex ? <div key={`${id}-${i}`} className="text-[11px] leading-relaxed text-muted-foreground">{ex.name}</div> : null;
  });

  return (
    <div className="apex-page apex-home px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
      <header className="flex items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="min-w-0">
          <p className="apex-overline">APEX <span>/</span> TRAINING</p>
          <h1 className="mt-1 text-[clamp(1.6rem,4vw,2.2rem)] font-bold leading-none tracking-tight">
            {athleteName ? (
              <>Good to see you, <span className="text-[var(--accent)]">{athleteName}</span></>
            ) : (
              greeting(now)
            )}
          </h1>
          <p className="mt-1.5 text-xs text-muted-foreground">{formatDate(now)}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link to="/plan" className="hidden sm:inline-flex text-xs font-semibold text-muted-foreground hover:text-foreground items-center gap-1">Plan <ArrowRight size={13} /></Link>
          <Link to="/profile" aria-label="Open settings" className="apex-icon-button"><Settings2 size={19} /></Link>
        </div>
      </header>

      <div className="mt-4 mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{program.name}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Week {week} / 8 <span className="mx-1 opacity-40">·</span> {phase.label}</p>
        </div>
        <Link to="/plan" className="sm:hidden shrink-0 text-xs font-semibold text-muted-foreground hover:text-foreground">View plan <ArrowRight size={13} className="inline ml-0.5" /></Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.95fr)] lg:items-start">
        <section className="min-w-0">
          {view === 'active' && (
            <div className="apex-session-state apex-session-active">
              <div className="flex items-start gap-3">
                <div className="apex-state-icon"><RotateCcw size={20} /></div>
                <div className="min-w-0 flex-1">
                  <p className="apex-overline">SESSION IN PROGRESS</p>
                  <h2 className="mt-1 text-[clamp(1.5rem,3.5vw,2.2rem)] font-bold tracking-tight">{active.workoutName}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{completedCount(active)} sets logged · {active.paused ? 'Paused' : 'Ready to continue'}</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button type="button" onClick={discardActive} className="apex-button-secondary text-sm"><Trash2 size={15} /> Discard</button>
                <button type="button" onClick={() => withViewTransition(() => navigate('/workout'), 'console-in')} className="apex-button-primary text-sm"><Play size={16} fill="currentColor" /> Resume</button>
              </div>
            </div>
          )}

          {view === 'done' && (
            <>
              <div className="apex-session-state apex-session-done relative overflow-hidden">
                <div className="flex items-start gap-3">
                  <div className="apex-state-icon"><Check size={21} strokeWidth={2.6} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="apex-overline">SESSION SAVED</p>
                      <span className="h-px flex-1 bg-current opacity-15" />
                    </div>
                    <h2 className="mt-1.5 text-[clamp(1.6rem,3.5vw,2.3rem)] font-bold leading-tight tracking-tight">That's today's work.</h2>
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
              </div>
              <RoutineCard key={todaySession.id || todaySession.date || 'today-cooldown'} title="Quick cooldown" subtitle="Choose one or two. No need to do everything." items={getRoutineForExercises(todaySession.exercises, COOLDOWNS).slice(0, 2)} routineKey={todaySession.id || todaySession.date || 'today-cooldown'} />
            </>
          )}

          {view === 'rest' && (
            <>
              <div className="apex-rest-panel">
                <div className="flex items-start gap-3">
                  <div className="apex-rest-icon"><Moon size={22} /></div>
                  <div>
                    <p className="apex-overline">PLANNED RECOVERY</p>
                    <h2 className="mt-1 text-[clamp(1.8rem,4vw,2.6rem)] font-bold tracking-tight">Take the space.</h2>
                    <p className="mt-1 text-sm text-muted-foreground max-w-prose">Rest is part of the plan. Nothing is waiting to be caught up.</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                  <p className="text-xs text-muted-foreground">Next: {workout?.name || 'Upcoming session'}</p>
                  <button type="button" onClick={() => setTrainOnRestDay(true)} className="apex-button-secondary text-xs">Train anyway</button>
                </div>
              </div>
              <RoutineCard key="recovery" title="Recovery" subtitle="A gentle reset for your rest day." items={RECOVERY} routineKey="recovery" large icon={HeartPulse} />
            </>
          )}

          {view === 'planned' && workout && (
            <div className="apex-workout-hero" style={{ '--session-accent': categoryAccent }}>
              <div className="flex items-center justify-between gap-3">
                <p className="apex-overline">{workoutOverride || customWorkoutOverride ? 'OPTIONAL ALTERNATIVE' : trainOnRestDay ? 'OPTIONAL SESSION' : "TODAY'S PLANNED SESSION"}</p>
                <span className="apex-scheduled-badge"><span /> {workoutOverride || customWorkoutOverride || trainOnRestDay ? 'Optional' : 'On plan'}</span>
              </div>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.13em]" style={{ color: 'var(--session-accent)' }}>{workout.category} <span className="mx-1 opacity-40">/</span> {recommendation?.scheduledDay || todayLabel}</p>
              <h2 className="mt-2 text-[clamp(2.2rem,6vw,3.6rem)] font-extrabold leading-[0.95] tracking-[-0.055em] max-w-[12ch] sm:max-w-none">{workout.name}</h2>
              <p className="mt-3 max-w-[42ch] text-sm leading-relaxed text-muted-foreground">{workout.subtitle}</p>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/70 pt-4">
                <div className="flex items-center gap-2"><Clock size={15} className="text-muted-foreground" /><span className="text-sm font-semibold">~{duration} min</span></div>
                <div className="flex items-center gap-2"><Dumbbell size={15} className="text-muted-foreground" /><span className="text-sm font-semibold">{exerciseIds.length} exercises</span></div>
              </div>

              <div className="mt-4">
                <div className="space-y-1">{exerciseNames}</div>
                {exerciseIds.length > 3 && (
                  <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-[11px] font-medium text-muted-foreground hover:text-foreground">
                    {showAll ? 'Show less' : `Show all ${exerciseIds.length} exercises`}
                  </button>
                )}
              </div>

              {(workoutOverride || customWorkoutOverride) && <p className="mt-3 text-xs text-muted-foreground">Your planned program remains unchanged.</p>}

              <button type="button" onClick={() => setShowWorkoutOptions((value) => !value)} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
                {showWorkoutOptions ? 'Hide alternatives' : 'Choose another workout'} <ChevronDown size={14} className={showWorkoutOptions ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>

              {showWorkoutOptions && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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

              <button onClick={startWorkout} className="apex-button-primary mt-6 h-14 w-full rounded-2xl text-base"><Play size={17} fill="currentColor" /> Start planned session <ArrowRight size={17} /></button>
            </div>
          )}
        </section>

        <aside className="space-y-4 min-w-0">
          {view === 'planned' && workout && (
            <RoutineCard key={workout.id || 'workout-warmup'} title="Warm-up" subtitle="Prepare the joints and movements you'll use today." items={getRoutineForExercises(exerciseIds, WARMUPS)} routineKey={workout.id || 'workout-warmup'} persist />
          )}

          {(view === 'planned' || view === 'rest') && (
            <div className="apex-time-panel">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="apex-overline">TIME AVAILABLE</p>
                  <p className="mt-1 text-sm font-semibold">How long have you got?</p>
                </div>
                <button type="button" onClick={openTimePanel} className="apex-time-input cursor-pointer hover:border-[color-mix(in_srgb,var(--brand)_45%,hsl(var(--border)))]">
                  <span className="text-[15px] font-extrabold tabular-nums text-foreground">{timeBudget}</span>
                  <span>min</span>
                </button>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {TIME_PRESETS.map((minutes) => {
                  const selected = Number(availableMinutes) === minutes;
                  return (
                    <button key={minutes} type="button" onClick={() => setAvailableMinutes(String(minutes))} className={`apex-time-choice ${selected ? 'is-selected' : ''}`} aria-pressed={selected}>
                      {minutes}<span>m</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">Tap the time to set a custom duration.</p>
            </div>
          )}

          <div className="rounded-2xl border border-border/70 bg-card/30 p-4">
            <p className="apex-overline">TRAINING CYCLE</p>
            <p className="mt-2 text-sm font-semibold">{program.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">Week {week} / 8 · {phase.label}</p>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
              <Link to="/plan" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1">View plan <ArrowRight size={13} /></Link>
              <Link to="/progress/skills" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1">Skill progress <ArrowRight size={13} /></Link>
              <Link to="/history" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1">Training history <ArrowRight size={13} /></Link>
            </div>
          </div>
        </aside>
      </div>

      {showTimePanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm bg-black/30" onClick={() => setShowTimePanel(false)}>
          <div data-show-time-panel className="relative w-full max-w-md rounded-2xl border border-border bg-[var(--card)] p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold text-lg">Training Time</h3>
              <button type="button" onClick={() => setShowTimePanel(false)} className="text-muted-foreground hover:text-foreground" aria-label="Close"><X size={18} /></button>
            </div>
            <p className="text-xs uppercase tracking-widest mb-2 text-muted-foreground">Quick presets</p>
            <div className="grid grid-cols-4 gap-2 mb-5">
              {TIME_PRESETS.map((minutes) => (
                <button key={minutes} type="button" onClick={() => { setAvailableMinutes(String(minutes)); setShowTimePanel(false); }} className={`px-3 py-2 text-sm font-semibold rounded-lg border ${Number(availableMinutes) === minutes ? 'bg-primary text-primary-foreground border-transparent' : 'text-muted-foreground border-border hover:bg-[var(--card-2)]'}`}>
                  {minutes}m
                </button>
              ))}
            </div>
            <p className="text-xs uppercase tracking-widest mb-2 text-muted-foreground">Custom time</p>
            <button
              type="button"
              onClick={() => { setDraftAvailableMinutes(String(availableMinutes)); setShowTimePanel(false); setShowTimeWheel(true); }}
              className="apex-number-input w-full flex items-center justify-between text-left"
              aria-label="Set custom training minutes"
            >
              <span className="text-[15px] font-extrabold tabular-nums text-foreground">{timeBudget} min</span>
              <span className="text-xs text-muted-foreground">Adjust</span>
            </button>
          </div>
        </div>
      )}

      <WheelSheet
        open={showTimeWheel}
        onOpenChange={setShowTimeWheel}
        title="Training time"
        description="How long do you have for this session?"
        unit="min"
        value={Number(draftAvailableMinutes) || timeBudget}
        seed={timeBudget}
        min={10}
        max={120}
        step={1}
        presets={TIME_PRESETS.map((minutes) => ({ label: `${minutes} min`, value: minutes }))}
        onCommit={(value) => {
          const next = Math.max(10, Math.min(120, Number(value) || 30));
          setAvailableMinutes(String(next));
          setDraftAvailableMinutes(String(next));
          setShowTimePanel(false);
        }}
      />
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
        {items.map((item) => {
          const key = routineItemKey(item);
          const checked = completed.includes(key);
          return (
            <label key={key} className={`group/item flex cursor-pointer items-center gap-2.5 border-b border-border/35 last:border-0 ${large ? 'min-h-11 py-2.5' : 'min-h-10 py-2'}`}>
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