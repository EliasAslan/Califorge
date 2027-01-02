// @ts-check
// Deterministic Template-and-Slot Program Adapter.
// Pure module: zero localStorage, window, or implicit Date.now() calls.
import { defaultCatalogProvider } from '../domain/catalogProvider';
import {
  WEEKDAY_ORDER,
  getBenchmarkAbilityRank,
  normalizeAthleteProfile,
  normalizeTrainingPace,
} from '../domain/athleteProfile';
import { buildPhasesFromWeeks, createProgramVersionSnapshot } from '../domain/programs';

/**
 * @typedef {import('../domain/catalogProvider').CatalogProvider} CatalogProvider
 * @typedef {import('../domain/catalogProvider').ExerciseRecord} ExerciseRecord
 * @typedef {import('../domain/athleteProfile').AthleteProfileRecord} AthleteProfileRecord
 * @typedef {import('../domain/athleteProfile').TrainingPace} TrainingPace
 * @typedef {import('../domain/athleteProfile').WeekdayKey} WeekdayKey
 * @typedef {import('../domain/programs').ProgramDefinition} ProgramDefinition
 * @typedef {import('../domain/programs').ProgramVersionRecord} ProgramVersionRecord
 */

export const DEFAULT_SCORING_CONFIG = Object.freeze({
  goalPrimary: 40,
  goalSecondary: 22,
  goalBase: 8,
  abilityExact: 30,
  abilityAdjacent: 18,
  abilityMismatch: 6,
  jointClear: 15,
  jointSensitive: 5,
  enjoymentMax: 10,
  varietyBonus: 5,
  muscleFocusBonus: 6,
  crossWeekRepeatPenalty: 7,
});

/** @type {Record<string, string[]>} */
const GOAL_TO_EXERCISE_IDS = {
  front_lever: ['fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full', 'fl_rows', 'prone_lat_hold'],
  planche: ['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full', 'pppu'],
  handstand: ['hs_wall_back', 'hs_wall_chest', 'hs_freestanding'],
  hspu: ['pike_pushup_floor', 'hspu_pike', 'hspu_wall_back', 'hspu_wall_chest', 'hspu_freestanding'],
  muscle_up: ['explosive_pullup', 'weighted_pullup', 'muscleup', 'bodyweight_pullup'],
  l_sit: ['lsit_tuck', 'lsit_full', 'lsit_vsit', 'hanging_leg_raise', 'hollow_hold'],
  back_lever: ['bl_tuck', 'skin_the_cat', 'prone_lat_hold'],
  upper_hypertrophy: ['weighted_pushup', 'ring_dips', 'ring_pushup_elev', 'weighted_pullup', 'bodyweight_pullup', 'ring_rows', 'db_curl', 'ring_curl'],
  lower_strength: ['bulgarian_split_squat', 'pistol_squat', 'backpack_squat', 'db_rdl', 'weighted_stepup', 'floor_split_squat', 'cossack_squat'],
  pull_strength: ['weighted_pullup', 'bodyweight_pullup', 'chinup', 'door_pullup', 'fl_rows', 'feet_elev_ring_rows', 'ring_rows', 'door_row'],
  push_strength: ['ring_dips', 'weighted_pushup', 'deficit_pushup', 'pppu', 'archer_pushup', 'diamond_pushup', 'pushup'],
};

/** @type {Record<string, string[]>} */
const JOINT_HIGH_STRESS_IDS = {
  wrist: ['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full', 'hs_wall_back', 'hs_freestanding', 'hs_wall_chest', 'pppu'],
  elbow: ['pl_straddle', 'pl_full', 'fl_straddle', 'fl_full', 'bl_tuck', 'skin_the_cat', 'ring_dips'],
  shoulder: ['skin_the_cat', 'bl_tuck', 'hspu_wall_chest', 'hspu_freestanding', 'ring_dips'],
  lower_back: ['db_rdl', 'dragon_flag_tuck'],
  knee: ['pistol_squat', 'bulgarian_split_squat', 'cossack_squat'],
};

const STRAIGHT_ARM_IDS = new Set([
  'pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full',
  'fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full',
  'bl_tuck', 'skin_the_cat', 'ring_support_hold', 'lsit_tuck', 'lsit_full', 'lsit_vsit',
]);

const SKILL_GOAL_IDS = new Set(['front_lever', 'planche', 'handstand', 'hspu', 'muscle_up', 'l_sit', 'back_lever']);
const STRAIGHT_ARM_GOAL_IDS = new Set(['front_lever', 'planche', 'back_lever']);

/** @type {Record<string, string[]>} */
const MUSCLE_REGION_KEYWORDS = {
  // Legacy broad keys (backward compatibility)
  chest: ['chest', 'pec'],
  shoulders: ['shoulder', 'delt', 'serratus'],
  triceps: ['tricep'],
  back: ['lat', 'rhomboid', 'trap', 'back'],
  biceps: ['bicep', 'brachialis'],
  forearms: ['forearm', 'grip'],
  core: ['core', 'hip flexor'],
  legs: ['quad', 'glute', 'hamstring', 'adductor'],
  calves: ['calv', 'soleus'],
  // 15 sculpted anatomical MuscleBodyMap IDs
  front_delts: ['shoulder', 'delt', 'serratus'],
  rear_delts: ['rear delt', 'shoulder', 'upper back'],
  upper_back: ['upper back', 'trap', 'rhomboid', 'back'],
  lats: ['lat', 'back'],
  abs: ['core', 'ab', 'hip flexor'],
  obliques: ['oblique', 'core'],
  lower_back: ['lower back', 'erector', 'posterior', 'glute'],
  glutes: ['glute'],
  quads: ['quad'],
  hamstrings: ['hamstring', 'posterior'],
};

