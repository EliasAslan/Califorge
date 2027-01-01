import { loadSettings, loadTrainingDays } from './storage';
import { ACCENTS } from './appearance';
import {
  ADDITIONAL_EXERCISES,
  LEGACY_EXERCISE_ALIASES,
  normalizeExerciseId,
  getExerciseAlternativeIds,
} from './exerciseAdaptations';

export { LEGACY_EXERCISE_ALIASES, normalizeExerciseId };

// ── Phases ──────────────────────────────────────────────────────────────────
export const PHASES = {
  accumulation: {
    key: 'accumulation',
    label: 'Accumulation',
    blurb: 'Learn movements and establish baselines.',
  },
  deload: {
    key: 'deload',
    label: 'Deload',
    blurb: 'Cut sets by 1. Keep loads similar. Do not advance progressions.',
  },
  intensification: {
    key: 'intensification',
    label: 'Intensification',
    blurb: 'Advance progressions and loading where earned.',
  },
  consolidation: {
    key: 'consolidation',
    label: 'Consolidation',
    blurb: 'Hold volume and intensity. Prepare for the comparison week.',
  },
  comparison: {
    key: 'comparison',
    label: 'Comparison',
    blurb: 'Re-test key lifts and skills. Compare to week 1.',
  },
  test: {
    key: 'test',
    label: 'Test Week',
    blurb: 'Moderate volume. Test key skills and strength movements.',
  },
};

// ── Skill program weeks ──────────────────────────────────────────────────────
export const WEEKS = [
  { week: 1, phase: 'accumulation', note: 'Learn movements and establish baselines.' },
  { week: 2, phase: 'accumulation', note: 'Build consistency, prioritize technique.' },
  { week: 3, phase: 'accumulation', note: 'Push slightly harder, carefully log performance.' },
  { week: 4, phase: 'deload', note: 'Cut all sets by 1. Keep weights/holds. No new progressions.' },
  { week: 5, phase: 'intensification', note: 'Advance progressions where earned.' },
  { week: 6, phase: 'intensification', note: 'Increase loading where appropriate.' },
  { week: 7, phase: 'intensification', note: 'Highest training volume and intensity.' },
  { week: 8, phase: 'test', note: 'Moderate volume. Test key skills and strength.' },
];

// ── Hypertrophy program weeks ────────────────────────────────────────────────
export const HYP_WEEKS = [
  { week: 1, phase: 'accumulation', note: 'Establish working loads. Focus on clean reps and control.' },
  { week: 2, phase: 'accumulation', note: 'Add a set or a little load where reps are clean.' },
  { week: 3, phase: 'accumulation', note: 'Push volume. Log every set honestly.' },
  { week: 4, phase: 'deload', note: 'Cut 1 set per exercise. Keep loads. No new maxes.' },
  { week: 5, phase: 'intensification', note: 'Add load or harder variation where the top range was hit.' },
  { week: 6, phase: 'intensification', note: 'Highest load week. Keep quality high.' },
  { week: 7, phase: 'consolidation', note: 'Hold volume and intensity. Prepare for comparison.' },
  { week: 8, phase: 'comparison', note: 'Re-test key lifts. Compare to week 1 numbers.' },
];

// ── Categories ──────────────────────────────────────────────────────────────
export const CATEGORIES = {
  push:   { key: 'push',   label: 'Push',   color: '#F2F0A8', cssVar: '--c-push' },
  pull:   { key: 'pull',   label: 'Pull',   color: '#B8D8EB', cssVar: '--c-pull' },
  legs:   { key: 'legs',   label: 'Legs',   color: '#C6E2CF', cssVar: '--c-legs' },
  core:   { key: 'core',   label: 'Core',   color: '#D5C8EB', cssVar: '--c-core' },
  skill:  { key: 'skill',  label: 'Skill',  color: '#D8ECE8', cssVar: '--c-skill' },
  prehab: { key: 'prehab', label: 'Prehab', color: '#F8CBE2', cssVar: '--c-prehab' },
};

// The user-selected accent color applies globally across the app.
export const accentColor = () => {
  const a = ACCENTS[loadSettings().accent];
  return a ? a.color : '#F2F0A8';
};
export const categoryColor = (key) => {
  const c = CATEGORIES[key];
  return c ? c.color : accentColor();
};

// ── Skill weekly schedule (Monday-first) ──────────────────────────────────────
export const WEEKLY_SCHEDULE = [
  { day: 'Monday',    short: 'MON', workoutId: 'push_a' },
  { day: 'Tuesday',   short: 'TUE', workoutId: 'pull_a' },
  { day: 'Wednesday', short: 'WED', workoutId: null, rest: true },
  { day: 'Thursday',  short: 'THU', workoutId: 'legs_core' },
  { day: 'Friday',    short: 'FRI', workoutId: 'push_b' },
  { day: 'Saturday',  short: 'SAT', workoutId: 'pull_b' },
  { day: 'Sunday',    short: 'SUN', workoutId: null, rest: true },
];

// ── Hypertrophy weekly schedule (4-day Upper/Lower) ───────────────────────────
export const HYP_SCHEDULE = [
  { day: 'Monday',    short: 'MON', workoutId: null, rest: true },
  { day: 'Tuesday',   short: 'TUE', workoutId: 'upper_a' },
  { day: 'Wednesday', short: 'WED', workoutId: 'lower_a' },
  { day: 'Thursday',  short: 'THU', workoutId: null, rest: true },
  { day: 'Friday',    short: 'FRI', workoutId: null, rest: true },
  { day: 'Saturday',  short: 'SAT', workoutId: 'upper_b' },
  { day: 'Sunday',    short: 'SUN', workoutId: 'lower_b' },
];

// ── Canonical Exercise Catalog ───────────────────────────────────────────────
// Deduplicated, cleanly categorized movements. Every distinct movement and
// progression tier has a unique ID, accurate equipment metadata, and its own
// dedicated athletic silhouette visualId.
// type: 'skill' | 'hold' | 'reps' | 'weighted' | 'reps_hold' | 'prehab'
const E = (e) => e;

