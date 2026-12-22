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
 * @typedef {Object} AthleteSetupContext
 * @property {string | null} primaryIntent
 * @property {string | null} secondaryIntent
 * @property {string[]} muscleGroups
 * @property {string[]} specificMuscles
 * @property {string[]} skillFocus
 * @property {'Beginner' | 'Intermediate' | 'Advanced'} experience
 * @property {'starting' | 'casual' | 'consistent' | null} consistency
 * @property {string[]} currentBenchmarks
 * @property {number | null} age
 * @property {number | null} heightCm
 * @property {number} preferredDaysPerWeek
 * @property {number} preferredMinutesPerSession
 * @property {'home' | 'park' | 'gym' | 'mixed' | null} trainingLocation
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
 * @property {AthleteSetupContext} [setupContext]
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

export const GOAL_INTENT_OPTIONS = Object.freeze([
  {
    id: 'hypertrophy',
    label: 'Build muscle',
    description: 'Grow lean muscle across your upper body, core, and legs.',
    tint: 'var(--pastel-lavender)',
    needsMuscleFocus: true,
    needsSkillFocus: false,
  },
  {
    id: 'strength',
    label: 'Build strength',
    description: 'Get noticeably stronger on push-ups, pull-ups, dips, and squats.',
    tint: 'var(--pastel-sky)',
    needsMuscleFocus: true,
    needsSkillFocus: false,
  },
  {
    id: 'skills',
    label: 'Learn calisthenics skills',
    description: 'Work step by step toward handstands, levers, muscle-ups, or L-sits.',
    tint: 'var(--pastel-mint)',
    needsMuscleFocus: false,
    needsSkillFocus: true,
  },
  {
    id: 'getting_started',
    label: 'Learn the basics',
    description: 'Start from scratch with approachable movements and clear progressions.',
    tint: 'var(--pastel-butter)',
    needsMuscleFocus: false,
    needsSkillFocus: false,
  },
  {
    id: 'fat_loss',
    label: 'Lose fat & lean out',
    description: 'Stay active with full-body sessions that preserve muscle.',
    tint: 'var(--pastel-pink)',
    needsMuscleFocus: true,
    needsSkillFocus: false,
  },
  {
    id: 'general_fitness',
    label: 'General fitness',
    description: 'Balanced strength, stamina, and energy for everyday life.',
    tint: 'var(--pastel-mint)',
    needsMuscleFocus: false,
    needsSkillFocus: false,
  },
  {
    id: 'endurance',
    label: 'Build endurance',
    description: 'Higher-rep conditioning and work capacity with bodyweight training.',
    tint: 'var(--pastel-sky)',
    needsMuscleFocus: false,
    needsSkillFocus: false,
  },
  {
    id: 'mobility',
    label: 'Mobility & control',
    description: 'Move comfortably through full ranges of motion with healthy joints.',
    tint: 'var(--pastel-lavender)',
    needsMuscleFocus: false,
    needsSkillFocus: false,
  },
  {
    id: 'maintenance',
    label: 'Stay consistent',
    description: 'Maintain strength and a steady weekly routine without burnout.',
    tint: 'var(--pastel-butter)',
    needsMuscleFocus: false,
    needsSkillFocus: false,
  },
  {
    id: 'exploring',
    label: 'Still figuring it out',
    description: 'Start with a balanced plan and adjust once you see what you enjoy.',
    tint: 'var(--pastel-sky)',
    needsMuscleFocus: false,
    needsSkillFocus: false,
  },
]);

export const MUSCLE_GROUP_TREE = Object.freeze([
  {
    id: 'upper_push',
    label: 'Upper push',
    hint: 'Chest, shoulders & triceps',
    muscles: [
      { id: 'chest', label: 'Chest' },
      { id: 'shoulders', label: 'Shoulders' },
      { id: 'triceps', label: 'Triceps' },
    ],
  },
  {
    id: 'upper_pull',
    label: 'Upper pull',
    hint: 'Back, biceps & forearms',
    muscles: [
      { id: 'back', label: 'Back' },
      { id: 'biceps', label: 'Biceps' },
      { id: 'forearms', label: 'Forearms' },
    ],
  },
  {
    id: 'core',
    label: 'Core',
    hint: 'Abs, obliques & stability',
    muscles: [
      { id: 'core', label: 'Core' },
    ],
  },
  {
    id: 'lower_body',
    label: 'Lower body',
    hint: 'Quads, glutes, hamstrings & calves',
    muscles: [
      { id: 'legs', label: 'Legs' },
      { id: 'calves', label: 'Calves' },
    ],
  },
]);

export const SKILL_FOCUS_OPTIONS = Object.freeze([
  { id: 'handstand', label: 'Handstand', hint: 'Balance & overhead control' },
  { id: 'front_lever', label: 'Front lever', hint: 'Straight-arm pulling strength' },
  { id: 'planche', label: 'Planche', hint: 'Straight-arm pushing strength' },
  { id: 'muscle_up', label: 'Muscle-up', hint: 'Explosive pull over the bar' },
  { id: 'l_sit', label: 'L-sit / V-sit', hint: 'Core compression & support' },
  { id: 'hspu', label: 'Handstand push-up', hint: 'Vertical pressing power' },
  { id: 'back_lever', label: 'Back lever', hint: 'Shoulder extension & core tension' },
]);

/**
 * Map high-level guided setup intents, muscle groups, and skills into canonical
 * GOAL_OPTIONS IDs so programAdapter.js and contextBuilder.js stay the single
 * source of truth.
 *
 * @param {{
 *   primaryIntent?: string | null,
 *   secondaryIntent?: string | null,
 *   muscleGroups?: string[],
 *   skillFocus?: string[],
 * }} setup
 * @returns {AthleteGoals}
 */