/** @type {Record<string, number>} */
const DIFFICULTY_RANK = { Beginner: 1, Intermediate: 2, Advanced: 3, Elite: 4 };

const ALL_WEEKDAYS_META = Object.freeze([
  { key: /** @type {WeekdayKey} */ ('mon'), day: 'Monday', short: 'MON' },
  { key: /** @type {WeekdayKey} */ ('tue'), day: 'Tuesday', short: 'TUE' },
  { key: /** @type {WeekdayKey} */ ('wed'), day: 'Wednesday', short: 'WED' },
  { key: /** @type {WeekdayKey} */ ('thu'), day: 'Thursday', short: 'THU' },
  { key: /** @type {WeekdayKey} */ ('fri'), day: 'Friday', short: 'FRI' },
  { key: /** @type {WeekdayKey} */ ('sat'), day: 'Saturday', short: 'SAT' },
  { key: /** @type {WeekdayKey} */ ('sun'), day: 'Sunday', short: 'SUN' },
]);

/** @type {Record<number, WeekdayKey[]>} */
const DEFAULT_WEEKDAYS_BY_COUNT = {
  1: ['sat'],
  2: ['mon', 'thu'],
  3: ['mon', 'wed', 'fri'],
  4: ['mon', 'tue', 'thu', 'sat'],
  5: ['mon', 'tue', 'thu', 'fri', 'sat'],
  6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  7: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
};

/**
 * Resolve unified generation inputs from an AthleteProfile plus optional UI overrides.
 * Shared by Onboarding and /programs/create.
 *
 * @param {Partial<AthleteProfileRecord> | null | undefined} athleteProfile
 * @param {{
 *   daysPerWeek?: number,
 *   durationWeeks?: number,
 *   experience?: 'Beginner' | 'Intermediate' | 'Advanced',
 *   sessionMinutes?: number,
 *   trainingDays?: string[],
 *   weekdayMinutes?: Record<string, number>,
 *   trainingPace?: string | null,
 * }} [overrides]
 */
export function resolveGenerationConfig(athleteProfile, overrides = {}) {
  const profile = normalizeAthleteProfile(athleteProfile);
  const sc = profile.setupContext;

  const experience = overrides.experience === 'Beginner' || overrides.experience === 'Intermediate' || overrides.experience === 'Advanced'
    ? overrides.experience
    : (sc?.experience || 'Intermediate');

  // Resolve explicit training days if supplied in overrides or saved in setupContext.
  const rawOverrideDays = Array.isArray(overrides.trainingDays)
    ? WEEKDAY_ORDER.filter((d) => overrides.trainingDays?.map((x) => String(x).toLowerCase().slice(0, 3)).includes(d))
    : [];
  const savedDays = sc?.trainingDays && sc.trainingDays.length >= 1 && sc.trainingDays.length <= 7
    ? sc.trainingDays
    : [];

  /** @type {WeekdayKey[]} */
  let trainingDays;
  if (rawOverrideDays.length >= 1 && rawOverrideDays.length <= 7) {
    trainingDays = /** @type {WeekdayKey[]} */ (rawOverrideDays);
  } else if (overrides.daysPerWeek != null && Number.isFinite(Number(overrides.daysPerWeek))) {
    const requested = Math.max(1, Math.min(7, Math.round(Number(overrides.daysPerWeek))));
    trainingDays = savedDays.length === requested
      ? savedDays
      : (DEFAULT_WEEKDAYS_BY_COUNT[requested] || DEFAULT_WEEKDAYS_BY_COUNT[3]);
  } else if (savedDays.length >= 1 && savedDays.length <= 7) {
    trainingDays = savedDays;
  } else {
    const fallbackCount = Math.max(1, Math.min(7, Math.round(Number(sc?.preferredDaysPerWeek) || 3)));
    trainingDays = DEFAULT_WEEKDAYS_BY_COUNT[fallbackCount] || DEFAULT_WEEKDAYS_BY_COUNT[3];
  }

  const daysPerWeek = trainingDays.length;
  const durationWeeks = overrides.durationWeeks != null && Number.isFinite(Number(overrides.durationWeeks))
    ? Math.max(4, Math.min(12, Math.round(Number(overrides.durationWeeks))))
    : (experience === 'Beginner' ? 6 : 8);

  const sessionMinutes = overrides.sessionMinutes != null && Number.isFinite(Number(overrides.sessionMinutes))
    ? Math.max(15, Math.min(90, Math.round(Number(overrides.sessionMinutes))))
    : (sc?.preferredMinutesPerSession || 30);

  /** @type {Record<string, number>} */
  const weekdayMinutes = {};
  for (const dayKey of trainingDays) {
    const ov = overrides.weekdayMinutes?.[dayKey];
    const saved = sc?.weekdayMinutes?.[dayKey];
    const mins = Number.isFinite(Number(ov)) && Number(ov) > 0
      ? Number(ov)
      : (Number.isFinite(Number(saved)) && Number(saved) > 0 && overrides.sessionMinutes == null
          ? Number(saved)
          : sessionMinutes);
    weekdayMinutes[dayKey] = Math.max(15, Math.min(90, Math.round(mins)));
  }

  const explicitPace = normalizeTrainingPace(overrides.trainingPace) ?? sc?.trainingPace ?? null;
  /** @type {TrainingPace} */
  const trainingPace = explicitPace || 'balanced';

  return {
    profile,
    experience,
    trainingDays,
    daysPerWeek,
    durationWeeks,
    sessionMinutes,
    weekdayMinutes,
    trainingPace,
    paceConfirmed: explicitPace != null,
  };
}

