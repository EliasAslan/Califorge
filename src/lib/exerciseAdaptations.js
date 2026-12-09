// Exercise adaptation and legacy ID normalization.
// Alternatives preserve the movement's main training purpose rather than
// merely sharing a broad category. Legacy duplicate IDs map cleanly to the
// deduplicated canonical exercise catalog so historical logs and PRs remain
// intact across upgrades.

export const LEGACY_EXERCISE_ALIASES = {
  // Handstand duplicates
  pa_handstand: 'hs_freestanding',
  lc_handstand: 'hs_freestanding',
  pb_handstand: 'hs_freestanding',
  alt_wall_handstand: 'hs_wall_chest',
  // Planche duplicates
  pa_planche: 'pl_tuck',
  pb_planche: 'pl_tuck',
  alt_planche_lean_floor: 'pl_lean',
  // HSPU / Pike duplicates
  pa_hspu: 'hspu_freestanding',
  h_hspu: 'hspu_wall_back',
  alt_pike_pushup: 'hspu_pike',
  // Push compound duplicates & renamed IDs
  pa_deficitpu: 'deficit_pushup',
  h_deep_pp_pushup: 'deficit_pushup',
  pa_ringdips: 'ring_dips',
  h_ring_dip: 'ring_dips',
  h_chair_dip: 'chair_dips',
  h_support_hold: 'ring_support_hold',
  pb_pppu: 'pppu',
  pb_ringpu: 'ring_pushup_elev',
  h_weighted_pushup: 'weighted_pushup',
  alt_pushup: 'pushup',
  alt_close_grip_pushup: 'close_grip_pushup',
  alt_diamond_pushup: 'diamond_pushup',
  // Front lever duplicates
  pa_fl_hold: 'fl_straddle',
  pb_fl_hold: 'fl_adv_tuck',
  alt_tuck_fl: 'fl_tuck',
  // Pull compound duplicates & renamed IDs
  pa_muscleup: 'muscleup',
  alt_explosive_pullup: 'explosive_pullup',
  pb_weightedpull: 'weighted_pullup',
  h_weighted_pullup: 'weighted_pullup',
  alt_bodyweight_pullup: 'bodyweight_pullup',
  h_chinup: 'chinup',
  pa_fl_rows: 'fl_rows',
  h_ring_row: 'ring_rows',
  pa_ringrows: 'feet_elev_ring_rows',
  h_feet_elev_row: 'feet_elev_ring_rows',
  pb_ringrow: 'rear_delt_ring_rows',
  pa_reardeltfly: 'ring_reardelt_fly',
  alt_backpack_row: 'backpack_row',
  pb_curl: 'ring_curl',
  h_db_curl: 'db_curl',
  alt_self_resisted_curl: 'self_resisted_curl',
  pb_facepull: 'band_facepull',
  alt_prone_lat_hold: 'prone_lat_hold',
  alt_prone_row: 'prone_w_raise',
  // Legs duplicates & renamed IDs
  lc_pistol: 'pistol_squat',
  lc_bulgarian: 'bulgarian_split_squat',
  h_weighted_bulgarian: 'bulgarian_split_squat',
  alt_split_squat: 'floor_split_squat',
  h_backpack_squat: 'backpack_squat',
  alt_tempo_squat: 'tempo_squat',
  h_weighted_stepup: 'weighted_stepup',
  h_db_rdl: 'db_rdl',
  alt_single_leg_hinge: 'single_leg_hinge',
  alt_single_leg_bridge: 'single_leg_bridge',
  h_single_calf: 'standing_calf_raise',
  h_bent_knee_calf: 'seated_calf_raise',
  alt_seated_calf_raise: 'seated_calf_raise',
  // Core duplicates & renamed IDs
  lc_lsit: 'lsit_full',
  h_lsit: 'lsit_tuck',
  alt_lsit_floor: 'lsit_tuck',
  lc_scap: 'scap_pushup',
  lc_hollow: 'hollow_hold',
  h_hanging_knee: 'hanging_knee_raise',
  alt_reverse_crunch: 'reverse_crunch',
  alt_dead_bug: 'dead_bug',
  alt_high_plank: 'high_plank',
  // Prehab duplicates & renamed IDs
  pb_prehab: 'wrist_prehab',
  alt_wrist_prep: 'wrist_prehab',
  alt_wall_slide: 'wall_slide',
  alt_prone_ytw: 'prone_ytw',
};