export const EXERCISES = {
  // ── Skill · Handstand Progression ──
  hs_wall_back: E({
    id: 'hs_wall_back', name: 'Back-to-Wall Handstand', variation: 'Handstand · Tier 1',
    visualId: 'hs_wall_back', category: 'skill', type: 'hold',
    sets: 4, targetSec: [20, 45], restSec: 90, rpe: '7',
    progressionGroup: 'handstand', progressionOrder: 1,
    equipment: ['Floor', 'Wall'], muscles: ['Shoulders', 'Core', 'Wrist stabilizers'],
    difficulty: 'Beginner', progression: 'Back-to-Wall → Chest-to-Wall → Freestanding',
    notes: 'Kick up lightly with heels resting against the wall. Push tall through the shoulders and keep ribs tucked.',
  }),
  hs_wall_chest: E({
    id: 'hs_wall_chest', name: 'Chest-to-Wall Handstand', variation: 'Handstand · Tier 2',
    visualId: 'hs_wall_chest', category: 'skill', type: 'hold',
    sets: 4, targetSec: [20, 45], restSec: 120, rpe: '7–8',
    progressionGroup: 'handstand', progressionOrder: 2,
    equipment: ['Floor', 'Wall'], muscles: ['Shoulders', 'Core', 'Wrist stabilizers'],
    difficulty: 'Intermediate', progression: 'Back-to-Wall → Chest-to-Wall → Freestanding',
    notes: 'Walk hands close to the wall into a stacked hollow line. Practice gentle toe-pulls to find balance.',
  }),
  hs_freestanding: E({
    id: 'hs_freestanding', name: 'Freestanding Handstand', variation: 'Handstand · Tier 3',
    visualId: 'hs_freestanding', category: 'skill', type: 'skill',
    durationMin: '10–15', sets: 1,
    progressionGroup: 'handstand', progressionOrder: 3,
    equipment: ['Floor'], muscles: ['Shoulders', 'Core', 'Wrist stabilizers'],
    difficulty: 'Advanced', progression: 'Back-to-Wall → Chest-to-Wall → Freestanding',
    notes: 'Focus on alignment, finger pressure, and calm control. Log your best controlled hold.',
    description: 'Freestanding balance work. Prioritize clean stacked lines over chasing max time.',
  }),

  // ── Push · Planche Progression ──
  pl_lean: E({
    id: 'pl_lean', name: 'Planche Lean', variation: 'Planche · Tier 1',
    visualId: 'pl_lean', category: 'push', type: 'hold',
    sets: 3, targetSec: [12, 20], restSec: 120, rpe: '7–8',
    progressionGroup: 'planche', progressionOrder: 1,
    equipment: ['Floor'], muscles: ['Shoulders', 'Triceps', 'Core', 'Biceps'],
    difficulty: 'Intermediate', progression: 'Lean → Tuck → Adv Tuck → Straddle → Full',
    notes: 'Protract shoulders hard, lock elbows straight, and lean shoulders past your wrists with toes grounded.',
  }),
  pl_tuck: E({
    id: 'pl_tuck', name: 'Tuck Planche', variation: 'Planche · Tier 2',
    visualId: 'pl_tuck', category: 'push', type: 'hold',
    sets: 4, targetSec: [6, 12], restSec: 180, rpe: '8',
    progressionGroup: 'planche', progressionOrder: 2,
    equipment: ['Parallettes'], muscles: ['Shoulders', 'Triceps', 'Core', 'Biceps'],
    difficulty: 'Intermediate', progression: 'Lean → Tuck → Adv Tuck → Straddle → Full',
    notes: 'Press tall through protracted shoulders with hips level to shoulders and knees tucked tightly.',
  }),
  pl_adv_tuck: E({
    id: 'pl_adv_tuck', name: 'Advanced Tuck Planche', variation: 'Planche · Tier 3',
    visualId: 'pl_adv_tuck', category: 'push', type: 'hold',
    sets: 4, targetSec: [5, 10], restSec: 180, rpe: '8',
    progressionGroup: 'planche', progressionOrder: 3,
    equipment: ['Parallettes', 'Floor'], muscles: ['Shoulders', 'Triceps', 'Core', 'Biceps'],
    difficulty: 'Advanced', progression: 'Lean → Tuck → Adv Tuck → Straddle → Full',
    notes: 'Flatten the lower back and push knees behind the hips to open the hip angle to 90°.',
  }),
  pl_straddle: E({
    id: 'pl_straddle', name: 'Straddle Planche', variation: 'Planche · Tier 4',
    visualId: 'pl_straddle', category: 'push', type: 'hold',
    sets: 4, targetSec: [4, 8], restSec: 180, rpe: '8–9',
    progressionGroup: 'planche', progressionOrder: 4,
    equipment: ['Parallettes', 'Floor'], muscles: ['Shoulders', 'Triceps', 'Core', 'Biceps'],
    difficulty: 'Advanced', progression: 'Lean → Tuck → Adv Tuck → Straddle → Full',
    notes: 'Wide straight-leg straddle, full protraction, body parallel to the floor.',
  }),
  pl_full: E({
    id: 'pl_full', name: 'Full Planche', variation: 'Planche · Tier 5',
    visualId: 'pl_full', category: 'push', type: 'hold',
    sets: 4, targetSec: [3, 6], restSec: 210, rpe: '9',
    progressionGroup: 'planche', progressionOrder: 5,
    equipment: ['Parallettes', 'Floor'], muscles: ['Shoulders', 'Triceps', 'Core', 'Biceps'],
    difficulty: 'Elite', progression: 'Full Planche mastery',
    notes: 'Legs joined and locked straight, body completely horizontal, elbows locked.',
  }),

  // ── Push · Handstand Push-up Progression ──
  hspu_pike: E({
    id: 'hspu_pike', name: 'Elevated Pike Push-up', variation: 'HSPU · Tier 1',
    visualId: 'hspu_pike', category: 'push', type: 'reps',
    sets: 3, targetReps: [6, 10], restSec: 120, rir: '2',
    progressionGroup: 'hspu', progressionOrder: 1,
    equipment: ['Floor', 'Bench'], muscles: ['Shoulders', 'Triceps', 'Upper chest'],
    difficulty: 'Intermediate', progression: 'Pike → Back-to-Wall → Chest-to-Wall → Freestanding',
    notes: 'Feet elevated on a box or bench, hips stacked high, lower head forward of hands into a tripod.',
  }),
  hspu_wall_back: E({
    id: 'hspu_wall_back', name: 'Back-to-Wall Handstand Push-up', variation: 'Handstand Push-up · Tier 2',
    visualId: 'hspu_wall_back', category: 'push', type: 'reps',
    sets: 4, targetReps: [3, 8], restSec: 180, rir: '1–2',
    progressionGroup: 'hspu', progressionOrder: 2,
    equipment: ['Floor', 'Wall'], muscles: ['Shoulders', 'Triceps', 'Upper chest'],
    difficulty: 'Intermediate', progression: 'Pike → Back-to-Wall → Chest-to-Wall → Freestanding',
    notes: 'Heels lightly on the wall, lower under control to a light head touch, and press strictly to lockout.',
  }),
  hspu_wall_chest: E({
    id: 'hspu_wall_chest', name: 'Chest-to-Wall Handstand Push-up', variation: 'Handstand Push-up · Tier 3',
    visualId: 'hspu_wall_chest', category: 'push', type: 'reps',
    sets: 4, targetReps: [2, 6], restSec: 180, rir: '1–2',
    progressionGroup: 'hspu', progressionOrder: 3,
    equipment: ['Floor', 'Wall', 'Parallettes'], muscles: ['Shoulders', 'Triceps', 'Upper chest'],
    difficulty: 'Advanced', progression: 'Pike → Back-to-Wall → Chest-to-Wall → Freestanding',
    notes: 'Maintain a tight hollow line facing the wall with elbows tracking forward rather than flaring wide.',
  }),
  hspu_freestanding: E({
    id: 'hspu_freestanding', name: 'Freestanding Handstand Push-up', variation: 'Handstand Push-up · Tier 4',
    visualId: 'hspu_freestanding', category: 'push', type: 'reps',
    sets: 4, targetReps: [1, 5], restSec: 210, rir: '1–2',
    progressionGroup: 'hspu', progressionOrder: 4,
    equipment: ['Floor', 'Parallettes'], muscles: ['Shoulders', 'Triceps', 'Upper chest', 'Core'],
    difficulty: 'Elite', progression: 'Freestanding HSPU mastery',
    notes: 'Strict balance through the descent and press without wall support. Add parallettes for deficit depth.',
  }),

  // ── Push · Rings & Horizontal Pressing ──
  ring_dips: E({
    id: 'ring_dips', name: 'Ring Dips', variation: 'Rings · Palms out at top',
    visualId: 'ringdip', category: 'push', type: 'reps',
    sets: 3, targetReps: [6, 10], restSec: 120, rir: '2',
    equipment: ['Rings'], muscles: ['Triceps', 'Chest', 'Shoulders'],
    difficulty: 'Advanced', progression: 'Full RTO lockout → Weighted Ring Dips',
    notes: 'Keep rings close to the torso on the descent and turn rings out cleanly at the top.',
  }),
  ring_support_hold: E({
    id: 'ring_support_hold', name: 'Ring Support Hold', variation: 'Rings · Palms turned out',
    visualId: 'ringsupport', category: 'push', type: 'hold',
    sets: 3, targetSec: [20, 40], restSec: 90, rpe: '7',
    equipment: ['Rings'], muscles: ['Shoulders', 'Triceps', 'Chest', 'Biceps'],
    difficulty: 'Intermediate', progression: 'Longer RTO hold → Support to dip',
    notes: 'Lock elbows straight, depress shoulders away from ears, and turn rings out steadily.',
  }),
  deficit_pushup: E({
    id: 'deficit_pushup', name: 'Deep Parallette Push-ups', variation: 'Parallettes · Deep range',
    visualId: 'deficitpushup', category: 'push', type: 'reps',
    sets: 3, targetReps: [8, 12], restSec: 120, rir: '2',
    equipment: ['Parallettes'], muscles: ['Chest', 'Shoulders', 'Triceps'],
    difficulty: 'Intermediate', progression: 'Pause at bottom → Add load',
    notes: 'Sink chest below the parallette bar line for a deep stretch and pause briefly at the bottom.',
  }),
  ring_pushup_elev: E({
    id: 'ring_pushup_elev', name: 'Feet-Elevated Ring Push-ups', variation: 'Rings + Box',
    visualId: 'ring_pushup_elev', category: 'push', type: 'reps',
    sets: 3, targetReps: [10, 12], restSec: 90, rir: '2–3',
    equipment: ['Rings', 'Box'], muscles: ['Chest', 'Shoulders', 'Triceps', 'Core'],
    difficulty: 'Intermediate', progression: 'Deeper ROM → Full RTO lockout',
    notes: 'Feet elevated on a box, descend deep between the suspended rings, and turn rings out at the top.',
  }),
  pppu: E({
    id: 'pppu', name: 'Pseudo Planche Push-ups', variation: 'Forward Lean · Floor',
    visualId: 'pppu', category: 'push', type: 'reps',
    sets: 3, targetReps: [6, 10], restSec: 150, rir: '2',
    equipment: ['Floor'], muscles: ['Shoulders', 'Triceps', 'Chest', 'Core'],
    difficulty: 'Intermediate', progression: 'Increase lean angle → Elevate feet',
    notes: 'Hands placed back near the hips, fingers turned slightly out; hold the forward lean through every rep.',
  }),
  weighted_pushup: E({
    id: 'weighted_pushup', name: 'Weighted Push-ups', variation: 'Backpack Loaded · Floor',
    visualId: 'weighted_pushup', category: 'push', type: 'weighted',
    sets: 3, targetReps: [8, 12], restSec: 120, rir: '2',
    equipment: ['Backpack', 'Floor'], muscles: ['Chest', 'Shoulders', 'Triceps'],
    difficulty: 'Intermediate', progression: 'Add load → Deficit weighted push-ups',
    notes: 'Secure pack high on the upper back. Controlled lowering, full lockout without sagging hips.',
  }),

  // ── Pull · Front Lever Progression ──
  fl_tuck: E({
    id: 'fl_tuck', name: 'Tuck Front Lever', variation: 'Front Lever · Tier 1',
    visualId: 'fl_tuck', category: 'pull', type: 'hold',
    sets: 4, targetSec: [8, 15], restSec: 150, rpe: '7–8',
    progressionGroup: 'front_lever', progressionOrder: 1,
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Core', 'Rhomboids', 'Biceps'],
    difficulty: 'Intermediate', progression: 'Tuck → Adv Tuck → Straddle → Half-Lay → Full',
    notes: 'Lock elbows straight, depress shoulders, tuck knees tightly to chest with a flat horizontal back.',
  }),
  fl_adv_tuck: E({
    id: 'fl_adv_tuck', name: 'Advanced Tuck Front Lever', variation: 'Front Lever · Tier 2',
    visualId: 'fl_adv_tuck', category: 'pull', type: 'hold',
    sets: 4, targetSec: [6, 12], restSec: 180, rpe: '8',
    progressionGroup: 'front_lever', progressionOrder: 2,
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Core', 'Rhomboids', 'Biceps'],
    difficulty: 'Intermediate', progression: 'Tuck → Adv Tuck → Straddle → Half-Lay → Full',
    notes: 'Open the hip angle to 90° while keeping the back flat, horizontal, and elbows locked.',
  }),
  fl_straddle: E({
    id: 'fl_straddle', name: 'Straddle Front Lever', variation: 'Front Lever · Tier 3',
    visualId: 'fl_straddle', category: 'pull', type: 'hold',
    sets: 4, targetSec: [5, 10], restSec: 180, rpe: '8',
    progressionGroup: 'front_lever', progressionOrder: 3,
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Core', 'Rhomboids', 'Biceps'],
    difficulty: 'Advanced', progression: 'Tuck → Adv Tuck → Straddle → Half-Lay → Full',
    notes: 'Wide straight-leg straddle, hips fully extended and level with shoulders.',
  }),
  fl_half_lay: E({
    id: 'fl_half_lay', name: 'Half-Lay Front Lever', variation: 'Front Lever · Tier 4',
    visualId: 'fl_half_lay', category: 'pull', type: 'hold',
    sets: 4, targetSec: [4, 8], restSec: 180, rpe: '8–9',
    progressionGroup: 'front_lever', progressionOrder: 4,
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Core', 'Rhomboids', 'Biceps'],
    difficulty: 'Advanced', progression: 'Tuck → Adv Tuck → Straddle → Half-Lay → Full',
    notes: 'Hips fully open in a straight line with knees bent 90° and shins tucked.',
  }),
  fl_full: E({
    id: 'fl_full', name: 'Full Front Lever', variation: 'Front Lever · Tier 5',
    visualId: 'fl_full', category: 'pull', type: 'hold',
    sets: 4, targetSec: [3, 8], restSec: 210, rpe: '9',
    progressionGroup: 'front_lever', progressionOrder: 5,
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Core', 'Rhomboids', 'Biceps'],
    difficulty: 'Elite', progression: 'Full Front Lever mastery',
    notes: 'Body razor-straight from shoulders to pointed toes, zero hip pike or elbow bend.',
  }),

  // ── Pull · Dynamic, Weighted & Horizontal Pulling ──
  muscleup: E({
    id: 'muscleup', name: 'Muscle-up', variation: 'Bar / Rings',
    visualId: 'muscleup', category: 'pull', type: 'reps',
    sets: 4, targetReps: [1, 3], restSec: 180, rpe: '8–9',
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Biceps', 'Triceps', 'Shoulders'],
    difficulty: 'Advanced', progression: 'Strict transition → Weighted',
    notes: 'Pull explosively toward the lower ribs, lean smoothly over the bar, and press to lockout.',
  }),
  weighted_pullup: E({
    id: 'weighted_pullup', name: 'Weighted Pull-ups', variation: 'Added Load · Bar',
    visualId: 'weighted_pullup', category: 'pull', type: 'weighted',
    sets: 4, targetReps: [4, 6], restSec: 180, rir: '1–2',
    equipment: ['Pull-up bar', 'Weight belt / Backpack'], muscles: ['Lats', 'Biceps', 'Forearms'],
    difficulty: 'Advanced', progression: 'Add 1.25–2.5 kg when top reps hit with RIR 1',
    notes: 'Full dead-hang start, drive elbows down to bring chest toward the bar. Log added load.',
  }),
  chinup: E({
    id: 'chinup', name: 'Chin-ups', variation: 'Underhand grip · Bar',
    visualId: 'chinup', category: 'pull', type: 'weighted',
    sets: 3, targetReps: [6, 10], restSec: 120, rir: '2',
    equipment: ['Pull-up bar', 'Backpack (optional)'], muscles: ['Lats', 'Biceps', 'Forearms'],
    difficulty: 'Intermediate', progression: 'Add weight when top reps are clean',
    notes: 'Shoulder-width underhand grip to bias biceps and lower lats. Full extension at bottom.',
  }),
  fl_rows: E({
    id: 'fl_rows', name: 'Front Lever Rows', variation: 'Tuck / Adv Tuck · Bar / Rings',
    visualId: 'flrow', category: 'pull', type: 'reps',
    sets: 3, targetReps: [5, 7], restSec: 150, rir: '2',
    equipment: ['Pull-up bar', 'Rings'], muscles: ['Lats', 'Rhomboids', 'Rear delts', 'Biceps'],
    difficulty: 'Advanced', progression: 'Tuck → Adv Tuck → Straddle rows',
    notes: 'Hold torso horizontal throughout the pull and draw the bar or rings to the lower chest.',
  }),
  ring_rows: E({
    id: 'ring_rows', name: 'Ring Rows', variation: 'Body Straight · Rings',
    visualId: 'ringrow', category: 'pull', type: 'reps',
    sets: 3, targetReps: [8, 12], restSec: 90, rir: '2',
    equipment: ['Rings'], muscles: ['Lats', 'Rhomboids', 'Biceps', 'Rear delts'],
    difficulty: 'Intermediate', progression: 'Walk feet lower → Feet-Elevated Ring Rows',
    notes: 'Rigid body from heels to head, pull sternum to rings with full scapular retraction.',
  }),
  feet_elev_ring_rows: E({
    id: 'feet_elev_ring_rows', name: 'Feet-Elevated Ring Rows', variation: 'Horizontal · Rings + Box',
    visualId: 'feet_elev_row', category: 'pull', type: 'reps',
    sets: 3, targetReps: [8, 12], restSec: 90, rir: '2',
    equipment: ['Rings', 'Box'], muscles: ['Lats', 'Rear delts', 'Rhomboids', 'Biceps'],
    difficulty: 'Intermediate', progression: 'Pause at chest → Add backpack load',
    notes: 'Heels elevated on a box so the body stays horizontal. Pull rings right to the lower ribs.',
  }),
  rear_delt_ring_rows: E({
    id: 'rear_delt_ring_rows', name: 'Rear-Delt Ring Rows', variation: 'High Elbows · Rings',
    visualId: 'rear_delt_row', category: 'pull', type: 'reps',
    sets: 3, targetReps: [10, 12], restSec: 90, rir: '2–3',
    equipment: ['Rings'], muscles: ['Rear delts', 'Rhomboids', 'Mid traps'],
    difficulty: 'Intermediate', progression: 'Lower torso angle → Pause at peak',
    notes: 'Pull with elbows flared wide and high toward shoulder level to bias the rear delts and upper back.',
  }),
  ring_reardelt_fly: E({
    id: 'ring_reardelt_fly', name: 'Ring Rear Delt Flyes', variation: 'Wide T-Fly · Rings',
    visualId: 'reardeltfly', category: 'pull', type: 'reps',
    sets: 3, targetReps: [12, 15], restSec: 75, rir: '3',
    equipment: ['Rings'], muscles: ['Rear delts', 'Rhomboids'],
    difficulty: 'Beginner', progression: 'Steeper lean → 2s top squeeze',
    notes: 'Keep arms nearly straight and open wide into a T without shrugging the shoulders.',
  }),
  ring_curl: E({
    id: 'ring_curl', name: 'Ring Bicep Curls', variation: 'Suspended · Rings',
    visualId: 'ring_curl', category: 'pull', type: 'reps',
    sets: 3, targetReps: [10, 12], restSec: 90, rir: '2',
    equipment: ['Rings'], muscles: ['Biceps', 'Brachialis'],
    difficulty: 'Intermediate', progression: 'Walk feet further forward for steeper angle',
    notes: 'Keep elbows elevated in front of shoulders and curl hands smoothly toward your temples.',
  }),
  db_curl: E({
    id: 'db_curl', name: 'Dumbbell Curls', variation: 'Strict Standing · DB',
    visualId: 'curl', category: 'pull', type: 'weighted',
    sets: 3, targetReps: [10, 12], restSec: 75, rir: '2',
    equipment: ['Dumbbells'], muscles: ['Biceps', 'Brachialis'],
    difficulty: 'Beginner', progression: 'Add load → Slow 3s eccentric',
    notes: 'Elbows pinned calmly by the ribs, strict supinated curl with zero torso swing.',
  }),
  band_facepull: E({
    id: 'band_facepull', name: 'Band Face Pulls', variation: 'Resistance Band',
    visualId: 'facepull', category: 'pull', type: 'reps',
    sets: 3, targetReps: [15, 15], restSec: 60, rir: '3',
    equipment: ['Resistance band'], muscles: ['Rear delts', 'Rotator cuff', 'Rhomboids'],
    difficulty: 'Beginner', progression: 'Heavier band → External rotation pause',
    notes: 'Pull the band apart toward your temples with elbows high and wrists externally rotated.',
  }),

  // ── Legs · Unilateral, Bilateral, Hinge & Calves ──
  pistol_squat: E({
    id: 'pistol_squat', name: 'Pistol Squat', variation: 'Single-Leg · Floor',
    visualId: 'pistol', category: 'legs', type: 'reps',
    sets: 3, targetReps: [5, 8], perSide: true, restSec: 120, rir: '2',
    equipment: ['Floor'], muscles: ['Quads', 'Glutes', 'Hamstrings', 'Core'],
    difficulty: 'Advanced', progression: 'Full depth → Weighted counter-balance',
    notes: 'Control the full descent with the extended leg locked straight out front.',
  }),
  bulgarian_split_squat: E({
    id: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', variation: 'Rear Foot Elevated · BW / DB',
    visualId: 'splitsquat', category: 'legs', type: 'weighted',
    sets: 3, targetReps: [8, 10], perSide: true, restSec: 120, rir: '2',
    equipment: ['Bench', 'Dumbbells (optional)'], muscles: ['Quads', 'Glutes', 'Hamstrings'],
    difficulty: 'Intermediate', progression: 'Bodyweight → Add dumbbells or backpack',
    notes: 'Rear foot resting on a bench or chair. Keep front shin stacked and drive through the front heel.',
  }),
  backpack_squat: E({
    id: 'backpack_squat', name: 'Backpack Squats', variation: 'Loaded Pack',
    visualId: 'backpack_squat', category: 'legs', type: 'weighted',
    sets: 3, targetReps: [8, 12], restSec: 120, rir: '2',
    equipment: ['Backpack'], muscles: ['Quads', 'Glutes', 'Hamstrings', 'Core'],
    difficulty: 'Intermediate', progression: 'Add load → Bottom pause',
    notes: 'Pack worn snug and high on the upper back. Descend to full depth under control.',
  }),
  weighted_stepup: E({
    id: 'weighted_stepup', name: 'Weighted Step-ups', variation: 'High Box · DB / Pack',
    visualId: 'stepup', category: 'legs', type: 'weighted',
    sets: 3, targetReps: [8, 10], perSide: true, restSec: 120, rir: '2',
    equipment: ['Box / Bench', 'Backpack', 'Dumbbells'], muscles: ['Quads', 'Glutes', 'Hamstrings'],
    difficulty: 'Intermediate', progression: 'Higher box → Add load',
    notes: 'Drive strictly through the elevated lead foot and lower slowly without bouncing off the floor.',
  }),
  db_rdl: E({
    id: 'db_rdl', name: 'Dumbbell Romanian Deadlifts', variation: 'Hip Hinge · DB',
    visualId: 'rdl', category: 'legs', type: 'weighted',
    sets: 3, targetReps: [8, 12], restSec: 120, rir: '2',
    equipment: ['Dumbbells'], muscles: ['Hamstrings', 'Glutes', 'Lower back'],
    difficulty: 'Intermediate', progression: 'Add load → 3s eccentric stretch',
    notes: 'Push hips straight back with soft knees and flat spine, grazing dumbbells along the legs.',
  }),
  standing_calf_raise: E({
    id: 'standing_calf_raise', name: 'Single-Leg Calf Raises', variation: 'Elevated Step',
    visualId: 'calf', category: 'legs', type: 'reps',
    sets: 3, targetReps: [10, 15], perSide: true, restSec: 60, rir: '2',
    equipment: ['Step', 'Floor'], muscles: ['Calves', 'Achilles'],
    difficulty: 'Beginner', progression: 'Full bottom pause → Hold dumbbell',
    notes: 'Pause at the deep bottom stretch, then drive high onto the ball of the foot.',
  }),
  seated_calf_raise: E({
    id: 'seated_calf_raise', name: 'Seated Bent-Knee Calf Raises', variation: 'Seated · Lower calf',
    visualId: 'bent_knee_calf', category: 'legs', type: 'reps',
    sets: 3, targetReps: [12, 15], restSec: 60, rir: '2',
    equipment: ['Bench', 'Dumbbells (optional)'], muscles: ['Soleus', 'Calves'],
    difficulty: 'Beginner', progression: 'Add knee load → Pause at peak',
    notes: 'Knees bent 90° to isolate the soleus. Move slowly through full ankle range.',
  }),

  // ── Core · L-Sit Progression & Compression ──
  lsit_tuck: E({
    id: 'lsit_tuck', name: 'Tuck L-sit', variation: 'L-sit · Tier 1',
    visualId: 'lsit_tuck', category: 'core', type: 'hold',
    sets: 4, targetSec: [12, 25], restSec: 90, rpe: '7',
    progressionGroup: 'lsit', progressionOrder: 1,
    equipment: ['Floor', 'Parallettes'], muscles: ['Core', 'Hip flexors', 'Triceps'],
    difficulty: 'Beginner', progression: 'Tuck → Full L-sit → V-sit',
    notes: 'Depress shoulders strongly and lift hips and tucked knees cleanly off the surface.',
  }),
  lsit_full: E({
    id: 'lsit_full', name: 'Full L-sit', variation: 'L-sit · Tier 2',
    visualId: 'lsit_full', category: 'core', type: 'hold',
    sets: 4, targetSec: [8, 20], restSec: 120, rpe: '8',
    progressionGroup: 'lsit', progressionOrder: 2,
    equipment: ['Parallettes', 'Floor'], muscles: ['Core', 'Hip flexors', 'Triceps', 'Quads'],
    difficulty: 'Intermediate', progression: 'Tuck → Full L-sit → V-sit',
    notes: 'Locked straight arms pushing down, straight horizontal legs at 90°, toes pointed.',
  }),
  lsit_vsit: E({
    id: 'lsit_vsit', name: 'V-sit Hold', variation: 'L-sit · Tier 3',
    visualId: 'lsit_vsit', category: 'core', type: 'hold',
    sets: 4, targetSec: [4, 10], restSec: 150, rpe: '8–9',
    progressionGroup: 'lsit', progressionOrder: 3,
    equipment: ['Parallettes', 'Floor'], muscles: ['Core', 'Hip flexors', 'Triceps', 'Quads'],
    difficulty: 'Elite', progression: 'V-sit mastery',
    notes: 'Drive hips forward past the hands and compress straight legs high toward the torso.',
  }),
  scap_pushup: E({
    id: 'scap_pushup', name: 'Shoulder-Blade Push-ups', variation: 'Straight-arm plank · Floor',
    visualId: 'scap_pushup', category: 'core', type: 'reps_hold',
    sets: 3, targetReps: [10, 10], holdSec: 3, restSec: 90, rpe: '6–7',
    equipment: ['Floor'], muscles: ['Serratus', 'Shoulders', 'Core'],
    difficulty: 'Beginner', progression: 'Longer top protraction hold → Planche Lean',
    notes: 'Locked elbows in a high plank. Sink shoulder blades together, then push tall and hold full protraction.',
  }),
  hollow_hold: E({
    id: 'hollow_hold', name: 'Hollow Body Hold', variation: 'On back · Floor',
    visualId: 'hollow', category: 'core', type: 'hold',
    sets: 3, targetSec: [20, 40], restSec: 90, rpe: '7',
    equipment: ['Floor'], muscles: ['Core', 'Hip flexors'],
    difficulty: 'Intermediate', progression: 'Lower legs closer to floor → Hollow rocks',
    notes: 'Press lower back flat into the floor with arms extended overhead and straight legs hovering.',
  }),
  hanging_knee_raise: E({
    id: 'hanging_knee_raise', name: 'Hanging Knee Raises', variation: 'Bar',
    visualId: 'hanging_knee', category: 'core', type: 'reps',
    sets: 3, targetReps: [12, 15], restSec: 75, rir: '2',
    equipment: ['Pull-up bar'], muscles: ['Core', 'Hip flexors'],
    difficulty: 'Beginner', progression: 'Straighten legs → Hanging Leg Raises',
    notes: 'Control the hang, curl the pelvis up to bring knees high toward chest with zero kipping.',
  }),

  // ── Prehab · Joint Prep & Mobility ──
  wrist_prehab: E({
    id: 'wrist_prehab', name: 'Wrist & Elbow Mobility', variation: 'Joint Prep · Floor',
    visualId: 'wrist_prep', category: 'prehab', type: 'prehab',
    durationMin: '5–8', sets: 1,
    equipment: ['Floor', 'Light bands (optional)'], muscles: ['Wrist extensors', 'Forearms', 'Elbow'],
    difficulty: 'Beginner', progression: 'Consistency over intensity',
    notes: 'Quadrupedal wrist leans, palm lifts, dorsal rocks, and gentle forearm conditioning.',
  }),
};