/**
 * Derive movement-specific ability ranks (1=Beginner, 2=Intermediate, 3=Advanced)
 * from measured training history > confirmed benchmarks > global experience.
 *
 * @param {AthleteProfileRecord} profile
 * @param {'Beginner' | 'Intermediate' | 'Advanced'} experience
 * @param {Array<any>} sessions
 * @param {CatalogProvider} catalog
 * @returns {{
 *   ranks: Record<string, number>,
 *   sources: Record<string, 'history' | 'benchmark' | 'experience'>,
 *   historyExerciseCount: number
 * }}
 */
export function resolveMovementAbilities(profile, experience, sessions, catalog) {
  const baseRank = DIFFICULTY_RANK[experience] || 2;
  /** @type {Record<string, number>} */
  const ranks = {
    push: baseRank,
    pull: baseRank,
    legs: baseRank,
    core: baseRank,
    skill: baseRank,
    prehab: 1,
  };
  /** @type {Record<string, 'history' | 'benchmark' | 'experience'>} */
  const sources = {
    push: 'experience',
    pull: 'experience',
    legs: 'experience',
    core: 'experience',
    skill: 'experience',
    prehab: 'experience',
  };

  // Layer 2: Confirmed movement benchmarks override global experience per movement pattern.
  const benchmarks = profile.setupContext?.benchmarks || {};
  const pushupRank = getBenchmarkAbilityRank('pushups', benchmarks.pushups);
  const dipRank = getBenchmarkAbilityRank('dips', benchmarks.dips);
  if (pushupRank != null || dipRank != null) {
    if (pushupRank != null && dipRank != null) {
      ranks.push = Math.round((pushupRank + dipRank) / 2);
    } else {
      ranks.push = pushupRank ?? dipRank ?? baseRank;
    }
    sources.push = 'benchmark';
  }

  const pullupRank = getBenchmarkAbilityRank('pullups', benchmarks.pullups);
  const rowRank = getBenchmarkAbilityRank('rows', benchmarks.rows);
  if (pullupRank != null) {
    ranks.pull = pullupRank;
    sources.pull = 'benchmark';
  } else if (rowRank != null) {
    ranks.pull = rowRank;
    sources.pull = 'benchmark';
  }

  const squatRank = getBenchmarkAbilityRank('squats', benchmarks.squats);
  if (squatRank != null) {
    ranks.legs = squatRank;
    sources.legs = 'benchmark';
  }

  const hsRank = getBenchmarkAbilityRank('wall_handstand', benchmarks.wall_handstand);
  if (hsRank != null) {
    ranks.skill = hsRank;
    sources.skill = 'benchmark';
  }

  // Layer 1 (highest authority): Measured training history across >= 2 logged sessions per category.
  /** @type {Record<string, { sessions: number, bestPassedRank: number, attemptedHigherFailed: boolean }>} */
  const historyByCat = {};
  let historyExerciseCount = 0;

  for (const s of sessions || []) {
    const seenCatsInSession = new Set();
    for (const exEntry of s?.exercises || []) {
      const canonicalId = catalog.resolveAlias(exEntry?.exerciseId || '');
      const def = catalog.getExercise(canonicalId);
      if (!def || !def.category) continue;
      const doneSets = (exEntry.sets || []).filter((st) => st?.completed && !st?.skipped);
      if (doneSets.length === 0) continue;
      historyExerciseCount += 1;

      const cat = def.category;
      if (!historyByCat[cat]) {
        historyByCat[cat] = { sessions: 0, bestPassedRank: 0, attemptedHigherFailed: false };
      }
      if (!seenCatsInSession.has(cat)) {
        historyByCat[cat].sessions += 1;
        seenCatsInSession.add(cat);
      }

      const exRank = Math.min(3, DIFFICULTY_RANK[def.difficulty || 'Intermediate'] || 2);
      const isHold = def.type === 'hold';
      const targetRange = isHold ? def.targetSec : def.targetReps;
      const lo = Array.isArray(targetRange) ? Number(targetRange[0]) : (isHold ? 15 : 6);
      const hi = Array.isArray(targetRange) ? Number(targetRange[1] ?? lo) : lo;
      const values = doneSets
        .map((st) => Number(isHold ? st.actualSec : st.actualReps))
        .filter((v) => Number.isFinite(v) && v > 0);
      if (values.length === 0) continue;
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      if (avg >= lo) {
        const earnedRank = avg >= hi && exRank < 3 ? Math.min(3, exRank + 0.5) : exRank;
        if (earnedRank > historyByCat[cat].bestPassedRank) {
          historyByCat[cat].bestPassedRank = earnedRank;
        }
      } else if (exRank >= 2) {
        historyByCat[cat].attemptedHigherFailed = true;
      }
    }
  }

  for (const [cat, stat] of Object.entries(historyByCat)) {
    if (stat.sessions >= 2 && stat.bestPassedRank > 0) {
      ranks[cat] = Math.max(1, Math.min(3, Math.round(stat.bestPassedRank)));
      sources[cat] = 'history';
    } else if (stat.sessions >= 2 && stat.attemptedHigherFailed) {
      ranks[cat] = Math.max(1, Math.min(ranks[cat] || baseRank, 2) - 1);
      sources[cat] = 'history';
    }
  }

  return { ranks, sources, historyExerciseCount };
}

/**
 * Estimate realistic seconds for a single exercise (working sets + rest + transition).
 *
 * @param {ExerciseRecord} ex
 * @param {number} sets
 * @param {number} restSec
 * @returns {number}
 */