export function mapSetupToCanonicalGoals({
  primaryIntent = null,
  secondaryIntent = null,
  muscleGroups = [],
  skillFocus = [],
} = {}) {
  /** @type {string[]} */
  const primary = [];
  /** @type {string[]} */
  const secondary = [];

  const pushUnique = (list, id) => {
    if (VALID_GOAL_IDS.has(id) && !list.includes(id)) list.push(id);
  };

  const mapIntent = (intent, target) => {
    if (!intent || intent === 'exploring' || intent === 'getting_started' || intent === 'general_fitness' || intent === 'maintenance') {
      return;
    }
    if (intent === 'skills') {
      for (const sk of skillFocus) {
        if (sk === 'back_lever') pushUnique(target, 'pull_strength');
        else pushUnique(target, sk);
      }
      if (target.length === 0) pushUnique(target, 'handstand');
      return;
    }
    if (intent === 'hypertrophy' || intent === 'fat_loss') {
      if (muscleGroups.includes('lower_body') && !muscleGroups.includes('upper_push') && !muscleGroups.includes('upper_pull')) {
        pushUnique(target, 'lower_strength');
      } else {
        pushUnique(target, 'upper_hypertrophy');
      }
      if (muscleGroups.includes('upper_pull')) pushUnique(target, 'pull_strength');
      if (muscleGroups.includes('upper_push')) pushUnique(target, 'push_strength');
      if (muscleGroups.includes('lower_body')) pushUnique(target, 'lower_strength');
      if (muscleGroups.includes('core')) pushUnique(target, 'l_sit');
      return;
    }
    if (intent === 'strength') {
      if (muscleGroups.includes('upper_pull')) pushUnique(target, 'pull_strength');
      if (muscleGroups.includes('upper_push')) pushUnique(target, 'push_strength');
      if (muscleGroups.includes('lower_body')) pushUnique(target, 'lower_strength');
      if (target.length === 0) {
        pushUnique(target, 'pull_strength');
        pushUnique(target, 'push_strength');
      }
      return;
    }
    if (intent === 'endurance') {
      pushUnique(target, 'push_strength');
      pushUnique(target, 'pull_strength');
      return;
    }
    if (intent === 'mobility') {
      pushUnique(target, 'l_sit');
      pushUnique(target, 'handstand');
    }
  };

  mapIntent(primaryIntent, primary);
  mapIntent(secondaryIntent, secondary);

  return sanitizeAthleteGoals({ primary, secondary });
}

/**
 * Normalize optional guided setup metadata.
 *
 * @param {Partial<AthleteSetupContext> | null | undefined} raw
 * @returns {AthleteSetupContext | undefined}
 */
export function sanitizeSetupContext(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const experience = raw.experience === 'Beginner' || raw.experience === 'Advanced' ? raw.experience : 'Intermediate';
  const consistency = raw.consistency === 'starting' || raw.consistency === 'casual' || raw.consistency === 'consistent'
    ? raw.consistency
    : null;
  const trainingLocation = raw.trainingLocation === 'home' || raw.trainingLocation === 'park'
    || raw.trainingLocation === 'gym' || raw.trainingLocation === 'mixed'
    ? raw.trainingLocation
    : null;
  const ageNum = Number(raw.age);
  const heightNum = Number(raw.heightCm);
  const daysNum = Number(raw.preferredDaysPerWeek);
  const minNum = Number(raw.preferredMinutesPerSession);
  return {
    primaryIntent: typeof raw.primaryIntent === 'string' ? raw.primaryIntent : null,
    secondaryIntent: typeof raw.secondaryIntent === 'string' && raw.secondaryIntent !== raw.primaryIntent ? raw.secondaryIntent : null,
    muscleGroups: Array.isArray(raw.muscleGroups) ? [...new Set(raw.muscleGroups.filter((m) => typeof m === 'string'))] : [],
    specificMuscles: Array.isArray(raw.specificMuscles) ? [...new Set(raw.specificMuscles.filter((m) => typeof m === 'string'))] : [],
    skillFocus: Array.isArray(raw.skillFocus) ? [...new Set(raw.skillFocus.filter((s) => typeof s === 'string'))] : [],
    experience,
    consistency,
    currentBenchmarks: Array.isArray(raw.currentBenchmarks) ? [...new Set(raw.currentBenchmarks.filter((b) => typeof b === 'string'))] : [],
    age: Number.isFinite(ageNum) && ageNum >= 10 && ageNum <= 110 ? Math.round(ageNum) : null,
    heightCm: Number.isFinite(heightNum) && heightNum >= 100 && heightNum <= 250 ? Math.round(heightNum) : null,
    preferredDaysPerWeek: Number.isFinite(daysNum) ? Math.max(2, Math.min(5, Math.round(daysNum))) : 3,
    preferredMinutesPerSession: Number.isFinite(minNum) ? Math.max(15, Math.min(90, Math.round(minNum))) : 30,
    trainingLocation,
  };
}

/**
 * Normalize any partial AthleteProfileRecord into a canonical shape.
 *
 * @param {Partial<AthleteProfileRecord> | null | undefined} raw
 * @returns {AthleteProfileRecord}
 */
export function normalizeAthleteProfile(raw) {
  const setupContext = sanitizeSetupContext(raw?.setupContext);
  /** @type {AthleteProfileRecord} */
  const normalized = {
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
  if (setupContext) normalized.setupContext = setupContext;
  return normalized;
}