// ── Skill workouts ──────────────────────────────────────────────────────────
export const WORKOUTS = {
  push_a: {
    id: 'push_a', name: 'Push A', subtitle: 'Handstand · Planche · HSPU · Dips',
    category: 'push',
    exercises: ['hs_freestanding', 'pl_tuck', 'hspu_wall_chest', 'deficit_pushup', 'ring_dips'],
    priority: { hs_freestanding: 1, hspu_wall_chest: 2, pl_tuck: 3, ring_dips: 4, deficit_pushup: 5 },
  },
  pull_a: {
    id: 'pull_a', name: 'Pull A', subtitle: 'Front Lever · Muscle-up · Back',
    category: 'pull',
    exercises: ['fl_straddle', 'muscleup', 'fl_rows', 'feet_elev_ring_rows', 'ring_reardelt_fly'],
    priority: { fl_straddle: 1, muscleup: 2, fl_rows: 3, feet_elev_ring_rows: 4, ring_reardelt_fly: 5 },
  },
  legs_core: {
    id: 'legs_core', name: 'Legs + Core', subtitle: 'Handstand · L-sit · Single-Leg',
    category: 'legs',
    exercises: ['hs_freestanding', 'lsit_full', 'scap_pushup', 'bulgarian_split_squat', 'pistol_squat', 'hollow_hold'],
    priority: { hs_freestanding: 1, lsit_full: 2, pistol_squat: 3, bulgarian_split_squat: 4, hollow_hold: 5, scap_pushup: 6 },
  },
  push_b: {
    id: 'push_b', name: 'Push B', subtitle: 'Planche Focus · Ring Strength',
    category: 'push',
    exercises: ['hs_freestanding', 'pl_lean', 'pppu', 'ring_pushup_elev', 'wrist_prehab'],
    priority: { hs_freestanding: 1, pl_lean: 2, pppu: 3, ring_pushup_elev: 4, wrist_prehab: 5 },
  },
  pull_b: {
    id: 'pull_b', name: 'Pull B', subtitle: 'Front Lever · Weighted Pulling',
    category: 'pull',
    exercises: ['fl_adv_tuck', 'weighted_pullup', 'rear_delt_ring_rows', 'ring_curl', 'band_facepull'],
    priority: { weighted_pullup: 1, fl_adv_tuck: 2, rear_delt_ring_rows: 3, ring_curl: 4, band_facepull: 5 },
  },
};

