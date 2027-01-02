// Training logic — kept separate from UI so the algorithm can evolve independently.
import {
  PHASES, getExercise, getWorkout, getModeExercises,
  getSchedule, getWeeks, getActiveProgramId, getProgramWorkouts,
  getAdjacentProgressionExercise, normalizeExerciseId,
} from './programData';
import { loadCurrentWeek, saveCurrentWeek, loadCycleStartAt, loadSettings } from './storage';
import {
  getExerciseAlternativeIds,
  isExerciseEquipmentAvailable,
  OPTIONAL_WORKOUT_EXERCISES,
  OPTIONAL_CATEGORY_EXERCISES,
} from './exerciseAdaptations';
import { HIGH_CNS_EXERCISE_IDS } from './coachCues';

// JS getDay: 0=Sun..6=Sat. Schedule is Monday-first (index 0=Mon).
const DOW_TO_SCHEDULE = [6, 0, 1, 2, 3, 4, 5]; // getDay -> schedule index

export const KG_TO_LB = 2.2046226218;

export const getWeightUnit = (unit) => {
  if (unit === 'lb' || unit === 'kg') return unit;
  return loadSettings().units === 'lb' ? 'lb' : 'kg';
};

export const kgToDisplayWeight = (kg, unit) => {
  if (kg == null || !Number.isFinite(Number(kg))) return null;
  const u = getWeightUnit(unit);
  const val = Number(kg);
  if (u === 'lb') return Math.round(val * KG_TO_LB * 2) / 2;
  return Number(val.toFixed(2));
};

export const displayWeightToKg = (value, unit) => {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const u = getWeightUnit(unit);
  const val = Number(value);
  if (u === 'lb') return Number((val / KG_TO_LB).toFixed(3));
  return Number(val.toFixed(2));
};

export const formatLoadValue = (kg, unit) => {
  const display = kgToDisplayWeight(kg, unit);
  if (display == null) return '0';
  return Number.isInteger(display) ? String(display) : String(Number(display.toFixed(2)));
};

export const formatLoad = (kg, unit, { plus = true, space = true } = {}) => {
  const u = getWeightUnit(unit);
  const num = formatLoadValue(kg, u);
  return `${plus ? '+' : ''}${num}${space ? ' ' : ''}${u}`;
};

export const getTodayScheduleIndex = (date = new Date()) => DOW_TO_SCHEDULE[date.getDay()];
export const getTodaySchedule = (date = new Date(), programId = undefined) => getSchedule(programId)[getTodayScheduleIndex(date)];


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
const modeSetCount = (ex, mode, deload, prescribedSets = null) => {
  let n = Number.isInteger(prescribedSets) && prescribedSets > 0 ? prescribedSets : (ex.sets || 1);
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
  const plannedDurationMin = options.durationMin != null && String(options.durationMin).trim() !== ''
    ? String(options.durationMin)
    : null;
  const plannedRestSec = Number.isFinite(Number(options.restSec)) && Number(options.restSec) > 0
    ? Math.round(Number(options.restSec))
    : null;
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
    durationMin: (ex.type === 'skill' || ex.type === 'prehab')
      ? (plannedDurationMin || (timeBudgetMin && parseMin(ex.durationMin) > Number(timeBudgetMin)
          ? String(Math.floor(Number(timeBudgetMin)))
          : (ex.durationMin || null)))
      : (ex.durationMin || null),
    // Rest the coach learned for this athlete wins over the program default;
    // tight time-budget compression applies when explicitly planned.
    restSec: plannedRestSec || personalRestSec(ex) || ex.restSec || null,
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
      durationMin: item.durationMin,
      restSec: item.restSec,
    }))
    .filter(Boolean);
  if (exercises[0]) exercises[0].timingStartedAt = Date.now();

  return {
    id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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
    pausedRestSec: null,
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
      durationMin: item.durationMin,
      restSec: item.restSec,
    }))
    .filter(Boolean);
  if (exercises[0]) exercises[0].timingStartedAt = Date.now();

  return {
    id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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
    pausedRestSec: null,
  };
};

// ── Duration and equipment-aware workout planning ────────────────────────────
const parseMinRange = (s) => {
  if (!s) return { lo: 0, hi: 0, mid: 0 };
  const nums = String(s).match(/\d+/g);
  if (!nums) return { lo: 0, hi: 0, mid: 0 };
  const parsed = nums.map(Number);
  const lo = Math.min(...parsed);
  const hi = Math.max(...parsed);
  return { lo, hi, mid: (lo + hi) / 2 };
};

const parseMin = (s) => parseMinRange(s).mid;

// ── Personalized Time & Pace Model (4-Tier Hierarchical Blending) ───────────
// A set costs its execution time; every set after the first also costs actual
// rest time. Moving to the next exercise costs a learned transition overhead.
// Practice blocks (skill / prehab) are prescribed in minutes directly.
const DEFAULT_TRANSITION_SEC = 45;
const SECONDS_PER_REP = 3;
const DEFAULT_REST_SEC = 90;

const isPracticeType = (type) => type === 'skill' || type === 'prehab';
const midpoint = (range) => (Array.isArray(range) ? (range[0] + (range[1] ?? range[0])) / 2 : Number(range) || 0);
const median = (values) => {
  const ordered = values.slice().sort((x, y) => x - y);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};
const clamp = (val, lo, hi) => Math.max(lo, Math.min(hi, val));
const sessionTimestamp = (session) => new Date(session.date || session.finishedAt || session.startedAt || 0).getTime();

// Segment exercises by training demand so pace learned on heavy skills or
// hypertrophy compounds transfers realistically to similar new movements.
export const getExercisePaceTier = (exercise) => {
  if (!exercise) return 'hypertrophy';
  if (isPracticeType(exercise.type)) return 'practice';
  if (exercise.type === 'hold') {
    return HIGH_CNS_EXERCISE_IDS.has(exercise.id) ? 'max_strength' : 'static_hold';
  }
  const maxReps = Array.isArray(exercise.targetReps) ? (exercise.targetReps[1] ?? exercise.targetReps[0]) : 8;
  if (HIGH_CNS_EXERCISE_IDS.has(exercise.id) || exercise.type === 'weighted' || maxReps <= 6) {
    return 'max_strength';
  }
  if (exercise.category === 'prehab' || (exercise.category === 'core' && exercise.type === 'reps') || maxReps >= 14) {
    return 'accessory';
  }
  return 'hypertrophy';
};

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

// Smooth rest compression on tight workout budgets (< 28 min) so shorter
// sessions stay practical without an abrupt cliff at 18 min.
const restCompressionFactor = (timeBudgetMin = Infinity, learned = false) => {
  if (!Number.isFinite(timeBudgetMin) || timeBudgetMin >= 28) return 1;
  const t = clamp((timeBudgetMin - 15) / 13, 0, 1); // 0 at <=15m, 1 at >=28m
  const minFactor = learned ? 0.86 : 0.80;
  return minFactor + (1 - minFactor) * t;
};

// Seconds of actual work in one set, from the prescription alone.
const baseWorkSeconds = (exercise) => estimateSetSeconds(exercise);
const restSeconds = (exercise, timeBudgetMin = Infinity) => {
  const base = exercise.restSec ?? DEFAULT_REST_SEC;
  const factor = restCompressionFactor(timeBudgetMin, false);
  if (factor < 1) {
    return Math.max(45, Math.round((base * factor) / 5) * 5);
  }
  return base;
};

// Build a personal pace profile across recent sessions:
// 1) per-exercise inter-set cycle time (work + actual rest)
// 2) per-tier pace ratios (max_strength, static_hold, hypertrophy, accessory)
// 3) global personal pace ratio
// 4) learned inter-exercise transition overhead from consecutive exercise timestamps
const paceProfileCache = new WeakMap();

export const getPersonalPaceProfile = (sessions = []) => {
  if (Array.isArray(sessions) && paceProfileCache.has(sessions)) {
    return paceProfileCache.get(sessions);
  }
  const recent = (Array.isArray(sessions) ? sessions : [])
    .slice()
    .sort((x, y) => sessionTimestamp(y) - sessionTimestamp(x))
    .slice(0, 24);

  const exerciseSamples = new Map(); // canonicalId -> number[]
  const tierRatios = { max_strength: [], static_hold: [], hypertrophy: [], accessory: [] };
  const allRatios = [];
  const transitionSamples = [];

  recent.forEach((session) => {
    const entries = Array.isArray(session.exercises) ? session.exercises : [];
    const entryWindows = [];

    entries.forEach((entry) => {
      const canonicalId = normalizeExerciseId(entry.exerciseId);
      const ex = getExercise(canonicalId);
      if (!ex || isPracticeType(ex.type)) return;

      const sets = Array.isArray(entry.sets) ? entry.sets : [];
      const done = sets.filter((s) => s.completed && !s.skipped);
      const stamps = done.map((s) => Number(s.completedAt)).filter(Number.isFinite).sort((a, b) => a - b);

      if (stamps.length) {
        entryWindows.push({
          ex,
          firstStamp: stamps[0],
          lastStamp: stamps[stamps.length - 1],
        });
      }

      let cycleSamples = [];
      if (stamps.length >= 2) {
        cycleSamples = stamps.slice(1)
          .map((stamp, idx) => (stamp - stamps[idx]) / 1000)
          .filter((sec) => sec >= 10 && sec <= 600);
      } else if (Number.isFinite(entry.durationMs) && entry.durationMs > 0 && sets.length && done.length === sets.length) {
        const avg = entry.durationMs / 1000 / sets.length;
        if (avg >= 10 && avg <= 600) cycleSamples = [avg];
      }

      if (cycleSamples.length) {
        const med = median(cycleSamples);
        const list = exerciseSamples.get(canonicalId) || [];
        if (list.length < 8) {
          list.push(med);
          exerciseSamples.set(canonicalId, list);
        }
        const defaultCycle = Math.max(25, baseWorkSeconds(ex) + (ex.restSec ?? DEFAULT_REST_SEC));
        const ratio = clamp(med / defaultCycle, 0.45, 2.2);
        const tier = getExercisePaceTier(ex);
        if (tierRatios[tier]) tierRatios[tier].push(ratio);
        allRatios.push(ratio);
      }
    });

    // Measure actual inter-exercise transitions from ordered timestamps within the session.
    entryWindows.sort((a, b) => a.firstStamp - b.firstStamp);
    for (let i = 1; i < entryWindows.length; i += 1) {
      const prev = entryWindows[i - 1];
      const next = entryWindows[i];
      const rawGap = (next.firstStamp - prev.lastStamp) / 1000;
      const estimatedFirstSetWork = baseWorkSeconds(next.ex);
      const transition = rawGap - estimatedFirstSetWork;
      if (Number.isFinite(transition) && transition >= 15 && transition <= 300) {
        transitionSamples.push(clamp(transition, 20, 180));
      }
    }
  });

  const byExercise = {};
  exerciseSamples.forEach((samples, id) => {
    byExercise[id] = { seconds: median(samples), sampleCount: samples.length };
  });

  const byTier = {};
  Object.entries(tierRatios).forEach(([tier, ratios]) => {
    if (ratios.length) {
      byTier[tier] = { ratio: median(ratios), sampleCount: ratios.length };
    }
  });

  const globalRatio = allRatios.length ? median(allRatios) : 1;
  const transitionWeight = transitionSamples.length
    ? Math.min(0.8, transitionSamples.length / (transitionSamples.length + 3))
    : 0;
  const learnedTransitionSec = transitionSamples.length
    ? Math.round(median(transitionSamples) * transitionWeight + DEFAULT_TRANSITION_SEC * (1 - transitionWeight))
    : DEFAULT_TRANSITION_SEC;

  const profile = {
    byExercise,
    byTier,
    globalRatio,
    globalSamples: allRatios.length,
    transitionSec: learnedTransitionSec,
    transitionSamples: transitionSamples.length,
  };
  if (Array.isArray(sessions)) paceProfileCache.set(sessions, profile);
  return profile;
};

