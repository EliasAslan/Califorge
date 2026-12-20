// @ts-check
// Deterministic Template-and-Slot Program Adapter.
// Pure module: zero localStorage, window, or implicit Date.now() calls.
import { defaultCatalogProvider } from '../domain/catalogProvider';
import { normalizeAthleteProfile } from '../domain/athleteProfile';
import { buildPhasesFromWeeks, createProgramVersionSnapshot } from '../domain/programs';

/**
 * @typedef {import('../domain/catalogProvider').CatalogProvider} CatalogProvider
 * @typedef {import('../domain/catalogProvider').ExerciseRecord} ExerciseRecord
 * @typedef {import('../domain/athleteProfile').AthleteProfileRecord} AthleteProfileRecord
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
});

/** @type {Record<string, string[]>} */
const GOAL_TO_EXERCISE_IDS = {
  front_lever: ['fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full', 'fl_rows', 'prone_lat_hold'],
  planche: ['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full', 'pppu'],
  handstand: ['hs_wall_back', 'hs_wall_chest', 'hs_freestanding'],
  hspu: ['pike_pushup_floor', 'hspu_pike', 'hspu_wall_back', 'hspu_wall_chest', 'hspu_freestanding'],
  muscle_up: ['explosive_pullup', 'weighted_pullup', 'muscleup', 'bodyweight_pullup'],
  l_sit: ['lsit_tuck', 'lsit_full', 'lsit_vsit', 'hanging_leg_raise', 'hollow_hold'],
  upper_hypertrophy: ['weighted_pushup', 'ring_dips', 'ring_pushup_elev', 'weighted_pullup', 'bodyweight_pullup', 'ring_rows', 'db_curl', 'ring_curl'],
  lower_strength: ['bulgarian_split_squat', 'pistol_squat', 'backpack_squat', 'db_rdl', 'weighted_stepup', 'floor_split_squat', 'cossack_squat'],
  pull_strength: ['weighted_pullup', 'bodyweight_pullup', 'chinup', 'door_pullup', 'fl_rows', 'feet_elev_ring_rows', 'ring_rows', 'door_row'],
  push_strength: ['ring_dips', 'weighted_pushup', 'deficit_pushup', 'pppu', 'archer_pushup', 'diamond_pushup', 'pushup'],
};

