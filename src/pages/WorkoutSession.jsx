import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X, Info, Check, ChevronLeft, ChevronRight, Play, MoreVertical, Flag, Trash2,
  StickyNote, ArrowLeftRight, Plus, ListPlus, ArrowUpDown, Weight, RotateCcw, SkipForward,
  LayoutList, Maximize2,
} from 'lucide-react';
import { categoryColor, getExercise } from '@/lib/programData';
import {
  getLastPerformance, formatLastPerformance, formatClock, applyLoadToExerciseSets,
  getWeightUnit, kgToDisplayWeight, displayWeightToKg, formatLoad, formatTarget,
  getPersonalizedSetTarget,
} from '@/lib/trainingLogic';
import { getAthleteProfile } from '@/lib/localDatabase';
import { getCoachAdvice, buildAthleteProfile, applyCoachAdjustments } from '@/lib/coach';
import {
  loadActiveSession, saveActiveSession, clearActiveSession, loadWorkoutLayout, saveWorkoutLayout,
  loadExerciseIncrement, saveExerciseIncrement, clearWarmupProgress, loadSettings, STALE_MS, AWAY_MS,
  getSessionElapsedMs, pauseSessionTimers, resumeSessionTimers,
} from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import useConsoleChrome from '@/hooks/useConsoleChrome';
import useScrollEdges from '@/hooks/useScrollEdges';
import ExerciseVisual, { getWatermarkLayout } from '@/components/ExerciseVisual';
import SetInputs, { missingFields, EffortRow, SetTagsRow } from '@/components/workout/SetInputs';
import WorkoutListLayout from '@/components/workout/WorkoutListLayout';
import ProgressionSelector from '@/components/workout/ProgressionSelector';
import CoachCueSheet from '@/components/workout/CoachCueSheet';
import RestState from '@/components/workout/RestState';
import WheelSheet from '@/components/workout/WheelSheet';
import ConsoleSheet from '@/components/workout/ConsoleSheet';
import ExercisePickerSheet from '@/components/workout/ExercisePickerSheet';
import ConfirmSheet from '@/components/ConfirmSheet';
import { toast } from '@/components/ui/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { triggerFeedback, playRestCountdownSound, playRestCompleteSound, vibrate } from '@/lib/workoutFeedback';
import { withViewTransition } from '@/lib/viewTransition';

const FIELD_KEY = { reps: 'actualReps', weight: 'weight', hold: 'actualSec' };
const FIELD_TITLE = { reps: 'Reps', weight: 'Added weight', hold: 'Hold' };
const FIELD_UNIT = { reps: '', weight: 'kg', hold: 's' };
const FIELD_MAX = { reps: 100, weight: 200, hold: 600 };
const DEFAULT_STEP = { reps: 1, weight: 2.5, hold: 5 };
const STEP_OPTIONS = { reps: [1, 2, 5], weight: [1, 2.5, 5, 10], hold: [1, 5, 10, 30] };

const first = (value) => (Array.isArray(value) ? value[0] : value ?? undefined);

const stopExerciseClock = (session, exerciseIndex, now = Date.now()) => {
  const exercise = session?.exercises?.[exerciseIndex];
  if (!exercise?.timingStartedAt) return;
  exercise.durationMs = (exercise.durationMs || 0) + Math.max(0, now - exercise.timingStartedAt);
  exercise.timingStartedAt = null;
};

const startExerciseClock = (session, exerciseIndex, now = Date.now()) => {
  const exercise = session?.exercises?.[exerciseIndex];
  const hasPendingSets = exercise?.sets?.some((set) => !set.completed);
  if (exercise && hasPendingSets && !exercise.timingStartedAt) exercise.timingStartedAt = now;
};

const switchExerciseClock = (session, fromIndex, toIndex, now = Date.now()) => {
  if (fromIndex === toIndex) return;
  stopExerciseClock(session, fromIndex, now);
  startExerciseClock(session, toIndex, now);
};