export const normalizeExerciseId = (id) => LEGACY_EXERCISE_ALIASES[id] || id;

// Complementary low-equipment and accessory exercises (all canonical, zero
// duplicates with primary EXERCISES in programData.js).
export const ADDITIONAL_EXERCISES = {
  pushup: {
    id: 'pushup', name: 'Push-ups', variation: 'Standard · Floor',
    visualId: 'pushup', category: 'push', type: 'reps',
    sets: 3, targetReps: [10, 15], restSec: 90, rir: '2',
    equipment: ['Floor'], muscles: ['Chest', 'Shoulders', 'Triceps'],
    difficulty: 'Beginner', progression: 'Build clean reps → Deficit or Weighted',
    notes: 'Straight hollow plank line from heels to crown. Lower chest with control.',
  },
  close_grip_pushup: {
    id: 'close_grip_pushup', name: 'Close-Grip Push-ups', variation: 'Triceps Emphasis · Floor',
    visualId: 'close_grip_pushup', category: 'push', type: 'reps',
    sets: 3, targetReps: [8, 12], restSec: 90, rir: '2',
    equipment: ['Floor'], muscles: ['Triceps', 'Chest', 'Shoulders'],
    difficulty: 'Intermediate', progression: 'Add reps or slow eccentric',
    notes: 'Hands slightly inside shoulder width with elbows tucked tight to the ribs.',
  },
  diamond_pushup: {
    id: 'diamond_pushup', name: 'Diamond Push-ups', variation: 'Narrow Triangle · Floor',
    visualId: 'diamond_pushup', category: 'push', type: 'reps',
    sets: 3, targetReps: [6, 10], restSec: 90, rir: '2',
    equipment: ['Floor'], muscles: ['Triceps', 'Inner chest', 'Shoulders'],
    difficulty: 'Intermediate', progression: 'Full lockout pause → Elevate feet',
    notes: 'Thumbs and index fingers form a diamond under the sternum. Keep wrists comfortable.',
  },
  chair_dips: {
    id: 'chair_dips', name: 'Chair Dips', variation: 'Bench / Chair · Feet Supported',
    visualId: 'chairdip', category: 'push', type: 'reps',
    sets: 3, targetReps: [8, 15], restSec: 90, rir: '2',
    equipment: ['Stable chair', 'Floor'], muscles: ['Triceps', 'Chest', 'Shoulders'],
    difficulty: 'Beginner', progression: 'Straighter legs → Ring Dips',
    notes: 'Hands planted on a stable chair edge, chest tall, lower only through a comfortable shoulder range.',
  },
  bodyweight_pullup: {
    id: 'bodyweight_pullup', name: 'Pull-ups', variation: 'Bodyweight · Pronated Bar',
    visualId: 'pullup', category: 'pull', type: 'reps',
    sets: 3, targetReps: [6, 10], restSec: 150, rir: '2',
    equipment: ['Pull-up bar'], muscles: ['Lats', 'Biceps', 'Forearms'],
    difficulty: 'Intermediate', progression: 'Build clean reps → Weighted Pull-ups',
    notes: 'Start from a dead hang, depress scapulae, pull chest toward bar without kipping.',
  },
  explosive_pullup: {
    id: 'explosive_pullup', name: 'Explosive Pull-ups', variation: 'Chest-to-Bar · Bar',
    visualId: 'explosive_pullup', category: 'pull', type: 'reps',
    sets: 4, targetReps: [3, 5], restSec: 180, rpe: '8',
    equipment: ['Pull-up bar'], muscles: ['Lats', 'Biceps', 'Shoulders'],
    difficulty: 'Advanced', progression: 'Pull to sternum → Lower ribs → Muscle-up',
    notes: 'Accelerate smoothly out of the dead hang to pull as high as possible.',
  },
  backpack_row: {
    id: 'backpack_row', name: 'Backpack Bent-Over Rows', variation: 'Loaded Pack',
    visualId: 'backpack_row', category: 'pull', type: 'weighted',
    sets: 3, targetReps: [10, 15], restSec: 90, rir: '2',
    equipment: ['Backpack'], muscles: ['Lats', 'Rhomboids', 'Biceps', 'Rear delts'],
    difficulty: 'Beginner', progression: 'Add load or 2s top squeeze',
    notes: 'Hinge cleanly at the hips, keep spine neutral, and row the pack toward the lower ribs.',
  },
  self_resisted_curl: {
    id: 'self_resisted_curl', name: 'Self-Resisted Curls', variation: 'No Equipment · Isometric',
    visualId: 'iso_curl', category: 'pull', type: 'reps',
    sets: 2, targetReps: [8, 12], perSide: true, restSec: 60, rir: '2',
    equipment: ['Floor'], muscles: ['Biceps', 'Brachialis'],
    difficulty: 'Beginner', progression: 'Increase opposing hand pressure',
    notes: 'Press down smoothly with the opposite hand throughout the full curl range.',
  },
  prone_lat_hold: {
    id: 'prone_lat_hold', name: 'Prone Lat Hold', variation: 'Floor Pull Fallback',
    visualId: 'prone_lat_hold', category: 'pull', type: 'hold',
    sets: 3, targetSec: [15, 25], restSec: 60, rpe: '7',
    equipment: ['Floor'], muscles: ['Lats', 'Upper back', 'Rear delts', 'Core'],
    difficulty: 'Beginner', progression: 'Longer holds with elbows driven tight',
    notes: 'Lie face down, lift the chest slightly, and pull elbows firmly down toward your ribs.',
  },
  prone_w_raise: {
    id: 'prone_w_raise', name: 'Prone W Raises', variation: 'Floor Upper Back',
    visualId: 'prone_w_raise', category: 'pull', type: 'reps',
    sets: 2, targetReps: [10, 15], restSec: 60, rir: '2',
    equipment: ['Floor'], muscles: ['Rear delts', 'Rhomboids', 'Lower traps'],
    difficulty: 'Beginner', progression: 'Longer squeeze at the top',
    notes: 'Lie face down, bend elbows into a W, and squeeze shoulder blades together off the floor.',
  },
  floor_split_squat: {
    id: 'floor_split_squat', name: 'Split Squats', variation: 'Rear Foot on Floor',
    visualId: 'floor_split_squat', category: 'legs', type: 'reps',
    sets: 3, targetReps: [8, 12], perSide: true, restSec: 90, rir: '2',
    equipment: ['Floor'], muscles: ['Quads', 'Glutes', 'Hamstrings'],
    difficulty: 'Beginner', progression: 'Slow eccentric → Bulgarian Split Squat',
    notes: 'Long balanced split stance with both feet on the floor. Lower rear knee with control.',
  },
  tempo_squat: {
    id: 'tempo_squat', name: 'Tempo Bodyweight Squats', variation: '3s Eccentric · Floor',
    visualId: 'squat', category: 'legs', type: 'reps',
    sets: 3, targetReps: [12, 18], restSec: 90, rir: '2',
    equipment: ['Floor'], muscles: ['Quads', 'Glutes', 'Hamstrings', 'Core'],
    difficulty: 'Beginner', progression: 'Add bottom pause → Backpack Squats',
    notes: 'Lower for three full seconds, pause at full depth, then drive smoothly upright.',
  },
  single_leg_hinge: {
    id: 'single_leg_hinge', name: 'Single-Leg Hip Hinges', variation: 'Bodyweight Balance',
    visualId: 'single_leg_hinge', category: 'legs', type: 'reps',
    sets: 3, targetReps: [8, 12], perSide: true, restSec: 60, rir: '2',
    equipment: ['Floor'], muscles: ['Hamstrings', 'Glutes', 'Core'],
    difficulty: 'Intermediate', progression: 'Add dumbbell or reach farther',
    notes: 'Soft standing knee, extend rear leg back in one straight line while keeping hips square.',
  },
  single_leg_bridge: {
    id: 'single_leg_bridge', name: 'Single-Leg Glute Bridges', variation: 'Supine · Floor',
    visualId: 'glute_bridge', category: 'legs', type: 'reps',
    sets: 3, targetReps: [10, 15], perSide: true, restSec: 60, rir: '2',
    equipment: ['Floor'], muscles: ['Glutes', 'Hamstrings'],
    difficulty: 'Beginner', progression: 'Elevate foot or pause at full hip lock',
    notes: 'Drive through the planted heel, keep pelvis level, and squeeze glutes without arching low back.',
  },
  hanging_leg_raise: {
    id: 'hanging_leg_raise', name: 'Hanging Leg Raises', variation: 'Straight Legs · Bar',
    visualId: 'legraise', category: 'core', type: 'reps',
    sets: 3, targetReps: [8, 12], restSec: 90, rir: '2',
    equipment: ['Pull-up bar'], muscles: ['Core', 'Hip flexors', 'Grip'],
    difficulty: 'Intermediate', progression: 'Horizontal L → Toes-to-bar',
    notes: 'Keep knees locked straight and curl the pelvis up with zero swinging.',
  },
  reverse_crunch: {
    id: 'reverse_crunch', name: 'Reverse Crunches', variation: 'Supine · Floor',
    visualId: 'reverse_crunch', category: 'core', type: 'reps',
    sets: 3, targetReps: [10, 15], restSec: 60, rir: '2',
    equipment: ['Floor'], muscles: ['Core', 'Hip flexors'],
    difficulty: 'Beginner', progression: 'Straighter legs on lowering phase',
    notes: 'Curl hips off the floor using the abs rather than momentum.',
  },
  dead_bug: {
    id: 'dead_bug', name: 'Dead Bugs', variation: 'Supine Anti-Extension · Floor',
    visualId: 'dead_bug', category: 'core', type: 'reps',
    sets: 3, targetReps: [8, 12], perSide: true, restSec: 45, rir: '2',
    equipment: ['Floor'], muscles: ['Core', 'Hip flexors'],
    difficulty: 'Beginner', progression: 'Extend closer to floor → Hollow Body Hold',
    notes: 'Press lower back firmly into the floor as opposite arm and leg extend smoothly.',
  },
  high_plank: {
    id: 'high_plank', name: 'High Plank Support', variation: 'Hollow Protracted · Floor',
    visualId: 'high_plank', category: 'core', type: 'hold',
    sets: 3, targetSec: [20, 40], restSec: 45, rpe: '7',
    equipment: ['Floor'], muscles: ['Shoulders', 'Core', 'Triceps'],
    difficulty: 'Beginner', progression: 'Increase lean → Planche Lean',
    notes: 'Push floor away with straight arms, ribs tucked, glutes squeezed.',
  },
  wall_slide: {
    id: 'wall_slide', name: 'Wall Slides', variation: 'Overhead Mobility · Wall',
    visualId: 'wall_slide', category: 'prehab', type: 'prehab',
    durationMin: '3–5', sets: 1,
    equipment: ['Wall'], muscles: ['Shoulders', 'Serratus', 'Lower traps'],
    difficulty: 'Beginner', progression: 'Keep wrists and ribs flat against the wall',
    notes: 'Stand tall with back against wall and slide forearms smoothly overhead from W to Y.',
  },
  prone_ytw: {
    id: 'prone_ytw', name: 'Prone Y-T-W Raises', variation: 'Scapular Control · Floor',
    visualId: 'prone_ytw', category: 'prehab', type: 'reps',
    sets: 2, targetReps: [8, 12], restSec: 45, rir: '3',
    equipment: ['Floor'], muscles: ['Rear delts', 'Rotator cuff', 'Lower traps'],
    difficulty: 'Beginner', progression: 'Add 2s isometric hold in each position',
    notes: 'Move slowly through Y, T, and W arm positions with thumbs up and neck relaxed.',
  },
};