/** @type {Record<string, string[]>} */
const JOINT_HIGH_STRESS_IDS = {
  wrist: ['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full', 'hs_freestanding', 'hs_wall_chest', 'pppu'],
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

/** @type {Record<string, number>} */
const DIFFICULTY_RANK = { Beginner: 1, Intermediate: 2, Advanced: 3 };

/**
 * Score a candidate exercise for a given slot under bounded engineering priors.
 *
 * @param {ExerciseRecord} ex
 * @param {AthleteProfileRecord} profile
 * @param {'Beginner' | 'Intermediate' | 'Advanced'} experience
 * @param {Set<string>} usedInWorkout
 * @param {Set<string>} recentTendonJoints
 * @param {typeof DEFAULT_SCORING_CONFIG} cfg
 * @returns {number}
 */
function scoreCandidate(ex, profile, experience, usedInWorkout, recentTendonJoints, cfg) {
  let score = 0;

  // 1. Goal alignment (0..40) — strictly dominates enjoyment & variety
  const matchesPrimary = profile.goals.primary.some((g) => (GOAL_TO_EXERCISE_IDS[g] || []).includes(ex.id));
  const matchesSecondary = profile.goals.secondary.some((g) => (GOAL_TO_EXERCISE_IDS[g] || []).includes(ex.id));
  score += matchesPrimary ? cfg.goalPrimary : matchesSecondary ? cfg.goalSecondary : cfg.goalBase;

  // 2. Ability fit (0..30)
  const targetRank = DIFFICULTY_RANK[experience] || 2;
  const exRank = DIFFICULTY_RANK[ex.difficulty || 'Intermediate'] || 2;
  const diff = Math.abs(targetRank - exRank);
  score += diff === 0 ? cfg.abilityExact : diff === 1 ? cfg.abilityAdjacent : cfg.abilityMismatch;

  // 3. Joint compatibility with historical tendon tags (0..15)
  const hitsRecentTendon = [...recentTendonJoints].some((j) => (JOINT_HIGH_STRESS_IDS[j] || []).includes(ex.id));
  score += hitsRecentTendon ? cfg.jointSensitive : cfg.jointClear;

  // 4. Enjoyment (0..10)
  const rating = Number(profile.enjoyment?.[ex.id]);
  if (Number.isFinite(rating) && rating >= 1 && rating <= 5) {
    score += ((rating - 1) / 4) * cfg.enjoymentMax;
  } else {
    score += cfg.enjoymentMax * 0.5;
  }

  // 5. Variety tie-breaker (0..5)
  if (!usedInWorkout.has(ex.id)) {
    score += cfg.varietyBonus;
  }
  return Number(score.toFixed(2));
}

/**
 * Select the best exercise for a semantic slot using Stage 1 hard filters + Stage 2 bounded scoring.
 *
 * @param {string[]} allowedCategories
 * @param {AthleteProfileRecord} profile
 * @param {'Beginner' | 'Intermediate' | 'Advanced'} experience
 * @param {Set<string>} usedInWorkout
 * @param {Set<string>} recentTendonJoints
 * @param {CatalogProvider} catalog
 * @param {typeof DEFAULT_SCORING_CONFIG} cfg
 * @returns {ExerciseRecord | null}
 */
function pickSlotExercise(allowedCategories, profile, experience, usedInWorkout, recentTendonJoints, catalog, cfg) {
  const avoidExercises = new Set(profile.restrictions.avoidExerciseIds);
  const avoidJoints = new Set(profile.restrictions.avoidJoints);

  // Stage 1: Tier 1 hard domain constraints (equipment + explicit user avoid lists)
  const candidates = catalog
    .listExercises({ equipment: profile.equipment })
    .filter((ex) => {
      if (!allowedCategories.includes(ex.category)) return false;
      if (usedInWorkout.has(ex.id)) return false;
      if (avoidExercises.has(ex.id)) return false;
      if ([...avoidJoints].some((j) => (JOINT_HIGH_STRESS_IDS[j] || []).includes(ex.id))) return false;
      return true;
    });

  if (!candidates.length) return null;

  // Stage 2: Bounded deterministic scoring with stable alphabetical tie-break
  const ranked = candidates
    .map((ex) => ({ ex, score: scoreCandidate(ex, profile, experience, usedInWorkout, recentTendonJoints, cfg) }))
    .sort((a, b) => b.score - a.score || a.ex.id.localeCompare(b.ex.id));

  return ranked[0]?.ex || null;
}

/**
 * Build a deterministic, personalized Califorge ProgramDefinition using template-and-slot adaptation.
 *
 * @param {Object} params
 * @param {Partial<AthleteProfileRecord> | null | undefined} params.athleteProfile
 * @param {number} [params.daysPerWeek]
 * @param {number} [params.durationWeeks]
 * @param {'Beginner' | 'Intermediate' | 'Advanced'} [params.experience]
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
 *   straightArmSetsPerWeek: number
 * }}
 */
export function adaptProgramForAthlete({
  athleteProfile,
  daysPerWeek = 3,
  durationWeeks = 6,
  experience = 'Intermediate',
  sessions = [],
  catalog = defaultCatalogProvider,
  scoringConfig = {},
  nowIso = new Date().toISOString(),
  programId = `prog_adapted_${Date.now()}`,
}) {
  const profile = normalizeAthleteProfile(athleteProfile);
  const cfg = { ...DEFAULT_SCORING_CONFIG, ...scoringConfig };
  const clampedDays = Math.max(2, Math.min(5, Math.round(Number(daysPerWeek) || 3)));
  const clampedWeeks = Math.max(4, Math.min(12, Math.round(Number(durationWeeks) || 6)));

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

  // Choose split archetype by daysPerWeek
  const hasSkillGoal = profile.goals.primary.some((g) => ['front_lever', 'planche', 'handstand', 'hspu', 'muscle_up', 'l_sit'].includes(g));
  /** @type {Array<{ day: string, short: string, id: string, name: string, category: string, slots: string[][] }>} */
  const splitTemplates = clampedDays === 2
    ? [
        { day: 'Monday', short: 'MON', id: 'fb_a', name: 'Full Body A', category: 'push', slots: [['push', 'skill'], ['pull'], ['legs'], ['core']] },
        { day: 'Thursday', short: 'THU', id: 'fb_b', name: 'Full Body B', category: 'pull', slots: [['pull'], ['push'], ['legs'], ['core']] },
      ]
    : clampedDays === 3
      ? [
          { day: 'Monday', short: 'MON', id: 'fb_a', name: 'Full Body A', category: 'push', slots: [hasSkillGoal ? ['skill', 'push'] : ['push'], ['pull'], ['legs'], ['core']] },
          { day: 'Wednesday', short: 'WED', id: 'fb_b', name: 'Full Body B', category: 'pull', slots: [['pull'], ['push'], ['legs'], ['core']] },
          { day: 'Friday', short: 'FRI', id: 'fb_c', name: 'Full Body C', category: 'legs', slots: [['push'], ['pull'], ['legs'], ['core']] },
        ]
      : clampedDays === 4
        ? [
            { day: 'Monday', short: 'MON', id: 'upper_a', name: 'Upper A', category: 'push', slots: [hasSkillGoal ? ['skill', 'push'] : ['push'], ['pull'], ['push'], ['pull']] },
            { day: 'Tuesday', short: 'TUE', id: 'lower_a', name: 'Lower & Core A', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['core']] },
            { day: 'Thursday', short: 'THU', id: 'upper_b', name: 'Upper B', category: 'pull', slots: [['pull'], ['push'], ['pull'], ['push']] },
            { day: 'Saturday', short: 'SAT', id: 'lower_b', name: 'Lower & Core B', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
          ]
        : [
            { day: 'Monday', short: 'MON', id: 'push_a', name: 'Push A', category: 'push', slots: [['skill', 'push'], ['push'], ['push'], ['core']] },
            { day: 'Tuesday', short: 'TUE', id: 'pull_a', name: 'Pull A', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['core']] },
            { day: 'Thursday', short: 'THU', id: 'legs_a', name: 'Legs & Core', category: 'legs', slots: [['legs'], ['legs'], ['core'], ['prehab']] },
            { day: 'Friday', short: 'FRI', id: 'push_b', name: 'Push B', category: 'push', slots: [['push'], ['push'], ['push'], ['core']] },
            { day: 'Saturday', short: 'SAT', id: 'pull_b', name: 'Pull B', category: 'pull', slots: [['pull'], ['pull'], ['pull'], ['prehab']] },
          ];

  /** @type {Record<string, any>} */
  const workouts = {};
  let straightArmSetsPerWeek = 0;

  for (const tpl of splitTemplates) {
    /** @type {Set<string>} */
    const used = new Set();
    /** @type {string[]} */
    const exercises = [];
    for (const slotCats of tpl.slots) {
      const picked = pickSlotExercise(slotCats, profile, experience, used, recentTendonJoints, catalog, cfg);
      if (picked) {
        used.add(picked.id);
        exercises.push(picked.id);
        if (STRAIGHT_ARM_IDS.has(picked.id)) {
          straightArmSetsPerWeek += Number(picked.sets) || 3;
        }
      }
    }
    workouts[tpl.id] = {
      id: tpl.id,
      name: tpl.name,
      subtitle: 'Adapted to your setup',
      category: tpl.category,
      exercises,
    };
  }

  const allDays = [
    { day: 'Monday', short: 'MON' },
    { day: 'Tuesday', short: 'TUE' },
    { day: 'Wednesday', short: 'WED' },
    { day: 'Thursday', short: 'THU' },
    { day: 'Friday', short: 'FRI' },
    { day: 'Saturday', short: 'SAT' },
    { day: 'Sunday', short: 'SUN' },
  ];
  const byShort = new Map(splitTemplates.map((t) => [t.short, t.id]));
  const schedule = allDays.map((d) => {
    const wid = byShort.get(d.short) || null;
    return wid ? { ...d, workoutId: wid } : { ...d, workoutId: null, rest: true };
  });

  // Assemble executable phases based on experience, length, and recent tendon tags
  const weeks = Array.from({ length: clampedWeeks }, (_, i) => {
    const w = i + 1;
    let phaseKey = 'accumulation';
    if (recentTendonJoints.size > 0 && w === 1) {
      phaseKey = 'consolidation';
    } else if (experience === 'Beginner' || clampedWeeks <= 4) {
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

  const phases = buildPhasesFromWeeks(programId, weeks);
  /** @type {string[]} */
  const warnings = [];
  /** @type {string[]} */
  const rationale = [
    `${clampedDays}-day split across ${clampedWeeks} weeks (${phases.length} phases).`,
  ];

  if (profile.goals.primary.length > 0) {
    rationale.push(`Prioritized primary goals: ${profile.goals.primary.join(', ')}.`);
  } else {
    rationale.push('No specific goals set; balanced general calisthenics selection used.');
  }
  if (recentTendonJoints.size > 0) {
    rationale.push(`Started with a consolidation week due to recent tendon tags (${[...recentTendonJoints].join(', ')}).`);
  }

  // Tier 2 conservative experience-scaled straight-arm guardrail
  const saLimit = experience === 'Beginner' ? 6 : experience === 'Intermediate' ? 10 : 14;
  if (straightArmSetsPerWeek > saLimit) {
    warnings.push(
      `Straight-arm weekly volume is ${straightArmSetsPerWeek} sets (default conservative band for ${experience} is <= ${saLimit} sets).`,
    );
  }

  /** @type {ProgramDefinition} */
  const program = {
    id: programId,
    version: 1,
    origin: 'personalized',
    name: profile.goals.primary.length > 0 ? 'Personalized Focus Block' : 'Balanced Calisthenics Block',
    blurb: `${clampedDays} days/week · ${clampedWeeks} weeks · tailored to your equipment`,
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
  };
}