// ── Hypertrophy workouts ────────────────────────────────────────────────────
export const HYP_WORKOUTS = {
  upper_a: {
    id: 'upper_a', name: 'Upper A', subtitle: 'Weighted Push · Pull · Pike · Rows',
    category: 'push', program: 'hypertrophy',
    exercises: ['weighted_pushup', 'weighted_pullup', 'hspu_pike', 'ring_rows', 'db_curl'],
    priority: { weighted_pushup: 1, weighted_pullup: 2, hspu_pike: 3, ring_rows: 4, db_curl: 5 },
  },
  lower_a: {
    id: 'lower_a', name: 'Lower A', subtitle: 'Quads · Calves · Hanging Core',
    category: 'legs', program: 'hypertrophy',
    exercises: ['bulgarian_split_squat', 'backpack_squat', 'standing_calf_raise', 'hanging_knee_raise'],
    priority: { backpack_squat: 1, bulgarian_split_squat: 2, hanging_knee_raise: 3, standing_calf_raise: 4 },
  },
  upper_b: {
    id: 'upper_b', name: 'Upper B', subtitle: 'Dips · Chin-ups · Rows · Push-ups',
    category: 'push', program: 'hypertrophy',
    exercises: ['ring_dips', 'chinup', 'feet_elev_ring_rows', 'deficit_pushup', 'ring_support_hold'],
    priority: { ring_dips: 1, chinup: 2, feet_elev_ring_rows: 3, deficit_pushup: 4, ring_support_hold: 5 },
  },
  lower_b: {
    id: 'lower_b', name: 'Lower B', subtitle: 'Step-ups · Deadlifts · Calves · L-sit',
    category: 'legs', program: 'hypertrophy',
    exercises: ['weighted_stepup', 'db_rdl', 'seated_calf_raise', 'lsit_tuck'],
    priority: { db_rdl: 1, weighted_stepup: 2, lsit_tuck: 3, seated_calf_raise: 4 },
  },
};