// Backwards-compatible per-exercise personal pace helper (exact exercise history).
export const getPersonalExerciseSecondsPerSet = (exerciseId, sessions = []) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const exercise = getExercise(canonicalId);
  if (exercise && isPracticeType(exercise.type)) return null;
  const profile = getPersonalPaceProfile(sessions);
  return profile.byExercise[canonicalId] || null;
};

// Blended per-set cycle estimate: exact exercise -> movement tier -> global pace -> defaults.
export const getBlendedExercisePace = (exercise, timeBudgetMin = Infinity, sessions = []) => {
  if (!exercise || isPracticeType(exercise.type)) return null;
  const work = baseWorkSeconds(exercise);
  const defaultRest = restSeconds(exercise, timeBudgetMin);
  const defaultCycle = work + defaultRest;
  const profile = getPersonalPaceProfile(sessions);
  const tier = getExercisePaceTier(exercise);
  const tierData = profile.byTier[tier] || null;
  const exactData = profile.byExercise[normalizeExerciseId(exercise.id)] || null;

  // Step 1: Global prior blended toward 1.0 (k = 6)
  const wGlobal = profile.globalSamples ? Math.min(0.6, profile.globalSamples / (profile.globalSamples + 6)) : 0;
  const globalPriorRatio = profile.globalRatio * wGlobal + 1.0 * (1 - wGlobal);

  // Step 2: Movement-tier ratio blended over global prior (k = 4)
  const wTier = tierData ? Math.min(0.75, tierData.sampleCount / (tierData.sampleCount + 4)) : 0;
  const tierPriorRatio = tierData
    ? tierData.ratio * wTier + globalPriorRatio * (1 - wTier)
    : globalPriorRatio;

  const priorCycle = defaultCycle * tierPriorRatio;

  // Step 3: Exact exercise pace blended over tier prior (k = 3, capped at 0.88)
  const wExact = exactData ? Math.min(0.88, exactData.sampleCount / (exactData.sampleCount + 3)) : 0;
  // On tight time budgets (< 28 min), compress learned rest smoothly just like default rest.
  const budgetCompression = restCompressionFactor(timeBudgetMin, true);
  const exactCycle = exactData ? exactData.seconds * budgetCompression : priorCycle;
  const blendedCycle = exactCycle * wExact + priorCycle * (1 - wExact);

  const source = exactData
    ? 'exercise'
    : tierData
      ? 'tier'
      : profile.globalSamples > 0
        ? 'global'
        : 'default';

  return {
    workSec: work,
    cycleSec: blendedCycle,
    transitionSec: profile.transitionSec,
    tier,
    source,
    sampleCount: exactData?.sampleCount || tierData?.sampleCount || profile.globalSamples || 0,
  };
};

export const getPersonalizedPaceSummary = (exerciseIds = [], sessions = []) => {
  const profile = getPersonalPaceProfile(sessions);
  const ids = (exerciseIds || []).map(normalizeExerciseId);
  const exactHits = ids.filter((id) => Boolean(profile.byExercise[id])).length;
  const tierHits = ids.filter((id) => {
    const ex = getExercise(id);
    return ex && Boolean(profile.byTier[getExercisePaceTier(ex)]);
  }).length;
  if (exactHits >= Math.max(1, Math.ceil(ids.length * 0.5)) || profile.globalSamples >= 8) {
    return {
      basis: 'personal',
      label: 'Timed to your pace',
      transitionSec: profile.transitionSec,
      sampleCount: profile.globalSamples,
    };
  }
  if (exactHits > 0 || tierHits > 0 || profile.globalSamples > 0) {
    return {
      basis: 'blended',
      label: 'Adapting to your pace',
      transitionSec: profile.transitionSec,
      sampleCount: profile.globalSamples,
    };
  }
  return {
    basis: 'default',
    label: 'Estimated pace',
    transitionSec: profile.transitionSec,
    sampleCount: 0,
  };
};

export const estimateExerciseSeconds = (exercise, sets, timeBudgetMin = Infinity, sessions = []) => {
  if (!exercise || sets <= 0) return 0;
  if (isPracticeType(exercise.type)) {
    return Math.min(parseMin(exercise.durationMin), Number(timeBudgetMin) || Infinity) * 60;
  }
  const pace = getBlendedExercisePace(exercise, timeBudgetMin, sessions);
  return pace.workSec + Math.max(0, sets - 1) * pace.cycleSec + pace.transitionSec;
};

// Seconds still to go in a running session: open sets of each exercise, at
// your own blended pace where it is known (respecting the session's budget
// and any customized/compressed rest timers).
export const estimateRemainingSessionSeconds = (session, sessions = []) => {
  const budgetMin = Number.isFinite(Number(session?.timeBudgetMin)) && Number(session.timeBudgetMin) > 0
    ? Number(session.timeBudgetMin)
    : Infinity;
  return (session?.exercises || []).reduce((total, entry) => {
    const exercise = getExercise(entry.exerciseId);
    if (!exercise) return total;
    const open = (entry.sets || []).filter((set) => !set.completed).length;
    if (!open) return total;
    if (isPracticeType(exercise.type)) return total + (parseMin(entry.durationMin) || parseMin(exercise.durationMin)) * 60;
    const effectiveExercise = Number.isFinite(Number(entry.restSec)) && Number(entry.restSec) > 0
      ? { ...exercise, restSec: Number(entry.restSec) }
      : exercise;
    const started = (entry.sets || []).some((set) => set.completed);
    if (!started) return total + estimateExerciseSeconds(effectiveExercise, open, budgetMin, sessions);
    // Marginal cost of the open sets: no transition, every one after a rest.
    return total + estimateExerciseSeconds(effectiveExercise, open + 1, budgetMin, sessions)
      - estimateExerciseSeconds(effectiveExercise, 1, budgetMin, sessions);
  }, 0);
};

const resolveForEquipment = (originalId, equipment, usedIds = null) => {
  const canonicalId = normalizeExerciseId(originalId);
  const original = getExercise(canonicalId);
  if (!original) return null;
  if (isExerciseEquipmentAvailable(canonicalId, equipment) && (!usedIds || !usedIds.has(canonicalId))) {
    return { id: canonicalId, originalId, substitutedFrom: null, missingEquipment: null };
  }
  const alternatives = getExerciseAlternativeIds(canonicalId);
  for (const alternativeId of alternatives) {
    const alternative = getExercise(alternativeId);
    if (alternative && isExerciseEquipmentAvailable(alternative.id, equipment) && (!usedIds || !usedIds.has(alternative.id))) {
      return {
        id: alternative.id,
        originalId,
        substitutedFrom: original.name,
        missingEquipment: Array.isArray(original.equipment) ? original.equipment.filter((e) => e !== 'Floor') : [],
      };
    }
  }
  return null;
};

const makeExerciseCandidate = (
  originalId,
  priority,
  originalIndex,
  enjoyment,
  equipment,
  mode,
  week,
  sessions = [],
  timeBudgetMin = Infinity,
  programId = undefined,
  prescribedSets = null,
  isOptional = false,
  usedIds = null,
) => {
  const resolved = resolveForEquipment(originalId, equipment, usedIds);
  if (!resolved) return null;
  const exercise = getExercise(resolved.id);
  const deload = isDeloadWeek(week, programId);
  const fullSets = modeSetCount(exercise, 'full', deload, prescribedSets);
  const sets = modeSetCount(exercise, mode, deload, prescribedSets);
  return {
    ...resolved,
    exercise,
    sets,
    baseSets: sets,
    fullSets,
    priority,
    originalIndex,
    isOptional,
    enjoyment,
    seconds: estimateExerciseSeconds(exercise, sets, timeBudgetMin, sessions),
  };
};

// Priority-first for selection (preserving planned workout order on ties — never random).
const candidateSelectionOrder = (a, b) =>
  a.priority - b.priority || a.originalIndex - b.originalIndex;

// Final display/execution order preserves the planned workout sequence cleanly,
// placing any optional long-session accessories at the end.
const candidateDisplayOrder = (a, b) =>
  Number(a.isOptional) - Number(b.isOptional) || a.originalIndex - b.originalIndex || a.priority - b.priority;

// Resolve a saved custom sequence against the current equipment inventory
// without applying a time limit or inflating its set count.
export const getEquipmentCompatibleExercisePlan = (exerciseIds, equipment, mode = 'full', week = 1, programId = undefined) => {
  const used = new Set();
  const deload = isDeloadWeek(week, programId);
  return (Array.isArray(exerciseIds) ? exerciseIds : [])
    .map((originalId) => {
      const resolved = resolveForEquipment(originalId, equipment, used);
      if (!resolved || used.has(resolved.id)) return null;
      used.add(resolved.id);
      return resolved;
    })
    .filter(Boolean)
    .map((resolved) => {
      const exercise = getExercise(resolved.id);
      return {
        ...resolved,
        sets: modeSetCount(exercise, mode, deload),
      };
    });
};

const candidateToPlanItem = ({ id, originalId, sets, substitutedFrom, isOptional, durationMin, restSec }) => ({
  id,
  originalId,
  sets,
  ...(substitutedFrom ? { substitutedFrom } : {}),
  ...(isOptional ? { isOptional: true } : {}),
  ...(durationMin != null ? { durationMin: String(durationMin) } : {}),
  ...(Number.isFinite(restSec) ? { restSec } : {}),
});

// Scale a skill/prehab practice block proportionally when the workout budget
// is tight so it never cannibalizes the entire session, while staying inside
// its prescribed range on full-length sessions.
const computePracticeMinutes = (exercise, budgetMin, hasOtherExercises) => {
  const { lo, hi, mid } = parseMinRange(exercise?.durationMin);
  const nominal = Math.max(1, Math.round(mid || lo || 5));
  if (!hasOtherExercises || budgetMin <= 10) {
    return Math.max(3, Math.min(nominal, Math.floor(budgetMin)));
  }
  if (budgetMin >= 42) {
    return Math.min(nominal, Math.floor(budgetMin));
  }
  const isSkill = exercise?.type === 'skill';
  const maxShare = isSkill ? (budgetMin <= 18 ? 0.42 : 0.34) : 0.22;
  const minFloor = Math.min(nominal, isSkill ? 5 : 4);
  const scaled = Math.round(budgetMin * maxShare);
  return clamp(scaled, minFloor, Math.min(nominal, Math.max(minFloor, Math.floor(budgetMin * 0.6))));
};

export const estimateExercisePlanDuration = (exercisePlan, week, timeBudgetMin = Infinity, sessions = [], programId = undefined) => {
  const plan = Array.isArray(exercisePlan) ? exercisePlan : [];
  const seconds = plan.reduce((total, item) => {
    const id = typeof item === 'string' ? item : item.id;
    const exercise = getExercise(id);
    if (exercise && isPracticeType(exercise.type) && typeof item !== 'string' && item.durationMin != null) {
      return total + parseMin(item.durationMin) * 60;
    }
    const sets = typeof item === 'string' ? modeSetCount(exercise, 'full', isDeloadWeek(week, programId)) : (item.sets || modeSetCount(exercise, 'full', isDeloadWeek(week, programId)));
    return total + estimateExerciseSeconds(exercise, sets, timeBudgetMin, sessions);
  }, 0);
  return Math.round(seconds / 60);
};

