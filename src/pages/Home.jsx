import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { ArrowRight, Check, ChevronDown, Clock, Dumbbell, HeartPulse, Moon, Play, RotateCcw, Settings2, Trash2 } from 'lucide-react';
import { getActiveProgram, getActiveProgramId, getExercise, getWorkout, getProgramWorkouts, categoryColor, WARMUPS, COOLDOWNS, RECOVERY } from '@/lib/programData';
import { getPhaseForWeek, getWeekMeta, buildSession, buildCustomSession, isSameDay, formatDuration, getProgramSessions, getPlanLedWorkoutRecommendation, getModeForTimeBudget } from '@/lib/trainingLogic';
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

  // State: which view to show — resolved in priority order
  const view = active ? 'active' : doneToday ? 'done' : isRestDay ? 'rest' : 'planned';

  const startWorkout = () => {
    if (active) { withViewTransition(() => navigate('/workout'), 'console-in'); return; }
    if (!workout || !exerciseIds.length) return;
    // Use the already-computed timePlan to ensure the exercise plan used for
    // preview/duration is the exact same plan used to start the workout.
    // This avoids silently recalculating a different plan (which could have
    // different set counts / exercise order).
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

  // Render exercise names in preview
  const exerciseNames = exerciseIds.map((id, i) => {
    if (!showAll && i >= 3) return null;
    return <div key={id} className="text-[10px] leading-relaxed text-muted-foreground">{getExercise(id)?.name}</div>;
  });

  // Render training context (week/phase) — integrated into header
  const trainingContext = (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] font-medium tracking-wider text-muted-foreground opacity-60">
        Week {week}
      </span>
      <span className="mx-1 opacity-40">·</span>
      <span className="text-[10px] font-medium tracking-wider text-muted-foreground opacity-60">
        {phase.label}
      </span>
    </div>
  );

  // Render start button — prominent but contextual
  const startButton = (
    <button onClick={startWorkout} className="apex-button-primary mt-3 h-14 w-full rounded-2xl text-base">
      <Play size={17} fill="currentColor" /> Start planned session <ArrowRight size={17} />
    </button>
  );

  // Render time panel (expanded mode)
  const timePanel = showTimePanel && (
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
  );

  // Compact time selector when collapsed — only render when panel is not shown
  const compactTimeSelector = (
    <button
      onClick={() => setShowTimePanel(true)}
      className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground border border-border rounded-md bg-background/70 w-full"
    >
      <Clock size={14} className="mr-1" />
      {availableMinutes}m
    </button>
  );

  // Render workout state view
  const renderedView = view === 'active' ? (
    <ActiveWorkoutView />
  ) : view === 'done' ? (
    <DoneWorkoutView />
  ) : view === 'rest' ? (
    <RestView />
  ) : (
    <PlannedWorkoutView />
  );

  return (
    <div className="apex-page px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
      {/* Header - minimal, always visible */}
      <header className="flex items-center justify-between gap-3 pb-2 border-b border-border/70">
        <div className="min-w-0">
          <p className="apex-overline">APEX <span>/</span> TRAINING</p>
          <h1 className="mt-0.5 text-[1.7rem] font-bold leading-none tracking-tight">
            {greeting(now)}{athleteName ? `, ${athleteName}` : ''}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">{formatDate(now)}</p>
        </div>
        <Link to="/profile" aria-label="Open settings" className="apex-icon-button shrink-0"><Settings2 size={19} /></Link>
      </header>

      {/* Main content - spatial composition, not vertical stack */}
      <main className="max-w-[1300px] mx-auto">

        {/* WORKOUT HERO - dominant central area, varies by state */}
        <section className={`apex-workout-hero ${view}-view ${view !== 'active' && 'relative overflow-hidden'}`} style={{ '--session-accent': categoryAccent }}>

          {/* State: Active workout in progress */}
          {view === 'active' && (
            <div className="absolute inset-0 bg-black/30"></div>
          )}

          {/* State: Session done today */}
          {view === 'done' && (
            <div className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/0 to-black/30"></div>
          )}

          {/* State: Rest day */}
          {view === 'rest' && (
            <div className="absolute inset-0 bg-[var(--muted)]/40"></div>
          )}

          {/* WORKOUT CONTENT - the focal point */}
          <div className="relative z-10 flex flex-col min-h-[350px]">

            {/* Workout name and badge */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="flex-1 text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.055em]">
                {workout?.name || 'Today\'s Plan'}
              </h2>
              {workoutOverride || customWorkoutOverride || trainOnRestDay ? (
                <span className="apex-scheduled-badge">
                  {workoutOverride || customWorkoutOverride ? 'OPTIONAL ALTERNATIVE' : trainOnRestDay ? 'OPTIONAL SESSION' : 'On plan'}
                </span>
              ) : (
                <span className="apex-scheduled-badge">On plan</span>
              )}
            </div>

            {/* Category tag + duration + exercises */}
            <div className="flex items-center gap-4 border-t border-border/70 pt-4">

              {/* Category badge */}
              <p className="text-xs font-semibold uppercase tracking-[0.13em]" style={{ color: 'var(--session-accent)' }}>
                {workout?.category} <span className="mx-1 opacity-40">/</span> {recommendation?.scheduledDay || todayLabel}
              </p>

              {/* Duration - prominent */}
              <div className="flex items-center gap-2">
                <Clock size={15} className="text-muted-foreground" />
                <span className="text-sm font-semibold">~{duration} min</span>
              </div>

              {/* Exercise count */}
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {exerciseIds.length} {exerciseIds.length === 1 ? 'exercise' : 'exercises'}
              </div>
            </div>

            {/* Exercise preview - inline, not separate card below */}
            <div className="mt-3">{exerciseNames}</div>

            {/* Training context - integrated, not separate card */}
            <div className="mt-4 flex items-center justify-between">
              {trainingContext}
              {showAll && exerciseIds.length > 3 && (
                <button onClick={() => setShowAll(false)} className="text-[10px] text-muted-foreground">
                  Show less
                </button>
              )}
            </div>
          </div>
        </section>

        {/* CONTEXT + ACTIONS - arranged spatially below workout */}
        {view !== 'active' && (
          <section className="apex-context-actions mt-5 pt-5 border-t border-border/70">
            <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center max-w-[1300px] mx-auto">

              {/* Left: Training cycle + info */}
              <div className="flex-1 lg:pr-6">

                {view === 'rest' && (
                  <>
                    <p className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground mb-2">PLANNED RECOVERY</p>
                    <p className="text-[10px] text-muted-foreground">
                      Rest is part of the plan. Nothing is waiting to be caught up.
                    </p>
                  </>
                )}
                {view === 'planned' && (
                  <>
                    <p className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground mb-2">TRAINING CYCLE</p>
                    {trainingContext}
                  </>
                )}
              </div>

              {/* Right: Action buttons */}
              <div className="flex flex-col lg:flex-row gap-2 pt-2 lg:pt-0">

                {/* Time selector - compact when closed, expandable */}
                {showTimePanel ? null : compactTimeSelector}

                {/* Start workout button - always accessible */}
                {startButton}
              </div>
            </div>
          </section>
        )}

      </main>
    </div>
  );
}