function estimateExerciseDurationSec(ex, sets, restSec) {
  if (ex.type === 'skill' || ex.type === 'prehab') {
    return ex.type === 'skill' ? 360 : 210; // ~6 min skill practice or ~3.5 min prehab
  }
  const workPerSetSec = ex.type === 'hold' ? 25 : 40;
  const effectiveSets = Math.max(1, sets);
  const transitionSec = 35;
  return effectiveSets * workPerSetSec + Math.max(0, effectiveSets - 1) * restSec + transitionSec;
}

/**
 * Estimate total workout duration in minutes including warm-up, sets, rest, and transitions.
 *
 * @param {Array<{ ex: ExerciseRecord, sets: number, restSec: number }>} items
 * @param {number} targetBudgetMin
 * @returns {number}
 */
function estimateWorkoutMinutes(items, targetBudgetMin) {
  if (!items.length) return 0;
  const warmupMin = targetBudgetMin <= 20 ? 3 : targetBudgetMin <= 35 ? 5 : 7;
  const exerciseSec = items.reduce((sum, item) => sum + estimateExerciseDurationSec(item.ex, item.sets, item.restSec), 0);
  return Math.max(10, Math.round(warmupMin + exerciseSec / 60));
}

/**
 * Compute target sets and rest for an exercise given session budget and training pace.
 *
 * @param {ExerciseRecord} ex
 * @param {number} dayMinutes
 * @param {TrainingPace} trainingPace
 * @param {boolean} isPrimarySlot
 * @returns {{ sets: number, restSec: number }}
 */
function computeExercisePrescription(ex, dayMinutes, trainingPace, isPrimarySlot) {
  if (ex.type === 'skill' || ex.type === 'prehab') {
    return { sets: Number(ex.sets) || 1, restSec: Number(ex.restSec) || 60 };
  }
  let sets = Number(ex.sets) || 3;
  let restSec = Number(ex.restSec) || 90;

  if (dayMinutes <= 20) {
    sets = Math.max(2, Math.min(sets, 2));
    restSec = Math.max(45, Math.round(restSec * 0.75));
  } else if (dayMinutes <= 30) {
    sets = Math.max(2, Math.min(sets, 3));
    restSec = Math.max(60, Math.round(restSec * 0.9));
  } else if (dayMinutes >= 55 && isPrimarySlot) {
    sets = Math.min(5, sets + 1);
  }

  if (trainingPace === 'sustainable') {
    sets = Math.max(2, sets - (sets >= 4 ? 1 : 0));
  } else if (trainingPace === 'challenging' && dayMinutes >= 35 && isPrimarySlot) {
    sets = Math.min(5, sets + 1);
  }

  return { sets, restSec };
}

/**
 * Check if an exercise matches the athlete's selected muscle focus regions.
 *
 * @param {ExerciseRecord} ex
 * @param {AthleteProfileRecord} profile
 * @returns {number}
 */
function scoreMuscleFocus(ex, profile) {
  const sc = profile.setupContext;
  if (!sc || (!sc.specificMuscles.length && !sc.muscleGroups.length)) return 0;
  const musclesText = (ex.muscles || []).join(' ').toLowerCase();
  if (!musclesText) return 0;

  let bonus = 0;
  for (const regionId of sc.specificMuscles) {
    const kws = MUSCLE_REGION_KEYWORDS[regionId] || [];
    if (kws.some((kw) => musclesText.includes(kw))) {
      const level = sc.muscleFocusLevels?.[regionId] || 1;
      bonus = Math.max(bonus, level === 2 ? 9 : 6);
    }
  }
  if (bonus === 0 && sc.muscleGroups.length > 0) {
    if (sc.muscleGroups.includes('upper_push') && ex.category === 'push') bonus = 4;
    else if (sc.muscleGroups.includes('upper_pull') && ex.category === 'pull') bonus = 4;
    else if (sc.muscleGroups.includes('lower_body') && ex.category === 'legs') bonus = 4;
    else if (sc.muscleGroups.includes('core') && ex.category === 'core') bonus = 4;
  }
  return bonus;
}

/**
 * Score a candidate exercise for a given slot under bounded engineering priors.
 *
 * @param {ExerciseRecord} ex
 * @param {AthleteProfileRecord} profile
 * @param {Record<string, number>} abilityRanks
 * @param {Set<string>} usedInWorkout
 * @param {Map<string, number>} usedAcrossWeek
 * @param {Set<string>} recentTendonJoints
 * @param {typeof DEFAULT_SCORING_CONFIG} cfg
 * @returns {number}
 */