export const EXERCISE_ALTERNATIVES = {
  // Handstand family
  hs_wall_back: ['hs_wall_chest', 'hs_freestanding', 'high_plank'],
  hs_wall_chest: ['hs_wall_back', 'hs_freestanding', 'high_plank'],
  hs_freestanding: ['hs_wall_chest', 'hs_wall_back'],
  // Planche family
  pl_lean: ['pppu', 'high_plank'],
  pl_tuck: ['pl_lean', 'pppu'],
  pl_adv_tuck: ['pl_tuck', 'pl_lean', 'pppu'],
  pl_straddle: ['pl_adv_tuck', 'pl_tuck', 'pl_lean'],
  pl_full: ['pl_straddle', 'pl_adv_tuck', 'pl_lean'],
  // HSPU family
  hspu_pike: ['pushup', 'pppu'],
  hspu_wall_back: ['hspu_pike', 'pushup'],
  hspu_wall_chest: ['hspu_wall_back', 'hspu_pike', 'pushup'],
  hspu_freestanding: ['hspu_wall_chest', 'hspu_wall_back', 'hspu_pike'],
  // Push strength
  deficit_pushup: ['pushup', 'pppu'],
  ring_dips: ['chair_dips', 'close_grip_pushup'],
  chair_dips: ['close_grip_pushup', 'diamond_pushup'],
  ring_support_hold: ['high_plank', 'pl_lean'],
  ring_pushup_elev: ['pushup', 'close_grip_pushup'],
  pppu: ['pushup', 'close_grip_pushup'],
  weighted_pushup: ['pushup', 'close_grip_pushup'],
  pushup: ['close_grip_pushup', 'diamond_pushup'],
  close_grip_pushup: ['diamond_pushup', 'pushup'],
  diamond_pushup: ['close_grip_pushup', 'pushup'],
  // Front lever family
  fl_tuck: ['prone_lat_hold', 'fl_adv_tuck'],
  fl_adv_tuck: ['fl_tuck', 'prone_lat_hold'],
  fl_straddle: ['fl_adv_tuck', 'fl_tuck', 'prone_lat_hold'],
  fl_half_lay: ['fl_straddle', 'fl_adv_tuck', 'fl_tuck', 'prone_lat_hold'],
  fl_full: ['fl_half_lay', 'fl_straddle', 'fl_tuck', 'prone_lat_hold'],
  // Pull strength
  muscleup: ['explosive_pullup', 'bodyweight_pullup', 'ring_rows', 'backpack_row', 'prone_lat_hold'],
  explosive_pullup: ['bodyweight_pullup', 'backpack_row', 'prone_lat_hold'],
  weighted_pullup: ['bodyweight_pullup', 'ring_rows', 'backpack_row', 'prone_lat_hold'],
  bodyweight_pullup: ['ring_rows', 'backpack_row', 'prone_lat_hold'],
  chinup: ['bodyweight_pullup', 'ring_rows', 'backpack_row', 'prone_w_raise'],
  fl_rows: ['feet_elev_ring_rows', 'ring_rows', 'backpack_row', 'prone_w_raise'],
  ring_rows: ['backpack_row', 'prone_w_raise'],
  feet_elev_ring_rows: ['ring_rows', 'backpack_row', 'prone_w_raise'],
  rear_delt_ring_rows: ['ring_rows', 'backpack_row', 'prone_w_raise'],
  ring_reardelt_fly: ['prone_ytw', 'prone_w_raise'],
  backpack_row: ['prone_w_raise', 'prone_lat_hold'],
  ring_curl: ['db_curl', 'self_resisted_curl'],
  db_curl: ['ring_curl', 'self_resisted_curl'],
  self_resisted_curl: ['db_curl', 'ring_curl'],
  band_facepull: ['prone_ytw', 'prone_w_raise'],
  prone_lat_hold: ['prone_w_raise'],
  prone_w_raise: ['prone_ytw'],
  // Legs
  pistol_squat: ['floor_split_squat', 'tempo_squat'],
  bulgarian_split_squat: ['floor_split_squat', 'tempo_squat'],
  floor_split_squat: ['tempo_squat', 'single_leg_bridge'],
  backpack_squat: ['tempo_squat', 'floor_split_squat'],
  tempo_squat: ['floor_split_squat', 'single_leg_bridge'],
  weighted_stepup: ['bulgarian_split_squat', 'floor_split_squat'],
  db_rdl: ['single_leg_hinge', 'single_leg_bridge'],
  single_leg_hinge: ['single_leg_bridge'],
  single_leg_bridge: ['single_leg_hinge'],
  standing_calf_raise: ['seated_calf_raise'],
  seated_calf_raise: ['standing_calf_raise'],
  // Core
  lsit_tuck: ['dead_bug', 'reverse_crunch'],
  lsit_full: ['lsit_tuck', 'hollow_hold'],
  lsit_vsit: ['lsit_full', 'lsit_tuck'],
  scap_pushup: ['high_plank', 'wall_slide', 'dead_bug'],
  hollow_hold: ['dead_bug', 'high_plank'],
  hanging_knee_raise: ['reverse_crunch', 'dead_bug'],
  hanging_leg_raise: ['hanging_knee_raise', 'reverse_crunch'],
  reverse_crunch: ['dead_bug', 'hollow_hold'],
  dead_bug: ['reverse_crunch', 'high_plank'],
  high_plank: ['hollow_hold', 'dead_bug'],
  // Prehab
  wrist_prehab: ['wall_slide', 'prone_ytw'],
  wall_slide: ['prone_ytw', 'wrist_prehab'],
  prone_ytw: ['prone_w_raise', 'wrist_prehab'],
};

