// Training logic — kept separate from UI so the algorithm can evolve independently.
import {
  PHASES, getExercise, getWorkout, getModeExercises,
  getSchedule, getWeeks, getActiveProgramId, getProgramWorkouts,
  getAdjacentProgressionExercise, normalizeExerciseId,
} from './programData';
import { loadCurrentWeek, saveCurrentWeek, loadCycleStartAt, loadSettings } from './storage';
import { getExerciseAlternativeIds, isExerciseEquipmentAvailable, OPTIONAL_WORKOUT_EXERCISES } from './exerciseAdaptations';

// JS getDay: 0=Sun..6=Sat. Schedule is Monday-first (index 0=Mon).
const DOW_TO_SCHEDULE = [6, 0, 1, 2, 3, 4, 5]; // getDay -> schedule index

export const getTodayScheduleIndex = (date = new Date()) => DOW_TO_SCHEDULE[date.getDay()];
export const getTodaySchedule = (date = new Date()) => getSchedule()[getTodayScheduleIndex(date)];


// Plan-led recommendation: the selected program's weekday schedule remains
// the source of truth. Missed sessions are not carried forward as debt and do
// not silently reorder the plan. Time-based options can shorten today's work,
// while the weekly structure stays intact.
export const getPlanLedWorkoutRecommendation = (programId, date = new Date()) => {
  const schedule = getSchedule(programId || getActiveProgramId());
  if (!schedule?.length) return null;

  const todayIndex = getTodayScheduleIndex(date);
  const today = schedule[todayIndex];
  if (today?.workoutId) {
    const workout = getWorkout(today.workoutId);
    if (!workout) return null;
    return {
      workoutId: workout.id,
      workoutName: workout.name,
      scheduledDay: today.day,
      isRestDay: false,
      reason: `Today's scheduled session in your program: ${today.day}.`,
      nextWorkoutId: workout.id,
      nextWorkoutDay: today.day,
    };
  }

  for (let offset = 1; offset <= schedule.length; offset += 1) {
    const nextDay = schedule[(todayIndex + offset) % schedule.length];
    if (!nextDay?.workoutId) continue;
    const workout = getWorkout(nextDay.workoutId);
    if (!workout) continue;
    return {
      workoutId: workout.id,
      workoutName: workout.name,
      scheduledDay: today?.day || null,
      isRestDay: true,
      reason: `Planned recovery day. Next session: ${workout.name} on ${nextDay.day}.`,
      nextWorkoutId: workout.id,
      nextWorkoutDay: nextDay.day,
    };
  }

  return null;
};

export const getPhaseForWeek = (week, programId) => {
  const w = getWeeks(programId).find((x) => x.week === week);
  return w ? PHASES[w.phase] : PHASES.accumulation;
};

export const getWeekMeta = (week, programId) =>
  getWeeks(programId).find((x) => x.week === week) || getWeeks(programId)[0];

// Weekly role / focus for the current phase + week. Drives the Progress
// dashboard messaging and keeps recommendations phase-aware.
const WEEKLY_FOCUS = {
  accumulation: 'Build volume & technique',
  deload: 'Recover & reduce fatigue',
  intensification: 'Advance progressions & load',
  consolidation: 'Hold volume & intensity',
  comparison: 'Re-test vs week 1',
  test: 'Test key skills & strength',
};
export const getWeeklyFocus = (week, programId) => {
  const meta = getWeekMeta(week, programId);
  const phase = getPhaseForWeek(week, programId);
  return { phaseKey: phase.key, label: phase.label, focus: WEEKLY_FOCUS[phase.key] || phase.label, note: meta.note };
};

export const isDeloadWeek = (week, programId) => getWeekMeta(week, programId).phase === 'deload';
export const isTestWeek = (week, programId) => getWeekMeta(week, programId).phase === 'test';

// ── Set count for a given mode + deload ──────────────────────────────────────
// Short / Quick Hit reduce VOLUME (sets), never intensity. Deload also trims
// working sets. Skill and prehab practice remain unchanged.
const modeSetCount = (ex, mode, deload) => {
  let n = ex.sets || 1;
  const isWork = ex.type !== 'skill' && ex.type !== 'prehab';
  if ((mode === 'quick' || mode === 'extremely_short') && isWork) n = Math.max(2, n - 1);
  if (deload && isWork) n = Math.max(1, n - 1);
  return n;
};

const personalRestSec = (ex) => {
  const value = Number(loadSettings().coachRest?.[ex.id]);
  return Number.isFinite(value) && value > 0 ? value : null;
};