function scoreCandidate(ex, profile, abilityRanks, usedInWorkout, usedAcrossWeek, recentTendonJoints, cfg) {
  let score = 0;

  // 1. Goal alignment (0..40) — strictly dominates enjoyment & variety
  const matchesPrimary = profile.goals.primary.some((g) => (GOAL_TO_EXERCISE_IDS[g] || []).includes(ex.id));
  const matchesSecondary = profile.goals.secondary.some((g) => (GOAL_TO_EXERCISE_IDS[g] || []).includes(ex.id));
  score += matchesPrimary ? cfg.goalPrimary : matchesSecondary ? cfg.goalSecondary : cfg.goalBase;

  // 2. Movement-specific ability fit (0..30)
  let targetRank = abilityRanks[ex.category] ?? 2;
  // If a skill goal is explicitly marked 'active', allow stepping up +1 tier within bounds;
  // if marked 'learn' and movement rank is 1, keep it conservative at 1.
  const skillStates = profile.setupContext?.skillStates || {};
  for (const [sk, mode] of Object.entries(skillStates)) {
    if ((GOAL_TO_EXERCISE_IDS[sk] || []).includes(ex.id)) {
      if (mode === 'active') targetRank = Math.min(3, Math.max(targetRank, 2));
      if (mode === 'learn' && targetRank === 1) targetRank = 1;
    }
  }
  const exRank = DIFFICULTY_RANK[ex.difficulty || 'Intermediate'] || 2;
  const diff = Math.abs(targetRank - exRank);
  score += diff === 0 ? cfg.abilityExact : diff === 1 ? cfg.abilityAdjacent : cfg.abilityMismatch;

  // 3. Joint compatibility with historical tendon tags (0..15)
  const hitsRecentTendon = [...recentTendonJoints].some((j) => (JOINT_HIGH_STRESS_IDS[j] || []).includes(ex.id));
  score += hitsRecentTendon ? cfg.jointSensitive : cfg.jointClear;

  // 4. Muscle focus alignment (0..9, only active when athlete specified focus regions)
  score += scoreMuscleFocus(ex, profile);

  // 5. Enjoyment (0..10)
  const rating = Number(profile.enjoyment?.[ex.id]);
  if (Number.isFinite(rating) && rating >= 1 && rating <= 5) {
    score += ((rating - 1) / 4) * cfg.enjoymentMax;
  } else {
    score += cfg.enjoymentMax * 0.5;
  }

  // 6. Intra-workout variety bonus (0..5)
  if (!usedInWorkout.has(ex.id)) {
    score += cfg.varietyBonus;
  }

  // 7. Gentle cross-week variety penalty so multi-day full-body splits rotate complementary moves
  // without penalizing the first workout of the week or dropping primary skill practice.
  const priorUses = usedAcrossWeek.get(ex.id) || 0;
  if (priorUses > 0) {
    const penaltyFactor = matchesPrimary && SKILL_GOAL_IDS.has(profile.goals.primary[0] || '') ? 0.5 : 1;
    score -= Math.min(cfg.crossWeekRepeatPenalty * 2, priorUses * cfg.crossWeekRepeatPenalty * penaltyFactor);
  }

  return Number(score.toFixed(2));
}

/**
 * Select the best exercise for a semantic slot using Stage 1 hard filters + Stage 2 bounded scoring.
 *
 * @param {string[]} allowedCategories
 * @param {AthleteProfileRecord} profile
 * @param {Record<string, number>} abilityRanks
 * @param {Set<string>} usedInWorkout
 * @param {Map<string, number>} usedAcrossWeek
 * @param {Set<string>} recentTendonJoints
 * @param {CatalogProvider} catalog
 * @param {typeof DEFAULT_SCORING_CONFIG} cfg
 * @returns {ExerciseRecord | null}
 */
function pickSlotExercise(allowedCategories, profile, abilityRanks, usedInWorkout, usedAcrossWeek, recentTendonJoints, catalog, cfg) {
  const avoidExercises = new Set(profile.restrictions.avoidExerciseIds);
  const avoidJoints = new Set(profile.restrictions.avoidJoints);

  // Stage 1: Tier 1 hard domain constraints (equipment + explicit user avoid lists)
  const allEquipmentSafe = catalog
    .listExercises({ equipment: profile.equipment })
    .filter((ex) => {
      if (usedInWorkout.has(ex.id)) return false;
      if (avoidExercises.has(ex.id)) return false;
      if ([...avoidJoints].some((j) => (JOINT_HIGH_STRESS_IDS[j] || []).includes(ex.id))) return false;
      return true;
    });

  let candidates = allEquipmentSafe.filter((ex) => allowedCategories.includes(ex.category));

  // If joint restrictions filtered out every exercise in a narrow slot category (never wipe a workout),
  // fall back to safe core/prehab alternatives rather than leaving the slot completely empty.
  if (!candidates.length && avoidJoints.size > 0) {
    candidates = allEquipmentSafe.filter((ex) => ex.category === 'core' || ex.category === 'prehab');
  }

  if (!candidates.length) return null;

  // Stage 2: Bounded deterministic scoring with stable alphabetical tie-break
  const ranked = candidates
    .map((ex) => ({
      ex,
      score: scoreCandidate(ex, profile, abilityRanks, usedInWorkout, usedAcrossWeek, recentTendonJoints, cfg),
    }))
    .sort((a, b) => b.score - a.score || a.ex.id.localeCompare(b.ex.id));

  return ranked[0]?.ex || null;
}

/**
 * Expand or shape a workout's slot list based on the day's available minutes.
 * Short sessions (<=20 min) focus on 2–3 high-value compounds; longer sessions (45–60+ min)
 * add purposeful accessory/core/prehab slots so the workout actually fits the time budget.
 *
 * @param {string[][]} baseSlots
 * @param {string} category
 * @param {number} dayMinutes
 * @param {boolean} hasSkillGoal
 * @returns {string[][]}
 */
function adaptSlotsForDuration(baseSlots, category, dayMinutes, hasSkillGoal) {
  if (dayMinutes <= 20) {
    return baseSlots.slice(0, 3);
  }
  if (dayMinutes <= 35) {
    return baseSlots.slice(0, 4);
  }
  const expanded = baseSlots.map((s) => [...s]);
  if (dayMinutes >= 45) {
    if (category === 'push') expanded.push(['push', 'core']);
    else if (category === 'pull') expanded.push(['pull', 'core']);
    else if (category === 'legs') expanded.push(['legs', 'core']);
    else expanded.push(hasSkillGoal ? ['skill', 'core'] : ['core']);
  }
  if (dayMinutes >= 60) {
    expanded.push(['prehab', 'core']);
  }
  return expanded;
}