export const OPTIONAL_WORKOUT_EXERCISES = {
  push_a: ['diamond_pushup', 'wall_slide'],
  pull_a: ['backpack_row', 'prone_ytw'],
  legs_core: ['single_leg_bridge', 'reverse_crunch', 'seated_calf_raise'],
  push_b: ['diamond_pushup', 'wall_slide'],
  pull_b: ['backpack_row', 'self_resisted_curl', 'prone_ytw'],
  upper_a: ['diamond_pushup', 'backpack_row', 'self_resisted_curl'],
  lower_a: ['floor_split_squat', 'single_leg_bridge', 'seated_calf_raise'],
  upper_b: ['close_grip_pushup', 'backpack_row', 'self_resisted_curl'],
  lower_b: ['floor_split_squat', 'single_leg_bridge', 'seated_calf_raise'],
};

const EQUIPMENT_REQUIREMENTS = {
  hs_wall_back: { all: ['Wall'] },
  hs_wall_chest: { all: ['Wall'] },
  pl_tuck: { any: ['Parallettes'] },
  pl_adv_tuck: { any: ['Parallettes'] },
  pl_straddle: { any: ['Parallettes'] },
  pl_full: { any: ['Parallettes'] },
  hspu_wall_back: { all: ['Wall'] },
  hspu_wall_chest: { any: ['Wall', 'Parallettes'] },
  deficit_pushup: { any: ['Parallettes'] },
  ring_dips: { any: ['Rings'] },
  chair_dips: { all: ['Bench / stable chair'] },
  ring_support_hold: { any: ['Rings'] },
  ring_pushup_elev: { any: ['Rings'] },
  weighted_pushup: { any: ['Backpack'] },
  fl_tuck: { any: ['Pull-up bar', 'Rings'] },
  fl_adv_tuck: { any: ['Pull-up bar', 'Rings'] },
  fl_straddle: { any: ['Pull-up bar', 'Rings'] },
  fl_half_lay: { any: ['Pull-up bar', 'Rings'] },
  fl_full: { any: ['Pull-up bar', 'Rings'] },
  muscleup: { any: ['Pull-up bar', 'Rings'] },
  explosive_pullup: { all: ['Pull-up bar'] },
  weighted_pullup: { all: ['Pull-up bar'], any: ['Weight belt', 'Backpack'] },
  bodyweight_pullup: { all: ['Pull-up bar'] },
  chinup: { all: ['Pull-up bar'] },
  fl_rows: { any: ['Pull-up bar', 'Rings'] },
  ring_rows: { any: ['Rings'] },
  feet_elev_ring_rows: { any: ['Rings'] },
  rear_delt_ring_rows: { any: ['Rings'] },
  ring_reardelt_fly: { any: ['Rings'] },
  backpack_row: { all: ['Backpack'] },
  ring_curl: { any: ['Rings'] },
  db_curl: { any: ['Dumbbells'] },
  band_facepull: { any: ['Resistance bands'] },
  bulgarian_split_squat: { any: ['Bench / stable chair'] },
  backpack_squat: { any: ['Backpack'] },
  weighted_stepup: { all: ['Step / box'], any: ['Backpack', 'Dumbbells'] },
  db_rdl: { any: ['Dumbbells'] },
  lsit_full: { any: ['Parallettes'] },
  lsit_vsit: { any: ['Parallettes'] },
  hanging_knee_raise: { all: ['Pull-up bar'] },
  hanging_leg_raise: { all: ['Pull-up bar'] },
  wall_slide: { all: ['Wall'] },
};

