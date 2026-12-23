// @ts-check
// Lean athlete context, explicit restriction model, and epistemic data provenance.
// Pure module: supports 0-2 Primary + 0-2 Secondary goals (0-goal is first-class),
// nullable bodyweightKg (unknown stays unknown), and structured movement benchmarks.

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
 * @typedef {'sustainable' | 'balanced' | 'challenging'} TrainingPace
 */

/**
 * @typedef {'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'} WeekdayKey
 */

/**
 * @typedef {Object} AthleteSetupContext
 * @property {string | null} primaryIntent
 * @property {string | null} secondaryIntent
 * @property {string[]} muscleGroups
 * @property {string[]} specificMuscles
 * @property {Record<string, 1 | 2>} muscleFocusLevels
 * @property {string[]} skillFocus
 * @property {Record<string, 'learn' | 'active'>} skillStates
 * @property {'Beginner' | 'Intermediate' | 'Advanced'} experience
 * @property {boolean} experienceConfirmed
 * @property {'starting' | 'casual' | 'consistent' | null} consistency
 * @property {string[]} currentBenchmarks
 * @property {Record<string, string>} benchmarks
 * @property {TrainingPace | null} trainingPace
 * @property {WeekdayKey[]} trainingDays
 * @property {Record<string, number>} weekdayMinutes
 * @property {number | null} age
 * @property {number | null} heightCm
 * @property {number} preferredDaysPerWeek
 * @property {number} preferredMinutesPerSession
 * @property {boolean} preferredMinutesConfirmed
 * @property {'home' | 'park' | 'gym' | 'mixed' | null} trainingLocation
 */