export default function WorkoutSession() {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirmMode, setConfirmMode] = useState(null);
  const [missingAt, setMissingAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [layout, setLayout] = useState(() => loadWorkoutLayout());
  const [sheet, setSheet] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showCue, setShowCue] = useState(false);
  const [cueExerciseIndex, setCueExerciseIndex] = useState(null);
  const [showNote, setShowNote] = useState(false);
  const [noteTarget, setNoteTarget] = useState(null);
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [pickerMode, setPickerMode] = useState('replace');
  const [pickerTarget, setPickerTarget] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);
  const [reorderMode, setReorderMode] = useState(false);
  const [layoutBeforeReorder, setLayoutBeforeReorder] = useState(null);
  const [lastUndo, setLastUndo] = useState(null);
  const lastUndoRef = useRef(null);
  const sessionRef = useRef(null);
  const cancelledRef = useRef(false);
  const advancingRef = useRef(false);
  const overviewRestFiredRef = useRef(false);
  const overviewRestSecondRef = useRef(null);
  const [, setIncrementTick] = useState(0);
  const [stageAnimate, setStageAnimate] = useState(false);
  const [holdTimerActive, setHoldTimerActive] = useState(false);
  const [athleteExperience, setAthleteExperience] = useState('Intermediate');
  const visualMode = loadSettings().workoutVisualMode || 'badge';
  const stageMountedRef = useRef(false);
  const focusScrollRef = useRef(null);
  const focusTopFadeRef = useRef(null);
  const focusBottomFadeRef = useRef(null);
  const isRestPhase = session?.phase === 'rest';
  const { data: sessions = [] } = useSessions();
  // What the coach knows about the athlete overall; recomputed only when history changes.
  const athlete = useMemo(() => buildAthleteProfile(sessions), [sessions]);
  const availableEquipment = loadSettings().equipment || [];
  useConsoleChrome();
  useScrollEdges(
    focusScrollRef,
    focusTopFadeRef,
    focusBottomFadeRef,
    [loaded, layout, isRestPhase, session?.cursor?.exerciseIndex, session?.cursor?.setIndex],
  );

  // Reset Guided scroll position cleanly when switching exercises so the new
  // exercise header is always visible at the top.
  useEffect(() => {
    if (layout === 'focus' && !isRestPhase && focusScrollRef.current) {
      focusScrollRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [layout, isRestPhase, session?.cursor?.exerciseIndex]);

  // Animate the console stage when the workout state or layout changes, but
  // not on the initial mount: the route takeover already handles that.
  useLayoutEffect(() => {
    if (!loaded) return undefined;
    if (!stageMountedRef.current) {
      stageMountedRef.current = true;
      return undefined;
    }
    setStageAnimate(true);
    const timer = setTimeout(() => setStageAnimate(false), 240);
    return () => clearTimeout(timer);
  }, [isRestPhase, layout, loaded]);

  useEffect(() => {
    const stored = loadActiveSession();
    if (!stored) {
      navigate('/', { replace: true });
      return;
    }
    // don't count time the app was closed as active training
    if (stored.resumeAt && !stored.paused) {
      const resumedAt = Date.now();
      // Keep the training time up to the last thing the athlete did; only the
      // gap after that (app closed / reloaded) is dropped.
      const lastActive = Math.min(
        resumedAt,
        Math.max(Number(stored.lastActivityAt) || 0, Number(stored.lastSeenAt) || 0),
      );
      // A short hop to another tab keeps the clock running; a longer absence
      // means the app was closed, and only that gap is dropped.
      if (resumedAt - lastActive > AWAY_MS) {
        if (lastActive > stored.resumeAt) {
          stored.activeMs = (stored.activeMs || 0) + (lastActive - stored.resumeAt);
        }
        stored.resumeAt = resumedAt;
        const activeExercise = stored.exercises?.[stored.cursor?.exerciseIndex ?? 0];
        if (activeExercise?.sets?.some((set) => !set.completed)) {
          activeExercise.timingStartedAt = resumedAt;
        }
      }
    }
    setSession(stored);
    setLoaded(true);
  }, [navigate]);

  sessionRef.current = session;

  useEffect(() => {
    if (session && !cancelledRef.current) saveActiveSession(session);
  }, [session]);

  // Keep the display awake only while this workout screen is mounted.
  // Reacquire after Android Chrome releases the lock when the tab is hidden.
  useEffect(() => {
    if (!loaded || !('wakeLock' in navigator)) return undefined;
    let sentinel = null;
    let cancelled = false;
    const requestLock = async () => {
      if (cancelled || document.visibilityState !== 'visible' || sentinel) return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        sentinel.addEventListener('release', () => { sentinel = null; });
      } catch {
        // Unsupported, denied, or battery-saver restricted: keep normal timeout behavior.
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') requestLock();
    };
    requestLock();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) sentinel.release().catch(() => {});
      sentinel = null;
    };
  }, [loaded]);

  const [athleteProfile, setAthleteProfile] = useState(null);
  useEffect(() => {
    let cancelled = false;
    getAthleteProfile('default')
      .then((prof) => {
        if (!cancelled && prof) {
          setAthleteProfile(prof);
          if (prof.setupContext?.experience) {
            setAthleteExperience(prof.setupContext.experience);
          }
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    saveWorkoutLayout(layout);
  }, [layout]);

  // live workout timer (active time only; frozen while paused).
  const hasSession = Boolean(session);
  const isSessionPaused = Boolean(session?.paused);
  useEffect(() => {
    if (!hasSession || isSessionPaused) return undefined;
    const id = setInterval(() => {
      setNow(Date.now());
      setSession((prev) => {
        if (cancelledRef.current || !prev || prev.paused || !prev.resumeAt || !prev.lastActivityAt) return prev;
        if (Date.now() - prev.lastActivityAt > STALE_MS) {
          const next = structuredClone(prev);
          pauseSessionTimers(next, prev.lastActivityAt);
          return next;
        }
        // Heartbeat: lets a reload keep the time trained before the app closed.
        if (Date.now() - (prev.lastSeenAt || 0) > 15000) return { ...prev, lastSeenAt: Date.now() };
        return prev;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [hasSession, isSessionPaused]);

  useEffect(() => {
    const markSeen = () => {
      if (document.visibilityState !== 'hidden') return;
      setSession((prev) => (cancelledRef.current || !prev || prev.paused ? prev : { ...prev, lastSeenAt: Date.now() }));
    };
    document.addEventListener('visibilitychange', markSeen);
    return () => document.removeEventListener('visibilitychange', markSeen);
  }, []);

  const clearLastUndo = useCallback(() => {
    lastUndoRef.current = null;
    setLastUndo(null);
  }, []);

  const finishRest = useCallback(() => {
    clearLastUndo();
    setSession((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      const nextCursor = next.pendingNext || next.cursor;
      switchExerciseClock(next, next.cursor?.exerciseIndex, nextCursor.exerciseIndex);
      next.phase = 'work';
      next.cursor = nextCursor;
      next.restEndsAt = null;
      next.pausedRestSec = null;
      next.pendingNext = null;
      return next;
    });
  }, [clearLastUndo]);

  const adjustRest = useCallback((delta) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      if (next.paused && next.phase === 'rest') {
        next.pausedRestSec = Math.max(0, (Number(next.pausedRestSec) || 0) + delta);
      } else {
        next.restEndsAt = Math.max(Date.now(), (next.restEndsAt || Date.now()) + delta * 1000);
      }
      return next;
    });
  }, []);

  // Overview keeps the exercise list visible during rest, with the same
  // countdown behavior and completion cues as the focused rest screen.
  useEffect(() => {
    if (layout !== 'list' || !session || session.paused || session.phase !== 'rest' || !session.restEndsAt) {
      overviewRestFiredRef.current = false;
      overviewRestSecondRef.current = null;
      return undefined;
    }
    overviewRestFiredRef.current = false;
    overviewRestSecondRef.current = null;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((session.restEndsAt - Date.now()) / 1000));
      setNow(Date.now());
      if (remaining >= 1 && remaining <= 5 && remaining !== overviewRestSecondRef.current) {
        playRestCountdownSound(remaining);
        vibrate([remaining === 5 ? 18 : remaining === 4 ? 28 : 42]);
      }
      overviewRestSecondRef.current = remaining;
      if (remaining <= 0 && !overviewRestFiredRef.current) {
        overviewRestFiredRef.current = true;
        playRestCompleteSound();
        vibrate([110, 55, 110, 55, 190]);
        finishRest();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [layout, session?.paused, session?.phase, session?.restEndsAt, finishRest]);

  useEffect(() => {
    if (!showMenu) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setShowMenu(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showMenu]);

  if (!loaded) {
    return (
      <div className="console-page flex min-h-dvh items-center justify-center" role="status" aria-label="Loading workout">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--console-line)] border-t-[var(--console-chalk)]" />
      </div>
    );
  }

  if (!session || !session.exercises?.length) {
    return (
      <div className="console-page flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-[15px] font-semibold text-[var(--console-chalk)]">No active workout found</p>
        <p className="max-w-[280px] text-[13px] text-[var(--console-steel)]">
          Start a session from Home or reset a corrupted draft.
        </p>
        <button
          type="button"
          onClick={() => {
            clearActiveSession();
            withViewTransition(() => navigate('/'), 'console-out');
          }}
          className="console-primary max-w-[220px]"
        >
          Return home
        </button>
      </div>
    );
  }

  const isRest = isRestPhase;
  const rawCursor = isRest && session.pendingNext ? session.pendingNext : (session.cursor || { exerciseIndex: 0, setIndex: 0 });
  const safeExerciseIndex = Math.max(0, Math.min(rawCursor.exerciseIndex ?? 0, session.exercises.length - 1));
  const cur = session.exercises[safeExerciseIndex];
  const safeSetIndex = Math.max(0, Math.min(rawCursor.setIndex ?? 0, Math.max(0, (cur.sets?.length || 1) - 1)));
  const targetCursor = { exerciseIndex: safeExerciseIndex, setIndex: safeSetIndex };
  const set = cur.sets[safeSetIndex] || { completed: false, skipped: false };
  const weightUnit = getWeightUnit();
  const accent = categoryColor(cur.category);
  const totalSets = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
  const doneSets = session.exercises.reduce(
    (total, exercise) => total + exercise.sets.filter((s) => s.completed && !s.skipped).length,
    0,
  );
  const progressedSets = session.exercises.reduce(
    (total, exercise) => total + exercise.sets.filter((s) => s.completed).length,
    0,
  );
  const progress = totalSets ? progressedSets / totalSets : 0;
  const elapsed = getSessionElapsedMs(session, now);
  const paused = !!session.paused;
  const focusKey = `${targetCursor.exerciseIndex}:${targetCursor.setIndex}`;
  const showMissing = missingAt === focusKey;
  const missing = showMissing ? missingFields(cur.type, set) : [];
  const isSkill = cur.type === 'skill' || cur.type === 'prehab';

  const exDef = getExercise(cur.exerciseId);
  const activeVisualId = exDef?.visualId || cur.visualId;
  const watermarkLayout = getWatermarkLayout(activeVisualId);
  const lastPerfData = getLastPerformance(cur.exerciseId, sessions);
  const lastPerf = lastPerfData ? formatLastPerformance(lastPerfData.sets, lastPerfData.type) : null;
  const rec = getCoachAdvice({
    entry: cur,
    setIndex: targetCursor.setIndex,
    sessions,
    week: session.week,
    programId: session.programId,
    athlete,
  });
  const applyCoach = (exerciseIndex, advice) => {
    if (paused || !advice?.adjust) return;
    triggerFeedback('confirm');
    setSession((prev) => applyCoachAdjustments(prev, exerciseIndex, advice.adjust));
  };
  const hasLevels = !!exDef?.progressionLevels?.length;
  const nextLoad = rec?.weight != null ? formatLoad(rec.weight, weightUnit) : null;

  const updateAt = (exerciseIndex, setIndex, patch) => {
    if (paused) return;
    setMissingAt(null);
    clearLastUndo();
    setSession((prev) => {
      const next = structuredClone(prev);
      Object.assign(next.exercises[exerciseIndex].sets[setIndex], patch);
      next.lastActivityAt = Date.now();
      return next;
    });
  };

  const update = (patch) => updateAt(targetCursor.exerciseIndex, targetCursor.setIndex, patch);

  const openNoteFor = (exerciseIndex, setIndex = null) => {
    setNoteTarget({ exerciseIndex, setIndex });
    setShowNote(true);
  };

  const noteExerciseIndex = noteTarget?.exerciseIndex ?? targetCursor.exerciseIndex;
  const noteExercise = session.exercises[noteExerciseIndex] || cur;
  const resolveNoteSetIndex = () => {
    if (!noteExercise?.sets?.length) return 0;
    if (noteTarget?.setIndex != null && noteExercise.sets[noteTarget.setIndex]) return noteTarget.setIndex;
    if (noteExerciseIndex === targetCursor.exerciseIndex && noteExercise.sets[targetCursor.setIndex]) {
      return targetCursor.setIndex;
    }
    const lastCompleted = [...noteExercise.sets].map((s, i) => (s.completed && !s.skipped ? i : -1)).filter((i) => i >= 0).pop();
    return lastCompleted != null ? lastCompleted : 0;
  };
  const noteSetIndex = resolveNoteSetIndex();
  const noteSet = noteExercise?.sets?.[noteSetIndex] || set;

  const updateExerciseNote = (text) => {
    setSession((prev) => {
      const next = structuredClone(prev);
      if (next.exercises[noteExerciseIndex]) {
        next.exercises[noteExerciseIndex].note = text;
      }
      return next;
    });
  };

  const updateProgression = (level) => {
    if (paused) return;
    clearLastUndo();
    setSession((prev) => {
      const next = structuredClone(prev);
      const exercise = next.exercises[targetCursor.exerciseIndex];
      exercise.sets[targetCursor.setIndex].progression = level;
      exercise.progression = level;
      return next;
    });
  };

  const switchExercise = (targetId, exerciseIndex = targetCursor.exerciseIndex) => {
    if (paused) return;
    const definition = getExercise(targetId);
    if (!definition) return;
    clearLastUndo();
    triggerFeedback('selection');
    setMissingAt(null);
    setShowExercisePicker(false);
    setShowCue(false);
    const isActive = exerciseIndex === targetCursor.exerciseIndex;
    setSession((prev) => {
      const next = structuredClone(prev);
      const exercise = next.exercises[exerciseIndex];
      if (!exercise || exercise.exerciseId === targetId) return prev;

      if (isActive) stopExerciseClock(next, exerciseIndex);
      const completedSets = exercise.sets.filter((s) => s.completed);
      const pendingSets = exercise.sets.filter((s) => !s.completed);
      if (!pendingSets.length) return prev;

      const makeReplacement = (source, sets) => ({
        ...source,
        plannedExerciseId: source.plannedExerciseId || source.originalId || source.exerciseId,
        originalId: source.originalId || source.exerciseId,
        exerciseId: definition.id,
        name: definition.name,
        variation: definition.variation,
        visualId: definition.visualId,
        category: definition.category,
        type: definition.type,
        perSide: !!definition.perSide,
        durationMin: definition.durationMin || null,
        restSec: definition.restSec || null,
        rpe: definition.rpe || null,
        rir: definition.rir || null,
        progression: null,
        substitutedFrom: source.name,
        substitutedBy: undefined,
        durationMs: 0,
        timingStartedAt: isActive ? Date.now() : null,
        sets: sets.map((s) => ({
          ...s,
          targetReps: definition.targetReps ? [...definition.targetReps] : null,
          targetSec: definition.targetSec ? [...definition.targetSec] : null,
          holdSec: definition.holdSec ?? null,
          actualReps: null,
          actualSec: null,
          weight: null,
          rpe: null,
          rir: null,
          progression: null,
          completed: false,
          skipped: false,
          completedAt: null,
        })),
      });

      if (!isActive) {
        // Swapping an exercise from the Overview editor leaves the one in
        // progress (and a running rest) untouched.
        if (completedSets.length) {
          const completedEntry = { ...exercise, sets: completedSets, substitutedBy: definition.name };
          next.exercises.splice(exerciseIndex, 1, completedEntry, makeReplacement(exercise, pendingSets));
          const shift = (cursor) => (cursor && cursor.exerciseIndex > exerciseIndex
            ? { ...cursor, exerciseIndex: cursor.exerciseIndex + 1 }
            : cursor);
          next.cursor = shift(next.cursor);
          next.pendingNext = shift(next.pendingNext);
        } else {
          next.exercises[exerciseIndex] = makeReplacement(exercise, exercise.sets);
        }
        next.lastActivityAt = Date.now();
        return next;
      }

      if (completedSets.length) {
        const completedEntry = {
          ...exercise,
          sets: completedSets,
          substitutedBy: definition.name,
        };
        const replacementEntry = makeReplacement(exercise, pendingSets);
        next.exercises.splice(exerciseIndex, 1, completedEntry, replacementEntry);
        next.cursor = { exerciseIndex: exerciseIndex + 1, setIndex: 0 };
      } else {
        next.exercises[exerciseIndex] = makeReplacement(exercise, exercise.sets);
        next.cursor = {
          exerciseIndex,
          setIndex: Math.min(targetCursor.setIndex, next.exercises[exerciseIndex].sets.length - 1),
        };
      }

      next.phase = 'work';
      next.restEndsAt = null;
      next.pendingNext = null;
      return next;
    });
  };

  const openExercisePicker = (exerciseIndex = targetCursor.exerciseIndex) => {
    if (paused) return;
    setPickerMode('replace');
    setPickerTarget(Number.isInteger(exerciseIndex) ? exerciseIndex : targetCursor.exerciseIndex);
    setShowMenu(false);
    setShowCue(false);
    setShowExercisePicker(true);
  };

  const openAddExercisePicker = () => {
    if (paused) return;
    setPickerMode('add');
    setPickerTarget(null);
    setShowMenu(false);
    setShowCue(false);
    setShowExercisePicker(true);
  };

  const addSetToCurrentExercise = () => {
    if (paused) return;
    setShowMenu(false);
    clearLastUndo();
    triggerFeedback('selection');
    setSession((prev) => {
      const next = structuredClone(prev);
      const exerciseIndex = targetCursor.exerciseIndex;
      const exercise = next.exercises[exerciseIndex];
      if (!exercise) return prev;
      const template = exercise.sets[exercise.sets.length - 1] || {};
      exercise.sets.push({
        ...template,
        id: `added_${Date.now()}_${exercise.sets.length}`,
        index: exercise.sets.length,
        actualReps: null,
        actualSec: null,
        rpe: null,
        rir: null,
        tags: [],
        completed: false,
        skipped: false,
        completedAt: null,
        suggestedReps: null,
      });
      next.cursor = { exerciseIndex, setIndex: exercise.sets.length - 1 };
      next.phase = 'work';
      next.restEndsAt = null;
      next.pendingNext = null;
      startExerciseClock(next, exerciseIndex);
      return next;
    });
  };

  const addExerciseToSession = (definition, { placement = 'end', sets: requestedSets } = {}) => {
    if (!definition) return;
    triggerFeedback('selection');
    setShowExercisePicker(false);
    toast({
      title: `${definition.name} added`,
      description: placement === 'next' ? 'Comes right after the current exercise.' : 'Added to the end of this workout.',
    });
    setSession((prev) => {
      const next = structuredClone(prev);
      const now = Date.now();
      const setCount = Math.max(1, Number(requestedSets) || Number(definition.sets) || 3);
      const sets = Array.from({ length: setCount }, (_, index) => ({
        id: `added_${now}_${index}`,
        index,
        targetReps: definition.targetReps ? [...definition.targetReps] : null,
        targetSec: definition.targetSec ? [...definition.targetSec] : null,
        holdSec: definition.holdSec ?? null,
        actualReps: null,
        actualSec: null,
        weight: null,
        rpe: null,
        rir: null,
        progression: null,
        completed: false,
        skipped: false,
        completedAt: null,
      }));
      const anchor = prev.phase === 'rest' && prev.pendingNext ? prev.pendingNext : prev.cursor;
      const insertAt = placement === 'next'
        ? Math.min(next.exercises.length, (anchor?.exerciseIndex ?? -1) + 1)
        : next.exercises.length;
      next.exercises.splice(insertAt, 0, {
        exerciseId: definition.id,
        originalId: definition.id,
        plannedExerciseId: null,
        name: definition.name,
        variation: definition.variation,
        visualId: definition.visualId,
        category: definition.category,
        type: definition.type,
        perSide: !!definition.perSide,
        durationMin: definition.durationMin || null,
        restSec: definition.restSec || null,
        rpe: definition.rpe || null,
        rir: definition.rir || null,
        progression: null,
        note: '',
        durationMs: 0,
        timingStartedAt: null,
        sets,
      });
      // Insert without interrupting the exercise currently in progress.
      const shift = (cursor) => (cursor && cursor.exerciseIndex >= insertAt
        ? { ...cursor, exerciseIndex: cursor.exerciseIndex + 1 }
        : cursor);
      next.cursor = shift(next.cursor);
      next.pendingNext = shift(next.pendingNext);
      next.lastActivityAt = now;
      return next;
    });
  };

  // Drop a whole exercise from the running workout (Overview editor).
  const removeExerciseAt = (exerciseIndex) => {
    setPendingRemove(null);
    clearLastUndo();
    triggerFeedback('selection');
    setMissingAt(null);
    setSession((prev) => {
      if (!prev.exercises[exerciseIndex] || prev.exercises.length <= 1) return prev;
      const next = structuredClone(prev);
      const activeIndex = next.cursor?.exerciseIndex ?? 0;
      const wasActive = activeIndex === exerciseIndex;
      if (wasActive && !next.paused) stopExerciseClock(next, exerciseIndex);
      next.exercises.splice(exerciseIndex, 1);

      const firstOpenFrom = (start) => {
        for (let offset = 0; offset < next.exercises.length; offset += 1) {
          const e = (start + offset) % next.exercises.length;
          const s = next.exercises[e].sets.findIndex((item) => !item.completed);
          if (s >= 0) return { exerciseIndex: e, setIndex: s };
        }
        const last = next.exercises.length - 1;
        return { exerciseIndex: last, setIndex: Math.max(0, next.exercises[last].sets.length - 1) };
      };
      const remap = (cursor) => {
        if (!cursor) return cursor;
        if (cursor.exerciseIndex > exerciseIndex) return { ...cursor, exerciseIndex: cursor.exerciseIndex - 1 };
        if (cursor.exerciseIndex === exerciseIndex) return firstOpenFrom(Math.min(exerciseIndex, next.exercises.length - 1));
        return cursor;
      };
      next.cursor = remap(next.cursor);
      next.pendingNext = remap(next.pendingNext);
      if (wasActive) {
        next.phase = 'work';
        next.restEndsAt = null;
        next.pendingNext = null;
        if (!next.paused) startExerciseClock(next, next.cursor.exerciseIndex);
      }
      next.lastActivityAt = Date.now();
      return next;
    });
  };

  const requestRemoveExercise = (exerciseIndex) => {
    const exercise = session.exercises[exerciseIndex];
    if (!exercise || session.exercises.length <= 1) return;
    const logged = exercise.sets.filter((item) => item.completed && !item.skipped).length;
    if (logged > 0) {
      setPendingRemove({ exerciseIndex, name: exercise.name, logged });
      return;
    }
    removeExerciseAt(exerciseIndex);
  };

  const toggleEditMode = () => {
    triggerFeedback('selection');
    if (reorderMode) {
      setReorderMode(false);
      if (layoutBeforeReorder) setLayout(layoutBeforeReorder);
      setLayoutBeforeReorder(null);
    } else {
      setLayoutBeforeReorder(layout);
      setLayout('list');
      setReorderMode(true);
    }
    setShowMenu(false);
  };

  const addSetAt = (exerciseIndex) => {
    triggerFeedback('selection');
    setSession((prev) => {
      const next = structuredClone(prev);
      const exercise = next.exercises[exerciseIndex];
      if (!exercise) return prev;
      const template = exercise.sets[exercise.sets.length - 1] || {};
      const nextIndex = exercise.sets.length;
      exercise.sets.push({
        ...template,
        id: `added_${Date.now()}_${exerciseIndex}_${nextIndex}`,
        index: nextIndex,
        actualReps: null,
        actualSec: null,
        weight: template.weight ?? null,
        rpe: null,
        rir: null,
        tags: [],
        completed: false,
        skipped: false,
        completedAt: null,
        suggestedReps: null,
      });
      return next;
    });
  };

  const removeSetAt = (exerciseIndex, setIndex) => {
    clearLastUndo();
    triggerFeedback('selection');
    setSession((prev) => {
      const next = structuredClone(prev);
      const exercise = next.exercises[exerciseIndex];
      if (!exercise || exercise.sets.length <= 1 || !exercise.sets[setIndex]) return prev;
      exercise.sets.splice(setIndex, 1);
      exercise.sets.forEach((item, index) => { item.index = index; });
      const remap = (cursor) => {
        if (!cursor || cursor.exerciseIndex !== exerciseIndex) return cursor;
        if (cursor.setIndex > setIndex) return { ...cursor, setIndex: cursor.setIndex - 1 };
        if (cursor.setIndex === setIndex) return {
          ...cursor,
          setIndex: Math.min(setIndex, exercise.sets.length - 1),
        };
        return cursor;
      };
      next.cursor = remap(next.cursor);
      next.pendingNext = remap(next.pendingNext);
      return next;
    });
  };

  const moveExerciseInSession = (exerciseIndex, delta) => {
    const targetIndex = exerciseIndex + delta;
    if (targetIndex < 0 || targetIndex >= session.exercises.length) return;
    clearLastUndo();
    triggerFeedback('selection');
    setSession((prev) => {
      const next = structuredClone(prev);
      const [moved] = next.exercises.splice(exerciseIndex, 1);
      next.exercises.splice(targetIndex, 0, moved);
      const remap = (cursor) => {
        if (!cursor) return cursor;
        if (cursor.exerciseIndex === exerciseIndex) return { ...cursor, exerciseIndex: targetIndex };
        if (exerciseIndex < targetIndex && cursor.exerciseIndex > exerciseIndex && cursor.exerciseIndex <= targetIndex) {
          return { ...cursor, exerciseIndex: cursor.exerciseIndex - 1 };
        }
        if (targetIndex < exerciseIndex && cursor.exerciseIndex >= targetIndex && cursor.exerciseIndex < exerciseIndex) {
          return { ...cursor, exerciseIndex: cursor.exerciseIndex + 1 };
        }
        return cursor;
      };
      next.cursor = remap(next.cursor);
      next.pendingNext = remap(next.pendingNext);
      return next;
    });
  };

  const togglePause = () => {
    triggerFeedback('confirm');
    setSession((prev) => {
      const next = structuredClone(prev);
      const nowMs = Date.now();
      if (next.paused) {
        resumeSessionTimers(next, nowMs);
        startExerciseClock(next, next.cursor?.exerciseIndex ?? 0, nowMs);
      } else {
        pauseSessionTimers(next, nowMs);
      }
      return next;
    });
  };

  const findNextOpenCursor = (exercises, fromCursor) => {
    if (!exercises?.length) return null;
    const startE = Math.max(0, Math.min(fromCursor?.exerciseIndex ?? 0, exercises.length - 1));
    const startS = Math.max(0, fromCursor?.setIndex ?? 0);
    // 1. Remaining sets in the current exercise after startS
    for (let s = startS + 1; s < exercises[startE].sets.length; s += 1) {
      if (!exercises[startE].sets[s].completed) return { exerciseIndex: startE, setIndex: s };
    }
    // 2. Subsequent exercises in order
    for (let e = startE + 1; e < exercises.length; e += 1) {
      const s = exercises[e].sets.findIndex((item) => !item.completed);
      if (s >= 0) return { exerciseIndex: e, setIndex: s };
    }
    // 3. Wrap from the start to catch any earlier sets skipped over
    for (let e = 0; e <= startE; e += 1) {
      const limit = e === startE ? startS : exercises[e].sets.length;
      for (let s = 0; s < limit; s += 1) {
        if (!exercises[e].sets[s].completed) return { exerciseIndex: e, setIndex: s };
      }
    }
    return null;
  };

  const undoSetAction = (snapshot) => {
    const activeSnapshot = snapshot || lastUndoRef.current;
    if (!activeSnapshot || lastUndoRef.current?.id !== activeSnapshot.id) return;
    triggerFeedback('selection');
    setMissingAt(null);
    clearLastUndo();
    setSession((prev) => {
      if (!prev || prev.paused) return prev;
      const next = structuredClone(prev);
      const exercise = next.exercises?.[activeSnapshot.exerciseIndex];
      if (!exercise?.sets?.[activeSnapshot.setIndex]) return prev;
      exercise.sets[activeSnapshot.setIndex] = structuredClone(activeSnapshot.previousSet);
      switchExerciseClock(next, next.cursor?.exerciseIndex, activeSnapshot.exerciseIndex);
      next.cursor = { ...activeSnapshot.previousCursor };
      next.phase = 'work';
      next.restEndsAt = null;
      next.pausedRestSec = null;
      next.pendingNext = null;
      next.lastActivityAt = Date.now();
      return next;
    });
  };

  const advance = (markPatch, cursor = sessionRef.current?.cursor) => {
    if (advancingRef.current || cancelledRef.current) return;
    const current = sessionRef.current;
    if (!current || !cursor) return;
    const activeExercise = current.exercises?.[cursor.exerciseIndex];
    const activeTargetSet = activeExercise?.sets?.[cursor.setIndex];
    if (!activeExercise || !activeTargetSet) return;

    advancingRef.current = true;
    // Release the double-tap guard on the next tick so normal logging stays responsive.
    window.setTimeout(() => { advancingRef.current = false; }, 120);

    const next = structuredClone(current);
    const exercise = next.exercises[cursor.exerciseIndex];
    const targetSet = exercise.sets[cursor.setIndex];

    next.lastActivityAt = Date.now();
    next.cursor = { exerciseIndex: cursor.exerciseIndex, setIndex: cursor.setIndex };
    const previousSet = structuredClone(targetSet);
    Object.assign(targetSet, markPatch);
    const carriedProgression = targetSet.progression || null;

    const upcoming = findNextOpenCursor(next.exercises, cursor);

    if (!upcoming) {
      next.finishedAt = Date.now();
      stopExerciseClock(next, cursor.exerciseIndex);
      if (next.resumeAt && !next.paused) {
        next.activeMs = getSessionElapsedMs(next);
        next.resumeAt = null;
      }
      sessionRef.current = next;
      clearLastUndo();
      clearWarmupProgress();
      saveActiveSession(next);
      setSession(next);
      withViewTransition(() => navigate('/summary'), 'console-in');
      return;
    }

    // Carry the chosen progression and offer the previous rep result as a
    // one-tap suggestion for the next set. The athlete still confirms it.
    if (upcoming.exerciseIndex === cursor.exerciseIndex) {
      const nextSet = next.exercises[upcoming.exerciseIndex].sets[upcoming.setIndex];
      if (carriedProgression && !nextSet.progression) nextSet.progression = carriedProgression;
      if (targetSet.actualReps != null && nextSet.actualReps == null) {
        nextSet.suggestedReps = targetSet.actualReps;
      }
    }

    const useRest = !markPatch.skipped
      && Boolean(exercise.restSec)
      && exercise.type !== 'skill'
      && exercise.type !== 'prehab';

    const undoSnapshot = {
      id: Date.now(),
      exerciseIndex: cursor.exerciseIndex,
      setIndex: cursor.setIndex,
      exerciseName: exercise.name,
      previousSet,
      previousCursor: { exerciseIndex: cursor.exerciseIndex, setIndex: cursor.setIndex },
      wasSkipped: Boolean(markPatch.skipped),
    };

    if (useRest) {
      next.phase = 'rest';
      next.restEndsAt = Date.now() + exercise.restSec * 1000;
      next.pausedRestSec = null;
      next.pendingNext = upcoming;
    } else {
      if (upcoming.exerciseIndex !== cursor.exerciseIndex) {
        switchExerciseClock(next, cursor.exerciseIndex, upcoming.exerciseIndex);
      }
      next.phase = 'work';
      next.cursor = upcoming;
      next.restEndsAt = null;
      next.pausedRestSec = null;
      next.pendingNext = null;
    }

    sessionRef.current = next;
    setSession(next);
    lastUndoRef.current = undoSnapshot;
    setLastUndo(undoSnapshot);

    // When Rest screen does not open (no rest timer, skipped set, or Overview mode),
    // surface a brief non-blocking Undo toast for instant mistake recovery.
    if (!useRest || layout === 'list') {
      toast({
        title: markPatch.skipped ? `Set ${cursor.setIndex + 1} skipped` : `Set ${cursor.setIndex + 1} logged`,
        description: exercise.name,
        action: (
          <ToastAction altText="Undo set" onClick={() => undoSetAction(undoSnapshot)}>
            Undo
          </ToastAction>
        ),
      });
    }
  };

  const completeSetAt = (exerciseIndex, setIndex, force = false, prefillPatch = null) => {
    if (paused) return;
    const exercise = session.exercises[exerciseIndex];
    const targetSet = exercise.sets[setIndex];
    const key = `${exerciseIndex}:${setIndex}`;
    const candidateSet = prefillPatch ? { ...targetSet, ...prefillPatch } : targetSet;
    const missingFieldsForSet = missingFields(exercise.type, candidateSet);
    if (missingFieldsForSet.length && !force) {
      setMissingAt(key);
      return;
    }
    setMissingAt(null);
    const isFinalSet = session.exercises.every((item, e) =>
      item.sets.every((entry, s) => entry.completed || (e === exerciseIndex && s === setIndex)));
    triggerFeedback(isFinalSet ? 'workoutFinish' : 'setComplete');
    advance({ ...(prefillPatch || {}), completed: true, skipped: false, completedAt: Date.now() }, { exerciseIndex, setIndex });
  };

  const skipSetAt = (exerciseIndex, setIndex) => {
    if (paused) return;
    triggerFeedback('selection');
    setMissingAt(null);
    advance({ completed: true, skipped: true, completedAt: Date.now() }, { exerciseIndex, setIndex });
  };

  const uncompleteSetAt = (exerciseIndex, setIndex) => {
    if (paused) return;
    triggerFeedback('selection');
    setMissingAt(null);
    clearLastUndo();
    setSession((prev) => {
      const next = structuredClone(prev);
      const target = next.exercises?.[exerciseIndex]?.sets?.[setIndex];
      if (!target) return prev;
      target.completed = false;
      target.skipped = false;
      target.completedAt = null;
      next.cursor = { exerciseIndex, setIndex };
      next.lastActivityAt = Date.now();
      return next;
    });
  };

  const openCueFor = (exerciseIndex = targetCursor.exerciseIndex) => {
    setCueExerciseIndex(exerciseIndex);
    setShowCue(true);
  };

  const finishWorkout = () => {
    triggerFeedback('workoutFinish');
    const finished = structuredClone(session);
    stopExerciseClock(finished, finished.cursor?.exerciseIndex ?? 0);
    finished.finishedAt = Date.now();
    finished.restEndsAt = null;
    finished.pausedRestSec = null;
    if (finished.resumeAt && !finished.paused) {
      finished.activeMs = getSessionElapsedMs(finished);
      finished.resumeAt = null;
    }
    clearWarmupProgress();
    saveActiveSession(finished);
    setSession(finished);
    withViewTransition(() => navigate('/summary'), 'console-in');
  };

  const openSetsCount = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((entry) => !entry.completed).length,
    0,
  );
  const unloggedDraftSetsCount = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((entry) => !entry.completed && (entry.actualReps != null || entry.actualSec != null)).length,
    0,
  );

  const requestFinishWorkout = () => {
    if (openSetsCount > 0) {
      setConfirmMode('finish');
      return;
    }
    finishWorkout();
  };

  const exit = () => {
    if (doneSets > 0) {
      setConfirmMode('leave');
      return;
    }
    withViewTransition(() => navigate('/'), 'console-out');
  };

  const cancelWorkout = () => {
    cancelledRef.current = true;
    clearActiveSession();
    setConfirmMode(null);
    withViewTransition(() => navigate('/', { replace: true }), 'console-out');
  };

  const selectSetInList = (exerciseIndex, setIndex) => {
    triggerFeedback('selection');
    setMissingAt(null);
    setSession((prev) => {
      const next = structuredClone(prev);
      switchExerciseClock(next, next.cursor?.exerciseIndex, exerciseIndex);
      next.cursor = { exerciseIndex, setIndex };
      next.phase = 'work';
      next.restEndsAt = null;
      next.pausedRestSec = null;
      next.pendingNext = null;
      return next;
    });
  };

  const moveToExercise = (delta) => {
    const currentIndex = targetCursor.exerciseIndex;
    const nextIndex = currentIndex + delta;
    if (nextIndex < 0 || nextIndex >= session.exercises.length) return;
    triggerFeedback('selection');
    const nextExercise = session.exercises[nextIndex];
    setMissingAt(null);
    setSession((prev) => {
      const next = structuredClone(prev);
      switchExerciseClock(next, next.cursor?.exerciseIndex, nextIndex);
      next.cursor = {
        exerciseIndex: nextIndex,
        setIndex: delta > 0 ? 0 : Math.max(0, nextExercise.sets.length - 1),
      };
      next.phase = 'work';
      next.restEndsAt = null;
      next.pausedRestSec = null;
      next.pendingNext = null;
      return next;
    });
  };

  const openSheet = (field, exerciseIndex = targetCursor.exerciseIndex, setIndex = targetCursor.setIndex) => {
    if (paused) return;
    setSheet({ field, exerciseIndex, setIndex });
    setSheetOpen(true);
  };

  const sheetExercise = sheet ? session.exercises[sheet.exerciseIndex] : null;
  const sheetSet = sheetExercise ? sheetExercise.sets[sheet.setIndex] : null;
  const sheetField = sheet?.field;
  const sheetLast = sheetExercise ? getLastPerformance(sheetExercise.exerciseId, sessions) : null;
  const sheetRecommendation = sheetExercise
    ? getCoachAdvice({
        entry: sheetExercise,
        setIndex: sheet?.setIndex ?? 0,
        sessions,
        week: session.week,
        programId: session.programId,
        athlete,
      })
    : null;
  // The wheel opens on this set's recommended target when there is one.
  const recommendedTarget = sheetRecommendation?.field === sheetField && sheetRecommendation?.targets?.length
    ? sheetRecommendation.targets[Math.min(sheet?.setIndex ?? 0, sheetRecommendation.targets.length - 1)]
    : null;
  const currentExerciseWeight = sheetExercise?.sets.find((entry) => Number.isFinite(entry.weight))?.weight;
  const previousSessionWeight = sheetLast?.sets?.find((entry) => Number.isFinite(entry.weight))?.weight;
  const suggestedWeight = sheetRecommendation?.weight;
  const sheetWeightSeed = currentExerciseWeight ?? suggestedWeight ?? previousSessionWeight ?? 0;
  const sheetWeightSeedDisplay = kgToDisplayWeight(sheetWeightSeed, weightUnit) ?? 0;
  const sheetSeed = sheetField === 'weight'
    ? sheetWeightSeedDisplay
    : (sheetField === 'reps' ? sheetSet?.suggestedReps : sheetSet?.suggestedSec)
      ?? recommendedTarget
      ?? (sheetField === 'reps' ? first(sheetSet?.targetReps) : first(sheetSet?.targetSec) ?? first(sheetSet?.holdSec))
      ?? 0;
  const previousSetReps = sheetExercise?.sets
    .slice(0, sheet?.setIndex ?? 0)
    .reverse()
    .find((entry) => entry.completed && !entry.skipped && Number.isFinite(entry.actualReps))
    ?.actualReps;
  const sheetStepOptions = sheetField === 'weight'
    ? (weightUnit === 'lb' ? [2.5, 5, 10, 25] : STEP_OPTIONS.weight)
    : STEP_OPTIONS[sheetField];
  const sheetDefaultStep = sheetField === 'weight'
    ? (weightUnit === 'lb' ? 5 : DEFAULT_STEP.weight)
    : DEFAULT_STEP[sheetField];
  const sheetStepKey = sheetField === 'weight' && weightUnit === 'lb' ? 'weight_lb' : sheetField;
  const sheetStep = sheetExercise && sheetField
    ? loadExerciseIncrement(sheetExercise.exerciseId, sheetStepKey, sheetDefaultStep)
    : 1;
  const sheetUnit = sheetField === 'weight' ? weightUnit : (sheetField ? FIELD_UNIT[sheetField] : '');
  const sheetMax = sheetField === 'weight' ? (weightUnit === 'lb' ? 450 : FIELD_MAX.weight) : FIELD_MAX[sheetField];
  const sheetDisplayValue = sheetField === 'weight'
    ? kgToDisplayWeight(sheetSet?.weight, weightUnit)
    : sheetSet?.[FIELD_KEY[sheetField]];
  const sheetPresets = (() => {
    if (!sheetField || !sheetSet) return [];
    if (sheetField === 'weight') {
      const lastWeightDisplay = Number.isFinite(previousSessionWeight)
        ? kgToDisplayWeight(previousSessionWeight, weightUnit)
        : null;
      const suggestedWeightDisplay = Number.isFinite(suggestedWeight)
        ? kgToDisplayWeight(suggestedWeight, weightUnit)
        : null;
      return [
        { label: 'Bodyweight', value: 0 },
        ...(Number.isFinite(lastWeightDisplay) ? [{ label: `Last ${lastWeightDisplay} ${weightUnit}`, value: lastWeightDisplay }] : []),
        ...(Number.isFinite(suggestedWeightDisplay) && suggestedWeightDisplay !== sheetSeed
          ? [{ label: `Suggested +${suggestedWeightDisplay} ${weightUnit}`, value: suggestedWeightDisplay }]
          : []),
      ];
    }
    const lastValue = sheetLast?.sets?.find((entry) => Number.isFinite(entry[FIELD_KEY[sheetField]]))?.[FIELD_KEY[sheetField]];
    return [
      ...(sheetSeed > 0 ? [{ label: `Target ${sheetSeed}${sheetUnit}`, value: sheetSeed }] : []),
      ...(Number.isFinite(previousSetReps) && sheetField === 'reps' && previousSetReps !== sheetSeed
        ? [{ label: `Previous set ${previousSetReps}`, value: previousSetReps }]
        : []),
      ...(Number.isFinite(lastValue) && lastValue !== sheetSeed
        ? [{ label: `Last ${lastValue}${sheetUnit}`, value: lastValue }]
        : []),
    ];
  })();

  const commitSheet = (value) => {
    if (!sheet) return;
    if (sheet.field !== 'weight') {
      updateAt(sheet.exerciseIndex, sheet.setIndex, {
        [FIELD_KEY[sheet.field]]: value,
        ...(sheet.field === 'reps' ? { suggestedReps: null } : { suggestedSec: null }),
      });
      return;
    }

    const kgValue = displayWeightToKg(value, weightUnit);
    setMissingAt(null);
    setSession((prev) => {
      const next = structuredClone(prev);
      const exercise = next.exercises[sheet.exerciseIndex];
      if (!exercise?.sets?.[sheet.setIndex]) return prev;
      // One load selection configures every remaining set, while already
      // completed sets retain the load that was actually performed.
      next.exercises[sheet.exerciseIndex] = applyLoadToExerciseSets(exercise, sheet.setIndex, kgValue);
      next.lastActivityAt = Date.now();
      return next;
    });
  };

  const changeSheetStep = (step) => {
    if (!sheetExercise || !sheetField) return;
    saveExerciseIncrement(sheetExercise.exerciseId, sheetStepKey, step);
    setIncrementTick((tick) => tick + 1);
  };

  const renderTopBar = () => (
    <header className="console-rail">
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={exit}
          aria-label="Save and exit workout"
          title="Save & exit"
          className="console-icon-button"
        >
          <X size={19} strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={() => {
            triggerFeedback('selection');
            setLayout(layout === 'list' ? 'focus' : 'list');
          }}
          aria-label={layout === 'list' ? 'Switch to Guided view' : 'Switch to Overview'}
          aria-pressed={layout === 'list'}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-transparent px-3 text-[12.5px] font-semibold text-[var(--console-steel)] transition-colors hover:bg-[var(--console-press-fill)] hover:text-[var(--console-chalk)]"
        >
          {layout === 'list' ? <Maximize2 size={14} strokeWidth={2} aria-hidden="true" /> : <LayoutList size={14} strokeWidth={2} aria-hidden="true" />}
          <span>{layout === 'list' ? 'Guided' : 'List'}</span>
        </button>
      </div>

      <div className="min-w-0 px-1 text-center">
        <p className="truncate text-[13.5px] font-semibold text-[var(--console-chalk)]">
          {session.workoutName}
        </p>
        <p className="mt-0.5 truncate text-[11.5px] font-medium tabular-nums text-[var(--console-steel)]">
          {doneSets}/{totalSets} sets
        </p>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1">
        <button
          type="button"
          onClick={togglePause}
          aria-pressed={paused}
          aria-label={paused ? 'Resume workout timer' : 'Pause workout timer'}
          className={`console-timer-btn ${paused ? 'is-paused' : ''}`}
        >
          {paused ? (
            <Play size={11} fill="currentColor" aria-hidden="true" />
          ) : (
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" aria-hidden="true" />
          )}
          <span>{formatClock(elapsed)}</span>
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMenu((open) => !open)}
            aria-label="Workout options"
            aria-expanded={showMenu}
            className="console-icon-button"
          >
            <MoreVertical size={19} strokeWidth={2} />
          </button>
          {showMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
              <div
                role="menu"
                aria-label="Workout options"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setShowMenu(false);
                }}
                className="console-menu-enter absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-2xl border border-[var(--console-line)] bg-[var(--console-surface)] p-1.5 shadow-2xl shadow-black/55"
              >
                {/* Quick access: frequent in-workout actions live outside the
                    Manage group so they are always one tap away. */}
                <button
                  type="button"
                  role="menuitem"
                  disabled={paused}
                  onClick={addSetToCurrentExercise}
                  className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-chalk)] hover:bg-[var(--console-surface-2)] disabled:opacity-40"
                >
                  <Plus size={16} strokeWidth={2} /> Add set
                </button>
                {!isSkill && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={paused}
                    onClick={() => {
                      // Opens the weight wheel for the current set; picking a
                      // load applies it to every remaining set of this exercise
                      // (applyLoadToExerciseSets), so the added weight is tracked.
                      setShowMenu(false);
                      openSheet('weight');
                    }}
                    className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-chalk)] hover:bg-[var(--console-surface-2)] disabled:opacity-40"
                  >
                    <Weight size={16} strokeWidth={2} /> Set added weight
                  </button>
                )}
                <p className="mt-1 border-t border-[var(--console-line)] px-3.5 pb-1 pt-2.5 text-[11.5px] font-semibold text-[var(--console-steel)]">
                  Manage
                </p>
                <button
                  type="button"
                  role="menuitem"
                  disabled={paused}
                  onClick={() => openExercisePicker()}
                  className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-steel)] hover:bg-[var(--console-surface-2)] hover:text-[var(--console-chalk)] disabled:opacity-40"
                >
                  <ArrowLeftRight size={16} strokeWidth={1.9} /> Change exercise
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={paused}
                  onClick={openAddExercisePicker}
                  className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-steel)] hover:bg-[var(--console-surface-2)] hover:text-[var(--console-chalk)] disabled:opacity-40"
                >
                  <ListPlus size={16} strokeWidth={1.9} /> Add exercise
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={paused}
                  onClick={toggleEditMode}
                  className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-steel)] hover:bg-[var(--console-surface-2)] hover:text-[var(--console-chalk)] disabled:opacity-40"
                >
                  <ArrowUpDown size={16} strokeWidth={1.9} /> {reorderMode ? 'Done editing' : 'Edit workout'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMenu(false);
                    requestFinishWorkout();
                  }}
                  className="mt-1 flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border-t border-[var(--console-line)] px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-chalk)] hover:bg-[var(--console-surface-2)]"
                >
                  <Flag size={16} strokeWidth={1.9} /> Finish workout
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMenu(false);
                    setConfirmMode('cancel');
                  }}
                  className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-semibold text-[var(--console-oxide)] hover:bg-[var(--console-surface-2)]"
                >
                  <Trash2 size={16} strokeWidth={1.9} /> Cancel workout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );

  const confirmLeave = confirmMode === 'leave';
  const confirmFinish = confirmMode === 'finish';
  const confirmModal = (
    <ConfirmSheet
      open={Boolean(confirmMode)}
      consoleTheme
      title={
        confirmLeave
          ? 'Leave workout?'
          : confirmFinish
            ? 'Finish workout early?'
            : 'Cancel workout?'
      }
      description={
        confirmLeave
          ? 'Your progress is saved. You can resume anytime from Home or the top banner.'
          : confirmFinish
            ? `${openSetsCount} of ${totalSets} sets are still open.${
                unloggedDraftSetsCount > 0
                  ? `\n${unloggedDraftSetsCount} ${unloggedDraftSetsCount === 1 ? 'set has' : 'sets have'} entered values that aren't checked off yet and won't be saved.`
                  : ' Only completed sets are saved to your history.'
              }`
            : 'Your progress for this session will be discarded. This cannot be undone.'
      }
      confirmLabel={
        confirmLeave
          ? 'Leave workout'
          : confirmFinish
            ? 'Finish workout'
            : 'Cancel workout'
      }
      cancelLabel="Keep training"
      primaryAction={confirmLeave || confirmFinish ? 'cancel' : 'confirm'}
      destructive={!confirmLeave && !confirmFinish}
      onCancel={() => setConfirmMode(null)}
      onConfirm={() => {
        if (confirmLeave) {
          setConfirmMode(null);
          withViewTransition(() => navigate('/'), 'console-out');
        } else if (confirmFinish) {
          setConfirmMode(null);
          finishWorkout();
        } else {
          cancelWorkout();
        }
      }}
    />
  );

  const pickerIndex = pickerTarget != null && session.exercises[pickerTarget] ? pickerTarget : targetCursor.exerciseIndex;
  const pickerExercise = session.exercises[pickerIndex];

  const sheets = (
    <>
      {sheet && sheetSet && sheetField && (
        <WheelSheet
          key={`${sheet.exerciseIndex}-${sheet.setIndex}-${sheetField}-${weightUnit}`}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title={FIELD_TITLE[sheetField]}
          description={`${sheetExercise.name}, set ${sheet.setIndex + 1}`}
          unit={sheetUnit}
          value={sheetDisplayValue}
          seed={sheetSeed}
          min={0}
          max={sheetMax}
          step={sheetStep}
          presets={sheetPresets}
          stepOptions={sheetStepOptions}
          onStepChange={changeSheetStep}
          onCommit={commitSheet}
        />
      )}

      {(() => {
        const cueIdx = cueExerciseIndex != null && session.exercises[cueExerciseIndex]
          ? cueExerciseIndex
          : targetCursor.exerciseIndex;
        const cueEx = session.exercises[cueIdx] || cur;
        const cueDef = getExercise(cueEx.exerciseId);
        const isCurrentCue = cueIdx === targetCursor.exerciseIndex;
        const cueRec = isCurrentCue ? rec : null;

        return (
          <CoachCueSheet
            open={showCue}
            onOpenChange={(open) => {
              setShowCue(open);
              if (!open) setCueExerciseIndex(null);
            }}
            exercise={cueEx}
            definition={cueDef}
            recommendation={cueRec}
            isCurrentExercise={isCurrentCue}
            hasOpenSets={Boolean(cueEx?.sets?.some((s) => !s.completed))}
            equipment={availableEquipment}
            onApplyCoach={(advice) => applyCoach(cueIdx, advice)}
            onSwitchExercise={switchExercise}
            onOpenExercisePicker={() => openExercisePicker(cueIdx)}
          />
        );
      })()}

      <ExercisePickerSheet
        open={showExercisePicker}
        onOpenChange={setShowExercisePicker}
        mode={pickerMode}
        target={pickerMode === 'replace' ? pickerExercise : null}
        canReplace={!!pickerExercise?.sets.some((s) => !s.completed)}
        sessionExercises={session.exercises}
        sessions={sessions}
        equipment={availableEquipment}
        onReplace={(exercise) => switchExercise(exercise.id, pickerIndex)}
        onAdd={addExerciseToSession}
      />

      <ConfirmSheet
        open={Boolean(pendingRemove)}
        consoleTheme
        title={pendingRemove ? `Remove ${pendingRemove.name}?` : 'Remove exercise?'}
        description={pendingRemove
          ? `${pendingRemove.logged} logged ${pendingRemove.logged === 1 ? 'set' : 'sets'} of this exercise will not be saved with the workout.`
          : ''}
        confirmLabel="Remove exercise"
        cancelLabel="Keep it"
        destructive
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => pendingRemove && removeExerciseAt(pendingRemove.exerciseIndex)}
      />

      <ConsoleSheet
        open={showNote}
        onOpenChange={(open) => {
          setShowNote(open);
          if (!open) setNoteTarget(null);
        }}
        title={noteExercise?.name ? `${noteExercise.name} · Note` : 'Exercise note'}
        description="Optional feel tags and a short note for this exercise"
        footer={
          <button
            type="button"
            onClick={() => {
              setShowNote(false);
              setNoteTarget(null);
            }}
            className="console-primary"
          >
            Done
          </button>
        }
      >
        <div className="space-y-4">
          {noteSet && (
            <div className="border-b border-[var(--console-line)] pb-3">
              <p className="mb-1 text-[11px] font-semibold text-[var(--console-steel)]">
                Optional · Set {noteSetIndex + 1} feel &amp; joints
              </p>
              <SetTagsRow
                set={noteSet}
                update={(patch) => updateAt(noteExerciseIndex, noteSetIndex, patch)}
                disabled={paused}
              />
            </div>
          )}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-[var(--console-steel)]">Notes</p>
            <textarea
              value={noteExercise?.note || ''}
              disabled={paused}
              onChange={(event) => updateExerciseNote(event.target.value)}
              placeholder="Anything to remember for next time…"
              rows={5}
              className="w-full resize-none rounded-xl border border-[var(--console-line)] bg-[var(--console-bg)] p-3 text-[14px] leading-relaxed text-[var(--console-chalk)] outline-none placeholder:text-[var(--console-steel)] focus:border-[var(--console-chalk)] disabled:opacity-45"
            />
          </div>
        </div>
      </ConsoleSheet>
    </>
  );

  const nextSetIndex = targetCursor.setIndex;
  const justFinished = session.exercises[session.cursor.exerciseIndex];

  // Last session's result for the same set slot, for the Overview "Previous" column.
  const previousFor = (exerciseIndex, setIndex) => {
    const exercise = session.exercises[exerciseIndex];
    const last = exercise ? getLastPerformance(exercise.exerciseId, sessions) : null;
    const prev = last?.sets?.[setIndex];
    if (!prev) return null;
    if (last.type === 'weighted') return prev.weight > 0 ? `+${kgToDisplayWeight(prev.weight, weightUnit)}×${prev.actualReps ?? 0}` : `${prev.actualReps ?? 0}`;
    if (last.type === 'reps_hold') return `${prev.actualReps ?? 0}+${prev.actualSec ?? 0}s`;
    if (prev.actualSec != null && prev.actualReps == null) return `${prev.actualSec}s`;
    return prev.actualReps != null ? `${prev.actualReps}` : null;
  };

  const targetFor = (exerciseIndex, setIndex) => {
    const exercise = session.exercises[exerciseIndex];
    const rowSet = exercise?.sets?.[setIndex];
    if (!exercise || !rowSet) return null;
    const advice = getCoachAdvice({
      entry: exercise,
      setIndex,
      sessions,
      week: session.week,
      programId: session.programId,
      athlete,
    });
    if (advice?.targets?.length) {
      const value = advice.targets[Math.min(setIndex, advice.targets.length - 1)];
      if (Number.isFinite(value)) {
        return advice.field === 'hold' ? `${value}s` : `${value}`;
      }
    }
    const fmt = (range, suffix = '') => {
      if (!Array.isArray(range)) return range != null ? `${range}${suffix}` : null;
      return range[0] === range[1] || range[1] == null
        ? `${range[0]}${suffix}`
        : `${range[0]}–${range[1]}${suffix}`;
    };
    if (rowSet.targetSec) return fmt(rowSet.targetSec, 's');
    if (rowSet.targetReps) return fmt(rowSet.targetReps);
    return null;
  };

  const guidedPrimaryField = cur.type === 'hold' ? 'hold' : 'reps';
  const guidedStep = loadExerciseIncrement(cur.exerciseId, guidedPrimaryField, DEFAULT_STEP[guidedPrimaryField]);
  const personalizedTarget = (() => {
    if (isSkill) return null;
    const explicitSuggested = guidedPrimaryField === 'reps' ? set?.suggestedReps : set?.suggestedSec;
    if (Number.isFinite(explicitSuggested)) {
      return {
        field: guidedPrimaryField,
        unit: guidedPrimaryField === 'hold' ? 's' : '',
        displayTarget: explicitSuggested,
        fillValue: explicitSuggested,
        source: 'coach',
        badge: 'Coach target',
      };
    }
    return getPersonalizedSetTarget({
      exerciseId: cur.exerciseId,
      sessions,
      week: session.week,
      programId: session.programId,
      setIndex: targetCursor.setIndex,
      level: set?.progression || cur.progression || null,
      athleteExperience,
      athleteProfile,
      coachTargets: rec?.targets || null,
      coachField: rec?.field || null,
    });
  })();

  const guidedTargetFillValue = (() => {
    if (isSkill) return null;
    if (Number.isFinite(personalizedTarget?.fillValue)) return personalizedTarget.fillValue;
    const base = guidedPrimaryField === 'reps'
      ? first(set.targetReps)
      : (first(set.targetSec) ?? first(set.holdSec));
    return Number.isFinite(base) ? base : null;
  })();
  const guidedPrevValue = (() => {
    if (guidedPrimaryField === 'reps') {
      if (Number.isFinite(set.suggestedReps)) return set.suggestedReps;
      const priorSet = cur.sets.slice(0, targetCursor.setIndex).reverse().find((s) => s.completed && !s.skipped && Number.isFinite(s.actualReps));
      if (priorSet) return priorSet.actualReps;
      const lastSlot = lastPerfData?.sets?.[targetCursor.setIndex]?.actualReps ?? lastPerfData?.sets?.[0]?.actualReps;
      return Number.isFinite(lastSlot) ? lastSlot : null;
    }
    if (Number.isFinite(set.suggestedSec)) return set.suggestedSec;
    const priorSet = cur.sets.slice(0, targetCursor.setIndex).reverse().find((s) => s.completed && !s.skipped && Number.isFinite(s.actualSec));
    if (priorSet) return priorSet.actualSec;
    const lastSlot = lastPerfData?.sets?.[targetCursor.setIndex]?.actualSec ?? lastPerfData?.sets?.[0]?.actualSec;
    return Number.isFinite(lastSlot) ? lastSlot : null;
  })();

  const handleGuidedStep = (field, delta) => {
    if (paused) return;
    triggerFeedback('selection');
    const key = FIELD_KEY[field];
    const currentVal = set[key];
    const fallbackSeed = field === 'reps'
      ? (set.suggestedReps ?? guidedTargetFillValue ?? first(set.targetReps) ?? 0)
      : (set.suggestedSec ?? guidedTargetFillValue ?? first(set.targetSec) ?? first(set.holdSec) ?? 0);
    const base = currentVal != null ? currentVal : fallbackSeed;
    const nextVal = Math.max(0, Math.min(FIELD_MAX[field], Number((base + delta).toFixed(2))));
    update({
      [key]: nextVal,
      ...(field === 'reps' ? { suggestedReps: null } : { suggestedSec: null }),
    });
  };

  const handleGuidedMatchPrev = (field, val) => {
    if (paused) return;
    triggerFeedback('selection');
    update({
      [FIELD_KEY[field]]: val,
      ...(field === 'reps' ? { suggestedReps: null } : { suggestedSec: null }),
    });
  };

  const handleCommitHold = (seconds) => {
    if (paused) return;
    update({ actualSec: seconds });
  };

  const upNextExercise = session.exercises[targetCursor.exerciseIndex + 1] || null;
  const isViewingClosedSet = Boolean(set.completed);
  const nextOpenCursor = findNextOpenCursor(session.exercises, targetCursor);
  const isFinalOpenSet = !isViewingClosedSet && session.exercises.every((item, e) =>
    item.sets.every((entry, s) => entry.completed || (e === targetCursor.exerciseIndex && s === targetCursor.setIndex)));

  const returnToActiveSet = () => {
    if (paused) return;
    if (nextOpenCursor) {
      selectSetInList(nextOpenCursor.exerciseIndex, nextOpenCursor.setIndex);
    } else {
      finishWorkout();
    }
  };

  const guidedOneTapCommit = (() => {
    if (isSkill || isViewingClosedSet || isFinalOpenSet || guidedTargetFillValue == null) return null;
    const key = FIELD_KEY[guidedPrimaryField];
    if (set[key] != null) return null;
    const patch = {
      [key]: guidedTargetFillValue,
      ...(guidedPrimaryField === 'reps' ? { suggestedReps: null } : { suggestedSec: null }),
    };
    if (missingFields(cur.type, { ...set, ...patch }).length > 0) return null;
    const suffix = guidedPrimaryField === 'hold'
      ? `${guidedTargetFillValue}s`
      : `${guidedTargetFillValue} ${guidedTargetFillValue === 1 ? 'rep' : 'reps'}`;
    return { patch, suffix };
  })();

  const guidedLoggedSuffix = (() => {
    if (isSkill || isViewingClosedSet) return null;
    const val = set[FIELD_KEY[guidedPrimaryField]];
    if (val == null) return null;
    return guidedPrimaryField === 'hold'
      ? `${val}s`
      : `${val} ${val === 1 ? 'rep' : 'reps'}`;
  })();

  const restTargetLabel = (() => {
    let base = null;
    if (rec?.targets?.length) {
      const val = rec.targets[Math.min(nextSetIndex, rec.targets.length - 1)];
      if (Number.isFinite(val)) {
        base = rec.field === 'hold' ? `${val}s` : `${val} ${val === 1 ? 'rep' : 'reps'}`;
      }
    }
    if (!base) base = formatTarget(exDef || cur);
    const upcomingWeight = Number.isFinite(set?.weight) && set.weight > 0
      ? formatLoad(set.weight, weightUnit)
      : null;
    if (base && upcomingWeight) return `${base} · ${upcomingWeight}`;
    return base || upcomingWeight || null;
  })();
  const restCoachHeadline = rec?.text || null;
  const restUndoLabel = lastUndo ? `Set ${lastUndo.setIndex + 1}` : null;

  // ── LIST: editable overview ──
  if (layout === 'list') {
    return (
      <div className="console-page">
        <div className="console-shell" data-workout-layout="list">
          <WorkoutListLayout
            session={session}
            doneSets={doneSets}
            totalSets={totalSets}
            progress={progress}
            paused={paused}
            onSelectSet={selectSetInList}
            openSheet={openSheet}
            updateAt={updateAt}
            onCompleteAt={completeSetAt}
            onUncompleteAt={uncompleteSetAt}
            onSkipAt={skipSetAt}
            onOpenCue={openCueFor}
            onOpenNote={openNoteFor}
            onFinishWorkout={requestFinishWorkout}
            restEndsAt={session.restEndsAt}
            pausedRestSec={session.pausedRestSec}
            restTotalSec={justFinished?.restSec || 90}
            onAdjustRest={adjustRest}
            onFinishRest={finishRest}
            now={now}
            reorderMode={reorderMode}
            onMoveExercise={moveExerciseInSession}
            onAddSet={addSetAt}
            onRemoveSet={removeSetAt}
            onToggleEdit={toggleEditMode}
            onSwapExercise={openExercisePicker}
            onRemoveExercise={requestRemoveExercise}
            onAddExercise={openAddExercisePicker}
            togglePause={togglePause}
            renderTopBar={renderTopBar}
            missingAt={missingAt}
            previousFor={previousFor}
            targetFor={targetFor}
            animate={stageAnimate}
          />
        </div>
        {sheets}
        {confirmModal}
      </div>
    );
  }

  // ── FOCUS / REST: one console, one state at a time ──
  return (
    <div className="console-page">
      <div
        className="console-shell"
        data-workout-layout="focus"
        data-workout-state={isRest ? 'rest' : 'focus'}
        style={{ '--console-signal': accent }}
      >
        {renderTopBar()}
        <div
          className="console-rail-progress"
          role="progressbar"
          aria-label={`${doneSets} of ${totalSets} sets`}
          aria-valuemin={0}
          aria-valuemax={totalSets}
          aria-valuenow={doneSets}
        >
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
        {paused && (
          <div className="console-paused-banner" role="status">
            <span>Workout paused · timer frozen</span>
            <button type="button" onClick={togglePause} className="console-paused-resume">
              Resume
            </button>
          </div>
        )}

        <div
          key={isRest ? 'rest' : 'focus'}
          className={`console-stage ${stageAnimate ? 'console-stage-enter' : ''}`}
        >
          {isRest ? (
            <RestState
              restEndsAt={session.restEndsAt}
              paused={paused}
              pausedRestSec={session.pausedRestSec}
              totalDurationSec={justFinished?.restSec || 90}
              nextExercise={cur}
              nextSetIndex={nextSetIndex}
              targetLabel={restTargetLabel}
              coachHeadline={restCoachHeadline}
              undoLabel={restUndoLabel}
              onUndo={lastUndo ? () => undoSetAction(lastUndo) : null}
              onDone={finishRest}
              onResume={togglePause}
              onAdjust={adjustRest}
              onOpenCue={() => openCueFor(targetCursor.exerciseIndex)}
              onOpenNote={() => openNoteFor(
                lastUndo ? lastUndo.exerciseIndex : targetCursor.exerciseIndex,
                lastUndo ? lastUndo.setIndex : targetCursor.setIndex,
              )}
              onOpenWeight={
                !isSkill && (cur.type === 'weighted' || (cur.sets || []).some((entry) => Number.isFinite(entry.weight)))
                  ? () => openSheet('weight', targetCursor.exerciseIndex, targetCursor.setIndex)
                  : null
              }
              accent={accent}
            />
          ) : (
            <>
              <div className="cf-scroll-wrap">
                <div ref={focusTopFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-top" />
                <div ref={focusScrollRef} className="console-focus-main">
                <section
                  className={`console-hero ${visualMode === 'watermark' ? 'console-hero-watermark' : 'console-hero-badge-mode'}`}
                  style={
                    visualMode === 'watermark'
                      ? {
                          '--wm-top': watermarkLayout.top,
                          '--wm-right': watermarkLayout.right,
                          '--wm-size': watermarkLayout.size,
                          '--wm-opacity': String(watermarkLayout.opacity),
                          '--wm-title-max': watermarkLayout.titleMax,
                        }
                      : undefined
                  }
                >
            {visualMode === 'watermark' ? (
              <>
                <div className="console-watermark-stage">
                  <div
                    className="console-watermark"
                    data-wm-mask={watermarkLayout.mask || 'none'}
                    aria-hidden="true"
                  >
                    <ExerciseVisual visualId={activeVisualId} category={cur.category} className="h-full w-full" />
                  </div>
                  <div className="console-watermark-title">
                    <h1 className="console-title">{cur.name}</h1>
                  </div>
                  <div className="console-watermark-meta">
                    <div className="console-category-row">
                      <p className="console-category">{cur.category}</p>
                    </div>
                    {cur.variation && cur.variation.toLowerCase() !== cur.name.toLowerCase() && (
                      <p className="mt-0.5 text-[12.5px] text-[var(--console-steel)]">{cur.variation}</p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="console-hero-body">
                <div className="console-hero-with-badge">
                  <div className="console-hero-badge" aria-hidden="true">
                    <ExerciseVisual visualId={activeVisualId} category={cur.category} className="h-full w-full" />
                  </div>
                  <div className="console-hero-copy">
                    <h1 className="console-title">{cur.name}</h1>
                    {cur.variation && cur.variation.toLowerCase() !== cur.name.toLowerCase() && (
                      <p className="mt-1 text-[13px] text-[var(--console-steel)]">{cur.variation}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {hasLevels && (
              <ProgressionSelector
                levels={exDef.progressionLevels}
                value={set.progression}
                onChange={updateProgression}
                accent={accent}
                disabled={paused}
                compact={Boolean(watermarkLayout.compactLadder) || ['fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full', 'feet_elev_row', 'prone_lat_hold', 'prone_w_raise', 'prone_ytw', 'hollow', 'dead_bug', 'reverse_crunch', 'frontlever', 'flrow', 'ringrow'].includes(activeVisualId)}
              />
            )}

            <div className="console-setbar">
              <p className="console-set-context">
                Set {targetCursor.setIndex + 1} of {cur.sets.length}
                <span>{set.completed ? (set.skipped ? ' · skipped' : ' · logged') : ''}</span>
              </p>
              <p className="shrink-0 text-[12px] font-medium text-[var(--console-steel)] tnum">
                {targetCursor.exerciseIndex + 1} / {session.exercises.length}
              </p>
            </div>

            {cur.sets.length > 1 && (
              <div className="console-set-bars" role="tablist" aria-label={`${cur.name} sets`}>
                {cur.sets.map((rowSet, index) => {
                  const isCurrent = index === targetCursor.setIndex;
                  const stateLabel = rowSet.completed
                    ? (rowSet.skipped ? 'skipped' : 'completed')
                    : isCurrent
                      ? 'current'
                      : 'upcoming';
                  return (
                    <button
                      key={rowSet.id || index}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Set ${index + 1} of ${cur.sets.length}, ${stateLabel}`}
                      disabled={paused}
                      onClick={() => selectSetInList(targetCursor.exerciseIndex, index)}
                      className={`console-set-bar ${rowSet.completed ? 'is-done' : ''} ${rowSet.skipped ? 'is-skipped' : ''} ${isCurrent ? 'is-current' : ''}`}
                    >
                      <span className="console-set-bar-fill" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}

            {lastPerf && (
            <div className={`console-readout-row ${visualMode === 'watermark' && cur.sets.length <= 1 ? 'is-spaced' : ''}`}>
              <div className="console-readout-cell">
                <span className="console-readout-label">Last session</span>
                <span className="console-readout-value">{lastPerf}</span>
              </div>
            </div>
            )}
          </section>

          <section className="console-input">
            <div className="console-input-stage">
              <SetInputs
                exercise={cur}
                set={set}
                onOpen={openSheet}
                onStep={handleGuidedStep}
                step={guidedStep}
                recommendedTarget={personalizedTarget}
                targetFillValue={guidedTargetFillValue}
                onFillTarget={handleGuidedMatchPrev}
                prevValue={guidedPrevValue}
                onMatchPrev={handleGuidedMatchPrev}
                onCommitHold={handleCommitHold}
                onTimerActiveChange={setHoldTimerActive}
                disabled={paused}
              />
            </div>
            <EffortRow exercise={cur} set={set} update={update} disabled={paused} />
            {showMissing && missing.length > 0 && (
              <div className="console-warning">
                <span>No {missing.join(' or ')} entered for this set.</span>
                <button
                  type="button"
                  onClick={() => completeSetAt(targetCursor.exerciseIndex, targetCursor.setIndex, true)}
                  className="shrink-0 border-b border-[var(--grade-caution)] text-[12px] font-semibold text-[var(--grade-caution)]"
                >
                  Log anyway
                </button>
              </div>
            )}
          </section>

          <section className="console-tools" aria-label="Session tools">
            {rec?.text && (rec.adjust || rec.nextExerciseId || rec.prevExerciseId) && (
              <div className="console-tools-coach">
                <span className="min-w-0 flex-1 text-left">
                  <span className="text-[var(--console-chalk)] opacity-90">{rec.text}</span>
                  {rec.note && <span className="console-tools-coach-note">{rec.note}</span>}
                </span>
                {rec.adjust && (
                  <button
                    type="button"
                    disabled={paused}
                    onClick={() => applyCoach(targetCursor.exerciseIndex, rec)}
                    aria-label="Apply the coach's adjustments to the remaining sets"
                    className="cf-press shrink-0 rounded-full bg-[var(--console-surface-2)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--console-chalk)] disabled:opacity-40"
                  >
                    Apply
                  </button>
                )}
                {(rec.nextExerciseId || rec.prevExerciseId) && (
                  <button
                    type="button"
                    disabled={paused}
                    onClick={() => switchExercise(rec.nextExerciseId || rec.prevExerciseId)}
                    className="cf-press shrink-0 rounded-full bg-[var(--console-surface-2)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--console-chalk)] disabled:opacity-40"
                  >
                    Switch
                  </button>
                )}
              </div>
            )}
            <div className="console-tools-links">
              <button
                type="button"
                onClick={() => openCueFor(targetCursor.exerciseIndex)}
                className="console-tool-link"
              >
                <Info size={15} strokeWidth={1.9} aria-hidden="true" />
                <span>Form cue</span>
              </button>
              <button
                type="button"
                onClick={() => openNoteFor(targetCursor.exerciseIndex, targetCursor.setIndex)}
                className="console-tool-link"
              >
                <StickyNote size={15} strokeWidth={1.9} aria-hidden="true" />
                <span>
                  Note
                  {((set?.tags?.length || 0) + (cur.note?.trim() ? 1 : 0)) > 0
                    ? ` · ${(set?.tags?.length || 0) + (cur.note?.trim() ? 1 : 0)}`
                    : ''}
                </span>
              </button>
              {isViewingClosedSet ? (
                <button
                  type="button"
                  disabled={paused}
                  onClick={() => uncompleteSetAt(targetCursor.exerciseIndex, targetCursor.setIndex)}
                  className="console-tool-link"
                >
                  <RotateCcw size={15} strokeWidth={1.9} aria-hidden="true" />
                  <span>Undo set</span>
                </button>
              ) : !isSkill && (
                <button
                  type="button"
                  disabled={paused}
                  onClick={() => skipSetAt(targetCursor.exerciseIndex, targetCursor.setIndex)}
                  className="console-tool-link"
                >
                  <SkipForward size={15} strokeWidth={1.9} aria-hidden="true" />
                  <span>Skip set</span>
                </button>
              )}
            </div>
          </section>
        </div>
        <div ref={focusBottomFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-bottom" />
        </div>

        <footer className={`console-action transition-opacity duration-200 ${holdTimerActive ? 'pointer-events-none opacity-25' : 'opacity-100'}`}>
          <div className="console-dock">
            <button
              type="button"
              onClick={() => moveToExercise(-1)}
              disabled={paused || targetCursor.exerciseIndex === 0}
              className="console-dock-nav"
              aria-label="Previous exercise"
            >
              <ChevronLeft size={20} strokeWidth={2.1} />
            </button>
            {paused ? (
              <button type="button" onClick={togglePause} className="console-primary">
                <Play size={16} fill="currentColor" /> Resume workout
              </button>
            ) : isViewingClosedSet ? (
              <button type="button" onClick={returnToActiveSet} className="console-primary">
                {nextOpenCursor ? (
                  <>
                    <ChevronRight size={17} strokeWidth={2.5} />
                    {nextOpenCursor.exerciseIndex === targetCursor.exerciseIndex
                      ? `Back to set ${nextOpenCursor.setIndex + 1}`
                      : 'Back to active set'}
                  </>
                ) : (
                  <>
                    <Flag size={15} /> Finish workout
                  </>
                )}
              </button>
            ) : isFinalOpenSet ? (
              <button
                type="button"
                onClick={() => completeSetAt(
                  targetCursor.exerciseIndex,
                  targetCursor.setIndex,
                  false,
                  guidedOneTapCommit?.patch || null,
                )}
                className="console-primary tnum"
              >
                <Flag size={15} /> {guidedOneTapCommit ? `Finish · ${guidedOneTapCommit.suffix}` : 'Finish workout'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => completeSetAt(
                  targetCursor.exerciseIndex,
                  targetCursor.setIndex,
                  false,
                  guidedOneTapCommit?.patch || null,
                )}
                className="console-primary tnum"
              >
                <Check size={17} strokeWidth={2.6} />{' '}
                {isSkill
                  ? 'Mark done'
                  : guidedOneTapCommit
                    ? `Log ${guidedOneTapCommit.suffix}`
                    : guidedLoggedSuffix
                      ? `Complete set · ${guidedLoggedSuffix}`
                      : 'Complete set'}
              </button>
            )}
            <button
              type="button"
              onClick={() => moveToExercise(1)}
              disabled={paused || targetCursor.exerciseIndex === session.exercises.length - 1}
              className="console-dock-nav"
              aria-label="Next exercise"
            >
              <ChevronRight size={20} strokeWidth={2.1} />
            </button>
          </div>
              </footer>
            </>
          )}
        </div>
      </div>

      {sheets}
      {confirmModal}
    </div>
  );
}