const EQUIPMENT_ALIASES = {
  'resistance band': 'Resistance bands',
  'resistance bands': 'Resistance bands',
  'light band': 'Resistance bands',
  'light bands': 'Resistance bands',
  'pullup bar': 'Pull-up bar',
  'pull-up bar': 'Pull-up bar',
  'bar': 'Pull-up bar',
  'weight belt': 'Weight belt',
  'backpack': 'Backpack',
  'dumbbells': 'Dumbbells',
  'dumbbell': 'Dumbbells',
  'parallettes': 'Parallettes',
  'rings': 'Rings',
  'wall': 'Wall',
  'bench': 'Bench / stable chair',
  'chair': 'Bench / stable chair',
  'stable chair': 'Bench / stable chair',
  'bench / stable chair': 'Bench / stable chair',
  'box': 'Step / box',
  'step': 'Step / box',
  'box / bench': 'Step / box',
  'step / box': 'Step / box',
};

const normalizeEquipment = (item) => {
  const key = String(item || '').trim().toLowerCase();
  if (!key || key === 'floor' || key === 'bodyweight') return null;
  return EQUIPMENT_ALIASES[key] || item;
};

export const normalizeEquipmentInventory = (equipment = []) =>
  new Set((Array.isArray(equipment) ? equipment : []).map(normalizeEquipment).filter(Boolean));

export const isExerciseEquipmentAvailable = (exerciseId, equipment = []) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  const rule = EQUIPMENT_REQUIREMENTS[canonicalId];
  if (!rule) return true;
  const inventory = normalizeEquipmentInventory(equipment);
  if ((rule.all || []).some((item) => !inventory.has(normalizeEquipment(item)))) return false;
  if (rule.any?.length && !rule.any.some((item) => inventory.has(normalizeEquipment(item)))) return false;
  return true;
};

export const getExerciseAlternativeIds = (exerciseId) => {
  const canonicalId = normalizeExerciseId(exerciseId);
  return EXERCISE_ALTERNATIVES[canonicalId] || [];
};