// Return a complete, deterministic plan including equipment substitutions,
// per-exercise set counts, and transparent reasoning for every adjustment.
// This is the single source of truth for both the displayed estimate and session.
export const planWorkoutForTimeBudget = (workout, week, minutes, context = {}) => {
  const emptyAdjustments = {
    hasChanges: false,
    deloadActive: false,
    substitutions: [],
    trimmedForTime: [],
    addedAccessories: [],
    bonusSetsAdded: 0,
    setsReducedForTime: false,
    reasons: [],
  };
  if (!workout || !Array.isArray(workout.exercises)) {
    return {
      exercisePlan: [],
      exerciseIds: [],
      estimatedMinutes: 0,
      omitted: [],
      mode: getModeForTimeBudget(minutes),
      timeBudgetMin: Number(minutes) || 30,
      paceSummary: getPersonalizedPaceSummary([], context.sessions || []),
      adjustments: emptyAdjustments,
    };
  }

  const budget = Math.max(6, Math.min(120, Number(minutes) || 30));
  const effectiveTotalBudget = Number.isFinite(Number(context.totalBudgetMin)) && Number(context.totalBudgetMin) > 0
    ? Number(context.totalBudgetMin)
    : budget;
  const budgetSeconds = budget * 60;
  const targetSeconds = budgetSeconds;
  const mode = getModeForTimeBudget(effectiveTotalBudget);
  const deload = isDeloadWeek(week, context.programId);
  const equipment = Array.isArray(context.equipment) ? context.equipment : loadSettings().equipment;
  const enjoyment = context.enjoyment || {};
  const sessions = context.sessions || [];
  const ids = workout.exercises;

  // Resolve complementary accessories for both built-in workouts and custom /
  // onboarding-generated programs whose workout IDs aren't in the static map.
  const getOptionalIdsForWorkout = () => {
    if (OPTIONAL_WORKOUT_EXERCISES[workout.id]?.length) {
      return OPTIONAL_WORKOUT_EXERCISES[workout.id];
    }
    const cats = new Set(
      ids.map((id) => getExercise(id)?.category).filter(Boolean),
    );
    if (cats.has('push') && cats.has('pull') && cats.has('legs')) return OPTIONAL_CATEGORY_EXERCISES.full;
    if (cats.has('push') && cats.has('pull')) return OPTIONAL_CATEGORY_EXERCISES.upper;
    const primaryCat = workout.category || [...cats][0] || 'full';
    return OPTIONAL_CATEGORY_EXERCISES[primaryCat] || OPTIONAL_CATEGORY_EXERCISES.full;
  };

  // Build candidates in priority order so equipment-limited workouts pick
  // distinct fallback movements instead of collapsing multiple slots onto one.
  const prioritizedSlots = ids
    .map((originalId, index) => ({
      originalId,
      priority: workout.priority?.[originalId] ?? index + 1,
      originalIndex: index,
    }))
    .sort((a, b) => a.priority - b.priority || a.originalIndex - b.originalIndex);

  const usedExerciseIds = new Set();
  const candidates = [];
  for (const slot of prioritizedSlots) {
    const candidate = makeExerciseCandidate(
      slot.originalId,
      slot.priority,
      slot.originalIndex,
      enjoyment[slot.originalId] ?? 3,
      equipment,
      'full',
      week,
      sessions,
      budget,
      context.programId,
      workout.prescriptions?.[slot.originalId]?.sets ?? null,
      false,
      usedExerciseIds,
    );
    if (!candidate) continue;
    usedExerciseIds.add(candidate.id);
    candidates.push(candidate);
  }
  const omitted = ids.filter((id) => !candidates.some((candidate) => candidate.originalId === id));

  const isPractice = (candidate) => candidate.exercise.type === 'skill' || candidate.exercise.type === 'prehab';
  const hasMultipleExercises = candidates.length > 1;
  const compressedRestFor = (exercise) => {
    if (!exercise || isPracticeType(exercise.type)) return null;
    const baseRest = exercise.restSec ?? DEFAULT_REST_SEC;
    const effectiveRest = restSeconds(exercise, budget);
    return effectiveRest < baseRest ? effectiveRest : null;
  };
  const estimateForSets = (candidate, sets) => estimateExerciseSeconds(candidate.exercise, sets, budget, sessions);
  const minSetsFor = (candidate) => Math.min(candidate.fullSets, 2);

  const selected = [];
  const skipped = [];
  let usedSeconds = 0;

  // Helper: try freeing `neededSeconds` by trimming 1 set at a time from
  // already-selected strength exercises (lowest priority / highest sets first),
  // never dropping any exercise below its minimum viable set count (2 sets).
  const tryTrimSelectedToFree = (neededSeconds) => {
    if (neededSeconds <= 0) return true;
    const plan = selected.map((item) => ({ item, sets: item.sets, seconds: item.seconds }));
    let freed = 0;
    let progress = true;
    while (freed < neededSeconds && progress) {
      progress = false;
      const trimmable = plan
        .filter((p) => !isPractice(p.item) && p.sets > minSetsFor(p.item))
        .sort((a, b) => (b.sets - minSetsFor(b.item)) - (a.sets - minSetsFor(a.item)) || b.item.priority - a.item.priority);
      if (!trimmable.length) break;
      const pick = trimmable[0];
      const nextSets = pick.sets - 1;
      const nextSec = estimateForSets(pick.item, nextSets);
      freed += pick.seconds - nextSec;
      pick.sets = nextSets;
      pick.seconds = nextSec;
      progress = true;
    }
    if (freed < neededSeconds) return false;
    plan.forEach((p) => {
      p.item.sets = p.sets;
      p.item.seconds = p.seconds;
    });
    usedSeconds = selected.reduce((sum, item) => sum + item.seconds, 0);
    return true;
  };

  // Phase 1: Select exercises in strict priority order so core movements are
  // never leapfrogged by lower-priority exercises just because of shorter rest.
  let priorityBlocked = false;
  for (const candidate of candidates) {
    if (priorityBlocked) {
      skipped.push(candidate);
      continue;
    }

    if (isPractice(candidate)) {
      const practiceMin = computePracticeMinutes(candidate.exercise, budget, hasMultipleExercises);
      const practiceSec = practiceMin * 60;
      if (!selected.length) {
        const clampedMin = Math.max(3, Math.min(practiceMin, Math.floor(budget)));
        selected.push({
          ...candidate,
          sets: candidate.fullSets,
          seconds: clampedMin * 60,
          durationMin: clampedMin,
        });
        usedSeconds += clampedMin * 60;
        continue;
      }
      if (usedSeconds + practiceSec <= targetSeconds) {
        selected.push({
          ...candidate,
          sets: candidate.fullSets,
          seconds: practiceSec,
          durationMin: practiceMin,
        });
        usedSeconds += practiceSec;
        continue;
      }
      // If a practice block (e.g. wrist_prehab) is just 1–2 min over the
      // remaining time, scale it down to its floor rather than dropping it.
      const remainingMin = Math.floor((targetSeconds - usedSeconds) / 60);
      const minPracticeFloor = Math.min(practiceMin, candidate.exercise.type === 'skill' ? 5 : 4);
      if (remainingMin >= minPracticeFloor) {
        selected.push({
          ...candidate,
          sets: candidate.fullSets,
          seconds: remainingMin * 60,
          durationMin: remainingMin,
        });
        usedSeconds += remainingMin * 60;
        continue;
      }
      const deficit = usedSeconds + practiceSec - targetSeconds;
      if (candidate.priority <= 2 && effectiveTotalBudget >= 20 && tryTrimSelectedToFree(deficit)) {
        selected.push({
          ...candidate,
          sets: candidate.fullSets,
          seconds: practiceSec,
          durationMin: practiceMin,
        });
        usedSeconds += practiceSec;
        continue;
      }
      skipped.push(candidate);
      continue;
    }

    // Strength exercise: try fullSets down to minSets.
    const minSets = minSetsFor(candidate);
    let chosenSets = null;
    let chosenSec = null;
    for (let s = candidate.fullSets; s >= minSets; s -= 1) {
      const sec = estimateForSets(candidate, s);
      if (usedSeconds + sec <= targetSeconds) {
        chosenSets = s;
        chosenSec = sec;
        break;
      }
    }

    if (chosenSets != null) {
      selected.push({
        ...candidate,
        sets: chosenSets,
        seconds: chosenSec,
        restSec: compressedRestFor(candidate.exercise),
      });
      usedSeconds += chosenSec;
      continue;
    }

    if (!selected.length) {
      const fallbackSec = Math.min(estimateForSets(candidate, minSets), budgetSeconds);
      selected.push({
        ...candidate,
        sets: minSets,
        seconds: fallbackSec,
        restSec: compressedRestFor(candidate.exercise),
      });
      usedSeconds += fallbackSec;
      continue;
    }

    // Try trimming 1+ sets from already-selected exercises (keeping >= minSets)
    // so this higher-priority movement can be included cleanly. On ultra-short
    // sessions (< 20 min total), keep the top 2 movements focused instead of
    // cramming 3+ exercises with minimal sets.
    const minSec = estimateForSets(candidate, minSets);
    const deficit = usedSeconds + minSec - targetSeconds;
    if ((effectiveTotalBudget >= 20 || selected.length < 2) && tryTrimSelectedToFree(deficit)) {
      selected.push({
        ...candidate,
        sets: minSets,
        seconds: minSec,
        restSec: compressedRestFor(candidate.exercise),
      });
      usedSeconds += minSec;
      continue;
    }

    // This priority movement didn't fit even after balanced trimming.
    // Stop jumping past high-priority movements (we'll revisit only if room
    // remains after restoring sets on already-selected priorities).
    skipped.push(candidate);
    priorityBlocked = true;
  }

  // Phase 2a: Restore any trimmed sets back toward fullSets in priority order
  // so selected core movements receive full volume before adding anything else.
  const restoreSelectedSets = () => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const candidate of selected) {
        if (isPractice(candidate) || candidate.sets >= candidate.fullSets) continue;
        const nextSets = candidate.sets + 1;
        const nextSec = estimateForSets(candidate, nextSets);
        const delta = nextSec - candidate.seconds;
        if (usedSeconds + delta <= targetSeconds) {
          candidate.sets = nextSets;
          candidate.seconds = nextSec;
          usedSeconds += delta;
          changed = true;
        }
      }
    }
  };
  restoreSelectedSets();

  // Phase 2b: If all selected core exercises are already at fullSets and we
  // still have >= 3 minutes left, check if a skipped planned exercise fits.
  const trimmedForTime = [];
  for (const candidate of skipped) {
    if (targetSeconds - usedSeconds < 180) {
      trimmedForTime.push({ id: candidate.id, name: candidate.exercise.name });
      continue;
    }
    if (isPractice(candidate)) {
      const practiceMin = computePracticeMinutes(candidate.exercise, budget, hasMultipleExercises);
      const practiceSec = practiceMin * 60;
      if (usedSeconds + practiceSec <= targetSeconds) {
        selected.push({ ...candidate, sets: candidate.fullSets, seconds: practiceSec, durationMin: practiceMin });
        usedSeconds += practiceSec;
        continue;
      }
    } else {
      const minSets = minSetsFor(candidate);
      let chosenSets = null;
      let chosenSec = null;
      for (let s = candidate.fullSets; s >= minSets; s -= 1) {
        const sec = estimateForSets(candidate, s);
        if (usedSeconds + sec <= targetSeconds) {
          chosenSets = s;
          chosenSec = sec;
          break;
        }
      }
      if (chosenSets != null) {
        selected.push({
          ...candidate,
          sets: chosenSets,
          seconds: chosenSec,
          restSec: compressedRestFor(candidate.exercise),
        });
        usedSeconds += chosenSec;
        restoreSelectedSets();
        continue;
      }
    }
    trimmedForTime.push({ id: candidate.id, name: candidate.exercise.name });
  }

  // Phase 2c: Longer non-deload sessions (>= 38 min total) can include
  // complementary accessories and bonus working sets to accurately fill the
  // athlete's chosen time budget. Never add extras during a deload week.
  const addedAccessories = [];
  let bonusSetsAdded = 0;
  if (!deload && effectiveTotalBudget >= 38) {
    if (trimmedForTime.length === 0) {
      const optionalIds = getOptionalIdsForWorkout();
      const optionalUsed = new Set(selected.map((item) => item.id));
      const optional = [];
      for (let index = 0; index < optionalIds.length; index += 1) {
        const id = optionalIds[index];
        const candidate = makeExerciseCandidate(
          id,
          100 + index,
          ids.length + index,
          enjoyment[id] ?? 3,
          equipment,
          'full',
          week,
          sessions,
          budget,
          context.programId,
          null,
          true,
          optionalUsed,
        );
        if (!candidate) continue;
        optionalUsed.add(candidate.id);
        optional.push(candidate);
      }

      for (const candidate of optional) {
        if (selected.length >= ids.length + 3) break;
        const minSets = minSetsFor(candidate);
        let chosenSets = null;
        let chosenSec = null;
        for (let s = candidate.fullSets; s >= minSets; s -= 1) {
          const sec = estimateForSets(candidate, s);
          if (usedSeconds + sec <= targetSeconds) {
            chosenSets = s;
            chosenSec = sec;
            break;
          }
        }
        if (chosenSets == null) continue;
        selected.push({ ...candidate, sets: chosenSets, seconds: chosenSec });
        addedAccessories.push({ id: candidate.id, name: candidate.exercise.name });
        usedSeconds += chosenSec;
      }
    }

    // Build volume by adding sets to priority strength movements (capped to
    // prevent runaway volume). Only add bonus sets once all core planned
    // exercises are included.
    if (trimmedForTime.length === 0) {
      const maxBonusSets = effectiveTotalBudget >= 70 ? 3 : 2;
      let changed = true;
      while (changed) {
        changed = false;
        for (const candidate of selected.filter((item) => !isPractice(item) && item.sets < Math.min(6, item.fullSets + maxBonusSets))) {
          const nextSets = candidate.sets + 1;
          const nextSeconds = estimateForSets(candidate, nextSets);
          const delta = nextSeconds - candidate.seconds;
          if (usedSeconds + delta <= targetSeconds) {
            candidate.sets = nextSets;
            candidate.seconds = nextSeconds;
            usedSeconds += delta;
            bonusSetsAdded += 1;
            changed = true;
          }
        }
      }
    }
  }

  // Phase 2d: Give any leftover minutes back to a scaled practice block (up to
  // its prescribed upper bound) so the session lands right on the chosen budget.
  for (const candidate of selected) {
    if (!isPractice(candidate)) continue;
    const { hi, mid } = parseMinRange(candidate.exercise.durationMin);
    const maxPracticeMin = Math.round(effectiveTotalBudget >= 60 ? (hi || mid || 15) : (mid || hi || 12));
    const currentMin = Number(candidate.durationMin) || Math.round(candidate.seconds / 60);
    const spareMin = Math.floor((targetSeconds - usedSeconds) / 60);
    if (spareMin > 0 && currentMin < maxPracticeMin) {
      const nextMin = Math.min(maxPracticeMin, currentMin + spareMin);
      const deltaSec = (nextMin - currentMin) * 60;
      candidate.durationMin = nextMin;
      candidate.seconds += deltaSec;
      usedSeconds += deltaSec;
    }
  }

  const setsReducedForTime = selected.some((item) => !isPractice(item) && !item.isOptional && item.sets < item.fullSets);
  selected.sort(candidateDisplayOrder);

  const substitutions = selected
    .filter((item) => item.substitutedFrom)
    .map((item) => ({
      fromId: normalizeExerciseId(item.originalId),
      fromName: item.substitutedFrom,
      toId: item.id,
      toName: item.exercise.name,
      reason: item.missingEquipment?.length
        ? `No ${item.missingEquipment.join(' / ').toLowerCase()} selected`
        : 'Adapted to your equipment',
    }));

  const reasons = [];
  if (deload) {
    reasons.push('Deload week: working sets reduced by 1 to prioritize recovery.');
  }
  if (substitutions.length === 1) {
    const sub = substitutions[0];
    reasons.push(`Swapped ${sub.fromName} → ${sub.toName} (${sub.reason.toLowerCase()}).`);
  } else if (substitutions.length > 1) {
    reasons.push(`Adapted ${substitutions.length} exercises to match your current gear.`);
  }
  if (trimmedForTime.length > 0) {
    reasons.push(`Focused on your top ${selected.length} ${selected.length === 1 ? 'movement' : 'movements'} to fit your time budget.`);
  } else if (setsReducedForTime && !deload) {
    reasons.push('Trimmed working sets so every planned movement fits your time.');
  }
  if (addedAccessories.length > 0) {
    reasons.push(`Added ${addedAccessories.map((a) => a.name).join(' & ')} to use your extra time.`);
  } else if (bonusSetsAdded > 0) {
    reasons.push(`Added ${bonusSetsAdded} extra working ${bonusSetsAdded === 1 ? 'set' : 'sets'} for your longer session.`);
  }

  const exercisePlan = selected.map(candidateToPlanItem);
  const exerciseIds = exercisePlan.map((item) => item.id);
  return {
    exercisePlan,
    exerciseIds,
    estimatedMinutes: Math.max(1, Math.min(budget, Math.round(usedSeconds / 60))),
    omitted,
    mode,
    timeBudgetMin: budget,
    paceSummary: getPersonalizedPaceSummary(exerciseIds, sessions),
    adjustments: {
      hasChanges: reasons.length > 0,
      deloadActive: deload,
      substitutions,
      trimmedForTime,
      addedAccessories,
      bonusSetsAdded,
      setsReducedForTime,
      reasons,
    },
  };
};