// ── Build a single exercise entry (shared by scheduled + custom sessions) ────
const buildExerciseEntry = (exId, mode, deload, timeBudgetMin = null, options = {}) => {
  const ex = getExercise(exId);
  if (!ex) return null;
  const plannedSets = Number(options.sets);
  const setCount = Number.isInteger(plannedSets) && plannedSets > 0
    ? plannedSets
    : modeSetCount(ex, mode, deload);
  const sets = Array.from({ length: setCount }, (_, i) => ({
    index: i,
    targetReps: ex.targetReps ? [...ex.targetReps] : null,
    targetSec: ex.targetSec ? [...ex.targetSec] : null,
    holdSec: ex.holdSec ?? null,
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
  const originalId = options.originalId || ex.id;
  return {
    exerciseId: ex.id,
    originalId,
    plannedExerciseId: originalId !== ex.id ? originalId : null,
    name: ex.name,
    variation: ex.variation,
    visualId: ex.visualId,
    category: ex.category,
    type: ex.type,
    perSide: !!ex.perSide,
    durationMin: (ex.type === 'skill' || ex.type === 'prehab') && timeBudgetMin && parseMin(ex.durationMin) > Number(timeBudgetMin)
      ? String(Math.floor(Number(timeBudgetMin)))
      : (ex.durationMin || null),
    // Rest the coach learned for this athlete wins over the program default.
    restSec: personalRestSec(ex) || ex.restSec || null,
    rpe: ex.rpe || null,
    rir: ex.rir || null,
    progression: null,
    note: '',
    durationMs: 0,
    timingStartedAt: null,
    sets,
  };
};

// ── Build a live session from a workout + current week + mode ────────────────
export const buildSession = (workoutId, week, mode = 'full', context = {}) => {
  const workout = getWorkout(workoutId);
  if (!workout) return null;
  const deload = isDeloadWeek(week, context.programId);
  const planned = Array.isArray(context.exercisePlan)
    ? context.exercisePlan
    : (Array.isArray(context.exerciseIds) ? context.exerciseIds.map((id) => ({ id })) : getModeExercises(workout, mode, context).map((id) => ({ id })));
  const exercises = planned
    .map((item) => typeof item === 'string' ? { id: item } : item)
    .map((item) => buildExerciseEntry(item.id, mode, deload, context.workoutBudgetMin ?? context.timeBudgetMin, {
      sets: item.sets,
      originalId: item.originalId,
    }))
    .filter(Boolean);
  if (exercises[0]) exercises[0].timingStartedAt = Date.now();

  return {
    id: 's_' + Date.now(),
    workoutId,
    workoutName: workout.name,
    workoutCategory: workout.category,
    programId: context.programId || getActiveProgramId(),
    week,
    mode,
    timeBudgetMin: Number.isFinite(Number(context.timeBudgetMin)) && Number(context.timeBudgetMin) > 0 ? Number(context.timeBudgetMin) : null,
    dayLabel: getSchedule(context.programId).find((day) => day.workoutId === workoutId)?.short || 'FLEX',
    startedAt: Date.now(),
    activeMs: 0,
    resumeAt: Date.now(),
    lastActivityAt: Date.now(),
    paused: false,
    finishedAt: null,
    exercises,
    cursor: { exerciseIndex: 0, setIndex: 0 },
    phase: 'work',
    restEndsAt: null,
  };
};

// ── Build a session from an arbitrary list of exercise ids (custom workouts) ──
export const buildCustomSession = (name, exerciseIds, week, mode = 'full', programId = getActiveProgramId(), context = {}) => {
  const deload = isDeloadWeek(week, programId);
  const planned = Array.isArray(context.exercisePlan)
    ? context.exercisePlan
    : (exerciseIds || []).map((id) => typeof id === 'string' ? { id } : id);
  const exercises = planned
    .map((item) => buildExerciseEntry(item.id, mode, deload, context.workoutBudgetMin ?? context.timeBudgetMin, {
      sets: item.sets,
      originalId: item.originalId,
    }))
    .filter(Boolean);
  if (exercises[0]) exercises[0].timingStartedAt = Date.now();

  return {
    id: 's_' + Date.now(),
    workoutId: 'custom_' + Date.now(),
    workoutName: name,
    workoutCategory: exercises[0]?.category || 'push',
    programId,
    week,
    mode,
    timeBudgetMin: Number.isFinite(Number(context.timeBudgetMin)) && Number(context.timeBudgetMin) > 0 ? Number(context.timeBudgetMin) : null,
    dayLabel: 'CUSTOM',
    startedAt: Date.now(),
    activeMs: 0,
    resumeAt: Date.now(),
    lastActivityAt: Date.now(),
    paused: false,
    finishedAt: null,
    exercises,
    cursor: { exerciseIndex: 0, setIndex: 0 },
    phase: 'work',
    restEndsAt: null,
  };
};

// ── Duration and equipment-aware workout planning ────────────────────────────
const parseMin = (s) => {
  if (!s) return 0;
  const nums = String(s).match(/\d+/g);
  if (!nums) return 0;
  return nums.map(Number).reduce((a, b) => a + b, 0) / nums.length;
};

// ── Time model ───────────────────────────────────────────────────────────────
// A set costs its work time; every set after the first also costs the rest
// before it. Moving to the next exercise costs a short transition. Practice
// blocks (skill / prehab) are prescribed in minutes and use that directly.
const TRANSITION_SEC = 60;
const SECONDS_PER_REP = 3;
const DEFAULT_REST_SEC = 90;

const isPracticeType = (type) => type === 'skill' || type === 'prehab';
const midpoint = (range) => (Array.isArray(range) ? (range[0] + (range[1] ?? range[0])) / 2 : Number(range) || 0);
const median = (values) => {
  const ordered = values.slice().sort((x, y) => x - y);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};
const sessionTimestamp = (session) => new Date(session.date || session.finishedAt || session.startedAt || 0).getTime();

// Tempo per rep varies by movement complexity and loading: heavy compound or
// weighted movements take slightly longer per rep than high-rep accessories.
const repTempoSeconds = (exercise) => {
  if (!exercise) return SECONDS_PER_REP;
  if (exercise.type === 'weighted') return 3.6;
  const maxReps = Array.isArray(exercise.targetReps) ? (exercise.targetReps[1] ?? exercise.targetReps[0]) : 8;
  if (maxReps <= 5) return 4.2;
  if (maxReps >= 14) return 2.6;
  return SECONDS_PER_REP;
};

// Accurate seconds of work + setup for a single set of a specific exercise.
export const estimateSetSeconds = (exercise, overrideValue = null) => {
  if (!exercise) return 0;
  const sides = exercise.perSide ? 2 : 1;
  const sideSwitch = exercise.perSide ? 10 : 0;
  const tempo = repTempoSeconds(exercise);
  if (exercise.type === 'hold') {
    const sec = Number.isFinite(overrideValue) && overrideValue > 0 ? overrideValue : midpoint(exercise.targetSec);
    return Math.round(sec * sides + sideSwitch + 14);
  }
  if (exercise.type === 'reps_hold') {
    const reps = Number.isFinite(overrideValue) && overrideValue > 0 ? overrideValue : midpoint(exercise.targetReps);
    return Math.round(reps * tempo + (exercise.holdSec || 0) + sideSwitch + 14);
  }
  if (exercise.type === 'weighted') {
    const reps = Number.isFinite(overrideValue) && overrideValue > 0 ? overrideValue : midpoint(exercise.targetReps);
    return Math.round(reps * tempo * sides + sideSwitch + 24);
  }
  const reps = Number.isFinite(overrideValue) && overrideValue > 0 ? overrideValue : midpoint(exercise.targetReps);
  return Math.round(reps * tempo * sides + sideSwitch + 14);
};

// Seconds of actual work in one set, from the prescription alone.
const baseWorkSeconds = (exercise) => estimateSetSeconds(exercise);
const restSeconds = (exercise, timeBudgetMin = Infinity) => {
  const base = exercise.restSec ?? DEFAULT_REST_SEC;
  if (Number.isFinite(timeBudgetMin) && timeBudgetMin <= 18) {
    return Math.max(45, Math.round(base * 0.82));
  }
  return base;
};

// Your own pace: the median time from one logged set to the next (rest plus
// the next set), taken from the last few sessions of this exercise. Older
// history without set timestamps falls back to exercise time / sets.
export const getPersonalExerciseSecondsPerSet = (exerciseId, sessions = []) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const exercise = getExercise(canonicalId);
  if (exercise && isPracticeType(exercise.type)) return null;
  const samples = (Array.isArray(sessions) ? sessions : [])
    .slice()
    .sort((x, y) => sessionTimestamp(y) - sessionTimestamp(x))
    .flatMap((session) => {
      const entry = session.exercises?.find((item) => normalizeExerciseId(item.exerciseId) === canonicalId);
      if (!entry) return [];
      const sets = Array.isArray(entry.sets) ? entry.sets : [];
      const done = sets.filter((set) => set.completed && !set.skipped);
      const stamps = done.map((set) => Number(set.completedAt)).filter(Number.isFinite).sort((x, y) => x - y);
      if (stamps.length >= 2) {
        const gaps = stamps.slice(1).map((stamp, index) => (stamp - stamps[index]) / 1000)
          .filter((seconds) => seconds >= 8 && seconds <= 900);
        return gaps.length ? [median(gaps)] : [];
      }
      if (Number.isFinite(entry.durationMs) && entry.durationMs > 0 && sets.length && done.length === sets.length) {
        return [entry.durationMs / 1000 / sets.length];
      }
      return [];
    })
    .filter((seconds) => Number.isFinite(seconds) && seconds >= 8 && seconds <= 900)
    .slice(0, 6);

  if (!samples.length) return null;
  return { seconds: median(samples), sampleCount: samples.length };
};

export const estimateExerciseSeconds = (exercise, sets, timeBudgetMin = Infinity, sessions = []) => {
  if (!exercise || sets <= 0) return 0;
  if (isPracticeType(exercise.type)) {
    return Math.min(parseMin(exercise.durationMin), Number(timeBudgetMin) || Infinity) * 60;
  }
  const work = baseWorkSeconds(exercise);
  const base = sets * work + (sets - 1) * restSeconds(exercise, timeBudgetMin) + TRANSITION_SEC;
  const personal = getPersonalExerciseSecondsPerSet(exercise.id, sessions);
  if (!personal) return base;
  // Trust your own pace more with every session it is based on.
  const confidence = Math.min(0.85, 0.4 + (personal.sampleCount - 1) * 0.15);
  const own = work + (sets - 1) * personal.seconds + TRANSITION_SEC;
  return own * confidence + base * (1 - confidence);
};

// Seconds still to go in a running session: open sets of each exercise, at
// your own pace where it is known.
export const estimateRemainingSessionSeconds = (session, sessions = []) =>
  (session?.exercises || []).reduce((total, entry) => {
    const exercise = getExercise(entry.exerciseId);
    if (!exercise) return total;
    const open = (entry.sets || []).filter((set) => !set.completed).length;
    if (!open) return total;
    if (isPracticeType(exercise.type)) return total + (parseMin(entry.durationMin) || parseMin(exercise.durationMin)) * 60;
    const started = (entry.sets || []).some((set) => set.completed);
    if (!started) return total + estimateExerciseSeconds(exercise, open, Infinity, sessions);
    // Marginal cost of the open sets: no transition, every one after a rest.
    return total + estimateExerciseSeconds(exercise, open + 1, Infinity, sessions)
      - estimateExerciseSeconds(exercise, 1, Infinity, sessions);
  }, 0);

const resolveForEquipment = (originalId, equipment) => {
  const canonicalId = normalizeExerciseId(originalId);
  const original = getExercise(canonicalId);
  if (!original) return null;
  if (isExerciseEquipmentAvailable(canonicalId, equipment)) {
    return { id: canonicalId, originalId };
  }
  const alternatives = getExerciseAlternativeIds(canonicalId);
  for (const alternativeId of alternatives) {
    const alternative = getExercise(alternativeId);
    if (alternative && isExerciseEquipmentAvailable(alternative.id, equipment)) {
      return { id: alternative.id, originalId };
    }
  }
  return null;
};

const makeExerciseCandidate = (originalId, priority, enjoyment, equipment, mode, week, sessions = []) => {
  const resolved = resolveForEquipment(originalId, equipment);
  if (!resolved) return null;
  const exercise = getExercise(resolved.id);
  const deload = isDeloadWeek(week);
  const sets = modeSetCount(exercise, mode, deload);
  return {
    ...resolved,
    exercise,
    sets,
    baseSets: sets,
    priority,
    enjoyment,
    seconds: estimateExerciseSeconds(exercise, sets, Infinity, sessions),
  };
};

const candidateOrder = (a, b) =>
  a.priority - b.priority || b.enjoyment - a.enjoyment || a.exercise.name.localeCompare(b.exercise.name);

// Resolve a saved custom sequence against the current equipment inventory
// without applying a time limit or inflating its set count.
export const getEquipmentCompatibleExercisePlan = (exerciseIds, equipment, mode = 'full', week = 1) => {
  const used = new Set();
  const deload = isDeloadWeek(week);
  return (Array.isArray(exerciseIds) ? exerciseIds : [])
    .map((originalId) => resolveForEquipment(originalId, equipment))
    .filter((resolved) => {
      if (!resolved || used.has(resolved.id)) return false;
      used.add(resolved.id);
      return true;
    })
    .map((resolved) => {
      const exercise = getExercise(resolved.id);
      return {
        ...resolved,
        sets: modeSetCount(exercise, mode, deload),
      };
    });
};

const candidateToPlanItem = ({ id, originalId, sets }) => ({ id, originalId, sets });

export const estimateExercisePlanDuration = (exercisePlan, week, timeBudgetMin = Infinity, sessions = []) => {
  const plan = Array.isArray(exercisePlan) ? exercisePlan : [];
  const seconds = plan.reduce((total, item) => {
    const id = typeof item === 'string' ? item : item.id;
    const exercise = getExercise(id);
    const sets = typeof item === 'string' ? modeSetCount(exercise, 'full', isDeloadWeek(week)) : (item.sets || modeSetCount(exercise, 'full', isDeloadWeek(week)));
    return total + estimateExerciseSeconds(exercise, sets, timeBudgetMin, sessions);
  }, 0);
  return Math.round(seconds / 60);
};

// Return a complete plan, including substitutions and per-exercise set counts.
// This is the single source of truth for both the displayed estimate and session.
export const planWorkoutForTimeBudget = (workout, week, minutes, context = {}) => {
  if (!workout || !Array.isArray(workout.exercises)) {
    return { exercisePlan: [], exerciseIds: [], estimatedMinutes: 0, omitted: [], mode: getModeForTimeBudget(minutes), timeBudgetMin: Number(minutes) || 30 };
  }

  const budget = Math.max(10, Math.min(120, Number(minutes) || 30));
  const budgetSeconds = budget * 60;
  const targetSeconds = budgetSeconds * 0.94;
  const mode = getModeForTimeBudget(budget);
  const equipment = Array.isArray(context.equipment) ? context.equipment : loadSettings().equipment;
  const enjoyment = context.enjoyment || {};
  const ids = workout.exercises;
  const resolvedCandidates = ids.map((originalId, index) => makeExerciseCandidate(
    originalId,
    workout.priority?.[originalId] ?? index + 1,
    enjoyment[originalId] ?? 3,
    equipment,
    mode,
    week,
    context.sessions || [],
  )).filter(Boolean).sort(candidateOrder);
  const usedExerciseIds = new Set();
  const candidates = resolvedCandidates.filter((candidate) => {
    if (usedExerciseIds.has(candidate.id)) return false;
    usedExerciseIds.add(candidate.id);
    return true;
  });
  const omitted = ids.filter((id) => !candidates.some((candidate) => candidate.originalId === id));

  const isPractice = (candidate) => candidate.exercise.type === 'skill' || candidate.exercise.type === 'prehab';
  const practice = candidates.filter(isPractice);
  const strength = candidates.filter((candidate) => !isPractice(candidate));
  const selected = [];
  let usedSeconds = 0;

  // Put important skill / joint preparation first, then fill remaining time
  // with the strongest movement priorities. Short modes cap exercise count;
  // full mode preserves the whole template whenever it fits.
  const ordered = [...practice.sort(candidateOrder), ...strength.sort(candidateOrder)];
  const maxExercises = mode === 'extremely_short' ? 2 : mode === 'quick' ? 4 : Infinity;
  for (const candidate of ordered) {
    if (selected.length >= maxExercises) break;
    let candidateSeconds = candidate.seconds;
    if (isPractice(candidate) && selected.length === 0 && candidateSeconds > targetSeconds) {
      candidateSeconds = budgetSeconds;
    }
    if (selected.length && usedSeconds + candidateSeconds > targetSeconds) continue;
    if (!selected.length && candidateSeconds > targetSeconds) {
      // Always retain the highest-priority useful movement, but scale a long
      // skill block down to the user's actual budget.
      candidateSeconds = Math.min(candidateSeconds, budgetSeconds);
    }
    selected.push({ ...candidate, seconds: candidateSeconds });
    usedSeconds += candidateSeconds;
  }

  // Longer sessions can include complementary accessories that are not part
  // of the base template. Never add one if its requirements are unavailable.
  if (mode === 'full' && budget >= 45) {
    const optionalIds = OPTIONAL_WORKOUT_EXERCISES[workout.id] || [];
    const optional = optionalIds.map((id, index) => makeExerciseCandidate(
      id,
      100 + index,
      enjoyment[id] ?? 3,
      equipment,
      'full',
      week,
      context.sessions || [],
    )).filter((candidate) => candidate && !selected.some((item) => item.id === candidate.id));
    for (const candidate of optional) {
      if (selected.length >= ids.length + 3) break;
      if (usedSeconds + candidate.seconds > targetSeconds) continue;
      selected.push(candidate);
      usedSeconds += candidate.seconds;
    }
  }

  // When there is still room, build volume by adding sets to priority strength
  // movements. Cap increases to avoid runaway volume even on 90–120 min budgets.
  if (mode === 'full' && budget >= 40) {
    const maxBonusSets = budget >= 70 ? 3 : 2;
    let changed = true;
    while (changed) {
      changed = false;
      for (const candidate of selected.filter((item) => !isPractice(item) && item.sets < Math.min(6, item.baseSets + maxBonusSets))) {
        const nextSets = candidate.sets + 1;
        const nextSeconds = estimateExerciseSeconds(candidate.exercise, nextSets, Infinity, context.sessions || []);
        const delta = nextSeconds - candidate.seconds;
        if (usedSeconds + delta <= targetSeconds) {
          candidate.sets = nextSets;
          candidate.seconds = nextSeconds;
          usedSeconds += delta;
          changed = true;
        }
      }
    }
  }

  selected.sort(candidateOrder);
  const exercisePlan = selected.map(candidateToPlanItem);
  const exerciseIds = exercisePlan.map((item) => item.id);
  return {
    exercisePlan,
    exerciseIds,
    estimatedMinutes: Math.round(usedSeconds / 60),
    omitted,
    mode,
    timeBudgetMin: budget,
  };
};

// Backwards-compatible convenience API used by older components and checks.
export const getExercisesForTimeBudget = (workout, week, minutes, context = {}) =>
  planWorkoutForTimeBudget(workout, week, minutes, context).exerciseIds;

export const estimateExercisesDuration = (exerciseIds, week, minutes) => {
  const mode = getModeForTimeBudget(minutes);
  const budget = Math.max(10, Math.min(120, Number(minutes) || 30));
  const total = (exerciseIds || []).reduce((sum, id) => {
    const exercise = getExercise(id);
    return sum + estimateExerciseSeconds(exercise, modeSetCount(exercise, mode, isDeloadWeek(week)), budget);
  }, 0);
  return Math.round(total / 60);
};

// Apply a selected load to the current set and every remaining set of the same
// exercise. Completed sets preserve their historical load; editing a completed
// set affects only that set.
export const applyLoadToExerciseSets = (exercise, setIndex, weight) => {
  if (!exercise || !Array.isArray(exercise.sets)) return exercise;
  const target = exercise.sets[setIndex];
  if (!target) return exercise;
  const updatePending = !target.completed && !target.skipped;
  return {
    ...exercise,
    sets: exercise.sets.map((set, index) => {
      if (index === setIndex || (updatePending && !set.completed && !set.skipped)) {
        return { ...set, weight };
      }
      return set;
    }),
  };
};


export const getModeForTimeBudget = (minutes) => {
  const budget = Number(minutes) || 30;
  if (budget <= 15) return 'extremely_short';
  if (budget <= 30) return 'quick';
  return 'full';
};

// ── Previous performance ─────────────────────────────────────────────────────
export const sessionsForExercise = (exerciseId, sessions) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  return sessions
    .filter((s) => s.exercises.some((e) => normalizeExerciseId(e.exerciseId) === canonicalId))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
};

export const getPreviousSets = (exerciseId, sessions) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const list = sessionsForExercise(canonicalId, sessions);
  if (!list.length) return null;
  const last = list[list.length - 1];
  const entry = last.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId);
  return entry ? entry.sets.filter((x) => x.completed) : null;
};