// ── Programs (switchable training phases) ────────────────────────────────────
export const PROGRAMS = {
  skill: {
    id: 'skill',
    name: 'Skill Focus',
    blurb: 'Calisthenics skill & strength — handstand, planche, front lever.',
    schedule: WEEKLY_SCHEDULE,
    weeks: WEEKS,
    workouts: WORKOUTS,
  },
  hypertrophy: {
    id: 'hypertrophy',
    name: 'Hypertrophy',
    blurb: 'Upper/Lower split. Calisthenics-first muscle building.',
    schedule: HYP_SCHEDULE,
    weeks: HYP_WEEKS,
    workouts: HYP_WORKOUTS,
  },
};

export const PROGRAM_LIST = Object.values(PROGRAMS);

// Runtime read-through mirror of user-saved programs from IndexedDB (cloned,
// imported, personalized). Built-in PROGRAMS remain immutable.
const USER_PROGRAMS = {};

export const registerUserPrograms = (programs = []) => {
  Object.keys(USER_PROGRAMS).forEach((key) => delete USER_PROGRAMS[key]);
  (Array.isArray(programs) ? programs : []).forEach((prog) => {
    if (prog && typeof prog === 'object' && prog.id && !PROGRAMS[prog.id]) {
      USER_PROGRAMS[prog.id] = prog;
    }
  });
};