/**
 * Build a deterministic, personalized Califorge ProgramDefinition using template-and-slot adaptation.
 *
 * @param {Object} params
 * @param {Partial<AthleteProfileRecord> | null | undefined} params.athleteProfile
 * @param {number} [params.daysPerWeek]
 * @param {number} [params.durationWeeks]
 * @param {'Beginner' | 'Intermediate' | 'Advanced'} [params.experience]
 * @param {number} [params.sessionMinutes]
 * @param {string[]} [params.trainingDays]
 * @param {Record<string, number>} [params.weekdayMinutes]
 * @param {string | null} [params.trainingPace]
 * @param {Array<any>} [params.sessions]
 * @param {CatalogProvider} [params.catalog]
 * @param {Partial<typeof DEFAULT_SCORING_CONFIG>} [params.scoringConfig]
 * @param {string} [params.nowIso]
 * @param {string} [params.programId]
 * @returns {{
 *   program: ProgramDefinition,
 *   versionRecord: ProgramVersionRecord,
 *   warnings: string[],
 *   rationale: string[],
 *   straightArmSetsPerWeek: number,
 *   abilityProfile: { ranks: Record<string, number>, sources: Record<string, 'history' | 'benchmark' | 'experience'> },
 *   estimatedWeeklyMinutes: number
 * }}
 */