// ── Personal records ────────────────────────────────────────────────────────
export const getPersonalRecord = (exerciseId, sessions) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const ex = getExercise(canonicalId);
  let best = null;
  sessionsForExercise(canonicalId, sessions).forEach((s) => {
    const entry = s.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId);
    if (!entry) return;
    entry.sets.forEach((set) => {
      if (!set.completed || set.skipped) return;
      const metric = setMetric(set, ex?.type || entry.type);
      if (metric && isBetterMetric(metric, best)) best = metric;
    });
  });
  return best;
};

// ── Progression logic ────────────────────────────────────────────────────────
// Double progression: work inside the rep (or hold) range until every working
// set reaches the top with effort to spare, then make it harder (load, level
// or reps). Only sessions at the same progression level are compared, so
// moving from Tuck to Advanced Tuck starts a fresh baseline.
const STALE_HISTORY_DAYS = 14;

const workingSets = (entry) => (entry?.sets || []).filter((set) => set.completed && !set.skipped);

// The level a session was trained at: the most common logged progression.
const entryLevel = (entry) => {
  const counts = new Map();
  workingSets(entry).forEach((set) => {
    const level = set.progression || entry.progression;
    if (level) counts.set(level, (counts.get(level) || 0) + 1);
  });
  let best = null;
  counts.forEach((count, level) => { if (!best || count > counts.get(best)) best = level; });
  return best || entry?.progression || null;
};

// Which number a set is judged on, and the range it should land in.
const progressionMetric = (ex) => {
  if (ex.type === 'hold') return { field: 'hold', range: ex.targetSec, step: 2, unit: 's', read: (set) => set.actualSec };
  if (!ex.targetReps) return null;
  return { field: 'reps', range: ex.targetReps, step: 1, unit: '', read: (set) => set.actualReps };
};

const isMaxEffort = (set) => String(set.rpe) === '10' || String(set.rir) === '0';