export const getRegisteredUserPrograms = () => Object.values(USER_PROGRAMS);
export const getProgramById = (programId) => USER_PROGRAMS[programId] || PROGRAMS[programId] || null;

export const getActiveProgramId = () => {
  const id = loadSettings().activeProgram;
  return (USER_PROGRAMS[id] || PROGRAMS[id]) ? id : 'skill';
};
export const getActiveProgram = () => getProgramById(getActiveProgramId()) || PROGRAMS.skill;
export const getSchedule = (programId) => {
  const pid = programId || getActiveProgramId();
  const baseSchedule = (getProgramById(pid) || PROGRAMS.skill).schedule;
  const customDays = loadTrainingDays(pid);
  if (!customDays || !customDays.length || !Array.isArray(baseSchedule)) {
    return baseSchedule;
  }
  // Collect the program's ordered workout IDs and map them cleanly onto the
  // athlete's chosen available weekdays while marking all other days as Rest.
  const workoutIds = baseSchedule.map((slot) => slot.workoutId).filter(Boolean);
  if (!workoutIds.length) return baseSchedule;
  const chosenSet = new Set(customDays);
  let cursor = 0;
  return baseSchedule.map((slot) => {
    const key = String(slot.short || slot.day || '').toLowerCase().slice(0, 3);
    if (chosenSet.has(key)) {
      const assignedId = workoutIds[cursor % workoutIds.length];
      cursor += 1;
      return { ...slot, workoutId: assignedId, rest: false };
    }
    return { ...slot, workoutId: null, rest: true };
  });
};
export const getWeeks = (programId) => (getProgramById(programId || getActiveProgramId()) || PROGRAMS.skill).weeks;
export const getProgramWorkouts = (programId) => (getProgramById(programId || getActiveProgramId()) || PROGRAMS.skill).workouts;

// Combined lookup across all programs so history/detail still resolves old
// workouts after switching programs.
const ALL_WORKOUTS = { ...WORKOUTS, ...HYP_WORKOUTS };

// ── Workout volume modes ────────────────────────────────────────────────────
export const MODES = {
  full:            { key: 'full',            label: 'Full',      desc: 'Complete planned workout', min: 50, max: 70 },
  quick:           { key: 'quick',           label: 'Short',     desc: '~3–4 useful exercises',     min: 20, max: 30 },
  extremely_short: { key: 'extremely_short', label: 'Quick Hit', desc: '1–2 high-value exercises',  min: 8,  max: 15 },
};