/**
 * @typedef {Object} AthleteProfileRecord
 * @property {string} id
 * @property {string} displayName
 * @property {'kg' | 'lb'} units
 * @property {number | null} bodyweightKg
 * @property {'confirmed' | 'measured' | 'unknown'} bodyweightSource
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

export const WEEKDAY_ORDER = /** @type {const} */ (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const VALID_WEEKDAYS = new Set(WEEKDAY_ORDER);

export const TRAINING_PACE_OPTIONS = Object.freeze([
  { id: 'sustainable', label: 'Sustainable', rir: 'RIR 2–3', desc: 'Steady progress with generous recovery.' },
  { id: 'balanced', label: 'Balanced', rir: 'RIR 1–2', desc: 'Crisp working sets and reliable progression.' },
  { id: 'challenging', label: 'Challenging', rir: 'RIR 0–1', desc: 'High-effort sessions for faster adaptation.' },
]);

const VALID_PACE_IDS = new Set(['sustainable', 'balanced', 'challenging']);

export const BENCHMARK_KEYS = /** @type {const} */ (['pushups', 'pullups', 'rows', 'dips', 'squats', 'wall_handstand']);
const VALID_BENCHMARK_KEYS = new Set(BENCHMARK_KEYS);

export const GOAL_OPTIONS = Object.freeze([
  { id: 'front_lever', label: 'Front lever', category: 'skill' },
  { id: 'planche', label: 'Planche', category: 'skill' },
  { id: 'handstand', label: 'Handstand', category: 'skill' },
  { id: 'hspu', label: 'Handstand push-up', category: 'skill' },
  { id: 'muscle_up', label: 'Muscle-up', category: 'skill' },
  { id: 'l_sit', label: 'L-sit / V-sit', category: 'skill' },
  { id: 'back_lever', label: 'Back lever', category: 'skill' },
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

const LB_PER_KG = 2.2046226218;

/**
 * Parse a bodyweight value into valid kg, or null when missing/invalid.
 * Never fabricates a default bodyweight (e.g. 70 kg).
 *
 * @param {unknown} rawValue
 * @param {'kg' | 'lb'} [units]
 * @returns {number | null}
 */
export function parseValidBodyweightKg(rawValue, units = 'kg') {
  if (rawValue === null || rawValue === undefined || rawValue === '') return null;
  const num = Number(rawValue);
  if (!Number.isFinite(num) || num <= 0) return null;
  const kg = units === 'lb' ? num / LB_PER_KG : num;
  if (kg < 20 || kg > 350) return null;
  return Number(kg.toFixed(1));
}

/**
 * Normalize a training pace string into canonical lowercase TrainingPace or null.
 *
 * @param {unknown} raw
 * @returns {TrainingPace | null}
 */
export function normalizeTrainingPace(raw) {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase();
  if (VALID_PACE_IDS.has(key)) return /** @type {TrainingPace} */ (key);
  return null;
}

/**
 * Normalize a benchmark band string; returns null for unknown / 'Unsure'.
 *
 * @param {unknown} raw
 * @returns {string | null}
 */
export function normalizeBenchmarkBand(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unsure' || trimmed.toLowerCase() === 'unknown') {
    return null;
  }
  return trimmed;
}

/**
 * Map a confirmed benchmark band to an ordinal movement ability rank (1=Beginner,
 * 2=Intermediate, 3=Advanced) or null if unknown.
 * Broad bands are treated conservatively as ordinal tiers, never as exact rep maxes.
 *
 * @param {string} key
 * @param {string | null | undefined} band
 * @returns {1 | 2 | 3 | null}
 */
export function getBenchmarkAbilityRank(key, band) {
  const norm = normalizeBenchmarkBand(band);
  if (!norm) return null;
  const lower = norm.toLowerCase().replace(/\s+/g, '').replace(/[–—]/g, '-');

  if (key === 'wall_handstand') {
    if (lower === 'notyet' || lower === '<15s') return 1;
    if (lower === '15-30s') return 2;
    if (lower === '30s+') return 3;
    return null;
  }

  if (key === 'pullups' || key === 'dips') {
    if (lower === 'learning' || lower === '0') return 1;
    if (lower === '1-5') return 2;
    if (lower === '6-12') return 2;
    if (lower === '13-20' || lower === '20+') return 3;
    return null;
  }

  if (key === 'squats') {
    if (lower === 'learning' || lower === '0' || lower === '1-5' || lower === '6-12') return 1;
    if (lower === '13-20') return 2;
    if (lower === '20+') return 3;
    return null;
  }

  // pushups, rows, and general rep benchmarks
  if (lower === 'learning' || lower === '0' || lower === '1-5') return 1;
  if (lower === '6-12') return 2;
  if (lower === '13-20' || lower === '20+') return 3;
  return null;
}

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
        pushUnique(target, sk);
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
      if (skillFocus.length > 0) {
        for (const sk of skillFocus) pushUnique(target, sk);
      }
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
 * Normalize optional guided setup metadata while preserving backward compatibility
 * with older profiles that only stored flat `currentBenchmarks` or scalar day counts.
 *
 * @param {Partial<AthleteSetupContext> | null | undefined} raw
 * @returns {AthleteSetupContext | undefined}
 */
export function sanitizeSetupContext(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const hasExplicitExp = raw.experience === 'Beginner' || raw.experience === 'Intermediate' || raw.experience === 'Advanced';
  const experience = raw.experience === 'Beginner' || raw.experience === 'Advanced' ? raw.experience : 'Intermediate';
  const experienceConfirmed = typeof raw.experienceConfirmed === 'boolean' ? raw.experienceConfirmed : hasExplicitExp;
  const consistency = raw.consistency === 'starting' || raw.consistency === 'casual' || raw.consistency === 'consistent'
    ? raw.consistency
    : null;
  const trainingLocation = raw.trainingLocation === 'home' || raw.trainingLocation === 'park'
    || raw.trainingLocation === 'gym' || raw.trainingLocation === 'mixed'
    ? raw.trainingLocation
    : null;
  const ageNum = Number(raw.age);
  const heightNum = Number(raw.heightCm);

  // Merge structured `benchmarks` and legacy `currentBenchmarks` ("key:band") without fabricating unknowns.
  /** @type {Record<string, string>} */
  const benchmarks = {};
  if (Array.isArray(raw.currentBenchmarks)) {
    for (const entry of raw.currentBenchmarks) {
      if (typeof entry !== 'string') continue;
      const sep = entry.indexOf(':');
      if (sep <= 0) continue;
      const k = entry.slice(0, sep).trim();
      const v = normalizeBenchmarkBand(entry.slice(sep + 1));
      if (VALID_BENCHMARK_KEYS.has(/** @type {any} */ (k)) && v) {
        benchmarks[k] = v;
      }
    }
  }
  if (raw.benchmarks && typeof raw.benchmarks === 'object') {
    for (const [k, rawVal] of Object.entries(raw.benchmarks)) {
      if (!VALID_BENCHMARK_KEYS.has(/** @type {any} */ (k))) continue;
      const v = normalizeBenchmarkBand(rawVal);
      if (v) benchmarks[k] = v;
      else delete benchmarks[k];
    }
  }
  const currentBenchmarks = Object.entries(benchmarks).map(([k, v]) => `${k}:${v}`);

  // Preserve skill learn/active sub-modes
  /** @type {Record<string, 'learn' | 'active'>} */
  const skillStates = {};
  if (raw.skillStates && typeof raw.skillStates === 'object') {
    for (const [sk, mode] of Object.entries(raw.skillStates)) {
      if (typeof sk === 'string' && (mode === 'learn' || mode === 'active')) {
        skillStates[sk] = mode;
      }
    }
  }
  const skillFocus = Array.isArray(raw.skillFocus)
    ? [...new Set(raw.skillFocus.filter((s) => typeof s === 'string'))]
    : Object.keys(skillStates);
  for (const sk of skillFocus) {
    if (!skillStates[sk]) skillStates[sk] = 'learn';
  }

  // Preserve muscle priority levels (1=focus, 2=priority)
  /** @type {Record<string, 1 | 2>} */
  const muscleFocusLevels = {};
  if (raw.muscleFocusLevels && typeof raw.muscleFocusLevels === 'object') {
    for (const [m, lvl] of Object.entries(raw.muscleFocusLevels)) {
      const n = Number(lvl);
      if (typeof m === 'string' && (n === 1 || n === 2)) {
        muscleFocusLevels[m] = /** @type {1 | 2} */ (n);
      }
    }
  }
  const specificMuscles = Array.isArray(raw.specificMuscles)
    ? [...new Set(raw.specificMuscles.filter((m) => typeof m === 'string'))]
    : Object.keys(muscleFocusLevels);

  // Preserve explicit weekday schedule and per-day minutes
  /** @type {WeekdayKey[]} */
  const trainingDays = Array.isArray(raw.trainingDays)
    ? /** @type {WeekdayKey[]} */ (
        WEEKDAY_ORDER.filter((d) => raw.trainingDays?.map((x) => String(x).toLowerCase().slice(0, 3)).includes(d))
      )
    : [];

  /** @type {Record<string, number>} */
  const weekdayMinutes = {};
  if (raw.weekdayMinutes && typeof raw.weekdayMinutes === 'object') {
    for (const [dayKey, mins] of Object.entries(raw.weekdayMinutes)) {
      const normDay = String(dayKey).toLowerCase().slice(0, 3);
      const num = Number(mins);
      if (VALID_WEEKDAYS.has(/** @type {any} */ (normDay)) && Number.isFinite(num) && num > 0) {
        weekdayMinutes[normDay] = Math.max(15, Math.min(90, Math.round(num)));
      }
    }
  }

  const daysNum = Number(raw.preferredDaysPerWeek);
  const derivedDays = trainingDays.length >= 2 && trainingDays.length <= 5
    ? trainingDays.length
    : (Number.isFinite(daysNum) ? Math.max(2, Math.min(5, Math.round(daysNum))) : 3);

  const minNum = Number(raw.preferredMinutesPerSession);
  const hasExplicitMinutes = Number.isFinite(minNum) && minNum > 0;
  const preferredMinutesConfirmed = typeof raw.preferredMinutesConfirmed === 'boolean'
    ? raw.preferredMinutesConfirmed
    : (hasExplicitMinutes || Object.keys(weekdayMinutes).length > 0);
  const preferredMinutesPerSession = hasExplicitMinutes
    ? Math.max(15, Math.min(90, Math.round(minNum)))
    : 30;

  return {
    primaryIntent: typeof raw.primaryIntent === 'string' ? raw.primaryIntent : null,
    secondaryIntent: typeof raw.secondaryIntent === 'string' && raw.secondaryIntent !== raw.primaryIntent ? raw.secondaryIntent : null,
    muscleGroups: Array.isArray(raw.muscleGroups) ? [...new Set(raw.muscleGroups.filter((m) => typeof m === 'string'))] : [],
    specificMuscles,
    muscleFocusLevels,
    skillFocus,
    skillStates,
    experience,
    experienceConfirmed,
    consistency,
    currentBenchmarks,
    benchmarks,
    trainingPace: normalizeTrainingPace(raw.trainingPace),
    trainingDays,
    weekdayMinutes,
    age: Number.isFinite(ageNum) && ageNum >= 10 && ageNum <= 110 ? Math.round(ageNum) : null,
    heightCm: Number.isFinite(heightNum) && heightNum >= 100 && heightNum <= 250 ? Math.round(heightNum) : null,
    preferredDaysPerWeek: derivedDays,
    preferredMinutesPerSession,
    preferredMinutesConfirmed,
    trainingLocation,
  };
}

/**
 * Normalize any partial AthleteProfileRecord into a canonical shape.
 * Unknown bodyweight stays null (never fabricated as 70 kg).
 *
 * @param {Partial<AthleteProfileRecord> | null | undefined} raw
 * @returns {AthleteProfileRecord}
 */
export function normalizeAthleteProfile(raw) {
  const setupContext = sanitizeSetupContext(raw?.setupContext);
  const bodyweightKg = parseValidBodyweightKg(raw?.bodyweightKg, 'kg');
  /** @type {'confirmed' | 'measured' | 'unknown'} */
  const bodyweightSource = bodyweightKg != null
    ? (raw?.bodyweightSource === 'measured' ? 'measured' : 'confirmed')
    : 'unknown';

  /** @type {AthleteProfileRecord} */
  const normalized = {
    id: 'default',
    displayName: typeof raw?.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim() : 'Athlete',
    units: raw?.units === 'lb' ? 'lb' : 'kg',
    bodyweightKg,
    bodyweightSource,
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

/**
 * Single source of truth for merging persisted AthleteProfile with local UI settings
 * and optional measured bodyweight entries without ever fabricating missing data.
 *
 * @param {Partial<AthleteProfileRecord> | null | undefined} profile
 * @param {{
 *   athleteName?: string,
 *   units?: string,
 *   bodyweight?: number | string | null,
 *   equipment?: string[],
 *   enjoyment?: Record<string, number>,
 *   coachRest?: Record<string, number>,
 * } | null | undefined} [settings]
 * @param {Array<{ date?: string, weightKg?: number }>} [bodyweightEntries]
 * @returns {AthleteProfileRecord}
 */
export function mergeAthleteProfileWithSettings(profile, settings = null, bodyweightEntries = []) {
  const base = normalizeAthleteProfile(profile);
  const units = settings?.units === 'lb' ? 'lb' : (settings?.units === 'kg' ? 'kg' : base.units);

  const settingsWeightKg = parseValidBodyweightKg(settings?.bodyweight, units);
  let bodyweightKg = settingsWeightKg ?? base.bodyweightKg;
  /** @type {'confirmed' | 'measured' | 'unknown'} */
  let bodyweightSource = bodyweightKg != null
    ? (settingsWeightKg != null ? 'confirmed' : base.bodyweightSource)
    : 'unknown';

  // If no explicit profile/settings bodyweight exists, use the latest measured weigh-in (clearly tagged as 'measured').
  if (bodyweightKg == null && Array.isArray(bodyweightEntries) && bodyweightEntries.length > 0) {
    const sorted = bodyweightEntries
      .filter((e) => parseValidBodyweightKg(e?.weightKg, 'kg') != null)
      .slice()
      .sort((a, b) => new Date(b?.date || 0).getTime() - new Date(a?.date || 0).getTime());
    if (sorted[0]) {
      bodyweightKg = parseValidBodyweightKg(sorted[0].weightKg, 'kg');
      bodyweightSource = bodyweightKg != null ? 'measured' : 'unknown';
    }
  }

  return normalizeAthleteProfile({
    ...base,
    displayName: typeof settings?.athleteName === 'string' && settings.athleteName.trim()
      ? settings.athleteName.trim()
      : base.displayName,
    units,
    bodyweightKg,
    bodyweightSource,
    equipment: Array.isArray(settings?.equipment) ? [...settings.equipment] : base.equipment,
    enjoyment: settings?.enjoyment && typeof settings.enjoyment === 'object'
      ? { ...base.enjoyment, ...settings.enjoyment }
      : base.enjoyment,
    coachRest: settings?.coachRest && typeof settings.coachRest === 'object'
      ? { ...base.coachRest, ...settings.coachRest }
      : base.coachRest,
  });
}

/**
 * Summarize which athlete attributes are confirmed, measured from training,
 * estimated, or unknown. Keeps assumptions strictly separate from facts.
 *
 * @param {AthleteProfileRecord} profile
 * @param {Array<any>} [sessions]
 * @returns {{
 *   confirmed: string[],
 *   measured: string[],
 *   unknown: string[],
 * }}
 */
export function summarizeAthleteDataProvenance(profile, sessions = []) {
  const norm = normalizeAthleteProfile(profile);
  const sc = norm.setupContext;

  /** @type {string[]} */
  const confirmed = [];
  /** @type {string[]} */
  const measured = [];
  /** @type {string[]} */
  const unknown = [];

  if (norm.bodyweightKg != null) {
    if (norm.bodyweightSource === 'measured') measured.push('bodyweightKg');
    else confirmed.push('bodyweightKg');
  } else {
    unknown.push('bodyweightKg');
  }

  if (norm.goals.primary.length > 0 || norm.goals.secondary.length > 0 || sc?.primaryIntent) {
    confirmed.push('goals');
  } else {
    unknown.push('goals');
  }

  if (norm.equipment.length > 0) {
    confirmed.push('equipment');
  } else {
    unknown.push('equipment');
  }

  if (sc?.experienceConfirmed) confirmed.push('experience');
  else unknown.push('experience');

  if (sc && Object.keys(sc.benchmarks).length > 0) confirmed.push('benchmarks');
  else unknown.push('benchmarks');

  if (sc?.trainingPace) confirmed.push('trainingPace');
  else unknown.push('trainingPace');

  if (sc && sc.trainingDays.length > 0) confirmed.push('trainingDays');
  else unknown.push('trainingDays');

  if (sc?.preferredMinutesConfirmed) confirmed.push('sessionDuration');
  else unknown.push('sessionDuration');

  if (Array.isArray(sessions) && sessions.length > 0) {
    measured.push('trainingHistory');
  }

  return { confirmed, measured, unknown };
}