// Summary of the most recent session at the given (or latest) level.
const analyzeExerciseHistory = (exerciseId, sessions, level = undefined) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const ex = getExercise(canonicalId);
  if (!ex || isPracticeType(ex.type)) return null;
  const metric = progressionMetric(ex);
  if (!metric) return null;
  const history = sessionsForExercise(canonicalId, sessions)
    .map((session) => ({ session, entry: session.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId) }))
    .filter(({ entry }) => workingSets(entry).some((set) => metric.read(set) != null));
  if (!history.length) return null;
  const latest = history[history.length - 1];
  const lastLevel = entryLevel(latest.entry);
  const wantLevel = level === undefined ? lastLevel : level;
  const sameLevel = history.filter(({ entry }) => (entryLevel(entry) || null) === (wantLevel || null));
  const pick = sameLevel.length ? sameLevel[sameLevel.length - 1] : null;
  if (!pick) return { ex, metric, lastLevel, sessionsAtLevel: 0 };

  const sets = workingSets(pick.entry).filter((set) => metric.read(set) != null);
  const values = sets.map(metric.read);
  const [lo, hi] = [metric.range[0], metric.range[1] ?? metric.range[0]];
  const loads = sets.map((set) => Number(set.weight)).filter(Number.isFinite).sort((x, y) => x - y);
  return {
    ex,
    metric,
    lo,
    hi,
    sets,
    values,
    lastLevel,
    level: wantLevel,
    sessionsAtLevel: sameLevel.length,
    date: pick.session.date,
    load: loads.length ? loads[Math.floor((loads.length - 1) / 2)] : 0,
    allTop: values.length >= Math.min(2, ex.sets || 2) && values.every((v) => v >= hi) && !sets.some(isMaxEffort),
    allInRange: values.every((v) => v >= lo),
    mostlyShort: values.filter((v) => v < lo).length / values.length >= 0.5 || sets.filter(isMaxEffort).length / sets.length > 0.5,
  };
};

export const getProgressionStatus = (exerciseId, sessions) => {
  const ex = getExercise(exerciseId);
  if (!ex) return { status: 'new', message: '' };
  const count = sessionsForExercise(exerciseId, sessions).length;
  const analysis = analyzeExerciseHistory(exerciseId, sessions);
  if (!analysis || !analysis.values?.length) {
    return { status: 'new', message: count ? 'Baseline established. Keep logging.' : 'No data yet — log this exercise to start tracking.' };
  }
  if (analysis.allTop) {
    return { status: 'earned', message: 'Every working set reached the top of the range. Time to make it harder.' };
  }
  if (analysis.allInRange) {
    return { status: 'on_track', message: 'All sets in range. Push the weaker sets toward the top.' };
  }
  return { status: 'building', message: 'Still building. Focus on quality reps and consistency.' };
};

const roundTo125 = (value) => Math.max(0, Math.round(value / 1.25) * 1.25);
const formatKg = (value) => String(Number(value.toFixed(2)));

// Next targets per set: each set climbs one step toward the top of the range.
const nextSetTargets = (analysis) => analysis.values.map((value) =>
  Math.min(analysis.hi, Math.max(analysis.lo, value + analysis.metric.step)));

// options.level: the progression level currently selected for this exercise.
export const getRepRecommendation = (exerciseId, sessions, week, programId, options = {}) => {
  const ex = getExercise(exerciseId);
  if (!ex || isPracticeType(ex.type) || (!ex.targetReps && !ex.targetSec)) return null;
  const levels = ex.progressionLevels || [];
  const chosenLevel = options.level || null;
  const latest = analyzeExerciseHistory(exerciseId, sessions);
  if (!latest) return null;
  const analysis = chosenLevel && chosenLevel !== latest.lastLevel
    ? analyzeExerciseHistory(exerciseId, sessions, chosenLevel)
    : latest;
  const { metric } = latest;
  const unit = metric.unit;
  const range = `${metric.range[0]}–${metric.range[1] ?? metric.range[0]}${unit}`;

  if (isDeloadWeek(week, programId)) {
    return { text: 'Deload — match last load, fewer sets. No new maxes.' };
  }
  const phaseKey = getPhaseForWeek(week, programId).key;
  if (phaseKey === 'comparison' || phaseKey === 'test') {
    if (ex.type === 'weighted') return { text: 'Test week — go for a max load at the target reps. Full recovery between sets.' };
    if (ex.type === 'hold' || ex.type === 'reps_hold') return { text: 'Test week — attempt a max hold with full recovery. Compare to week 1.' };
    return { text: 'Test week — go for a rep PR with full recovery between sets.' };
  }

  // A level you have not trained yet: no baseline, start safely in range.
  if (!analysis.values?.length) {
    const harder = levels.indexOf(chosenLevel) > levels.indexOf(latest.lastLevel);
    return {
      text: harder
        ? `New level — start at ${metric.range[0]}${unit} and own the range (${range}).`
        : `Aim for the top of the range (${range}) at this level.`,
    };
  }

  const daysSince = (Date.now() - new Date(analysis.date).getTime()) / 86400000;
  if (Number.isFinite(daysSince) && daysSince > STALE_HISTORY_DAYS) {
    return {
      text: `${Math.round(daysSince)} days since last time — repeat ${analysis.values.join(' · ')}${unit} before pushing.`,
      ...(ex.type === 'weighted' ? { weight: analysis.load } : {}),
    };
  }

  const targets = nextSetTargets(analysis);
  const field = metric.field;
  const targetText = `${targets.join(' · ')}${unit}`;
  const minVal = Math.min(...analysis.values);
  const maxVal = Math.max(...analysis.values);
  const extremeOver = minVal >= analysis.hi + Math.max(4, Math.round(analysis.hi * 0.5));
  const extremeUnder = maxVal < Math.max(1, Math.floor(analysis.lo * 0.6));
  const highDropoff = analysis.values.length >= 2 && (maxVal - minVal) >= Math.max(4, Math.round(analysis.hi * 0.5));
  const nextProgEx = getAdjacentProgressionExercise(exerciseId, 1);
  const prevProgEx = getAdjacentProgressionExercise(exerciseId, -1);

  if (phaseKey === 'consolidation' && analysis.allTop) {
    return { text: 'Consolidation — hold this level and keep every rep clean.', targets: analysis.values, field, grade: 'solid' };
  }

  if (ex.type === 'weighted') {
    const load = analysis.load;
    if (extremeOver && analysis.allTop) {
      const jump = load < 10 ? 2.5 : 5;
      const next = Number((load + jump).toFixed(2));
      return { text: `Way above range (${minVal}+). Jump to +${formatKg(next)} kg and rebuild from ${analysis.lo}.`, weight: next, grade: 'elite' };
    }
    if (analysis.allTop) {
      const next = Number((load + (load < 10 ? 1.25 : 2.5)).toFixed(2));
      return { text: `Every set hit ${analysis.hi}. Go +${formatKg(next)} kg and start at ${analysis.lo}.`, weight: next, grade: 'strong' };
    }
    if (extremeUnder && load > 0) {
      const lighter = roundTo125(load * 0.85);
      return { text: `Far below target (${range}). Drop to +${formatKg(lighter)} kg for clean reps.`, weight: lighter, grade: 'caution' };
    }
    if (analysis.mostlyShort && load > 0) {
      const lighter = roundTo125(load * 0.9);
      return { text: `Reps fell short. Drop to +${formatKg(lighter)} kg and build back to ${range}.`, weight: lighter, grade: 'caution' };
    }
    if (highDropoff) {
      return { text: `Big drop-off (${maxVal} → ${minVal}${unit}). Pace set 1 and take full rest · aim ${targetText}.`, weight: load, targets, field, grade: 'caution' };
    }
    if (load <= 0) return { text: `Aim ${targetText} (last ${analysis.values.join(' · ')}).`, targets, field, grade: 'building' };
    return { text: `Stay at +${formatKg(load)} kg · aim ${targetText}.`, weight: load, targets, field, grade: 'solid' };
  }

  const levelIndex = levels.indexOf(analysis.level);
  if (analysis.allTop) {
    if (nextProgEx) {
      return { text: `Every set hit the top. Move up to ${nextProgEx.name} next.`, nextExerciseId: nextProgEx.id, grade: 'elite' };
    }
    if (levelIndex >= 0 && levelIndex < levels.length - 1) {
      return { text: `Every set hit the top. Try ${levels[levelIndex + 1]} next.`, grade: 'elite' };
    }
    return ex.type === 'hold'
      ? { text: `Every hold reached ${analysis.hi}s. Add 2–3s or a harder variation.`, grade: 'strong' }
      : { text: `Every set hit ${analysis.hi}. Add a rep, slow the tempo or a harder variation.`, grade: 'strong' };
  }
  if (extremeUnder || analysis.mostlyShort) {
    if (prevProgEx) {
      return { text: `Fell short of ${range}. Step back to ${prevProgEx.name} to work inside the range.`, prevExerciseId: prevProgEx.id, grade: 'caution' };
    }
    if (levelIndex > 0) {
      return { text: `Fell short of ${range}. Use ${levels[levelIndex - 1]} to work inside the range.`, grade: 'caution' };
    }
    return { text: `Fell short of ${range}. Rest a little longer and aim ${targetText}.`, targets, field, grade: 'caution' };
  }
  if (highDropoff) {
    return { text: `Big drop-off (${maxVal} → ${minVal}${unit}). Pace set 1 and rest fully · aim ${targetText}.`, targets, field, grade: 'caution' };
  }
  return { text: `Aim ${targetText} (last ${analysis.values.join(' · ')}${unit}).`, targets, field, grade: 'solid' };
};

// ── Formatting helpers ──────────────────────────────────────────────────────
export const formatTarget = (ex) => {
  if (ex.type === 'skill' || ex.type === 'prehab') return `${ex.durationMin} min`;
  if (ex.type === 'hold') return `${ex.targetSec[0]}–${ex.targetSec[1]} sec`;
  if (ex.type === 'weighted') return `${ex.targetReps[0]}–${ex.targetReps[1]} reps`;
  if (ex.type === 'reps_hold') return `${ex.targetReps[0]} reps + ${ex.holdSec}s hold`;
  return `${ex.targetReps[0]}–${ex.targetReps[1]} reps${ex.perSide ? ' / side' : ''}`;
};