export const getWorkout = (id) => {
  if (!id) return null;
  if (ALL_WORKOUTS[id]) return ALL_WORKOUTS[id];
  for (const prog of Object.values(USER_PROGRAMS)) {
    if (prog?.workouts?.[id]) return prog.workouts[id];
  }
  return null;
};

// ── Intelligent exercise selection for Short / Quick Hit ─────────────────────
const lastSessionWithExercise = (id, sessions) => {
  if (!sessions || !sessions.length) return null;
  const canonicalId = normalizeExerciseId(id);
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (sessions[i].exercises.some((e) => normalizeExerciseId(e.exerciseId) === canonicalId)) return sessions[i];
  }
  return null;
};
const wasSkippedLast = (id, sessions) => {
  const s = lastSessionWithExercise(id, sessions);
  if (!s) return false;
  const canonicalId = normalizeExerciseId(id);
  const entry = s.exercises.find((e) => normalizeExerciseId(e.exerciseId) === canonicalId);
  if (!entry) return false;
  return !entry.sets.some((x) => x.completed && !x.skipped);
};

export const getModeExercises = (workout, mode, context = {}) => {
  if (!workout) return [];
  const all = workout.exercises;
  if (mode === 'full' || !workout.priority) return all;

  const { sessions = [], enjoyment = {} } = context;
  const isQuick = mode === 'quick';
  const target = isQuick ? (all.length >= 6 ? 4 : 3) : 2;

  const scored = all.map((id) => {
    const ex = getExercise(id);
    const prio = workout.priority[id] ?? 99;
    const enjoy = enjoyment[id] ?? 3; // 1–5
    const skipped = wasSkippedLast(id, sessions);
    return { id, ex, prio, enjoy, skipped };
  });

  const picked = [];
  const usedCategories = new Set();
  const usedMuscleGroups = new Set();
  while (picked.length < target && scored.length) {
    scored.forEach((s) => {
      let score = 0;
      score += (10 - s.prio) * 2.2;
      score += (s.enjoy - 3) * 1.6;
      if (usedCategories.has(s.ex.category)) score -= 3.2;
      if (s.ex.muscles && usedMuscleGroups.has(s.ex.muscles[0])) score -= 1.4;
      if (s.skipped) score -= 2.5;
      if (!isQuick) {
        const rest = s.ex.restSec || 0;
        const sets = s.ex.sets || 3;
        score -= (rest / 180) * 1.2 + (sets / 5) * 0.8;
        if (s.ex.type === 'hold' || s.ex.type === 'skill') score -= 0.6;
      }
      s.score = score;
    });
    scored.sort((a, b) => b.score - a.score);
    const best = scored.shift();
    picked.push(best.id);
    usedCategories.add(best.ex.category);
    if (best.ex.muscles) usedMuscleGroups.add(best.ex.muscles[0]);
  }

  if (!isQuick && scored.length && picked.length === 2) {
    scored.sort((a, b) => b.score - a.score);
    const third = scored[0];
    const quick = third.ex.type === 'hold' || third.ex.type === 'skill' || (third.ex.sets || 3) <= 2;
    if (quick) picked.push(third.id);
  }

  return picked.sort((a, b) => (workout.priority[a] ?? 99) - (workout.priority[b] ?? 99));
};

// ── Warm-up routines (category baselines; workout-specific adaptation lives in routines.js) ──
export const WARMUPS = {
  push: [
    { name: 'Wrist rocks & lifts', detail: '60s', phase: 'prep', durationSec: 60, cue: 'Lean gently forward and side-to-side on hands and knees, then slowly lift the heels of your palms with straight arms.' },
    { name: 'Overhead arm reaches', detail: '12 reps', phase: 'mobility', cue: 'Reach arms overhead with ribs tucked down so your lower back stays flat.' },
    { name: 'Shoulder-blade push-ups', detail: '10 reps', phase: 'activate', cue: 'In a plank with straight arms, let your shoulder blades pinch together, then push the floor away.' },
    { name: 'Slow push-ups', detail: '6 reps', phase: 'primer', cue: 'Lower for 2 seconds and press up smoothly to warm up your pressing groove.' },
  ],
  pull: [
    { name: 'Elbow & forearm circles', detail: '60s', phase: 'prep', durationSec: 60, cue: 'Smooth wrist and elbow circles to warm up your grip and forearms before hanging or rowing.' },
    { name: 'Upper-back & lat stretch', detail: '30s', phase: 'mobility', durationSec: 30, cue: 'Open your upper back and lengthen your lats without arching your lower back.' },
    { name: 'Hanging shoulder shrugs', detail: '10 reps', phase: 'activate', cue: 'Hang with straight arms, pull your shoulders down away from your ears, and pause 1s at the top.' },
    { name: 'Easy incline rows or pull-ups', detail: '6 reps', phase: 'primer', cue: 'Controlled full-range pulls to wake up your back.' },
  ],
  legs: [
    { name: 'Ankle stretches', detail: '10 / side', phase: 'prep', cue: 'Keep your heel flat on the floor and push your knee smoothly past your toes.' },
    { name: 'Seated hip twists', detail: '60s', phase: 'mobility', durationSec: 60, cue: 'Sit with both knees bent and rotate your knees smoothly side-to-side with a tall chest.' },
    { name: 'Glute bridges', detail: '12 reps', phase: 'activate', cue: 'Drive through your heels and pause 1s at the top without arching your lower back.' },
    { name: 'Slow bodyweight squats', detail: '8 reps', phase: 'primer', cue: 'Take 3 seconds to lower all the way down, pause briefly, and stand tall.' },
  ],
  core: [
    { name: 'Cat-cow stretches', detail: '8 reps', phase: 'prep', cue: 'Slowly arch and round your back on hands and knees with steady breathing.' },
    { name: 'Dead bugs', detail: '6 / side', phase: 'activate', cue: 'Keep your lower back pressed flat into the floor as opposite arm and leg reach out.' },
    { name: 'Hollow body tuck holds', detail: '20s', phase: 'primer', durationSec: 20, cue: 'Tuck your hips, lift your shoulder blades slightly off the floor, and brace your abs.' },
  ],
  skill: [
    { name: 'Wrist rocks & finger presses', detail: '60s', phase: 'prep', durationSec: 60, cue: 'Shift weight gently over your hands and press your fingertips into the floor for balance.' },
    { name: 'Overhead arm reaches', detail: '12 reps', phase: 'mobility', cue: 'Reach tall through your shoulders without arching your back.' },
    { name: 'Wall handstand hold', detail: '20s', phase: 'primer', durationSec: 20, cue: 'Hold a straight, stacked line against the wall with calm breathing.' },
  ],
  prehab: [
    { name: 'Wrist circles & back-of-hand stretches', detail: '60s', phase: 'prep', durationSec: 60, cue: 'Gentle back-of-hand stretches and finger circles within a comfortable range.' },
    { name: 'Floor Y-T-W arm lifts', detail: '8 reps', phase: 'activate', cue: 'Lie face down with thumbs up and lift your arms slowly in Y, T, and W shapes.' },
  ],
};