function ActiveWorkoutView() {
  return (
    <div className="relative z-10 flex flex-col min-h-[350px]">
      <h2 className="text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.055em]">
        {workout?.name || 'Today\'s Plan'}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Active session — ready to continue</p>
    </div>
  );
}

function DoneWorkoutView() {
  return (
    <div className="relative z-10 flex flex-col min-h-[350px]">
      <h2 className="text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.055em]">
        {workout?.name || 'Today\'s Plan'}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">That's today's work.</p>
    </div>
  );
}

function RestView() {
  return (
    <div className="relative z-10 flex flex-col min-h-[350px]">
      <p className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground mb-2">PLANNED RECOVERY</p>
      <p className="text-[10px] text-muted-foreground">
        Rest is part of the plan. Nothing is waiting to be caught up.
      </p>
    </div>
  );
}

function PlannedWorkoutView() {
  return (
    <div className="relative z-10 flex flex-col min-h-[350px]">
      <h2 className="flex-1 text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.055em]">
        {workout?.name || 'Today\'s Plan'}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{recommendation?.scheduledDay || todayLabel}</p>
      <div className="flex items-center gap-2 mt-2">
        <Clock size={15} className="text-muted-foreground" />
        <span className="text-sm font-semibold">~{duration} min</span>
      </div>
      <div className="mt-3">{exerciseNames}</div>
    </div>
  );
}

function greeting(date) { const hour = date.getHours(); if (hour < 12) return 'Good morning'; if (hour < 18) return 'Good afternoon'; return 'Good evening'; }
function formatDate(date) { return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); }
function completedCount(session) { return (session.exercises || []).reduce((count, exercise) => count + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length, 0); }