export const formatSetResult = (set, type, opts = {}) => {
  if (!set || !set.completed) return '—';
  const prog = (!opts.hideProgression && set.progression) ? `${set.progression} · ` : '';
  if (type === 'weighted') return `${prog}+${set.weight ?? 0}kg × ${set.actualReps ?? 0}`;
  if (type === 'hold') return `${prog}${set.actualSec ?? 0}s`;
  if (type === 'reps_hold') return `${prog}${set.actualReps ?? 0} + ${set.actualSec ?? 0}s`;
  return `${prog}${set.actualReps ?? 0}`;
};

export const formatRest = (sec) => {
  if (!sec) return '';
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s ? `${m}:${String(s).padStart(2, '0')}` : `${m} min`;
  }
  return `${sec}s`;
};

// Compact duration label, e.g. "32m" or "1h 5m"
export const formatDuration = (sec) => {
  if (sec == null) return '';
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return `${r}s`;
};

// Clock-style label from milliseconds, e.g. "32:14" or "1:05:02"
export const formatClock = (ms) => {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(r).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

// ── Metric extraction (shared by PR / recent-best / trend) ───────────────────
// One metric per set, shared by records, recent best and trends.
// Loaded sets rank by load first, then reps, so +10 kg × 8 beats +10 kg × 3.
// A logged 0 kg on a bodyweight exercise is ignored instead of hiding the reps.
const setMetric = (set, type) => {
  const weight = Number(set.weight);
  const loaded = Number.isFinite(weight) && (type === 'weighted' ? set.weight != null : weight > 0);
  if (loaded && set.actualReps != null) {
    return {
      value: weight,
      reps: set.actualReps,
      label: weight > 0 ? `+${weight} kg × ${set.actualReps}` : `${set.actualReps} reps`,
    };
  }
  if (type === 'weighted') {
    if (set.actualReps == null) return null;
    return { value: 0, reps: set.actualReps, label: `${set.actualReps} reps` };
  }
  if (type === 'hold' || type === 'reps_hold' || type === 'skill' || type === 'prehab') {
    if (set.actualSec == null || set.actualSec <= 0) return null;
    return { value: set.actualSec, label: `${set.actualSec}s` };
  }
  if (set.actualReps == null) return null;
  return { value: set.actualReps, label: `${set.actualReps} reps` };
};

const isBetterMetric = (candidate, best) => {
  if (!best) return true;
  if (candidate.value !== best.value) return candidate.value > best.value;
  return (candidate.reps ?? 0) > (best.reps ?? 0);
};

// ── Last performance (most recent session, performed sets only) ──────────────
export const getLastPerformance = (exerciseId, sessions) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const list = sessionsForExercise(canonicalId, sessions);
  if (!list.length) return null;
  const last = list[list.length - 1];
  const entry = last.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId);
  if (!entry) return null;
  const done = entry.sets.filter((x) => x.completed && !x.skipped);
  if (!done.length) return null;
  return { date: last.date, sets: done, type: entry.type };
};

export const formatLastPerformance = (sets, type) => {
  if (!sets || !sets.length) return null;
  if (type === 'skill' || type === 'prehab') {
    // A practice block logs time spent, optionally a best hold. Never "0".
    const best = Math.max(0, ...sets.map((s) => Number(s.actualSec) || 0));
    return best > 0 ? `Best ${best}s` : 'Done';
  }
  if (type === 'weighted') {
    const w = sets[0].weight ?? 0;
    const reps = sets.map((s) => s.actualReps ?? 0).join(' / ');
    return w > 0 ? `+${w} kg, ${reps}` : `${reps} reps`;
  }
  if (type === 'hold') return sets.map((s) => `${s.actualSec ?? 0}s`).join(' / ');
  if (type === 'reps_hold') return sets.map((s) => `${s.actualReps ?? 0}+${s.actualSec ?? 0}s`).join(' / ');
  return sets.map((s) => `${s.actualReps ?? 0}`).join(' / ');
};

// ── Recent best (best metric in the last n sessions) ──────────────────────────
export const getRecentBest = (exerciseId, sessions, n = 3) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const ex = getExercise(canonicalId);
  if (!ex) return null;
  const list = sessionsForExercise(canonicalId, sessions).slice(-n);
  let best = null;
  list.forEach((s) => {
    const entry = s.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId);
    if (!entry) return;
    entry.sets.forEach((set) => {
      if (!set.completed || set.skipped) return;
      const m = setMetric(set, ex.type);
      if (m && isBetterMetric(m, best)) best = m;
    });
  });
  return best;
};

// ── Training statistics ──────────────────────────────────────────────────────
export const getTrainingStats = (sessions) => {
  const total = sessions.length;
  const totalSets = sessions.reduce(
    (n, s) => n + s.exercises.reduce((m, e) => m + e.sets.filter((x) => x.completed && !x.skipped).length, 0),
    0
  );
  const now = Date.now();
  const last7 = sessions.filter((s) => new Date(s.date).getTime() >= now - 7 * 86400000).length;
  let avgPerWeek = 0;
  if (total > 0) {
    const first = Math.min(...sessions.map((s) => new Date(s.date).getTime()));
    const weeks = Math.max(1, (now - first) / (7 * 86400000));
    avgPerWeek = total / weeks;
  }
  return { total, totalSets, last7, avgPerWeek };
};

// ── Progress over time (best metric per session) ─────────────────────────────
export const getExerciseTrend = (exerciseId, sessions) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const ex = getExercise(canonicalId);
  if (!ex) return [];
  return sessionsForExercise(canonicalId, sessions)
    .map((s) => {
      const entry = s.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId);
      if (!entry) return null;
      let best = null;
      entry.sets.forEach((set) => {
        if (!set.completed || set.skipped) return;
        const m = setMetric(set, ex.type);
        if (!m) return;
        if (best == null || m.value > best) best = m.value;
      });
      if (best == null) return null;
      return { date: s.date, value: best };
    })
    .filter(Boolean);
};

// ── Calendar + cycle helpers (Progress dashboard) ──────────────────────────
export const startOfWeek = (date = new Date()) => {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // 0 = Monday
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - day);
  return d;
};
export const isSameDay = (a, b) => a.toDateString() === b.toDateString();

export const getWeekSessions = (sessions, week) => sessions.filter((s) => s.week === week);

export const getWeekSummary = (sessions, week) => {
  const ws = getWeekSessions(sessions, week);
  const workouts = ws.length;
  const sets = ws.reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets.filter((x) => x.completed && !x.skipped).length, 0), 0);
  const durationSec = ws.reduce((n, s) => n + (s.durationSec || 0), 0);
  return { workouts, sets, durationSec };
};

export const getCycleWeeks = (sessions, currentWeek, programId) => {
  const cycleSessions = getCurrentCycleSessions(sessions, programId);
  return getWeeks(programId).map((w) => ({ week: w.week, phase: w.phase, isCurrent: w.week === currentWeek, ...getWeekSummary(cycleSessions, w.week) }));
};

export const plannedPerWeek = (programId) => getSchedule(programId).filter((d) => !d.rest).length;

export const getCycleConsistency = (sessions, currentWeek, programId) => {
  const programSessions = getCurrentCycleSessions(sessions, programId);
  const ppw = plannedPerWeek(programId);
  const byWeek = [];
  let completed = 0, planned = 0;
  for (let w = 1; w <= 8; w++) {
    const done = getCompletedWorkoutIdsForWeek(programSessions, w, programId).size;
    byWeek.push({ week: w, completed: done, planned: ppw });
    if (w <= currentWeek) { completed += done; planned += ppw; }
  }
  const percent = planned ? Math.round((completed / planned) * 100) : 0;
  return { completed, planned, percent, byWeek, plannedPerWeek: ppw };
};

export const getAllPersonalRecords = (sessions) => {
  const exerciseIds = [...new Set((sessions || []).flatMap((session) =>
    (session.exercises || []).map((entry) => normalizeExerciseId(entry.exerciseId)).filter(Boolean)
  ))];

  return exerciseIds
    .map((exerciseId) => {
      const ex = getExercise(exerciseId);
      if (!ex) return null;
      const list = sessionsForExercise(exerciseId, sessions);
      let best = null;
      list.forEach((session) => {
        const entry = session.exercises.find((item) => normalizeExerciseId(item.exerciseId) === exerciseId);
        if (!entry) return;
        entry.sets.forEach((set) => {
          if (!set.completed || set.skipped) return;
          const metric = setMetric(set, ex.type);
          if (metric && isBetterMetric(metric, best)) best = { ...metric, date: session.date };
        });
      });
      if (!best) return null;
      return {
        exerciseId: ex.id,
        name: ex.name,
        category: ex.category,
        type: ex.type,
        visualId: ex.visualId,
        record: best,
      };
    })
    .filter(Boolean);
};

export const countPersonalRecords = (sessions) => getAllPersonalRecords(sessions).length;

// ── Program-scoped helpers (phase switching + completion) ─────────────────────
export const getProgramSessions = (sessions, programId) => {
  const ids = new Set(Object.keys(getProgramWorkouts(programId)));
  return sessions.filter((session) =>
    ids.has(session.workoutId) && (!session.programId || session.programId === programId)
  );
};