// ── Cooldown routines (post-workout, category-specific) ─────────────────────
export const COOLDOWNS = {
  push: [
    { name: 'Shoulder stretch', detail: '30s / side' },
    { name: 'Triceps stretch', detail: '30s / side' },
    { name: 'Doorway chest stretch', detail: '30s / side' },
    { name: 'Inner wrist stretch', detail: '30s / side' },
    { name: "Child's pose", detail: '45s' },
  ],
  pull: [
    { name: 'Lat stretch (hang)', detail: '30s / side' },
    { name: 'Bicep stretch', detail: '30s / side' },
    { name: 'Hang shake-out', detail: '30s' },
    { name: 'Rear delt stretch', detail: '30s / side' },
    { name: "Child's pose", detail: '45s' },
  ],
  legs: [
    { name: 'Quad stretch', detail: '30s / side' },
    { name: 'Hamstring stretch', detail: '30s / side' },
    { name: 'Hip flexor stretch', detail: '30s / side' },
    { name: 'Calf stretch', detail: '30s / side' },
    { name: 'Pigeon pose', detail: '45s / side' },
  ],
  core: [
    { name: 'Cobra / upward dog', detail: '30s' },
    { name: 'Cat-cow', detail: '5 each' },
    { name: 'Seated spinal twist', detail: '30s / side' },
    { name: "Child's pose", detail: '45s' },
  ],
  skill: [
    { name: 'Band arm pass-throughs', detail: '15 reps' },
    { name: 'Wrist stretch', detail: '30s / side' },
    { name: 'Overhead reach', detail: '30s / side' },
    { name: "Child's pose", detail: '45s' },
  ],
  prehab: [
    { name: 'Outer wrist stretch', detail: '30s / side' },
    { name: 'Forearm stretch', detail: '30s / side' },
    { name: 'Hand shake-out', detail: '30s' },
  ],
};

// ── Recovery routine (rest days) ─────────────────────────────────────────────
export const RECOVERY = [
  { name: 'Full-body mobility flow', detail: '5 min' },
  { name: 'Seated hip twists', detail: '1 min / side' },
  { name: 'Upper-back twists', detail: '10 / side' },
  { name: 'Band arm pass-throughs', detail: '15 reps' },
  { name: 'Hamstring & calf stretch', detail: '1 min / side' },
  { name: 'Box breathing (4-4-4-4)', detail: '3 min' },
];

export const getExercise = (id) => {
  const canonicalId = normalizeExerciseId(id);
  return EXERCISES[canonicalId] || ADDITIONAL_EXERCISES[canonicalId] || null;
};

export const getExerciseAlternatives = (id) => {
  const canonicalId = normalizeExerciseId(id);
  const ex = getExercise(canonicalId);
  const ids = new Set(getExerciseAlternativeIds(canonicalId));
  if (ex?.progressionGroup) {
    getProgressionGroupExercises(ex.progressionGroup).forEach((item) => {
      if (item.id !== canonicalId) ids.add(item.id);
    });
  }
  return [...ids].map((alternativeId) => getExercise(alternativeId)).filter(Boolean);
};

const DIFFICULTY_RANK = { Beginner: 0, Intermediate: 1, Advanced: 2, Elite: 3 };

export const formatEquipmentHint = (exercise) => {
  const list = Array.isArray(exercise?.equipment) ? exercise.equipment.filter(Boolean) : [];
  if (!list.length) return 'No equipment';
  if (list.length === 1 && list[0].toLowerCase() === 'floor') return 'Floor only';
  return list.slice(0, 2).join(' · ');
};

export const getCategorizedAlternatives = (exerciseId, equipment = [], isAvailableFn = null) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const current = getExercise(canonicalId);
  if (!current) {
    return { progressionGroup: [], sameDifficulty: [], easier: [], harder: [] };
  }

  const checkAvailable = typeof isAvailableFn === 'function' ? isAvailableFn : () => true;
  const currentRank = DIFFICULTY_RANK[current.difficulty] ?? 1;
  const groupExercises = current.progressionGroup
    ? getProgressionGroupExercises(current.progressionGroup)
    : [];
  const groupIds = new Set(groupExercises.map((item) => item.id));

  const seen = new Set([canonicalId]);
  const directAlternatives = getExerciseAlternativeIds(canonicalId)
    .map((altId) => getExercise(altId))
    .filter((alt) => {
      if (!alt || seen.has(alt.id)) return false;
      seen.add(alt.id);
      return true;
    });

  // Ensure every exercise has at least 2 same-difficulty alternatives even if
  // the explicit map was mostly scaling options, by pulling same-category &
  // same-difficulty peers from the library.
  const sameDifficultyPool = directAlternatives.filter(
    (alt) => !groupIds.has(alt.id) && (DIFFICULTY_RANK[alt.difficulty] ?? 1) === currentRank,
  );
  if (sameDifficultyPool.length < 2) {
    LIBRARY_EXERCISES.forEach((candidate) => {
      if (sameDifficultyPool.length >= 4) return;
      if (seen.has(candidate.id) || groupIds.has(candidate.id)) return;
      if (candidate.category !== current.category) return;
      if ((DIFFICULTY_RANK[candidate.difficulty] ?? 1) !== currentRank) return;
      seen.add(candidate.id);
      sameDifficultyPool.push(candidate);
    });
  }

  const decorate = (alt) => ({
    exercise: alt,
    available: checkAvailable(alt.id, equipment),
    equipmentHint: formatEquipmentHint(alt),
  });

  const sortByAvailability = (list) => [...list].sort((a, b) => Number(b.available) - Number(a.available));

  const sameDifficulty = sortByAvailability(sameDifficultyPool.map(decorate));
  const easier = sortByAvailability(
    directAlternatives
      .filter((alt) => !groupIds.has(alt.id) && (DIFFICULTY_RANK[alt.difficulty] ?? 1) < currentRank)
      .map(decorate),
  );
  const harder = sortByAvailability(
    directAlternatives
      .filter((alt) => !groupIds.has(alt.id) && (DIFFICULTY_RANK[alt.difficulty] ?? 1) > currentRank)
      .map(decorate),
  );

  return {
    progressionGroup: groupExercises.map(decorate),
    sameDifficulty,
    easier,
    harder,
  };
};

export const getProgressionGroupExercises = (groupOrExerciseId) => {
  const ex = getExercise(groupOrExerciseId);
  const group = ex?.progressionGroup || groupOrExerciseId;
  if (!group) return [];
  return [...Object.values(EXERCISES), ...Object.values(ADDITIONAL_EXERCISES)]
    .filter((item) => item.progressionGroup === group && Number.isFinite(item.progressionOrder))
    .sort((a, b) => a.progressionOrder - b.progressionOrder);
};

export const getAdjacentProgressionExercise = (exerciseId, direction = 1) => {
  const ex = getExercise(exerciseId);
  if (!ex?.progressionGroup || !Number.isFinite(ex.progressionOrder)) return null;
  const list = getProgressionGroupExercises(ex.progressionGroup);
  const idx = list.findIndex((item) => item.id === ex.id);
  if (idx < 0) return null;
  return list[idx + direction] || null;
};

// Deduplicated canonical exercise library, ordered cleanly by category.
export const LIBRARY_CATEGORIES = ['push', 'pull', 'legs', 'core', 'skill', 'prehab'];
const CATEGORY_RANK = Object.fromEntries(LIBRARY_CATEGORIES.map((key, index) => [key, index]));
export const LIBRARY_EXERCISES = [...Object.values(EXERCISES), ...Object.values(ADDITIONAL_EXERCISES)]
  .sort((a, b) =>
    (CATEGORY_RANK[a.category] ?? 99) - (CATEGORY_RANK[b.category] ?? 99)
    || (a.progressionGroup && a.progressionGroup === b.progressionGroup
      ? (a.progressionOrder ?? 99) - (b.progressionOrder ?? 99)
      : 0),
  );