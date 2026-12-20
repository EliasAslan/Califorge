// @ts-check
// Lean athlete context & explicit restriction model.
// Pure module: supports 0-2 Primary + 0-2 Secondary goals (0-goal is first-class).

/**
 * @typedef {Object} AthleteGoals
 * @property {string[]} primary
 * @property {string[]} secondary
 */

/**
 * @typedef {Object} AthleteRestrictions
 * @property {string[]} avoidJoints
 * @property {string[]} avoidExerciseIds
 */

/**
 * @typedef {Object} AthleteProfileRecord
 * @property {string} id
 * @property {string} displayName
 * @property {'kg' | 'lb'} units
 * @property {number} bodyweightKg
 * @property {string[]} equipment
 * @property {AthleteGoals} goals
 * @property {AthleteRestrictions} restrictions
 * @property {Record<string, number>} enjoyment
 * @property {Record<string, number>} coachRest
 * @property {string | null} updatedAt
 */

export const MAX_PRIMARY_GOALS = 2;
export const MAX_SECONDARY_GOALS = 2;

export const GOAL_OPTIONS = Object.freeze([
  { id: 'front_lever', label: 'Front lever', category: 'skill' },
  { id: 'planche', label: 'Planche', category: 'skill' },
  { id: 'handstand', label: 'Handstand', category: 'skill' },
  { id: 'hspu', label: 'Handstand push-up', category: 'skill' },
  { id: 'muscle_up', label: 'Muscle-up', category: 'skill' },
  { id: 'l_sit', label: 'L-sit / V-sit', category: 'skill' },
  { id: 'upper_hypertrophy', label: 'Upper-body muscle', category: 'hypertrophy' },
  { id: 'lower_strength', label: 'Lower-body strength', category: 'strength' },
  { id: 'pull_strength', label: 'Pulling strength', category: 'strength' },
  { id: 'push_strength', label: 'Pushing strength', category: 'strength' },
]);

export const JOINT_RESTRICTION_OPTIONS = Object.freeze([
  { id: 'wrist', label: 'Wrists' },
  { id: 'elbow', label: 'Elbows' },
  { id: 'shoulder', label: 'Shoulders' },
  { id: 'lower_back', label: 'Lower back' },
  { id: 'knee', label: 'Knees' },
]);

const VALID_GOAL_IDS = new Set(GOAL_OPTIONS.map((g) => g.id));
const VALID_JOINT_IDS = new Set(JOINT_RESTRICTION_OPTIONS.map((j) => j.id));

/**
 * Sanitize primary/secondary goals: deduplicate, enforce 0-2 caps, and ensure
 * a goal cannot appear in both primary and secondary simultaneously.
 *
 * @param {{ primary?: string[], secondary?: string[] } | null | undefined} goals
 * @returns {AthleteGoals}
 */
export function sanitizeAthleteGoals(goals) {
  const rawPrimary = Array.isArray(goals?.primary) ? goals.primary : [];
  const rawSecondary = Array.isArray(goals?.secondary) ? goals.secondary : [];

  /** @type {string[]} */
  const primary = [];
  for (const id of rawPrimary) {
    if (VALID_GOAL_IDS.has(id) && !primary.includes(id) && primary.length < MAX_PRIMARY_GOALS) {
      primary.push(id);
    }
  }
  const primarySet = new Set(primary);
  /** @type {string[]} */
  const secondary = [];
  for (const id of rawSecondary) {
    if (VALID_GOAL_IDS.has(id) && !primarySet.has(id) && !secondary.includes(id) && secondary.length < MAX_SECONDARY_GOALS) {
      secondary.push(id);
    }
  }
  return { primary, secondary };
}

/**
 * Sanitize explicit user-defined joint/exercise restrictions (Tier 1 hard filters).
 *
 * @param {{ avoidJoints?: string[], avoidExerciseIds?: string[] } | null | undefined} restrictions
 * @returns {AthleteRestrictions}
 */
export function sanitizeAthleteRestrictions(restrictions) {
  const joints = Array.isArray(restrictions?.avoidJoints)
    ? [...new Set(restrictions.avoidJoints.filter((j) => VALID_JOINT_IDS.has(j)))]
    : [];
  const exercises = Array.isArray(restrictions?.avoidExerciseIds)
    ? [...new Set(restrictions.avoidExerciseIds.filter((id) => typeof id === 'string' && id.trim().length > 0))]
    : [];
  return { avoidJoints: joints, avoidExerciseIds: exercises };
}

/**
 * Normalize any partial AthleteProfileRecord into a canonical shape.
 *
 * @param {Partial<AthleteProfileRecord> | null | undefined} raw
 * @returns {AthleteProfileRecord}
 */
export function normalizeAthleteProfile(raw) {
  return {
    id: 'default',
    displayName: typeof raw?.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim() : 'Athlete',
    units: raw?.units === 'lb' ? 'lb' : 'kg',
    bodyweightKg: Number.isFinite(Number(raw?.bodyweightKg)) && Number(raw?.bodyweightKg) > 0 ? Number(raw?.bodyweightKg) : 70,
    equipment: Array.isArray(raw?.equipment) ? [...raw.equipment] : [],
    goals: sanitizeAthleteGoals(raw?.goals),
    restrictions: sanitizeAthleteRestrictions(raw?.restrictions),
    enjoyment: raw?.enjoyment && typeof raw.enjoyment === 'object' ? { ...raw.enjoyment } : {},
    coachRest: raw?.coachRest && typeof raw.coachRest === 'object' ? { ...raw.coachRest } : {},
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : null,
  };
}