// A cycle week should require exposure to most of the program, not perfect
// attendance. Requiring 60% of distinct planned workouts keeps variety while
// avoiding the old all-or-nothing rule that could stall a user after one miss.
// A workout needs at least two completed working sets to count as program exposure;
// shorter skill-only practice still counts in daily activity, just not phase credit.
export const getRequiredWorkoutsPerWeek = (programId) => {
  const planned = plannedPerWeek(programId);
  return planned ? Math.max(1, Math.ceil(planned * 0.6)) : 0;
};

export const getCurrentCycleSessions = (sessions, programId) => {
  const programSessions = getProgramSessions(sessions, programId)
    .slice()
    .sort((a, b) => new Date(a.startedAt || a.date || a.finishedAt || 0) - new Date(b.startedAt || b.date || b.finishedAt || 0));
  const cycleStartAt = loadCycleStartAt(programId);
  if (cycleStartAt) {
    const cycleStartMs = new Date(cycleStartAt).getTime();
    if (Number.isFinite(cycleStartMs)) {
      return programSessions.filter((session) => {
        const sessionDate = new Date(session.startedAt || session.date || session.finishedAt || 0).getTime();
        return Number.isFinite(sessionDate) && sessionDate >= cycleStartMs;
      });
    }
  }

  // If an older install has reset the selector to Week 1 but has not
  // logged a new Week 1 session yet, do not display the previous Week 8 as
  // though it belongs to the new cycle.
  if (loadCurrentWeek(programId) === 1) {
    let lastWeekEight = -1;
    for (let index = 0; index < programSessions.length; index += 1) {
      if (Number(programSessions[index].week) === 8) lastWeekEight = index;
    }
    const hasWeekOneAfterReset = lastWeekEight >= 0
      && programSessions.slice(lastWeekEight + 1).some((session) => Number(session.week) === 1);
    if (lastWeekEight >= 0 && !hasWeekOneAfterReset) return [];
  }

  // Older installs may have workout history from a previous cycle but no
  // saved cycle-start timestamp. Detect the latest week-number reset (e.g.
  // Week 8 -> Week 1) so old cycle data cannot leak into the new overview.
  let latestCycleStart = 0;
  for (let index = 1; index < programSessions.length; index += 1) {
    const previousWeek = Number(programSessions[index - 1].week);
    const nextWeek = Number(programSessions[index].week);
    if (Number.isFinite(previousWeek) && Number.isFinite(nextWeek) && previousWeek >= 7 && nextWeek === 1) {
      latestCycleStart = index;
    }
  }
  return programSessions.slice(latestCycleStart);
};

const getCompletedWorkoutIdsForWeek = (sessions, week, programId) => {
  const plannedIds = new Set(getSchedule(programId).filter((day) => day.workoutId).map((day) => day.workoutId));
  return new Set(getCurrentCycleSessions(sessions, programId)
    .filter((session) => session.week === week && plannedIds.has(session.workoutId))
    .filter((session) => session.exercises?.reduce((count, exercise) =>
      count + (exercise.sets?.filter((set) => set.completed && !set.skipped).length || 0), 0
    ) >= 2)
    .map((session) => session.workoutId));
};

const hasProgramPatternCoverage = (completedWorkoutIds, programId) => {
  const requiredCategories = new Set(getSchedule(programId)
    .filter((day) => day.workoutId)
    .map((day) => getWorkout(day.workoutId)?.category)
    .filter(Boolean));
  const completedCategories = new Set([...completedWorkoutIds]
    .map((id) => getWorkout(id)?.category)
    .filter(Boolean));
  return [...requiredCategories].every((category) => completedCategories.has(category));
};

// Week 8 is considered complete once the athlete has trained a broad enough
// sample of the program. Repeating one workout cannot satisfy the requirement.
export const getPhaseCompletion = (sessions, currentWeek, programId) => {
  if (currentWeek < 8) return null;
  const required = getRequiredWorkoutsPerWeek(programId);
  const completedIds = getCompletedWorkoutIdsForWeek(sessions, 8, programId);
  if (required > 0 && completedIds.size >= required && hasProgramPatternCoverage(completedIds, programId)) {
    return {
      complete: true,
      plannedPerWeek: plannedPerWeek(programId),
      requiredWorkouts: required,
      completedWorkouts: completedIds.size,
    };
  }
  return null;
};

// Advance when the user has completed enough distinct sessions to experience
// the program's main training patterns. One missed workout no longer freezes
// the cycle, and duplicate sessions of the same type do not count as variety.
export const maybeAdvanceWeek = (sessions, programId) => {
  const pid = programId || getActiveProgramId();
  const currentWeek = loadCurrentWeek(pid);
  if (currentWeek >= 8) return { week: currentWeek, advanced: false };
  const required = getRequiredWorkoutsPerWeek(pid);
  if (!required) return { week: currentWeek, advanced: false };
  const completedIds = getCompletedWorkoutIdsForWeek(sessions, currentWeek, pid);
  if (completedIds.size >= required && hasProgramPatternCoverage(completedIds, pid)) {
    const next = currentWeek + 1;
    saveCurrentWeek(next, pid);
    return { week: next, advanced: true, completedWorkouts: completedIds.size, requiredWorkouts: required };
  }
  return { week: currentWeek, advanced: false, completedWorkouts: completedIds.size, requiredWorkouts: required };
};

// Notable improvements: compare early (first session) vs late (last session) best metric.
export const getProgramImprovements = (sessions, programId) => {
  const programSessions = getProgramSessions(sessions, programId).slice().sort(
    (a, b) => new Date(a.date || a.startedAt || a.finishedAt || 0) - new Date(b.date || b.startedAt || b.finishedAt || 0)
  );
  const exerciseIds = [...new Set(programSessions.flatMap((session) =>
    (session.exercises || []).map((entry) => normalizeExerciseId(entry.exerciseId)).filter(Boolean)
  ))];
  const out = [];

  exerciseIds.forEach((exerciseId) => {
    const ex = getExercise(exerciseId);
    if (!ex) return;
    const list = sessionsForExercise(exerciseId, programSessions);
    if (list.length < 2) return;
    const firstSession = list[0];
    const lastSession = list[list.length - 1];
    const bestOf = (session) => {
      const entry = session.exercises.find((item) => normalizeExerciseId(item.exerciseId) === exerciseId);
      if (!entry) return null;
      let best = null;
      entry.sets.forEach((set) => {
        if (!set.completed || set.skipped) return;
        const metric = setMetric(set, ex.type);
        if (!metric) return;
        if (best == null || metric.value > best) best = metric.value;
      });
      return best;
    };
    const from = bestOf(firstSession);
    const to = bestOf(lastSession);
    if (from == null || to == null) return;
    const delta = to - from;
    if (delta <= 0) return;
    const unit = ex.type === 'weighted' ? 'kg' : (ex.type === 'hold' || ex.type === 'reps_hold') ? 's' : 'reps';
    out.push({
      exerciseId: ex.id,
      name: ex.name,
      category: ex.category,
      visualId: ex.visualId,
      from,
      to,
      delta,
      unit,
      type: ex.type,
    });
  });
  return out.sort((a, b) => b.delta - a.delta).slice(0, 4);
};


export const isSkillType = (type) => type === 'skill' || type === 'prehab';

export const missingFields = (type, set = {}) => {
  const missing = [];
  if (['reps', 'weighted', 'reps_hold'].includes(type) && set.actualReps == null) missing.push('reps');
  if (['hold', 'reps_hold'].includes(type) && set.actualSec == null) missing.push('hold');
  if (type === 'weighted' && set.weight == null) missing.push('weight');
  return missing;
};

// ── Post-Set Form & Tendon Tags ──────────────────────────────────────────────
export const SET_TAGS = [
  { id: 'clean', label: 'Clean line', kind: 'form' },
  { id: 'grind', label: 'Grind', kind: 'form' },
  { id: 'grip', label: 'Grip failed', kind: 'form' },
  { id: 'wrist', label: 'Wrist tight', kind: 'tendon' },
  { id: 'elbow', label: 'Elbow tweak', kind: 'tendon' },
  { id: 'shoulder', label: 'Shoulder tight', kind: 'tendon' },
];

const SET_TAG_MAP = Object.fromEntries(SET_TAGS.map((tag) => [tag.id, tag]));

export const getSetTagMeta = (id) => SET_TAG_MAP[id] || null;

// Unique tags logged across an exercise's completed sets (ordered canonically).
export const collectExerciseSetTags = (sets = []) => {
  const seen = new Set();
  (sets || []).forEach((set) => {
    if (!Array.isArray(set?.tags)) return;
    set.tags.forEach((tag) => {
      if (SET_TAG_MAP[tag]) seen.add(tag);
    });
  });
  return SET_TAGS.filter((tag) => seen.has(tag.id));
};

// ── Weak-Link, Push/Pull Balance & Tendon Health Insights ────────────────────
const STRAIGHT_ARM_IDS = new Set([
  'hs_wall_back', 'hs_wall_chest', 'hs_freestanding',
  'pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full',
  'fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full',
  'ring_support_hold', 'pppu',
]);

const REAR_DELT_IDS = new Set([
  'band_facepull', 'rear_delt_ring_rows', 'ring_rear_delt_flyes',
  'prone_w_raise', 'prone_ytw', 'wall_slide',
]);

const pickAvailableFinisher = (candidates, equipment, excludeIds = new Set()) => {
  for (const id of candidates) {
    const canonical = normalizeExerciseId(id);
    if (excludeIds.has(canonical)) continue;
    const ex = getExercise(canonical);
    if (!ex) continue;
    if (!equipment?.length || isExerciseEquipmentAvailable(canonical, equipment)) {
      return ex;
    }
  }
  return null;
};