// Backwards-compatible convenience API used by older components and checks.
export const getExercisesForTimeBudget = (workout, week, minutes, context = {}) =>
  planWorkoutForTimeBudget(workout, week, minutes, context).exerciseIds;

export const estimateExercisesDuration = (exerciseIds, week, minutes, programId = undefined) => {
  const mode = getModeForTimeBudget(minutes);
  const budget = Math.max(10, Math.min(120, Number(minutes) || 30));
  const total = (exerciseIds || []).reduce((sum, id) => {
    const exercise = getExercise(id);
    return sum + estimateExerciseSeconds(exercise, modeSetCount(exercise, mode, isDeloadWeek(week, programId)), budget);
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

const isMaxEffort = (set) =>
  String(set.rpe) === '10'
  || String(set.rir) === '0'
  || (Array.isArray(set.tags) && set.tags.includes('failed'));

const hasTendonSignal = (set) =>
  Array.isArray(set.tags) && set.tags.some((t) => t === 'wrist' || t === 'elbow' || t === 'shoulder' || t === 'pain');

// Summary of recent sessions at the given (or latest) level, using multi-session
// hysteresis so one lucky peak day or one off day never triggers a knee-jerk
// exercise swap or load drop.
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

  const [lo, hi] = [metric.range[0], metric.range[1] ?? metric.range[0]];
  const minRequiredSets = Math.min(2, ex.sets || 2);

  const evalEntry = ({ session, entry }) => {
    const s = workingSets(entry).filter((set) => metric.read(set) != null);
    const vals = s.map(metric.read);
    const sLoads = s.map((set) => Number(set.weight)).filter(Number.isFinite).sort((x, y) => x - y);
    const medLoad = sLoads.length ? sLoads[Math.floor((sLoads.length - 1) / 2)] : 0;
    const failed = s.filter(isMaxEffort).length;
    const tendon = s.filter(hasTendonSignal).length;
    const maxV = vals.length ? Math.max(...vals) : 0;
    const minV = vals.length ? Math.min(...vals) : 0;
    const dropR = maxV > 0 ? (maxV - minV) / maxV : 0;
    const allTop = vals.length >= minRequiredSets && vals.every((v) => v >= hi) && failed === 0 && tendon === 0;
    const allInRange = vals.length > 0 && vals.every((v) => v >= lo);
    const mostlyShort = vals.length > 0 && (vals.filter((v) => v < lo).length / vals.length >= 0.5 || failed / s.length > 0.5);
    const highDropoff = vals.length >= 2 && ((maxV - minV) >= Math.max(4, Math.round(hi * 0.5)) || (dropR >= 0.35 && (maxV - minV) >= 2));
    return {
      session,
      date: session.date,
      sets: s,
      values: vals,
      load: medLoad,
      failedCount: failed,
      tendonCount: tendon,
      allTop,
      allInRange,
      mostlyShort,
      highDropoff,
      total: vals.reduce((sum, v) => sum + v, 0),
    };
  };

  const evaluated = sameLevel.slice(-4).map(evalEntry);
  const current = evaluated[evaluated.length - 1];
  const prev = evaluated.length >= 2 ? evaluated[evaluated.length - 2] : null;
  const { sets, values, load, failedCount, tendonCount, allTop, allInRange, mostlyShort } = current;

  // Count consecutive sessions hitting top, falling short, or suffering sharp drop-off
  // at the same level and (for weighted work) same load.
  const sameLoadAsCurrent = (item) => ex.type !== 'weighted' || Math.abs(item.load - load) < 0.01;
  let consecutiveTop = 0;
  for (let i = evaluated.length - 1; i >= 0; i -= 1) {
    if (sameLoadAsCurrent(evaluated[i]) && evaluated[i].allTop) consecutiveTop += 1;
    else break;
  }
  let consecutiveShort = 0;
  for (let i = evaluated.length - 1; i >= 0; i -= 1) {
    if (sameLoadAsCurrent(evaluated[i]) && evaluated[i].mostlyShort) consecutiveShort += 1;
    else break;
  }
  let consecutiveHighDropoff = 0;
  for (let i = evaluated.length - 1; i >= 0; i -= 1) {
    if (sameLoadAsCurrent(evaluated[i]) && evaluated[i].highDropoff) consecutiveHighDropoff += 1;
    else break;
  }

  // Unified 14-day tendon check across all sessions for this exercise (matches coach.js)
  const latestMs = new Date(current.date || Date.now()).getTime();
  const recentTendonCutoff = (Number.isFinite(latestMs) ? latestMs : Date.now()) - 14 * 86400000;
  const recentTendonCount = history.reduce((count, { session, entry }) => {
    const ts = new Date(session?.date || 0).getTime();
    if (!Number.isFinite(ts) || ts < recentTendonCutoff) return count;
    const hits = workingSets(entry).filter(hasTendonSignal).length;
    return count + hits;
  }, 0);

  // Isolated dip detection: today fell short, but the previous session at this
  // same level & load was clean and in-range — keep the proven baseline.
  const isIsolatedDip = Boolean(
    mostlyShort
    && consecutiveShort === 1
    && prev
    && sameLoadAsCurrent(prev)
    && !prev.mostlyShort
    && prev.values.length > 0,
  );
  const baselineValues = isIsolatedDip ? prev.values : values;

  // Plateau detection across the last 3+ sessions at this same progression level
  let plateauSessions = 0;
  if (evaluated.length >= 3) {
    const lastOut = evaluated[evaluated.length - 1];
    let flatRun = 1;
    for (let i = evaluated.length - 2; i >= 0; i -= 1) {
      const prevOut = evaluated[i];
      const sameOrLowerLoad = ex.type !== 'weighted' || lastOut.load <= prevOut.load;
      if (sameOrLowerLoad && lastOut.total <= prevOut.total) {
        flatRun += 1;
      } else {
        break;
      }
    }
    if (flatRun >= 3) plateauSessions = flatRun;
  }

  const isHighCns = HIGH_CNS_EXERCISE_IDS.has(canonicalId) || ex.type === 'weighted';

  return {
    ex,
    metric,
    lo,
    hi,
    sets,
    values,
    baselineValues,
    lastLevel,
    level: wantLevel,
    sessionsAtLevel: sameLevel.length,
    date: current.date,
    load,
    isHighCns,
    failedCount,
    tendonCount,
    recentTendonCount,
    consecutiveTop,
    consecutiveShort,
    consecutiveHighDropoff,
    isIsolatedDip,
    plateau: plateauSessions >= 3 && !allTop,
    plateauSessions,
    allTop,
    allInRange,
    mostlyShort,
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
  if (analysis.plateau) {
    return { status: 'plateau', message: `Stalled for ${analysis.plateauSessions} sessions — try longer rest, a micro-progression, or a lighter wave.` };
  }
  if (analysis.allInRange) {
    return { status: 'on_track', message: 'All sets in range. Push the weaker sets toward the top.' };
  }
  return { status: 'building', message: 'Still building. Focus on quality reps and consistency.' };
};

const roundTo125 = (value) => Math.max(0, Math.round(value / 1.25) * 1.25);

// Realistic calisthenics double progression: prioritize nudging the lagging set(s)
// by 1 step (+1 rep or +2s hold) toward the top of the target range, rather than
// demanding unrealistic jumps across every single set at once when sets are uneven.
const nextSetTargets = (analysis) => {
  const step = analysis.metric.step;
  const minVal = Math.min(...analysis.values);
  const maxVal = Math.max(...analysis.values);
  const uneven = maxVal - minVal >= step * 2;
  return analysis.values.map((value) => {
    if (uneven && value === maxVal && value >= analysis.lo) {
      return Math.min(analysis.hi, value);
    }
    return Math.min(analysis.hi, Math.max(analysis.lo, value + step));
  });
};

// Map a confirmed movement benchmark band to an ordinal starting tier (1..3) or null.
const benchmarkBandToTier = (category, band) => {
  if (typeof band !== 'string') return null;
  const lower = band.trim().toLowerCase().replace(/\s+/g, '').replace(/[–—]/g, '-');
  if (!lower || lower === 'unsure' || lower === 'unknown') return null;
  if (category === 'skill') {
    if (lower === 'notyet' || lower === '<15s') return 1;
    if (lower === '15-30s') return 2;
    if (lower === '30s+') return 3;
    return null;
  }
  if (category === 'pull') {
    if (lower === 'learning' || lower === '0') return 1;
    if (lower === '1-5' || lower === '6-12') return 2;
    if (lower === '13-20' || lower === '20+') return 3;
    return null;
  }
  if (category === 'legs') {
    if (lower === 'learning' || lower === '0' || lower === '1-5' || lower === '6-12') return 1;
    if (lower === '13-20') return 2;
    if (lower === '20+') return 3;
    return null;
  }
  if (lower === 'learning' || lower === '0' || lower === '1-5') return 1;
  if (lower === '6-12') return 2;
  if (lower === '13-20' || lower === '20+') return 3;
  return null;
};

// options.level: the progression level currently selected for this exercise.
// ── Single source of truth for personalized working set targets ───────────────
// Combines exercise history (via getRepRecommendation), phase/deload context,
// confirmed movement benchmarks, training pace, and athlete experience (when
// no history exists yet). Never recommends max effort as an ordinary target.
export const getPersonalizedSetTarget = ({
  exerciseId,
  sessions = [],
  week = 1,
  programId = null,
  setIndex = 0,
  level = null,
  athleteExperience = 'Intermediate',
  athleteProfile = null,
  coachTargets = null,
  coachField = null,
} = {}) => {
  const ex = getExercise(exerciseId);
  if (!ex || isPracticeType(ex.type) || (!ex.targetReps && !ex.targetSec)) return null;

  const isHold = ex.type === 'hold';
  const field = isHold ? 'hold' : 'reps';
  const unit = isHold ? 's' : '';
  const rawRange = isHold ? ex.targetSec : ex.targetReps;
  const lo = Array.isArray(rawRange) ? Number(rawRange[0]) : Number(rawRange);
  const hi = Array.isArray(rawRange) ? Number(rawRange[1] ?? rawRange[0]) : lo;
  if (!Number.isFinite(lo)) return null;

  const deload = isDeloadWeek(week, programId);
  const phaseKey = getPhaseForWeek(week, programId)?.key || 'accumulation';

  if (coachField === field && Array.isArray(coachTargets) && coachTargets.length > 0) {
    const val = coachTargets[Math.min(Math.max(0, setIndex), coachTargets.length - 1)];
    if (Number.isFinite(val)) {
      return {
        field,
        unit,
        displayTarget: val,
        fillValue: val,
        source: deload ? 'deload' : 'coach',
        badge: deload ? 'Deload target' : 'Target',
        reason: deload ? 'Lighter recovery week — keep reps crisp.' : 'Adapted from your recent sessions.',
      };
    }
  }

  const rec = getRepRecommendation(ex.id, sessions, week, programId, { level });
  if (rec && rec.field === field && Array.isArray(rec.targets) && rec.targets.length > 0) {
    const val = rec.targets[Math.min(Math.max(0, setIndex), rec.targets.length - 1)];
    if (Number.isFinite(val)) {
      const badge = rec.action === 'deload'
        ? 'Deload target'
        : rec.action === 'test'
          ? 'Test week target'
          : 'Target';
      return {
        field,
        unit,
        displayTarget: val,
        fillValue: val,
        source: rec.action || 'history',
        badge,
        reason: rec.headline || rec.text || 'Based on your recent performance.',
      };
    }
  }

  const sc = athleteProfile?.setupContext || null;
  const exp = (sc?.experience === 'Beginner' || sc?.experience === 'Advanced' || sc?.experience === 'Intermediate')
    ? sc.experience
    : (athleteExperience === 'Beginner' || athleteExperience === 'Advanced' ? athleteExperience : 'Intermediate');

  // Prefer movement-specific confirmed benchmark over global experience when no history exists yet.
  const benchmarks = sc?.benchmarks || {};
  let bmTier = null;
  if (ex.category === 'pull') bmTier = benchmarkBandToTier('pull', benchmarks.pullups || benchmarks.rows);
  else if (ex.category === 'push') bmTier = benchmarkBandToTier('push', benchmarks.pushups || benchmarks.dips);
  else if (ex.category === 'legs') bmTier = benchmarkBandToTier('legs', benchmarks.squats);
  else if (ex.category === 'skill') bmTier = benchmarkBandToTier('skill', benchmarks.wall_handstand);

  const effectiveTier = bmTier ?? (exp === 'Beginner' ? 1 : exp === 'Advanced' ? 3 : 2);
  const pace = typeof sc?.trainingPace === 'string' ? sc.trainingPace.toLowerCase() : 'balanced';
  const span = Math.max(0, hi - lo);
  const step = isHold ? 2 : 1;

  if (deload) {
    return {
      field,
      unit,
      displayTarget: lo,
      fillValue: lo,
      source: 'deload',
      badge: 'Deload target',
      reason: 'Lighter week — aim for clean, controlled volume.',
    };
  }

  if (span <= step) {
    const startVal = effectiveTier === 3 && phaseKey !== 'consolidation' && pace !== 'sustainable' ? hi : lo;
    return {
      field,
      unit,
      displayTarget: startVal,
      fillValue: startVal,
      source: bmTier != null ? 'benchmark' : 'estimate',
      badge: 'Starting target',
      reason: bmTier != null
        ? 'Estimated from your movement baseline — adapts once you log.'
        : `Estimated for ${exp.toLowerCase()} level — adjust after your first set.`,
    };
  }

  const roundToStep = (v) => Math.max(lo, Math.min(hi, Math.round(v / step) * step));
  let rangeLo = lo;
  let rangeHi = hi;
  if (effectiveTier === 1) {
    rangeLo = lo;
    rangeHi = roundToStep(lo + span * 0.45);
  } else if (effectiveTier === 2) {
    rangeLo = roundToStep(lo + span * 0.25);
    rangeHi = roundToStep(lo + span * 0.72);
  } else {
    rangeLo = roundToStep(lo + span * 0.5);
    rangeHi = hi;
  }

  // Apply training pace conservatively without prescribing maximal effort as an ordinary working target.
  if (pace === 'sustainable') {
    rangeHi = Math.max(rangeLo, roundToStep(rangeHi - span * 0.15));
  } else if (pace === 'challenging' && phaseKey !== 'consolidation') {
    rangeLo = Math.min(rangeHi, roundToStep(rangeLo + span * 0.12));
  }

  if (rangeHi < rangeLo) rangeHi = rangeLo;
  const fillValue = roundToStep((rangeLo + rangeHi) / 2);

  return {
    field,
    unit,
    displayTarget: rangeHi > rangeLo ? [rangeLo, rangeHi] : fillValue,
    fillValue,
    source: bmTier != null ? 'benchmark' : 'estimate',
    badge: 'Starting target',
    reason: bmTier != null
      ? 'Estimated from your movement baseline — adapts once you log.'
      : `Realistic ${exp.toLowerCase()} working range — adapts once you log.`,
  };
};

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
  const field = metric.field;
  const defaultSets = Math.max(1, ex.sets || 3);

  if (isDeloadWeek(week, programId)) {
    const holdTargets = analysis.values?.length ? analysis.values : Array(defaultSets).fill(metric.range[0]);
    return {
      action: 'deload',
      headline: 'Deload week — keep reps crisp',
      text: 'Deload — match last load, fewer sets. No new maxes.',
      coachTip: 'Protect tendons and nervous system this week; leave 3+ reps in reserve.',
      targets: holdTargets,
      lastValues: analysis.values || [],
      field,
      unit,
      grade: 'solid',
    };
  }
  const phaseKey = getPhaseForWeek(week, programId).key;
  if (phaseKey === 'comparison' || phaseKey === 'test') {
    const testTargets = analysis.values?.length ? nextSetTargets(analysis) : Array(defaultSets).fill(metric.range[1] ?? metric.range[0]);
    const text = ex.type === 'weighted'
      ? 'Test week — go for a max load at the target reps. Full recovery between sets.'
      : (ex.type === 'hold' || ex.type === 'reps_hold')
        ? 'Test week — attempt a max hold with full recovery. Compare to week 1.'
        : 'Test week — go for a rep PR with full recovery between sets.';
    return {
      action: 'test',
      headline: 'Test week — full recovery',
      text,
      coachTip: 'Rest 3+ min before top efforts so fatigue does not mask your true strength.',
      targets: testTargets,
      lastValues: analysis.values || [],
      field,
      unit,
      suggestedRestSec: Math.max(180, ex.restSec || 180),
      grade: 'strong',
    };
  }

  // A level you have not trained yet: no baseline, start safely in range.
  if (!analysis.values?.length) {
    const harder = levels.indexOf(chosenLevel) > levels.indexOf(latest.lastLevel);
    const startVal = harder ? metric.range[0] : (metric.range[1] ?? metric.range[0]);
    return {
      action: 'build',
      headline: harder ? `New level — start at ${startVal}${unit}` : `Own the range (${range})`,
      text: harder
        ? `New level — start at ${metric.range[0]}${unit} and own the range (${range}).`
        : `Aim for the top of the range (${range}) at this level.`,
      coachTip: 'Build clean technique on this variation before pushing to failure.',
      targets: Array(defaultSets).fill(startVal),
      lastValues: [],
      field,
      unit,
      grade: 'building',
    };
  }

  const nowMs = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const daysSince = (nowMs - new Date(analysis.date).getTime()) / 86400000;
  if (Number.isFinite(daysSince) && daysSince > STALE_HISTORY_DAYS) {
    return {
      action: 'hold',
      headline: `Returning after ${Math.round(daysSince)} days`,
      text: `${Math.round(daysSince)} days since last time — repeat ${analysis.values.join(' · ')}${unit} before pushing.`,
      coachTip: 'Match your last numbers cleanly today so connective tissue re-adapts smoothly.',
      targets: analysis.values,
      lastValues: analysis.values,
      field,
      unit,
      ...(ex.type === 'weighted' ? { weight: analysis.load } : {}),
      grade: 'solid',
    };
  }

  const baseVals = analysis.baselineValues?.length ? analysis.baselineValues : analysis.values;
  const targets = nextSetTargets({ ...analysis, values: baseVals });
  const targetText = `${targets.join(' · ')}${unit}`;
  const minVal = Math.min(...analysis.values);
  const maxVal = Math.max(...analysis.values);
  const extremeOver = minVal >= analysis.hi + Math.max(4, Math.round(analysis.hi * 0.5));
  const extremeUnder = maxVal < Math.max(1, Math.floor(analysis.lo * 0.6));
  const dropRatio = maxVal > 0 ? (maxVal - minVal) / maxVal : 0;
  const highDropoff = analysis.values.length >= 2
    && ((maxVal - minVal) >= Math.max(4, Math.round(analysis.hi * 0.5)) || (dropRatio >= 0.35 && (maxVal - minVal) >= 2));
  const nextProgEx = getAdjacentProgressionExercise(exerciseId, 1);
  const prevProgEx = getAdjacentProgressionExercise(exerciseId, -1);
  const highCnsRestSec = analysis.isHighCns ? Math.max(150, (ex.restSec || 120) + 30) : null;

  // Multi-session hysteresis gates:
  // - Advance / add load requires 2 consecutive clean top sessions (or extremeOver).
  // - Regress / drop load requires 2 consecutive short sessions (or extremeUnder on a brand-new 1st attempt).
  const confirmedAdvance = analysis.consecutiveTop >= 2 || extremeOver;
  const confirmedRegress = analysis.consecutiveShort >= 2 || (extremeUnder && analysis.sessionsAtLevel === 1);

  // Tendon discomfort signal across the 14-day window takes priority over pushing progression
  if (analysis.tendonCount > 0 || analysis.recentTendonCount > 0) {
    return {
      action: 'hold',
      headline: analysis.tendonCount > 0 ? 'Tendon tweak flagged last session' : 'Recent joint note in last 14 days',
      text: `Joint stress flagged recently — hold ${baseVals.join(' · ')}${unit} with strict control.`,
      coachTip: 'Keep every rep pain-free, slow the lowering phase, and step down a variation only if stiffness returns.',
      targets: baseVals,
      lastValues: analysis.values,
      field,
      unit,
      ...(ex.type === 'weighted' ? { weight: analysis.load } : {}),
      ...(analysis.tendonCount > 0 && prevProgEx ? { prevExerciseId: prevProgEx.id } : {}),
      suggestedRestSec: Math.max(120, ex.restSec || 90),
      grade: 'caution',
    };
  }

  if (phaseKey === 'consolidation' && analysis.allTop) {
    return {
      action: 'hold',
      headline: 'Consolidation — own this output',
      text: 'Consolidation — hold this level and keep every rep clean.',
      coachTip: 'Lock in crisp form at the top of the range before test week.',
      targets: analysis.values,
      lastValues: analysis.values,
      field,
      unit,
      grade: 'solid',
    };
  }

  if (ex.type === 'weighted') {
    const load = analysis.load;
    if (extremeOver && analysis.allTop) {
      const jump = load < 10 ? 2.5 : 5;
      const next = Number((load + jump).toFixed(2));
      return {
        action: 'add_load',
        headline: `Step up to ${formatLoad(next)}`,
        text: `Way above range (${minVal}+). Jump to ${formatLoad(next)} and rebuild from ${analysis.lo}.`,
        coachTip: 'You outgrew this load across every set — increase weight and start cleanly at the bottom of the rep range.',
        weight: next,
        targets: analysis.values.map(() => analysis.lo),
        lastValues: analysis.values,
        field,
        unit,
        suggestedRestSec: highCnsRestSec,
        grade: 'elite',
      };
    }
    if (analysis.allTop) {
      const next = Number((load + (load < 10 ? 1.25 : 2.5)).toFixed(2));
      if (!confirmedAdvance) {
        return {
          action: 'confirm',
          headline: `Confirm ${analysis.hi} reps once more`,
          text: `Every set hit ${analysis.hi}. Repeat ${formatLoad(load)} one more clean session to lock in ${formatLoad(next)}.`,
          coachTip: 'Confirming the top of the range twice prevents jumping load on a single high-energy day.',
          weight: load,
          targets: analysis.values.map(() => analysis.hi),
          lastValues: analysis.values,
          field,
          unit,
          grade: 'strong',
        };
      }
      return {
        action: 'add_load',
        headline: `Add load → ${formatLoad(next)}`,
        text: `Confirmed ${analysis.hi} reps across ${analysis.consecutiveTop} sessions. Go ${formatLoad(next)} and start at ${analysis.lo}.`,
        coachTip: 'Double progression earned across consecutive sessions — lock in the new weight cleanly.',
        weight: next,
        targets: analysis.values.map(() => analysis.lo),
        lastValues: analysis.values,
        field,
        unit,
        suggestedRestSec: highCnsRestSec,
        grade: 'strong',
      };
    }
    if ((extremeUnder || analysis.mostlyShort) && load > 0) {
      if (!confirmedRegress) {
        return {
          action: 'hold',
          headline: `Hold ${formatLoad(load)} — one off day`,
          text: `One off day doesn't erase your baseline. Stay at ${formatLoad(load)} and aim ${baseVals.join(' · ')}.`,
          coachTip: 'Sleep, stress, and recovery fluctuate. Repeat this load cleanly before trimming weight.',
          weight: load,
          targets: baseVals,
          lastValues: analysis.values,
          field,
          unit,
          suggestedRestSec: highCnsRestSec || Math.max(120, ex.restSec || 120),
          grade: 'solid',
        };
      }
      const lighter = roundTo125(load * (extremeUnder ? 0.85 : 0.9));
      return {
        action: 'regress',
        headline: `Trim load to ${formatLoad(lighter)}`,
        text: analysis.consecutiveShort >= 2
          ? `Fell short ${analysis.consecutiveShort} sessions in a row. Drop to ${formatLoad(lighter)} and rebuild ${range}.`
          : `Far below target (${range}). Drop to ${formatLoad(lighter)} for clean reps.`,
        coachTip: 'Trimming 10–15% after consecutive short sessions restores clean stimulus and momentum.',
        weight: lighter,
        targets: analysis.values.map(() => analysis.lo),
        lastValues: analysis.values,
        field,
        unit,
        grade: 'caution',
      };
    }
    if (highDropoff) {
      return {
        action: 'rest_more',
        headline: `Rest ${Math.round((highCnsRestSec || 180) / 60 * 10) / 10} min between sets`,
        text: `Big drop-off (${maxVal} → ${minVal}${unit}). Pace set 1 and take full rest · aim ${targetText}.`,
        coachTip: 'Heavy weighted calisthenics taxes the CNS — leave 1–2 reps in reserve on set 1 and rest fully.',
        weight: load,
        targets,
        lastValues: analysis.values,
        field,
        unit,
        suggestedRestSec: highCnsRestSec || 180,
        grade: 'caution',
      };
    }
    if (analysis.plateau) {
      return {
        action: 'plateau',
        headline: `Plateau (${analysis.plateauSessions} sessions)`,
        text: `Stalled at ${formatLoad(load)} for ${analysis.plateauSessions} sessions — rest 3 min and chase +1 rep on set 1 (${targetText}).`,
        coachTip: 'Break a weighted plateau by resting a full 3 min or adding 1 crisp back-off set.',
        weight: load,
        targets,
        lastValues: analysis.values,
        field,
        unit,
        plateau: true,
        suggestedRestSec: Math.max(180, ex.restSec || 180),
        grade: 'caution',
      };
    }
    if (load <= 0) {
      return {
        action: 'build',
        headline: `Build toward ${targetText}`,
        text: `Aim ${targetText} (last ${analysis.values.join(' · ')}).`,
        coachTip: 'Push lagging sets +1 rep before adding external weight.',
        targets,
        lastValues: analysis.values,
        field,
        unit,
        grade: 'building',
      };
    }
    return {
      action: 'build',
      headline: `Hold ${formatLoad(load)} · build reps`,
      text: `Stay at ${formatLoad(load)} · aim ${targetText}.`,
      coachTip: 'Climb each set cleanly to the top of the range before adding weight.',
      weight: load,
      targets,
      lastValues: analysis.values,
      field,
      unit,
      grade: 'solid',
    };
  }

  const levelIndex = levels.indexOf(analysis.level);
  if (analysis.allTop) {
    if (nextProgEx) {
      if (!confirmedAdvance) {
        return {
          action: 'confirm',
          headline: `One more clean session to unlock ${nextProgEx.name}`,
          text: `Every set hit the top. Confirm ${analysis.hi}${unit} one more session before moving to ${nextProgEx.name}.`,
          coachTip: `Owning ${range} twice in a row builds tendon readiness so ${nextProgEx.name} sticks.`,
          targets: analysis.values.map(() => analysis.hi),
          lastValues: analysis.values,
          field,
          unit,
          grade: 'strong',
        };
      }
      return {
        action: 'advance',
        headline: `Ready for ${nextProgEx.name}`,
        text: `Confirmed across ${analysis.consecutiveTop} sessions — every set hit the top. Move up to ${nextProgEx.name} next.`,
        coachTip: `You mastered ${range} consistently — swap up to ${nextProgEx.name} to keep progressing.`,
        nextExerciseId: nextProgEx.id,
        targets: analysis.values.map(() => analysis.hi),
        lastValues: analysis.values,
        field,
        unit,
        grade: 'elite',
      };
    }
    if (levelIndex >= 0 && levelIndex < levels.length - 1) {
      if (!confirmedAdvance) {
        return {
          action: 'confirm',
          headline: `Confirm top of range once more`,
          text: `Every set hit the top. Repeat once more cleanly before stepping up to ${levels[levelIndex + 1]}.`,
          coachTip: 'Two clean top-range sessions prove you truly own this level.',
          targets: analysis.values.map(() => analysis.hi),
          lastValues: analysis.values,
          field,
          unit,
          grade: 'strong',
        };
      }
      return {
        action: 'advance',
        headline: `Advance to ${levels[levelIndex + 1]}`,
        text: `Every set hit the top across ${analysis.consecutiveTop} sessions. Try ${levels[levelIndex + 1]} next.`,
        coachTip: 'Clean, repeatable mastery across all sets — step up to the next progression level.',
        targets: analysis.values.map(() => analysis.hi),
        lastValues: analysis.values,
        field,
        unit,
        grade: 'elite',
      };
    }
    const pushMore = analysis.values.map((v) => v + metric.step);
    return ex.type === 'hold'
      ? {
          action: 'add_set',
          headline: `Top hold hit (${analysis.hi}s)`,
          text: `Every hold reached ${analysis.hi}s. Add 2–3s or a harder variation.`,
          coachTip: 'Add 2s per hold, add a 4th set, or step up to a harder leverage variation.',
          targets: pushMore,
          lastValues: analysis.values,
          field,
          unit,
          grade: 'strong',
        }
      : {
          action: 'add_set',
          headline: `Top reps hit (${analysis.hi})`,
          text: `Every set hit ${analysis.hi}. Add a rep, slow the tempo or a harder variation.`,
          coachTip: 'Use a 3s eccentric pause, add 1 extra set, or progress to a harder leverage variation.',
          targets: pushMore,
          lastValues: analysis.values,
          field,
          unit,
          grade: 'strong',
        };
  }
  if (extremeUnder || analysis.mostlyShort) {
    // Protect against single-session bad days: hold the proven baseline before regressing!
    if (!confirmedRegress) {
      return {
        action: 'hold',
        headline: 'Off day — stay at this level',
        text: `One off day doesn't mean you lost strength. Keep this variation and aim ${baseVals.join(' · ')}${unit}.`,
        coachTip: 'Take full rest and repeat this level cleanly before considering a step back.',
        targets: baseVals,
        lastValues: analysis.values,
        field,
        unit,
        suggestedRestSec: (ex.restSec || 90) + 30,
        grade: 'solid',
      };
    }
    if (prevProgEx) {
      return {
        action: 'regress',
        headline: `Consider ${prevProgEx.name}`,
        text: analysis.consecutiveShort >= 2
          ? `Fell short of ${range} for ${analysis.consecutiveShort} sessions. Step back to ${prevProgEx.name} to rebuild inside the range.`
          : `Fell short of ${range}. Step back to ${prevProgEx.name} to work inside the range.`,
        coachTip: `Stepping back to ${prevProgEx.name} builds cleaner volume and joint tolerance inside ${range}.`,
        prevExerciseId: prevProgEx.id,
        targets: analysis.values.map(() => analysis.lo),
        lastValues: analysis.values,
        field,
        unit,
        grade: 'caution',
      };
    }
    if (levelIndex > 0) {
      return {
        action: 'regress',
        headline: `Step back to ${levels[levelIndex - 1]}`,
        text: `Fell short of ${range} across ${analysis.consecutiveShort} sessions. Use ${levels[levelIndex - 1]} to work inside the range.`,
        coachTip: 'Working inside the target range yields better strength gains than grinding short sets.',
        targets: analysis.values.map(() => analysis.lo),
        lastValues: analysis.values,
        field,
        unit,
        grade: 'caution',
      };
    }
    return {
      action: 'rest_more',
      headline: 'Rest longer to hit range',
      text: `Fell short of ${range}. Rest a little longer and aim ${targetText}.`,
      coachTip: 'Give yourself an extra 30–45s rest and keep set 1 crisp so later sets hold up.',
      targets,
      lastValues: analysis.values,
      field,
      unit,
      suggestedRestSec: (ex.restSec || 90) + 30,
      grade: 'caution',
    };
  }
  if (highDropoff) {
    const restHint = analysis.isHighCns
      ? `High-CNS drop-off (${maxVal} → ${minVal}${unit}) — rest ${formatRest(highCnsRestSec)} and pace set 1.`
      : `Big drop-off (${maxVal} → ${minVal}${unit}). Pace set 1 and rest fully · aim ${targetText}.`;
    return {
      action: 'rest_more',
      headline: analysis.isHighCns ? 'High-CNS drop-off — rest longer' : 'Sharp drop-off across sets',
      text: restHint,
      coachTip: 'Leave 1–2 reps in reserve on set 1 and take full rest so every set stays productive.',
      targets,
      lastValues: analysis.values,
      field,
      unit,
      // Only suggest stepping down an exercise if drop-off repeats across 2+ consecutive sessions
      ...(analysis.consecutiveHighDropoff >= 2 && prevProgEx ? { prevExerciseId: prevProgEx.id } : {}),
      suggestedRestSec: highCnsRestSec || (ex.restSec || 90) + 30,
      grade: 'caution',
    };
  }
  if (analysis.plateau) {
    return {
      action: 'plateau',
      headline: `Plateau (${analysis.plateauSessions} sessions)`,
      text: `Same output for ${analysis.plateauSessions} sessions — ${analysis.isHighCns ? `rest ${formatRest(highCnsRestSec)} and ` : ''}nudge set 1 to ${targets[0]}${unit}.`,
      coachTip: 'Break the plateau by taking fuller rest, adding a brief pause on set 1, or swapping to a close variation for 2 weeks.',
      targets,
      lastValues: analysis.values,
      field,
      unit,
      plateau: true,
      suggestedRestSec: highCnsRestSec || (ex.restSec || 90) + 30,
      grade: 'caution',
    };
  }
  return {
    action: 'build',
    headline: `Build to ${targetText}`,
    text: `Aim ${targetText} (last ${analysis.values.join(' · ')}${unit}).`,
    coachTip: 'Double progression: add 1 clean rep or 2s hold on lagging sets until all sets hit the top of the range.',
    targets,
    lastValues: analysis.values,
    field,
    unit,
    grade: 'solid',
  };
};

// Single source of truth for the live Active Workout per-set target readout
// (e.g. "Target: 8 reps (Last: 7)") with support for quick on-the-fly overrides.
export const getSetTargetContext = (exercise, setIndex = 0, recommendation = null, prevSets = null, overrideTarget = null) => {
  if (!exercise || isPracticeType(exercise.type)) return null;
  const isHold = exercise.type === 'hold';
  const range = isHold ? exercise.targetSec : exercise.targetReps;
  if (!range) return null;
  const lo = Array.isArray(range) ? range[0] : Number(range) || 0;
  const hi = Array.isArray(range) ? (range[1] ?? range[0]) : lo;
  const unit = isHold ? 's' : 'reps';
  const step = isHold ? 2 : 1;

  const recTargets = recommendation?.targets;
  const recommended = Array.isArray(recTargets) && recTargets.length
    ? (recTargets[setIndex] ?? recTargets[recTargets.length - 1])
    : lo;

  const prevSet = Array.isArray(prevSets) ? (prevSets[setIndex] ?? prevSets[prevSets.length - 1]) : null;
  const lastFromPrev = prevSet ? (isHold ? prevSet.actualSec : prevSet.actualReps) : null;
  const lastFromRec = Array.isArray(recommendation?.lastValues) && recommendation.lastValues.length
    ? (recommendation.lastValues[setIndex] ?? recommendation.lastValues[recommendation.lastValues.length - 1])
    : null;
  const lastValue = lastFromPrev != null ? lastFromPrev : lastFromRec;

  const activeTarget = Number.isFinite(overrideTarget) && overrideTarget > 0 ? overrideTarget : recommended;
  return {
    recommended,
    activeTarget,
    lastValue,
    lo,
    hi,
    unit,
    step,
    field: isHold ? 'hold' : 'reps',
    isAdjusted: Number.isFinite(overrideTarget) && overrideTarget > 0 && overrideTarget !== recommended,
  };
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
  if (type === 'weighted') return `${prog}${formatLoad(set.weight ?? 0, opts.unit, { space: false })} × ${set.actualReps ?? 0}`;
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
      label: weight > 0 ? `${formatLoad(weight)} × ${set.actualReps}` : `${set.actualReps} reps`,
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
    const weights = sets.map((s) => Number(s.weight) || 0);
    const allSame = weights.every((w) => w === weights[0]);
    if (allSame) {
      const w = weights[0];
      const reps = sets.map((s) => s.actualReps ?? 0).join(' / ');
      return w > 0 ? `${formatLoad(w)}, ${reps}` : `${reps} reps`;
    }
    return sets
      .map((s) => (Number(s.weight) > 0 ? `${formatLoad(s.weight, undefined, { space: false })}×${s.actualReps ?? 0}` : `${s.actualReps ?? 0}`))
      .join(' / ');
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
export const getProgramDurationWeeks = (programId) => {
  const weeks = getWeeks(programId);
  return Array.isArray(weeks) && weeks.length > 0 ? weeks.length : 8;
};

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
  const totalWeeks = getProgramDurationWeeks(programId);
  if (loadCurrentWeek(programId, totalWeeks) === 1) {
    let lastFinalWeek = -1;
    for (let index = 0; index < programSessions.length; index += 1) {
      if (Number(programSessions[index].week) === totalWeeks) lastFinalWeek = index;
    }
    const hasWeekOneAfterReset = lastFinalWeek >= 0
      && programSessions.slice(lastFinalWeek + 1).some((session) => Number(session.week) === 1);
    if (lastFinalWeek >= 0 && !hasWeekOneAfterReset) return [];
  }

  // Older installs may have workout history from a previous cycle but no
  // saved cycle-start timestamp. Detect the latest week-number reset (e.g.
  // final week -> Week 1) so old cycle data cannot leak into the new overview.
  const resetFloor = Math.max(2, totalWeeks - 1);
  let latestCycleStart = 0;
  for (let index = 1; index < programSessions.length; index += 1) {
    const previousWeek = Number(programSessions[index - 1].week);
    const nextWeek = Number(programSessions[index].week);
    if (Number.isFinite(previousWeek) && Number.isFinite(nextWeek) && previousWeek >= resetFloor && nextWeek === 1) {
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
  const totalWeeks = getProgramDurationWeeks(programId);
  if (currentWeek < totalWeeks) return null;
  const required = getRequiredWorkoutsPerWeek(programId);
  const completedIds = getCompletedWorkoutIdsForWeek(sessions, totalWeeks, programId);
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
  const totalWeeks = getProgramDurationWeeks(pid);
  const currentWeek = loadCurrentWeek(pid, totalWeeks);
  if (currentWeek >= totalWeeks) return { week: currentWeek, advanced: false };
  const required = getRequiredWorkoutsPerWeek(pid);
  if (!required) return { week: currentWeek, advanced: false };
  const completedIds = getCompletedWorkoutIdsForWeek(sessions, currentWeek, pid);
  if (completedIds.size >= required && hasProgramPatternCoverage(completedIds, pid)) {
    const next = currentWeek + 1;
    saveCurrentWeek(next, pid, totalWeeks);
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
    const rawDelta = to - from;
    if (rawDelta <= 0) return;
    const weightUnit = getWeightUnit();
    const isWeighted = ex.type === 'weighted';
    const displayFrom = isWeighted ? kgToDisplayWeight(from, weightUnit) : from;
    const displayTo = isWeighted ? kgToDisplayWeight(to, weightUnit) : to;
    const displayDelta = isWeighted ? Number((displayTo - displayFrom).toFixed(2)) : rawDelta;
    const unit = isWeighted ? ` ${weightUnit}` : (ex.type === 'hold' || ex.type === 'reps_hold') ? 's' : ' reps';
    out.push({
      exerciseId: ex.id,
      name: ex.name,
      category: ex.category,
      visualId: ex.visualId,
      from: displayFrom,
      to: displayTo,
      delta: displayDelta,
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
  'bl_tuck', 'skin_the_cat',
  'ring_support_hold', 'pppu',
]);

const REAR_DELT_IDS = new Set([
  'band_facepull', 'rear_delt_ring_rows', 'ring_reardelt_fly', 'ring_rear_delt_flyes',
  'prone_w_raise', 'prone_ytw', 'wall_slide', 'scap_pullup', 'shoulder_dislocates', 'thoracic_opener',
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

  // 5. Plateau scan across recently trained movements
  const recentIds = new Set();
  recent.forEach((s) => {
    (s.exercises || []).forEach((e) => {
      if ((e.sets || []).some((st) => st.completed && !st.skipped)) {
        recentIds.add(normalizeExerciseId(e.exerciseId));
      }
    });
  });
  const plateaus = [];
  recentIds.forEach((id) => {
    const analysis = analyzeExerciseHistory(id, sessions);
    if (analysis?.plateau && analysis.ex) {
      plateaus.push({
        exerciseId: id,
        name: analysis.ex.name,
        sessionsCount: analysis.plateauSessions,
        isHighCns: analysis.isHighCns,
        tip: analysis.isHighCns
          ? 'Extend rest to 2.5–3 min or pause set 1 to break through.'
          : 'Try a 3s eccentric, extra rest, or a close variation for 2 weeks.',
      });
    }
  });
  if (plateaus.length) {
    const top = plateaus[0];
    alerts.push({
      id: `plateau_${top.exerciseId}`,
      severity: 'info',
      title: `${top.name} stalled (${top.sessionsCount} sessions)`,
      detail: top.tip,
      targetExerciseId: top.exerciseId,
    });
  }

  let status = 'balanced';
  if (!enoughData && tendonSignals.length === 0 && plateaus.length === 0) status = 'baseline';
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
    plateaus,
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

export const ANATOMICAL_MUSCLES = [
  { id: 'chest', label: 'Chest', group: 'push', view: 'front', target14d: 14 },
  { id: 'front_delts', label: 'Front Delts', group: 'push', view: 'front', target14d: 14 },
  { id: 'rear_delts', label: 'Rear Delts', group: 'pull', view: 'back', target14d: 10 },
  { id: 'biceps', label: 'Biceps', group: 'pull', view: 'front', target14d: 10 },
  { id: 'triceps', label: 'Triceps', group: 'push', view: 'back', target14d: 12 },
  { id: 'forearms', label: 'Forearms', group: 'pull', view: 'both', target14d: 10 },
  { id: 'upper_back', label: 'Upper Back & Traps', group: 'pull', view: 'back', target14d: 12 },
  { id: 'lats', label: 'Lats', group: 'pull', view: 'back', target14d: 14 },
  { id: 'abs', label: 'Abs', group: 'core', view: 'front', target14d: 14 },
  { id: 'obliques', label: 'Obliques', group: 'core', view: 'front', target14d: 10 },
  { id: 'lower_back', label: 'Lower Back', group: 'core', view: 'back', target14d: 10 },
  { id: 'glutes', label: 'Glutes', group: 'legs', view: 'back', target14d: 12 },
  { id: 'quads', label: 'Quads', group: 'legs', view: 'front', target14d: 14 },
  { id: 'hamstrings', label: 'Hamstrings', group: 'legs', view: 'back', target14d: 12 },
  { id: 'calves', label: 'Calves', group: 'legs', view: 'both', target14d: 10 },
];

export const ANATOMICAL_MUSCLE_MAP = Object.fromEntries(
  ANATOMICAL_MUSCLES.map((m) => [m.id, m]),
);

const MUSCLE_TAG_WEIGHTS = {
  Chest: [{ id: 'chest', ratio: 1 }],
  'Inner chest': [{ id: 'chest', ratio: 1 }],
  'Upper chest': [{ id: 'chest', ratio: 1 }, { id: 'front_delts', ratio: 0.35 }],
  Shoulders: [{ id: 'front_delts', ratio: 1 }, { id: 'rear_delts', ratio: 0.25 }],
  'Rear delts': [{ id: 'rear_delts', ratio: 1 }],
  Triceps: [{ id: 'triceps', ratio: 1 }],
  Biceps: [{ id: 'biceps', ratio: 1 }],
  Brachialis: [{ id: 'biceps', ratio: 0.85 }, { id: 'forearms', ratio: 0.5 }],
  Forearms: [{ id: 'forearms', ratio: 1 }],
  Grip: [{ id: 'forearms', ratio: 0.9 }],
  'Wrist stabilizers': [{ id: 'forearms', ratio: 0.85 }],
  'Wrist extensors': [{ id: 'forearms', ratio: 0.9 }],
  Elbow: [{ id: 'forearms', ratio: 0.6 }, { id: 'biceps', ratio: 0.4 }],
  Lats: [{ id: 'lats', ratio: 1 }],
  'Upper back': [{ id: 'upper_back', ratio: 1 }],
  Rhomboids: [{ id: 'upper_back', ratio: 1 }],
  'Mid traps': [{ id: 'upper_back', ratio: 1 }],
  'Lower traps': [{ id: 'upper_back', ratio: 1 }],
  'Rotator cuff': [{ id: 'upper_back', ratio: 0.7 }, { id: 'rear_delts', ratio: 0.7 }],
  Core: [{ id: 'abs', ratio: 1 }, { id: 'obliques', ratio: 0.55 }, { id: 'lower_back', ratio: 0.35 }],
  Serratus: [{ id: 'obliques', ratio: 0.75 }, { id: 'chest', ratio: 0.45 }],
  'Lower back': [{ id: 'lower_back', ratio: 1 }],
  'Hip flexors': [{ id: 'quads', ratio: 0.6 }, { id: 'abs', ratio: 0.55 }],
  Quads: [{ id: 'quads', ratio: 1 }],
  Adductors: [{ id: 'quads', ratio: 0.6 }, { id: 'glutes', ratio: 0.4 }],
  Glutes: [{ id: 'glutes', ratio: 1 }],
  Hamstrings: [{ id: 'hamstrings', ratio: 1 }],
  Calves: [{ id: 'calves', ratio: 1 }],
  Soleus: [{ id: 'calves', ratio: 1 }],
  Ankles: [{ id: 'calves', ratio: 0.5 }],
  Achilles: [{ id: 'calves', ratio: 0.7 }],
};

const CATEGORY_FALLBACK_MUSCLES = {
  push: { chest: 1, front_delts: 0.7, triceps: 0.6 },
  pull: { lats: 1, upper_back: 0.6, biceps: 0.6 },
  legs: { quads: 1, glutes: 0.7, hamstrings: 0.5 },
  core: { abs: 1, obliques: 0.5 },
};

function resolveExerciseMuscleWeights(def, fallbackCat) {
  const tags = Array.isArray(def?.muscles) ? def.muscles : [];
  if (!tags.length) {
    return CATEGORY_FALLBACK_MUSCLES[fallbackCat] || {};
  }
  const weights = {};
  tags.forEach((tag, idx) => {
    const roleFactor = idx === 0 ? 1 : idx === 1 ? 0.65 : 0.4;
    const mappings = MUSCLE_TAG_WEIGHTS[tag] || [];
    mappings.forEach(({ id, ratio }) => {
      const next = Number((roleFactor * ratio).toFixed(3));
      weights[id] = Math.max(weights[id] || 0, next);
    });
  });
  return weights;
}

export function getHeatTier(heat) {
  const h = Number(heat) || 0;
  if (h <= 0.01) return { id: 'rested', label: 'Rested' };
  if (h < 0.28) return { id: 'light', label: 'Light' };
  if (h < 0.58) return { id: 'moderate', label: 'Moderate' };
  if (h < 0.84) return { id: 'high', label: 'High' };
  return { id: 'peak', label: 'Peak' };
}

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

  // Accumulate per-muscle effective sets & contributing exercises
  const muscleAcc = {};
  ANATOMICAL_MUSCLES.forEach((m) => {
    muscleAcc[m.id] = {
      effectiveSets: 0,
      rawSets: 0,
      exMap: new Map(),
    };
  });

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

      const weights = resolveExerciseMuscleWeights(def, cat || SKILL_ZONE_HINTS[id]);
      const exKey = def?.id || id;
      const exName = entry.name || def?.name || entry.exerciseId;

      Object.entries(weights).forEach(([muscleId, weight]) => {
        const acc = muscleAcc[muscleId];
        if (!acc || weight <= 0) return;
        const credit = doneSets.length * weight;
        acc.effectiveSets += credit;
        acc.rawSets += doneSets.length;
        const prev = acc.exMap.get(exKey) || {
          id: exKey,
          name: exName,
          sets: 0,
          effectiveSets: 0,
          role: weight >= 0.85 ? 'Primary' : 'Secondary',
        };
        prev.sets += doneSets.length;
        prev.effectiveSets += credit;
        if (weight >= 0.85) prev.role = 'Primary';
        acc.exMap.set(exKey, prev);
      });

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

  // Calibrate 14-day heat against realistic anatomical volume benchmarks so 1 set
  // looks lightly warmed rather than max-red, scaling gracefully if volume exceeds target.
  const windowScale = windowDays ? Math.max(0.5, windowDays / 14) : 2.5;
  const maxEffective = Math.max(
    0,
    ...ANATOMICAL_MUSCLES.map((m) => muscleAcc[m.id].effectiveSets),
  );
  const muscles = {};
  ANATOMICAL_MUSCLES.forEach((m) => {
    const acc = muscleAcc[m.id];
    const effective = Number(acc.effectiveSets.toFixed(1));
    const benchmark = Math.max(m.target14d * windowScale, maxEffective * 0.92);
    const heat = effective > 0
      ? Number(Math.min(1, Math.max(0.12, effective / benchmark)).toFixed(2))
      : 0;
    const tier = getHeatTier(heat);
    const exercises = [...acc.exMap.values()]
      .map((item) => ({ ...item, effectiveSets: Number(item.effectiveSets.toFixed(1)) }))
      .sort((a, b) => b.effectiveSets - a.effectiveSets || b.sets - a.sets);
    muscles[m.id] = {
      id: m.id,
      label: m.label,
      group: m.group,
      view: m.view,
      effectiveSets: effective,
      rawSets: acc.rawSets,
      heat,
      tier: tier.id,
      tierLabel: tier.label,
      exercises,
    };
  });

  const topMuscles = Object.values(muscles)
    .filter((m) => m.effectiveSets > 0)
    .sort((a, b) => b.heat - a.heat || b.effectiveSets - a.effectiveSets);

  return {
    byCat,
    zoneLoad,
    intensity,
    totalSets,
    tendonFlags,
    muscles,
    topMuscles,
    activeMuscleCount: topMuscles.length,
  };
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