export function adaptProgramForAthlete({
  athleteProfile,
  daysPerWeek,
  durationWeeks,
  experience,
  sessionMinutes,
  trainingDays,
  weekdayMinutes,
  trainingPace,
  sessions = [],
  catalog = defaultCatalogProvider,
  scoringConfig = {},
  nowIso = new Date().toISOString(),
  programId = `prog_adapted_${Date.now()}`,
}) {
  const resolved = resolveGenerationConfig(athleteProfile, {
    daysPerWeek,
    durationWeeks,
    experience,
    sessionMinutes,
    trainingDays,
    weekdayMinutes,
    trainingPace,
  });

  const { profile } = resolved;
  const clampedDays = resolved.daysPerWeek;
  const clampedWeeks = resolved.durationWeeks;
  const resolvedExp = resolved.experience;
  const resolvedPace = resolved.trainingPace;
  const cfg = { ...DEFAULT_SCORING_CONFIG, ...scoringConfig };

  // Detect recent 14-day tendon tags from actual logged sessions
  const nowMs = new Date(nowIso).getTime();
  const cutoffMs = nowMs - 14 * 86400000;
  /** @type {Set<string>} */
  const recentTendonJoints = new Set();
  for (const s of sessions || []) {
    const ts = new Date(s?.date || s?.startedAt || 0).getTime();
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    for (const ex of s.exercises || []) {
      for (const st of ex.sets || []) {
        for (const tag of st?.tags || []) {
          if (tag === 'wrist' || tag === 'elbow' || tag === 'shoulder') recentTendonJoints.add(tag);
        }
      }
    }
  }

  // Resolve movement-specific ability ranks (measured history > confirmed benchmarks > experience)
  const ability = resolveMovementAbilities(profile, resolvedExp, sessions, catalog);

  // Choose split archetype by daysPerWeek (preserving stable workout IDs)
  const hasSkillGoal = profile.goals.primary.some((g) => SKILL_GOAL_IDS.has(g))
    || (profile.setupContext?.skillFocus?.length || 0) > 0;
  const hasPullPrimary = profile.goals.primary.some((g) => g === 'front_lever' || g === 'pull_strength' || g === 'muscle_up' || g === 'back_lever');

  /** @type {Array<{ id: string, name: string, category: string, slots: string[][] }>} */
  const splitTemplates = clampedDays === 1
    ? [
        { id: 'fb_a', name: 'Full Body', category: 'push', slots: [hasSkillGoal ? ['skill', 'push'] : ['push'], ['pull'], ['legs'], ['core']] },
      ]
    : clampedDays === 2
      ? [
          { id: 'fb_a', name: 'Full Body A', category: 'push', slots: [hasSkillGoal ? ['skill', 'push'] : ['push'], ['pull'], ['legs'], ['core']] },
          { id: 'fb_b', name: 'Full Body B', category: 'pull', slots: [['pull'], ['push'], ['legs'], ['core']] },
        ]
      : clampedDays === 3
        ? [
            { id: 'fb_a', name: 'Full Body A', category: 'push', slots: [hasSkillGoal ? ['skill', 'push'] : ['push'], ['pull'], ['legs'], ['core']] },
            { id: 'fb_b', name: 'Full Body B', category: 'pull', slots: [hasPullPrimary ? ['pull'] : ['pull'], ['push'], ['legs'], ['core']] },
            { id: 'fb_c', name: 'Full Body C', category: 'legs', slots: [['push'], ['pull'], ['legs'], ['core']] },
          ]
        : clampedDays === 4
          ? [
              { id: 'upper_a', name: 'Upper A', category: 'push', slots: [hasSkillGoal ? ['skill', 'push'] : ['push'], ['pull'], ['push'], ['pull']] },
              { id: 'lower_a', name: 'Lower & Core A', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['core']] },
              { id: 'upper_b', name: 'Upper B', category: 'pull', slots: [['pull'], ['push'], ['pull'], ['push']] },
              { id: 'lower_b', name: 'Lower & Core B', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
            ]
          : clampedDays === 5
            ? [
                { id: 'push_a', name: 'Push A', category: 'push', slots: [['skill', 'push'], ['push'], ['push'], ['core']] },
                { id: 'pull_a', name: 'Pull A', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['core']] },
                { id: 'legs_a', name: 'Legs & Core', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
                { id: 'push_b', name: 'Push B', category: 'push', slots: [['push'], ['push'], ['push'], ['core']] },
                { id: 'pull_b', name: 'Pull B', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['prehab']] },
              ]
            : clampedDays === 6
              ? [
                  { id: 'push_a', name: 'Push A', category: 'push', slots: [['skill', 'push'], ['push'], ['push'], ['core']] },
                  { id: 'pull_a', name: 'Pull A', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['core']] },
                  { id: 'legs_a', name: 'Legs A', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
                  { id: 'push_b', name: 'Push B', category: 'push', slots: [['push'], ['push'], ['push'], ['core']] },
                  { id: 'pull_b', name: 'Pull B', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['core']] },
                  { id: 'legs_b', name: 'Legs B', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
                ]
              : [
                  { id: 'push_a', name: 'Push A', category: 'push', slots: [['skill', 'push'], ['push'], ['push'], ['core']] },
                  { id: 'pull_a', name: 'Pull A', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['core']] },
                  { id: 'legs_a', name: 'Legs A', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
                  { id: 'skill_core', name: 'Skill & Mobility', category: 'skill', slots: [['skill', 'core'], ['core'], ['prehab'], ['core']] },
                  { id: 'push_b', name: 'Push B', category: 'push', slots: [['push'], ['push'], ['push'], ['core']] },
                  { id: 'pull_b', name: 'Pull B', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['core']] },
                  { id: 'legs_b', name: 'Legs B', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
                ];

  // Assign each split template to the athlete's exact selected trainingDays in chronological order.
  /** @type {Map<WeekdayKey, string>} */
  const workoutByWeekday = new Map();
  /** @type {Record<string, any>} */
  const workouts = {};
  /** @type {Map<string, number>} */
  const usedAcrossWeek = new Map();
  let straightArmSetsPerWeek = 0;
  let estimatedWeeklyMinutes = 0;

  for (let i = 0; i < splitTemplates.length; i += 1) {
    const tpl = splitTemplates[i];
    const dayKey = resolved.trainingDays[i] || WEEKDAY_ORDER[i];
    const dayMinutes = resolved.weekdayMinutes[dayKey] || resolved.sessionMinutes;
    workoutByWeekday.set(dayKey, tpl.id);

    const daySlots = adaptSlotsForDuration(tpl.slots, tpl.category, dayMinutes, hasSkillGoal);

    /** @type {Set<string>} */
    const usedInWorkout = new Set();
    /** @type {Array<{ ex: ExerciseRecord, sets: number, restSec: number }>} */
    const pickedItems = [];

    for (let slotIdx = 0; slotIdx < daySlots.length; slotIdx += 1) {
      const slotCats = daySlots[slotIdx];
      const picked = pickSlotExercise(
        slotCats,
        profile,
        ability.ranks,
        usedInWorkout,
        usedAcrossWeek,
        recentTendonJoints,
        catalog,
        cfg,
      );
      if (!picked) continue;

      const prescription = computeExercisePrescription(picked, dayMinutes, resolvedPace, slotIdx < 2);
      const tentative = [...pickedItems, { ex: picked, ...prescription }];
      const tentativeMin = estimateWorkoutMinutes(tentative, dayMinutes);

      // Respect the day's time budget gracefully without blindly dropping below 2 exercises.
      if (pickedItems.length >= 2 && tentativeMin > dayMinutes + 6) {
        if (prescription.sets > 2 && picked.type !== 'skill' && picked.type !== 'prehab') {
          const trimmed = { sets: 2, restSec: Math.max(45, Math.round(prescription.restSec * 0.85)) };
          const trimmedTentative = [...pickedItems, { ex: picked, ...trimmed }];
          if (estimateWorkoutMinutes(trimmedTentative, dayMinutes) <= dayMinutes + 6) {
            usedInWorkout.add(picked.id);
            pickedItems.push({ ex: picked, ...trimmed });
            continue;
          }
        }
        continue;
      }

      usedInWorkout.add(picked.id);
      pickedItems.push({ ex: picked, ...prescription });
    }

    const exercises = pickedItems.map((item) => item.ex.id);
    /** @type {Record<string, { sets: number, restSec: number }>} */
    const prescriptions = {};
    for (const item of pickedItems) {
      usedAcrossWeek.set(item.ex.id, (usedAcrossWeek.get(item.ex.id) || 0) + 1);
      prescriptions[item.ex.id] = { sets: item.sets, restSec: item.restSec };
      if (STRAIGHT_ARM_IDS.has(item.ex.id)) {
        straightArmSetsPerWeek += item.sets;
      }
    }

    const estimatedMinutes = estimateWorkoutMinutes(pickedItems, dayMinutes);
    estimatedWeeklyMinutes += estimatedMinutes;

    workouts[tpl.id] = {
      id: tpl.id,
      name: tpl.name,
      subtitle: tpl.category === 'legs'
        ? 'Lower body & core focus'
        : tpl.category === 'pull'
          ? 'Pulling strength & control'
          : 'Pushing strength & skill',
      category: tpl.category,
      exercises,
      estimatedMinutes,
      targetMinutes: dayMinutes,
      prescriptions,
    };
  }

  const schedule = ALL_WEEKDAYS_META.map((d) => {
    const wid = workoutByWeekday.get(d.key) || null;
    return wid
      ? { day: d.day, short: d.short, workoutId: wid }
      : { day: d.day, short: d.short, workoutId: null, rest: true };
  });

  // Assemble executable phases based on experience, length, pace, and recent tendon tags
  const weeks = Array.from({ length: clampedWeeks }, (_, i) => {
    const w = i + 1;
    let phaseKey = 'accumulation';
    if (recentTendonJoints.size > 0 && w === 1) {
      phaseKey = 'consolidation';
    } else if (resolvedExp === 'Beginner' || clampedWeeks <= 4) {
      phaseKey = w <= Math.ceil(clampedWeeks / 2) ? 'accumulation' : 'intensification';
    } else {
      const deloadWeek = Math.max(3, Math.floor(clampedWeeks / 2));
      if (w < deloadWeek) phaseKey = 'accumulation';
      else if (w === deloadWeek) phaseKey = 'deload';
      else if (w < clampedWeeks) phaseKey = 'intensification';
      else phaseKey = 'test';
    }
    return { week: w, phase: phaseKey, note: `Week ${w} · ${phaseKey}` };
  });

  const phases = buildPhasesFromWeeks(programId, weeks).map((phase) => {
    // Apply trainingPace to prescriptionRules while preserving deload & consolidation safety!
    if (phase.templateKey === 'deload' || phase.templateKey === 'consolidation') {
      return phase;
    }
    const rules = { ...phase.prescriptionRules, targetRirRange: /** @type {[number, number]} */ ([...phase.prescriptionRules.targetRirRange]) };
    if (resolvedPace === 'sustainable') {
      rules.targetRirRange = [2, 3];
      rules.volumeMultiplier = Number((rules.volumeMultiplier * 0.9).toFixed(2));
    } else if (resolvedPace === 'challenging') {
      rules.targetRirRange = phase.templateKey === 'intensification' ? [0, 1] : [1, 2];
      rules.volumeMultiplier = Number(Math.min(1.1, rules.volumeMultiplier * 1.05).toFixed(2));
    }
    return { ...phase, prescriptionRules: rules };
  });

  /** @type {string[]} */
  const warnings = [];
  /** @type {string[]} */
  const rationale = [
    `${clampedDays}-day split (${resolved.trainingDays.map((d) => d.toUpperCase()).join(', ')}) across ${clampedWeeks} weeks (${phases.length} phases).`,
  ];

  if (profile.goals.primary.length > 0) {
    rationale.push(`Prioritized primary goals: ${profile.goals.primary.join(', ')}.`);
  } else {
    rationale.push('No specific goals set; balanced general calisthenics selection used.');
  }
  if (profile.goals.secondary.length > 0) {
    rationale.push(`Supported secondary goals: ${profile.goals.secondary.join(', ')}.`);
  }

  // Surface movement-specific ability calibration when benchmarks or history drove decisions
  const benchmarkCats = Object.entries(ability.sources).filter(([, src]) => src === 'benchmark').map(([c]) => c);
  const historyCats = Object.entries(ability.sources).filter(([, src]) => src === 'history').map(([c]) => c);
  if (historyCats.length > 0) {
    rationale.push(`Calibrated ${historyCats.join(', ')} progressions from your logged training history.`);
  }
  if (benchmarkCats.length > 0) {
    rationale.push(`Adjusted ${benchmarkCats.join(', ')} starting difficulty from your movement benchmarks.`);
  }
  if (resolved.paceConfirmed) {
    rationale.push(`Applied ${resolvedPace} training pace to session volume and target effort (RIR).`);
  }
  if (recentTendonJoints.size > 0) {
    rationale.push(`Started with a consolidation week due to recent tendon tags (${[...recentTendonJoints].join(', ')}).`);
  }

  // Multi-goal trade-off detection (do not silently hide competing demands)
  const straightArmGoals = [...profile.goals.primary, ...profile.goals.secondary].filter((g) => STRAIGHT_ARM_GOAL_IDS.has(g));
  if (straightArmGoals.length >= 2) {
    warnings.push(
      `Multiple straight-arm goals (${straightArmGoals.join(' + ')}) compete for elbow and wrist recovery. Straight-arm work is balanced across the week rather than stacked.`,
    );
  }
  const hasBothSkillAndHypertrophy = hasSkillGoal && (
    profile.goals.primary.includes('upper_hypertrophy')
    || profile.goals.secondary.includes('upper_hypertrophy')
    || profile.setupContext?.primaryIntent === 'hypertrophy'
    || profile.setupContext?.secondaryIntent === 'hypertrophy'
  );
  if (hasBothSkillAndHypertrophy) {
    rationale.push('Placed skill work fresh at the start of sessions before higher-volume hypertrophy movements.');
  }

  // Tier 2 conservative experience-scaled straight-arm guardrail (tightened for sustainable pace)
  const baseSaLimit = resolvedExp === 'Beginner' ? 6 : resolvedExp === 'Intermediate' ? 10 : 14;
  const saLimit = resolvedPace === 'sustainable' ? Math.max(4, baseSaLimit - 2) : baseSaLimit;
  if (straightArmSetsPerWeek > saLimit) {
    warnings.push(
      `Straight-arm weekly volume is ${straightArmSetsPerWeek} sets (default conservative band for ${resolvedExp} is <= ${saLimit} sets).`,
    );
  }

  /** @type {ProgramDefinition} */
  const program = {
    id: programId,
    version: 1,
    origin: 'personalized',
    name: profile.goals.primary.length > 0 ? 'Personalized Focus Block' : 'Balanced Calisthenics Block',
    blurb: `${clampedDays} days/week · ${clampedWeeks} weeks · ~${resolved.sessionMinutes} min/session`,
    durationWeeks: clampedWeeks,
    phases,
    schedule,
    weeks,
    workouts,
    updatedAt: nowIso,
  };

  return {
    program,
    versionRecord: createProgramVersionSnapshot(program, nowIso),
    warnings,
    rationale,
    straightArmSetsPerWeek,
    abilityProfile: {
      ranks: ability.ranks,
      sources: ability.sources,
    },
    estimatedWeeklyMinutes,
  };
}