export const getBalanceInsights = (
  sessions = [],
  { equipment = null, activeSession = null, nowMs = Date.now(), windowDays = 14 } = {},
) => {
  const ownedEquipment = equipment || loadSettings().equipment || [];
  const cutoff = nowMs - windowDays * 86400000;
  const combined = [...(sessions || [])];
  if (activeSession) {
    combined.push({ ...activeSession, date: activeSession.date || new Date(nowMs).toISOString(), _isActive: true });
  }

  const recent = combined.filter((s) => {
    const ts = new Date(s.date || s.finishedAt || s.startedAt || 0).getTime();
    return Number.isFinite(ts) && ts >= cutoff;
  });

  const byCat = { push: 0, pull: 0, legs: 0, core: 0, skill: 0, prehab: 0 };
  let rearDeltSets = 0;
  let straightArmSessions = 0;
  let prehabSessions = 0;
  const tendonMap = new Map(); // tagId -> { id, label, count, exercises: Set<string> }

  const activeDoneIds = new Set();
  if (activeSession) {
    (activeSession.exercises || []).forEach((entry) => {
      const done = (entry.sets || []).some((s) => s.completed && !s.skipped);
      if (done) activeDoneIds.add(normalizeExerciseId(entry.exerciseId));
    });
  }

  recent.forEach((session) => {
    let hadStraightArm = false;
    let hadPrehab = false;
    (session.exercises || []).forEach((entry) => {
      const id = normalizeExerciseId(entry.exerciseId);
      const ex = getExercise(id);
      const cat = entry.category || ex?.category;
      const doneSets = (entry.sets || []).filter((s) => s.completed && !s.skipped);
      if (!doneSets.length) return;

      if (cat && cat in byCat) byCat[cat] += doneSets.length;
      if (STRAIGHT_ARM_IDS.has(id)) hadStraightArm = true;
      if (cat === 'prehab' || id === 'wrist_prehab' || id === 'wall_slide' || id === 'prone_ytw') hadPrehab = true;
      if (REAR_DELT_IDS.has(id)) rearDeltSets += doneSets.length;

      doneSets.forEach((set) => {
        (set.tags || []).forEach((tagId) => {
          const meta = SET_TAG_MAP[tagId];
          if (!meta || meta.kind !== 'tendon') return;
          if (!tendonMap.has(tagId)) {
            tendonMap.set(tagId, { id: tagId, label: meta.label, count: 0, exercises: new Set() });
          }
          const rec = tendonMap.get(tagId);
          rec.count += 1;
          rec.exercises.add(entry.name || ex?.name || id);
        });
      });
    });
    if (hadStraightArm) straightArmSessions += 1;
    if (hadPrehab) prehabSessions += 1;
  });

  const tendonSignals = [...tendonMap.values()]
    .map((item) => ({ ...item, exercises: [...item.exercises] }))
    .sort((a, b) => b.count - a.count);

  const pushSets = byCat.push;
  const pullSets = byCat.pull;
  const ratio = pullSets > 0 ? Number((pushSets / pullSets).toFixed(2)) : (pushSets > 0 ? null : 1);
  const enoughData = recent.length >= 2 || (pushSets + pullSets) >= 6;

  const alerts = [];
  let recommendedFinisher = null;
  let finisherReason = '';

  const activeHadStraightArmPush = activeSession && (activeSession.exercises || []).some((entry) => {
    const id = normalizeExerciseId(entry.exerciseId);
    const done = (entry.sets || []).some((s) => s.completed && !s.skipped);
    return done && (STRAIGHT_ARM_IDS.has(id) || (entry.category || getExercise(id)?.category) === 'push');
  });
  const activeHadPrehab = activeDoneIds.has('wrist_prehab') || activeDoneIds.has('wall_slide') || activeDoneIds.has('prone_ytw');

  // 1. Tendon signal alert (highest safety priority)
  const topTendon = tendonSignals[0];
  if (topTendon && (topTendon.count >= 2 || (activeSession && topTendon.count >= 1))) {
    const candidates = topTendon.id === 'shoulder'
      ? ['band_facepull', 'wall_slide', 'prone_ytw', 'rear_delt_ring_rows']
      : ['wrist_prehab', 'band_facepull', 'prone_ytw', 'wall_slide'];
    const ex = pickAvailableFinisher(candidates, ownedEquipment, activeDoneIds);
    alerts.push({
      id: `tendon_${topTendon.id}`,
      severity: 'caution',
      title: `${topTendon.label} flagged ${topTendon.count}×`,
      detail: `Logged on ${topTendon.exercises.slice(0, 2).join(', ')}. Keep next warm-up thorough and consider 2 min of joint prep.`,
      targetExerciseId: ex?.id || null,
    });
    if (!recommendedFinisher && ex) {
      recommendedFinisher = ex;
      finisherReason = `${topTendon.label} showed up in your sets — finish with 2 min of low-load joint prep.`;
    }
  }

  // 2. Push/pull imbalance alert
  if (enoughData && pushSets >= 6 && (pullSets === 0 || pushSets / Math.max(1, pullSets) > 1.35)) {
    const ex = pickAvailableFinisher(
      ['band_facepull', 'rear_delt_ring_rows', 'prone_w_raise', 'ring_rows', 'prone_ytw'],
      ownedEquipment,
      activeDoneIds,
    );
    alerts.push({
      id: 'push_heavy',
      severity: 'caution',
      title: `Push ahead of pull (${pushSets} vs ${pullSets} sets)`,
      detail: 'Add rear-delt or horizontal pulling work to keep shoulders balanced over the next few sessions.',
      targetExerciseId: ex?.id || null,
    });
    if (!recommendedFinisher && ex) {
      recommendedFinisher = ex;
      finisherReason = `Pushing is ahead of pulling (${pushSets} vs ${pullSets} sets in 14d) — 2 quick sets balance your shoulders.`;
    }
  } else if (enoughData && pullSets >= 6 && (pushSets === 0 || pullSets / Math.max(1, pushSets) > 1.5)) {
    const ex = pickAvailableFinisher(['scap_pushup', 'pushup', 'wall_slide'], ownedEquipment, activeDoneIds);
    alerts.push({
      id: 'pull_heavy',
      severity: 'info',
      title: `Pull ahead of push (${pullSets} vs ${pushSets} sets)`,
      detail: 'Pulling volume is leading this fortnight — keep scapular pushing and overhead mobility active.',
      targetExerciseId: ex?.id || null,
    });
  }

  // 3. Missed wrist/joint prehab on straight-arm / push skill days
  if ((straightArmSessions >= 2 && prehabSessions === 0) || (activeHadStraightArmPush && !activeHadPrehab && prehabSessions === 0)) {
    const ex = pickAvailableFinisher(['wrist_prehab', 'wall_slide', 'prone_ytw'], ownedEquipment, activeDoneIds);
    alerts.push({
      id: 'prehab_gap',
      severity: 'info',
      title: 'No wrist or shoulder prehab logged',
      detail: 'Straight-arm holds and heavy pushing load wrists and elbows quickly — 2 minutes of prep pays off.',
      targetExerciseId: ex?.id || null,
    });
    if (!recommendedFinisher && ex) {
      recommendedFinisher = ex;
      finisherReason = 'You trained straight-arm / pushing work without prehab — wrap up with 2 min of joint prep.';
    }
  }

  // 4. Low rear-delt coverage on pushing-active weeks
  if (enoughData && pushSets >= 8 && rearDeltSets === 0 && !alerts.some((a) => a.id === 'push_heavy')) {
    const ex = pickAvailableFinisher(['band_facepull', 'rear_delt_ring_rows', 'prone_w_raise', 'prone_ytw'], ownedEquipment, activeDoneIds);
    alerts.push({
      id: 'rear_delt_gap',
      severity: 'info',
      title: 'Zero rear-delt / scapular work in 14d',
      detail: 'Adding 2 light sets of face pulls or prone raises keeps external rotation strong.',
      targetExerciseId: ex?.id || null,
    });
    if (!recommendedFinisher && ex) {
      recommendedFinisher = ex;
      finisherReason = 'No rear-delt work logged recently — finish with 2 light sets while warmed up.';
    }
  }

  let status = 'balanced';
  if (!enoughData && tendonSignals.length === 0) status = 'baseline';
  else if (alerts.some((a) => a.severity === 'caution')) status = 'caution';
  else if (alerts.length > 0) status = 'watch';

  return {
    windowDays,
    sessionCount: recent.length,
    byCat,
    pushSets,
    pullSets,
    rearDeltSets,
    prehabSessions,
    straightArmSessions,
    ratio,
    status,
    alerts,
    tendonSignals,
    recommendedFinisher: recommendedFinisher
      ? { exercise: recommendedFinisher, reason: finisherReason }
      : null,
  };
};

// Build a quick 2-min finisher exercise entry to append to a session from WorkoutSummary.
export const buildFinisherExerciseEntry = (definition) => {
  if (!definition) return null;
  const now = Date.now();
  const isPrehab = definition.type === 'prehab' || definition.category === 'prehab';
  const setCount = isPrehab ? 1 : 2;
  const sets = Array.from({ length: setCount }, (_, index) => ({
    id: `finisher_${now}_${index}`,
    index,
    targetReps: definition.targetReps ? [...definition.targetReps] : null,
    targetSec: definition.targetSec ? [...definition.targetSec] : null,
    holdSec: definition.holdSec ?? null,
    actualReps: null,
    actualSec: null,
    weight: null,
    rpe: null,
    rir: null,
    tags: [],
    progression: null,
    completed: false,
    skipped: false,
    completedAt: null,
  }));
  return {
    exerciseId: definition.id,
    originalId: definition.id,
    plannedExerciseId: null,
    name: definition.name,
    variation: definition.variation,
    visualId: definition.visualId,
    category: definition.category,
    type: definition.type,
    perSide: !!definition.perSide,
    durationMin: isPrehab ? 2 : (definition.durationMin || null),
    restSec: isPrehab ? null : Math.min(45, definition.restSec || 45),
    rpe: definition.rpe || null,
    rir: definition.rir || null,
    progression: null,
    note: '',
    durationMs: 0,
    timingStartedAt: null,
    isFinisher: true,
    sets,
  };
};

// ── Progress Visual Analytics Helpers ────────────────────────────────────────
const localDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Build a Monday-aligned multi-week training intensity grid (e.g., 10w = 70d or 16w = 112d)
// plus active/longest streak counts from local calendar days.
export const getTrainingHeatmap = (
  sessions = [],
  { weeks = 10, nowMs = Date.now(), programId = null } = {},
) => {
  const source = programId ? getProgramSessions(sessions, programId) : (sessions || []);
  const byDay = new Map();
  let totalSessions = 0;

  source.forEach((session) => {
    const sets = (session.exercises || []).reduce(
      (n, e) => n + (e.sets || []).filter((s) => s.completed && !s.skipped).length,
      0,
    );
    if (!sets) return;
    const raw = new Date(session.date || session.finishedAt || session.startedAt || 0);
    if (!Number.isFinite(raw.getTime())) return;
    const key = localDateKey(raw);
    const prev = byDay.get(key) || { sets: 0, workouts: 0, durationSec: 0 };
    byDay.set(key, {
      sets: prev.sets + sets,
      workouts: prev.workouts + 1,
      durationSec: prev.durationSec + (session.durationSec || 0),
    });
    totalSessions += 1;
  });

  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const todayKey = localDateKey(today);
  const todayDow = (today.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const endOfGrid = new Date(today);
  endOfGrid.setDate(endOfGrid.getDate() + (6 - todayDow));

  const totalDays = Math.max(1, weeks) * 7;
  const startOfGrid = new Date(endOfGrid);
  startOfGrid.setDate(startOfGrid.getDate() - (totalDays - 1));

  const gridDays = [];
  let activeDays = 0;
  let maxDaySets = 0;

  for (let i = 0; i < totalDays; i += 1) {
    const d = new Date(startOfGrid);
    d.setDate(startOfGrid.getDate() + i);
    const key = localDateKey(d);
    const info = byDay.get(key) || { sets: 0, workouts: 0, durationSec: 0 };
    const isFuture = d.getTime() > today.getTime();
    if (!isFuture && info.sets > 0) {
      activeDays += 1;
      if (info.sets > maxDaySets) maxDaySets = info.sets;
    }
    gridDays.push({
      dateKey: key,
      date: d,
      sets: isFuture ? 0 : info.sets,
      workouts: isFuture ? 0 : info.workouts,
      durationSec: isFuture ? 0 : info.durationSec,
      isToday: key === todayKey,
      isFuture,
      intensity: 0,
    });
  }

  const ceiling = Math.max(12, maxDaySets);
  gridDays.forEach((cell) => {
    if (cell.isFuture || cell.sets <= 0) {
      cell.intensity = 0;
    } else if (cell.sets >= ceiling * 0.72) {
      cell.intensity = 3;
    } else if (cell.sets >= ceiling * 0.36) {
      cell.intensity = 2;
    } else {
      cell.intensity = 1;
    }
  });

  const columns = [];
  for (let w = 0; w < weeks; w += 1) {
    columns.push(gridDays.slice(w * 7, w * 7 + 7));
  }

  // Current streak (consecutive trained calendar days ending today or yesterday)
  let currentStreak = 0;
  const cursor = new Date(today);
  if (!byDay.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (byDay.has(localDateKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest streak across all logged sessions
  const sortedKeys = [...byDay.keys()].sort();
  let longestStreak = 0;
  let run = 0;
  let prevTs = null;
  sortedKeys.forEach((key) => {
    const [y, m, d] = key.split('-').map(Number);
    const ts = new Date(y, m - 1, d).getTime();
    if (prevTs != null && Math.round((ts - prevTs) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevTs = ts;
  });

  return {
    weeks: columns,
    days: gridDays,
    activeDays,
    totalSessions,
    currentStreak,
    longestStreak,
  };
};

// Normalized push / pull / core / legs heat map load + joint tendon signal counts
// for the anatomical body map visual. Skill holds contribute visually to their
// primary muscle zone while keeping pure category totals intact.
const SKILL_ZONE_HINTS = {
  hs_wall_back: 'push',
  hs_wall_chest: 'push',
  hs_freestanding: 'push',
  pl_lean: 'push',
  pl_tuck: 'push',
  pl_adv_tuck: 'push',
  pl_straddle: 'push',
  pl_full: 'push',
  fl_tuck: 'pull',
  fl_adv_tuck: 'pull',
  fl_straddle: 'pull',
  fl_half_lay: 'pull',
  fl_full: 'pull',
  lsit_tuck: 'core',
  lsit_full: 'core',
  lsit_vsit: 'core',
};

export const getMuscleZoneLoad = (
  sessions = [],
  { windowDays = 14, programId = null, nowMs = Date.now(), cycleOnly = false } = {},
) => {
  const base = cycleOnly && programId
    ? getCurrentCycleSessions(sessions, programId)
    : programId
      ? getProgramSessions(sessions, programId)
      : (sessions || []);
  const cutoff = windowDays ? nowMs - windowDays * 86400000 : -Infinity;
  const filtered = windowDays
    ? base.filter((s) => {
        const ts = new Date(s.date || s.finishedAt || s.startedAt || 0).getTime();
        return Number.isFinite(ts) && ts >= cutoff;
      })
    : base;

  const byCat = { push: 0, pull: 0, legs: 0, core: 0 };
  const zoneLoad = { push: 0, pull: 0, legs: 0, core: 0 };
  const tendonFlags = { wrist: 0, elbow: 0, shoulder: 0 };

  filtered.forEach((session) => {
    (session.exercises || []).forEach((entry) => {
      const id = normalizeExerciseId(entry.exerciseId);
      const def = getExercise(id);
      const cat = entry.category || def?.category;
      const doneSets = (entry.sets || []).filter((s) => s.completed && !s.skipped);
      if (!doneSets.length) return;

      if (cat && cat in byCat) {
        byCat[cat] += doneSets.length;
        zoneLoad[cat] += doneSets.length;
      } else if (cat === 'skill' && SKILL_ZONE_HINTS[id]) {
        zoneLoad[SKILL_ZONE_HINTS[id]] += doneSets.length;
      }

      doneSets.forEach((set) => {
        (set.tags || []).forEach((tagId) => {
          if (tagId in tendonFlags) tendonFlags[tagId] += 1;
        });
      });
    });
  });

  const maxLoad = Math.max(1, zoneLoad.push, zoneLoad.pull, zoneLoad.legs, zoneLoad.core);
  const intensity = {
    push: zoneLoad.push ? Number((zoneLoad.push / maxLoad).toFixed(2)) : 0,
    pull: zoneLoad.pull ? Number((zoneLoad.pull / maxLoad).toFixed(2)) : 0,
    legs: zoneLoad.legs ? Number((zoneLoad.legs / maxLoad).toFixed(2)) : 0,
    core: zoneLoad.core ? Number((zoneLoad.core / maxLoad).toFixed(2)) : 0,
  };
  const totalSets = byCat.push + byCat.pull + byCat.legs + byCat.core;

  return { byCat, zoneLoad, intensity, totalSets, tendonFlags };
};

// Chronological bodyweight series with rolling moving average and period bounds.
export const getBodyweightSeries = (
  entries = [],
  { unit = 'kg', range = 'all', windowSize = 5, nowMs = Date.now() } = {},
) => {
  const convert = (kg) => (unit === 'lb' ? kg * 2.2046226218 : kg);
  const cutoff = range === '30d'
    ? nowMs - 30 * 86400000
    : range === '90d'
      ? nowMs - 90 * 86400000
      : -Infinity;

  const sorted = [...(entries || [])]
    .map((entry) => ({
      id: entry.id || entry.date,
      date: entry.date,
      ts: new Date(entry.date || 0).getTime(),
      value: Number(convert(Number(entry.weightKg || 0)).toFixed(2)),
    }))
    .filter((item) => Number.isFinite(item.ts) && item.value > 0 && item.ts >= cutoff)
    .sort((a, b) => a.ts - b.ts);

  const points = sorted.map((item, idx) => {
    const start = Math.max(0, idx - (windowSize - 1));
    const slice = sorted.slice(start, idx + 1);
    const avg = slice.reduce((sum, p) => sum + p.value, 0) / slice.length;
    return { ...item, avg: Number(avg.toFixed(2)) };
  });

  const latest = points[points.length - 1] || null;
  const previous = points.length > 1 ? points[points.length - 2] : null;
  const delta = latest && previous ? Number((latest.value - previous.value).toFixed(2)) : null;
  const values = points.map((p) => p.value);
  const min = values.length ? Math.min(...values) : null;
  const max = values.length ? Math.max(...values) : null;
  const mean = values.length ? Number((values.reduce((s, v) => s + v, 0) / values.length).toFixed(2)) : null;

  return { points, latest, previous, delta, min, max, mean };
};

