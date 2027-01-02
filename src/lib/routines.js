// Warm-up / cooldown routines and the session-level time budget.
// The minutes you pick cover the whole session: warm-up, workout and cooldown.
import { getExercise, normalizeExerciseId, WARMUPS, COOLDOWNS } from './programData';
import { normalizeEquipmentInventory } from './exerciseAdaptations';
import { loadSettings } from './storage';
import { planWorkoutForTimeBudget } from './trainingLogic';

export const WARMUP_PHASES = {
  prep:     { key: 'prep',     label: 'Joint prep', order: 1 },
  mobility: { key: 'mobility', label: 'Mobility',   order: 2 },
  activate: { key: 'activate', label: 'Activation', order: 3 },
  primer:   { key: 'primer',   label: 'Primer',     order: 4 },
};

export function itemMinutes(detail = '') {
  const text = String(detail).toLowerCase();
  const sides = /\/\s*side|\beach\b/.test(text) ? 2 : 1;
  const multiSec = text.match(/(\d+)\s*[×x]\s*(\d+)\s*s\b/);
  if (multiSec) {
    const sets = Number(multiSec[1]);
    const secs = Number(multiSec[2]);
    // Account for brief transitions between short primer pulses/holds.
    return ((sets * (secs + 5)) / 60) * sides;
  }
  const minutes = text.match(/(\d+(?:\.\d+)?)\s*min/);
  if (minutes) return Number(minutes[1]) * sides;
  const seconds = text.match(/(\d+)\s*s\b/);
  if (seconds) return (Number(seconds[1]) / 60) * sides;
  if (/\+/.test(text)) return 0.75 * sides;
  return 0.5 * sides;
}

export function routineMinutes(items) {
  if (!items?.length) return 0;
  return Math.max(2, Math.ceil(items.reduce((sum, item) => sum + itemMinutes(item.detail), 0)));
}

// Parse timed-hold metadata for optional inline countdown timers in the UI.
export function parseTimerSpec(item) {
  if (!item) return null;
  if (Number.isFinite(item.durationSec) && item.durationSec > 0) {
    return {
      seconds: Math.round(item.durationSec),
      sides: item.perSide ? 2 : 1,
    };
  }
  const text = String(item.detail || '').toLowerCase();
  const sides = /\/\s*side/.test(text) ? 2 : 1;
  const multiSec = text.match(/(\d+)\s*[×x]\s*(\d+)\s*s\b/);
  if (multiSec) {
    const total = Number(multiSec[1]) * Number(multiSec[2]);
    return total > 0 ? { seconds: total, sides } : null;
  }
  const secMatch = text.match(/(\d+)\s*s\b/);
  if (secMatch) {
    return { seconds: Number(secMatch[1]), sides };
  }
  const minMatch = text.match(/(\d+(?:\.\d+)?)\s*min/);
  if (minMatch) {
    const secs = Math.round(Number(minMatch[1]) * 60);
    return secs > 0 && secs <= 180 ? { seconds: secs, sides } : null;
  }
  return null;
}

export function getRoutineForExercises(exercisesOrIds, routines) {
  const categories = [...new Set((exercisesOrIds || [])
    .map((item) => (typeof item === 'string' ? getExercise(item)?.category : item?.category))
    .filter(Boolean))];
  const selected = categories.length ? categories : ['skill'];
  const seen = new Set();
  return selected.flatMap((category) => routines[category] || [])
    .filter((item) => {
      const key = item.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

// ── Movement-demand analyzer for workout-specific RAMP warm-ups ──────────────
const HANDSTAND_IDS = new Set(['hs_freestanding', 'hs_wall_chest', 'hs_wall_back']);
const PLANCHE_IDS = new Set(['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full', 'pppu']);
const STRAIGHT_ARM_PLANCHE_IDS = new Set(['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full']);
const HSPU_IDS = new Set(['pike_pushup_floor', 'hspu_pike', 'hspu_wall_back', 'hspu_wall_chest', 'hspu_freestanding']);
const RING_PUSH_IDS = new Set(['ring_dips', 'ring_support_hold', 'ring_pushup_elev']);
const HORIZONTAL_PUSH_IDS = new Set([
  'deficit_pushup', 'weighted_pushup', 'pushup', 'close_grip_pushup',
  'diamond_pushup', 'archer_pushup', 'chair_dips', 'ring_pushup_elev', 'pppu',
]);
const FRONT_LEVER_IDS = new Set(['fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full', 'fl_rows', 'bl_tuck', 'skin_the_cat']);
const MUSCLEUP_IDS = new Set(['muscleup', 'explosive_pullup']);
const VERTICAL_PULL_IDS = new Set(['weighted_pullup', 'bodyweight_pullup', 'chinup', 'door_pullup', 'towel_pullup', 'scap_pullup']);
const DOOR_GRIP_PULL_IDS = new Set(['door_pullup', 'towel_pullup', 'door_row']);
const HORIZONTAL_PULL_IDS = new Set([
  'ring_rows', 'feet_elev_ring_rows', 'rear_delt_ring_rows', 'ring_reardelt_fly',
  'backpack_row', 'door_row', 'prone_lat_hold', 'prone_w_raise', 'band_facepull', 'fl_rows',
]);
const BICEPS_ELBOW_IDS = new Set([
  'ring_curl', 'db_curl', 'self_resisted_curl', 'chinup', 'muscleup', 'skin_the_cat', 'bl_tuck',
  'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full', 'pppu', 'ring_support_hold',
]);
const SQUAT_KNEE_IDS = new Set([
  'pistol_squat', 'cossack_squat', 'bulgarian_split_squat', 'floor_split_squat',
  'backpack_squat', 'tempo_squat', 'weighted_stepup',
]);
const HINGE_IDS = new Set(['db_rdl', 'nordic_curl', 'single_leg_hinge', 'single_leg_bridge']);
const CALF_IDS = new Set(['standing_calf_raise', 'seated_calf_raise']);
const LSIT_IDS = new Set(['lsit_tuck', 'lsit_full', 'lsit_vsit']);
const HANGING_CORE_IDS = new Set(['hanging_knee_raise', 'hanging_leg_raise']);
const FLOOR_CORE_IDS = new Set(['hollow_hold', 'hollow_rock', 'dragon_flag_tuck', 'scap_pushup', 'dead_bug', 'reverse_crunch', 'high_plank']);

function resolveExercises(exercisesOrIds) {
  return (exercisesOrIds || [])
    .map((item) => {
      if (!item) return null;
      if (typeof item === 'string') return getExercise(item);
      if (item.id) return getExercise(item.id) || item;
      if (item.exerciseId) return getExercise(item.exerciseId) || item;
      return item;
    })
    .filter(Boolean);
}

function analyzeDemands(exercises) {
  const ids = new Set(exercises.map((ex) => normalizeExerciseId(ex.id || ex.exerciseId)));
  const cats = new Set(exercises.map((ex) => ex.category).filter(Boolean));
  const hasAny = (set) => [...ids].some((id) => set.has(id));

  const handstand = hasAny(HANDSTAND_IDS);
  const planche = hasAny(PLANCHE_IDS);
  const straightArmPlanche = hasAny(STRAIGHT_ARM_PLANCHE_IDS);
  const hspu = hasAny(HSPU_IDS);
  const ringsPush = hasAny(RING_PUSH_IDS);
  const horizontalPush = hasAny(HORIZONTAL_PUSH_IDS);
  const frontLever = hasAny(FRONT_LEVER_IDS);
  const muscleup = hasAny(MUSCLEUP_IDS);
  const verticalPull = hasAny(VERTICAL_PULL_IDS);
  const doorGripPull = hasAny(DOOR_GRIP_PULL_IDS);
  const chinup = ids.has('chinup');
  const horizontalPull = hasAny(HORIZONTAL_PULL_IDS);
  const bicepsElbow = hasAny(BICEPS_ELBOW_IDS);
  const pistol = ids.has('pistol_squat') || ids.has('cossack_squat');
  const squat = hasAny(SQUAT_KNEE_IDS);
  const hinge = hasAny(HINGE_IDS);
  const calves = hasAny(CALF_IDS);
  const seatedCalf = ids.has('seated_calf_raise');
  const lsit = hasAny(LSIT_IDS);
  const hangingCore = hasAny(HANGING_CORE_IDS);
  const floorCore = hasAny(FLOOR_CORE_IDS);
  const wristPrehab = ids.has('wrist_prehab');
  const weightedUpper = exercises.some((ex) => ex.type === 'weighted' && (ex.category === 'push' || ex.category === 'pull'));
  const weightedLower = exercises.some((ex) => ex.type === 'weighted' && ex.category === 'legs');

  const push = cats.has('push') || handstand || planche || hspu || ringsPush || horizontalPush;
  const pull = cats.has('pull') || frontLever || muscleup || verticalPull || horizontalPull;
  const legs = cats.has('legs') || squat || hinge || calves;
  const core = cats.has('core') || lsit || hangingCore || floorCore;
  const wristLoad = handstand || planche || hspu || lsit || horizontalPush || ringsPush || wristPrehab;

  return {
    ids,
    cats,
    count: exercises.length,
    handstand,
    planche,
    straightArmPlanche,
    hspu,
    ringsPush,
    horizontalPush,
    frontLever,
    muscleup,
    verticalPull,
    doorGripPull,
    chinup,
    horizontalPull,
    bicepsElbow,
    pistol,
    squat,
    hinge,
    calves,
    seatedCalf,
    lsit,
    hangingCore,
    floorCore,
    wristPrehab,
    weightedUpper,
    weightedLower,
    push,
    pull,
    legs,
    core,
    wristLoad,
  };
}

function buildFocusLabel(d) {
  if (d.handstand && !d.planche && !d.hspu && !d.ringsPush && !d.horizontalPush && !d.pull && !d.legs && !d.lsit) {
    return 'Handstand balance & overhead line';
  }
  if (d.push && d.pull && !d.legs) {
    if (d.ringsPush && d.chinup) return 'Rings, dips & underhand pull';
    return 'Balanced upper push & pull';
  }
  if (d.legs && (d.handstand || d.lsit)) {
    if (d.hinge && !d.handstand) return 'Posterior hinge, step-ups & L-sit';
    return 'Single-leg mobility, core & handstand';
  }
  if (d.legs) {
    if (d.hinge && !d.pistol) return 'Posterior chain, hinge & stability';
    if (d.hangingCore) return 'Quads, ankles & hanging core';
    return 'Lower-body mobility & squat prep';
  }
  if (d.planche && d.hspu) return 'Handstand, planche & overhead push';
  if (d.planche) return 'Planche lean, straight-arm & wrists';
  if (d.hspu) return 'Overhead pressing & shoulder stack';
  if (d.ringsPush) return 'Ring stability & pressing prep';
  if (d.muscleup && d.frontLever) return 'Front lever & explosive pulling';
  if (d.muscleup) return 'Explosive pull & transition prep';
  if (d.doorGripPull && !d.frontLever) return 'Grip, scapulae & home pulling';
  if (d.frontLever && d.verticalPull) return 'Weighted pull, lever & elbow prep';
  if (d.frontLever) return 'Straight-arm lever & lat prep';
  if (d.pull) return 'Pulling, grip & upper-back prep';
  if (d.lsit) return 'L-sit compression & wrist support';
  if (d.core) return 'Core bracing & spinal control';
  if (d.push) return 'Pressing & shoulder stability';
  return 'Joint prep & movement activation';
}

function resolveInventory(options = {}) {
  const source = options.equipment !== undefined ? options.equipment : loadSettings().equipment;
  const inv = normalizeEquipmentInventory(source);
  return {
    bands: inv.has('Resistance bands'),
    towel: inv.has('Towel'),
    bar: inv.has('Pull-up bar'),
    rings: inv.has('Rings'),
    wall: inv.has('Wall'),
    box: inv.has('Step / box') || inv.has('Bench / stable chair'),
  };
}

// Build a structured, movement-specific RAMP warm-up plan for the exact exercise lineup.
// Phases: prep (joint/tissue warm-up) -> mobility -> activate -> primer (specific pattern).
export function getWarmupPlan(exercisesOrIds, options = {}) {
  const exercises = resolveExercises(exercisesOrIds);
  if (!exercises.length) {
    const fallback = WARMUPS.skill;
    return {
      focus: 'Joint prep & overhead line',
      items: fallback,
      minutes: routineMinutes(fallback),
    };
  }

  const d = analyzeDemands(exercises);
  const gear = resolveInventory(options);
  const compact = d.count <= 2;
  const items = [];
  const seenIds = new Set();
  const seenNames = new Set();

  const add = (drill) => {
    if (!drill) return;
    const key = drill.id || drill.name.toLowerCase();
    const nameKey = drill.name.toLowerCase();
    if (seenIds.has(key) || seenNames.has(nameKey)) return;
    seenIds.add(key);
    seenNames.add(nameKey);
    items.push(drill);
  };

  // ── 1. JOINT & TISSUE PREP ────────────────────────────────────────────────
  if (d.planche && (d.wristPrehab || !d.hspu) && !d.legs) {
    add({
      id: 'wrist_planche_full',
      name: 'Wrist rocks & circles',
      detail: '60s',
      phase: 'prep',
      durationSec: 60,
      target: 'Planche & wrists',
      cue: 'Lean gently forward with fingers turned slightly out, lift palm heels slowly, and circle wrists without pain.',
    });
  } else if (d.handstand && !d.legs && !d.pull) {
    add({
      id: 'wrist_handstand',
      name: 'Wrist rocks & finger presses',
      detail: '60s',
      phase: 'prep',
      durationSec: 60,
      target: 'Handstand & push',
      cue: 'On hands and knees, rock forward and side-to-side, then press your fingertips firmly into the floor.',
    });
  } else if (d.doorGripPull && !d.push && !d.legs) {
    add({
      id: 'finger_forearm_door',
      name: 'Finger flicks & wrist circles',
      detail: '45s',
      phase: 'prep',
      durationSec: 45,
      target: 'Door / towel grip',
      cue: 'Open-and-close rapid finger flicks, smooth wrist circles, and light elbow rotations to wake up grip and tendons.',
    });
  } else if (d.muscleup) {
    add({
      id: 'wrist_false_grip',
      name: 'Wrist & forearm warm-up',
      detail: '45s',
      phase: 'prep',
      durationSec: 45,
      target: 'Transition & grip',
      cue: 'Flex and extend wrists smoothly, roll forearms open, and warm grip before explosive bar or ring pulls.',
    });
  } else if (d.pull && !d.push && !d.legs) {
    add({
      id: 'elbow_forearm_pull',
      name: 'Wrist & elbow circles',
      detail: '45s',
      phase: 'prep',
      durationSec: 45,
      target: 'Elbows & grip',
      cue: 'Smooth full-range elbow and wrist circles to warm your inner elbows and forearms before pulling.',
    });
  } else if (d.push && d.pull && !d.legs) {
    if (d.ringsPush && d.chinup) {
      add({
        id: 'wrist_elbow_rto',
        name: 'Wrist rocks & arm stretches',
        detail: '60s',
        phase: 'prep',
        durationSec: 60,
        target: 'Rings & chin-ups',
        cue: 'Warm wrists and straight-arm elbows before turning rings out and pulling underhand.',
      });
    } else {
      add({
        id: 'wrist_shoulder_cars',
        name: 'Wrist rocks & slow arm circles',
        detail: '60s',
        phase: 'prep',
        durationSec: 60,
        target: 'Upper-body joints',
        cue: 'Slow, maximal shoulder circles (5 each way) paired with light wrist rocks.',
      });
    }
  } else if (d.legs) {
    if (d.wristLoad) {
      add({
        id: 'wrist_quick_legs',
        name: 'Wrist rocks & finger presses',
        detail: '45s',
        phase: 'prep',
        durationSec: 45,
        target: d.handstand ? 'Handstand & L-sit' : 'L-sit support',
        cue: 'Quick forward and lateral wrist leans so hands feel ready for floor or parallette support.',
      });
    }
    if (d.pistol) {
      add({
        id: 'ankle_pistol',
        name: gear.wall ? 'Knee-to-wall ankle stretches' : 'Kneeling ankle stretches',
        detail: '10 / side',
        phase: 'prep',
        target: 'Pistol depth',
        cue: 'Keep the front heel flat and drive your knee smoothly past your toes to unlock deep single-leg squats.',
      });
    } else if (d.seatedCalf || d.calves) {
      add({
        id: 'ankle_calf_pumps',
        name: 'Ankle stretches & calf raises',
        detail: '10 / side',
        phase: 'prep',
        target: 'Ankles & calves',
        cue: 'Alternate smooth knee-over-toe stretches and heel lifts to warm your ankles and lower calves.',
      });
    } else {
      add({
        id: 'ankle_squat',
        name: 'Ankle stretches',
        detail: '8 / side',
        phase: 'prep',
        target: 'Ankle range',
        cue: 'Drive the knee past the toes while keeping the heel firmly grounded.',
      });
    }
  } else if (d.wristLoad) {
    add({
      id: 'wrist_general',
      name: 'Wrist rocks & lifts',
      detail: '60s',
      phase: 'prep',
      durationSec: 60,
      target: 'Wrists & shoulders',
      cue: 'Lean forward over straight arms, circle smoothly, and lift the heels of your palms under control.',
    });
  } else {
    add({
      id: 'spinal_cat_cow',
      name: 'Cat-cow stretches',
      detail: '8 reps',
      phase: 'prep',
      target: 'Spine & breath',
      cue: 'Slowly arch and round your back on hands and knees with steady breathing.',
    });
  }

  // ── 2. TARGETED MOBILITY ──────────────────────────────────────────────────
  if ((d.handstand || d.hspu) && !d.legs) {
    add(gear.bands || gear.towel
      ? {
          id: 'band_overhead_dislocates',
          name: gear.bands ? 'Band arm pass-throughs' : 'Towel arm pass-throughs',
          detail: '12 reps',
          phase: 'mobility',
          target: 'Overhead stack',
          cue: 'Wide grip, locked elbows, ribs tucked down—open full overhead range without arching your lower back.',
        }
      : gear.wall
        ? {
            id: 'wall_overhead_slides',
            name: 'Wall arm slides',
            detail: '10 reps',
            phase: 'mobility',
            target: 'Overhead stack',
            cue: 'Low back lightly against the wall; slide forearms smoothly from W to Y without flaring your ribs.',
          }
        : {
            id: 'shoulder_cars_overhead',
            name: 'Slow full arm circles',
            detail: '6 / side',
            phase: 'mobility',
            target: 'Overhead stack',
            cue: 'Trace the biggest slow overhead circle possible with a straight arm while keeping ribs stacked.',
          });
  } else if (d.push && d.pull && !d.legs) {
    if (d.ringsPush && d.chinup) {
      add(gear.bands || gear.towel
        ? {
            id: 'band_chest_openers',
            name: gear.bands ? 'Band arm pass-throughs' : 'Towel arm pass-throughs',
            detail: '10 reps',
            phase: 'mobility',
            target: 'Dips & deficit ROM',
            cue: 'Sweep straight arms smoothly overhead and behind to open shoulders for deep dips and pulling.',
          }
        : {
            id: 'thread_needle_upper_b',
            name: 'Hands-and-knees back twists',
            detail: '6 / side',
            phase: 'mobility',
            target: 'Shoulders & T-spine',
            cue: 'Reach underneath your torso, then rotate chest tall toward the ceiling with a full exhale.',
          });
    } else {
      add(gear.bands || gear.towel
        ? {
            id: 'band_dislocates_thoracic',
            name: gear.bands ? 'Band arm pass-throughs' : 'Towel arm pass-throughs',
            detail: '10 reps',
            phase: 'mobility',
            target: 'Push & pull range',
            cue: 'Open overhead and through the upper back so both presses and rows move cleanly.',
          }
        : {
            id: 'thread_needle_mobility',
            name: 'Hands-and-knees back twists',
            detail: '6 / side',
            phase: 'mobility',
            target: 'Upper-back rotation',
            cue: 'Reach underneath your torso, then open your chest tall toward the ceiling.',
          });
    }
  } else if (d.pull && !d.legs) {
    if (d.muscleup || d.frontLever) {
      add(gear.bar
        ? {
            id: 'active_hang_thoracic',
            name: 'Dead hang to active hang',
            detail: '30s',
            phase: 'mobility',
            durationSec: 30,
            target: 'Lats & shoulders',
            cue: 'Relax into a full lat stretch for 10s, then engage shoulder blades down for 20s.',
          }
        : gear.rings
          ? {
              id: 'ring_lat_stretch',
              name: 'Ring lat stretch',
              detail: '30s',
              phase: 'mobility',
              durationSec: 30,
              target: 'Lats & thoracic',
              cue: 'Hinge hips back holding the rings to open lats and upper back with straight arms.',
            }
          : {
              id: 'childs_pose_lat_reach',
              name: "Child's pose lat stretch",
              detail: '30s',
              phase: 'mobility',
              durationSec: 30,
              target: 'Lats & thoracic',
              cue: 'Sink chest gently toward the floor with arms extended long to lengthen lats before pulling.',
            });
    } else {
      add(gear.bar
        ? {
            id: 'dead_hang_mobility',
            name: 'Dead hang to active hang',
            detail: '30s',
            phase: 'mobility',
            durationSec: 30,
            target: 'Grip & lats',
            cue: 'Relax into a dead hang for a few seconds, then pull your shoulder blades down with a firm grip.',
          }
        : {
            id: 'thoracic_openers_pull',
            name: 'Hands-and-knees back twists',
            detail: '6 / side',
            phase: 'mobility',
            target: 'Upper back',
            cue: 'Rotate through the mid-back while keeping hips stacked over knees.',
          });
    }
  } else if (d.legs) {
    if (d.hinge && !d.pistol) {
      add({
        id: 'hamstring_sweeps_hips',
        name: 'Hamstring sweeps & hip twists',
        detail: '6 / side',
        phase: 'mobility',
        target: 'RDL & posterior chain',
        cue: 'Plant your front heel with a flat back and sweep hands past your toes, then sit and twist knees side-to-side.',
      });
    } else if (d.pistol) {
      add({
        id: 'hip_9090_squat_pry',
        name: 'Seated hip twists & deep squat hold',
        detail: '60s',
        phase: 'mobility',
        durationSec: 60,
        target: 'Deep hip range',
        cue: 'Sit with knees bent and twist side-to-side, then drop into a deep squat pressing knees gently outward with your elbows.',
      });
    } else {
      add({
        id: 'worlds_greatest_lunge',
        name: 'Deep lunge with chest twist',
        detail: '4 / side',
        phase: 'mobility',
        target: 'Hips & split squats',
        cue: 'Step into a deep lunge, drop your inside elbow toward the ankle, and rotate your chest open.',
      });
    }
  } else if (d.push) {
    add(gear.bands
      ? {
          id: 'band_shoulder_dislocates',
          name: 'Band arm pass-throughs',
          detail: '12 reps',
          phase: 'mobility',
          target: 'Shoulder range',
          cue: 'Keep elbows straight and ribs quiet as you arc smoothly overhead and back.',
        }
      : {
          id: 'shoulder_cars_push',
          name: 'Slow full arm circles',
          detail: '6 / side',
          phase: 'mobility',
          target: 'Shoulder capsule',
          cue: 'Trace the biggest slow circle possible with one straight arm at a time, keeping torso still.',
        });
  }

  // ── 3. TARGETED ACTIVATION ────────────────────────────────────────────────
  if (d.push && d.pull && !d.legs) {
    if (d.ringsPush && gear.rings) {
      add({
        id: 'ring_support_activation',
        name: 'Ring support hold (shoulders down)',
        detail: '2 × 15s',
        phase: 'activate',
        durationSec: 30,
        target: 'Ring stability',
        cue: 'Lock elbows straight, push shoulders down away from your ears, and steady the rings beside your hips.',
      });
    } else {
      add({
        id: 'scap_pushup_upper',
        name: 'Shoulder-blade push-ups',
        detail: '8 reps',
        phase: 'activate',
        target: 'Pressing stability',
        cue: 'In a plank with straight arms, pinch your shoulder blades together, then push the floor away tall.',
      });
    }
    if (d.chinup && gear.bar) {
      add({
        id: 'scap_chinup_hangs',
        name: 'Underhand hang shoulder shrugs',
        detail: '8 reps',
        phase: 'activate',
        target: 'Underhand lats',
        cue: 'Shoulder-width underhand grip, straight arms—pull shoulder blades down and hold 1s at the top.',
      });
    } else if (gear.bar) {
      add({
        id: 'scap_pullup_upper',
        name: 'Hanging shoulder shrugs',
        detail: '8 reps',
        phase: 'activate',
        target: 'Pulling stability',
        cue: 'Keep arms locked straight and drive shoulder blades down and together without bending elbows.',
      });
    } else {
      add({
        id: 'prone_w_upper',
        name: 'Floor W shoulder squeezes',
        detail: '10 reps',
        phase: 'activate',
        target: 'Upper back',
        cue: 'Face down, draw elbows into a W and squeeze shoulder blades down and back for 1s each rep.',
      });
    }
  } else if (d.push && !d.legs && !compact) {
    add({
      id: 'scap_pushup_protract',
      name: 'Shoulder-blade push-ups',
      detail: '10 reps',
      phase: 'activate',
      target: d.planche ? 'Planche protraction' : 'Serratus & press',
      cue: 'Straight arms in a plank—let your shoulder blades pinch together, then push the floor away and pause 2s.',
    });
    if (d.straightArmPlanche && d.hspu) {
      add({
        id: 'planche_lean_pulses',
        name: 'Straight-arm lean holds',
        detail: '5 × 3s',
        phase: 'activate',
        durationSec: 25,
        target: 'Planche & tendons',
        cue: 'Push the floor away with straight arms and lean your shoulders gently past your wrists for crisp 3-second holds.',
      });
    }
  } else if (d.pull && !d.legs) {
    if (gear.bar) {
      add({
        id: 'scap_pullups',
        name: 'Hanging shoulder shrugs',
        detail: '10 reps',
        phase: 'activate',
        target: 'Lat & scapular drive',
        cue: 'Hang with straight elbows, pull shoulders down away from ears, and pause 1s at the top.',
      });
    } else {
      add({
        id: 'prone_lat_slides',
        name: 'Floor lat pulls',
        detail: '10 reps',
        phase: 'activate',
        target: 'Lats & upper back',
        cue: 'Lie face down and drive elbows firmly down toward your ribs with chest lightly lifted.',
      });
    }
    if (!compact) {
      if (d.verticalPull && d.bicepsElbow) {
        add(gear.bands
          ? {
              id: 'band_external_rotation',
              name: 'Band shoulder rotations',
              detail: '12 reps',
              phase: 'activate',
              target: 'Rotator cuff',
              cue: 'Elbows bent 90° by your ribs, rotate thumbs outward cleanly to wake up the rotator cuff.',
            }
          : {
              id: 'prone_w_rotator',
              name: 'Floor W arm lifts',
              detail: '10 reps',
              phase: 'activate',
              target: 'Rotator cuff',
              cue: 'Lie face down in a W shape and lift thumbs smoothly off the floor without shrugging.',
            });
      } else {
        add(gear.bands
          ? {
              id: 'band_pull_aparts',
              name: 'Band pull-aparts',
              detail: '15 reps',
              phase: 'activate',
              target: 'Rear delts & mid-back',
              cue: 'Straight arms at chest height, pull the band smoothly apart and squeeze between your shoulder blades.',
            }
          : {
              id: 'prone_t_raises',
              name: 'Floor T arm lifts',
              detail: '12 reps',
              phase: 'activate',
              target: 'Rear delts & mid-back',
              cue: 'Arms wide in a T with thumbs up; lift slowly off the floor without shrugging your neck.',
            });
      }
    }
  } else if (d.legs) {
    if (d.hinge && !d.pistol) {
      add({
        id: 'single_leg_bridge_act',
        name: 'Single-leg glute bridges',
        detail: '8 / side',
        phase: 'activate',
        target: 'Glutes & hamstrings',
        cue: 'Drive through the planted heel, keep hips level, and squeeze the glute cleanly at the top.',
      });
    } else if (!d.floorCore && !d.lsit) {
      add({
        id: 'glute_bridges_act',
        name: 'Glute bridges',
        detail: '12 reps',
        phase: 'activate',
        target: 'Glute activation',
        cue: 'Press heels into the floor and pause 1s at full hip lock without over-arching the lower back.',
      });
    }
    if (d.floorCore || d.handstand) {
      add({
        id: 'dead_bug_hollow',
        name: 'Dead bugs',
        detail: '6 / side',
        phase: 'activate',
        target: 'Hollow line & core',
        cue: 'Glue your lower back to the floor as opposite arm and leg extend smoothly.',
      });
    }
    if (d.lsit && !compact) {
      add({
        id: 'pike_compression_pulses',
        name: 'Seated straight-leg lifts',
        detail: '10 reps',
        phase: 'activate',
        target: 'L-sit compression',
        cue: 'Sit tall with hands beside thighs and pulse straight legs lightly off the floor to fire hip flexors.',
      });
    } else if (d.hangingCore && !compact) {
      add(gear.bar
        ? {
            id: 'active_hang_tucks',
            name: 'Bar hang with hip tucks',
            detail: '20s',
            phase: 'activate',
            durationSec: 20,
            target: 'Hanging core',
            cue: 'Hang with shoulders pulled down and gently tuck your hips forward without swinging.',
          }
        : {
            id: 'dead_bug_core',
            name: 'Dead bugs',
            detail: '6 / side',
            phase: 'activate',
            target: 'Core bracing',
            cue: 'Keep lower back flat into the floor as opposite arm and leg reach long.',
          });
    }
  } else if (d.core) {
    if (d.lsit) {
      add({
        id: 'pike_compression_core',
        name: 'Seated straight-leg lifts',
        detail: '10 reps',
        phase: 'activate',
        target: 'L-sit compression',
        cue: 'Hands beside thighs, lock knees straight, and lift feet smoothly for 1s pulses.',
      });
    }
    add({
      id: 'dead_bug_core_only',
      name: 'Dead bugs',
      detail: '6 / side',
      phase: 'activate',
      target: 'Core control',
      cue: 'Move slowly with your lower back pressed flat against the floor.',
    });
  }

  // ── 4. SPECIFIC MOVEMENT PRIMER ───────────────────────────────────────────
  if (d.handstand && d.hspu) {
    add({
      id: 'primer_hs_hspu',
      name: gear.wall ? 'Wall handstand hold & pike push-ups' : 'Hollow hold & pike push-ups',
      detail: '20s + 5 reps',
      phase: 'primer',
      durationSec: 20,
      target: 'Handstand & HSPU',
      cue: gear.wall
        ? 'Hold a calm stacked chest-to-wall line for 20s, then hit 5 crisp, sub-maximal pike presses.'
        : 'Dial in your hollow stack, then perform 5 crisp, controlled pike push-ups with elbows tracking forward.',
    });
    if (d.ringsPush && gear.rings && !compact) {
      add({
        id: 'primer_ring_support',
        name: 'Ring support hold (palms out)',
        detail: '20s',
        phase: 'primer',
        durationSec: 20,
        target: 'Ring dips',
        cue: 'Push shoulders down away from your ears and turn the rings outward before dip sets.',
      });
    }
  } else if (d.handstand && !d.planche && !d.legs) {
    add({
      id: 'primer_hs_line',
      name: gear.wall ? 'Chest-to-wall handstand hold' : 'Easy kick-ups to balance',
      detail: '30s',
      phase: 'primer',
      durationSec: 30,
      target: 'Handstand balance',
      cue: gear.wall
        ? 'Stack wrists, shoulders, and hips in one calm line and test gentle fingertip pressure.'
        : 'Take 3–4 light controlled kick-ups, focusing on straight arms and soft fingertip saves.',
    });
  } else if (d.planche && !d.legs) {
    add({
      id: 'primer_planche_rockers',
      name: 'Forward lean rocks',
      detail: '6 reps',
      phase: 'primer',
      target: 'Planche & PPPU',
      cue: 'Rock smoothly into a mild forward lean with hollow ribs, pause 2s with locked elbows, and rock back.',
    });
    if (d.ringsPush && !compact) {
      add(gear.rings
        ? {
            id: 'primer_incline_ring_pushup',
            name: 'Incline ring push-ups',
            detail: '6 reps',
            phase: 'primer',
            target: 'Ring pressing',
            cue: 'Keep the angle easy—groove deep bottom range and a calm rings-turned-out lockout.',
          }
        : {
            id: 'primer_tempo_pushup',
            name: 'Slow push-ups',
            detail: '6 reps',
            phase: 'primer',
            target: 'Pressing groove',
            cue: 'Lower for 2 seconds with elbows close and push tall at the top.',
          });
    }
  } else if (d.muscleup) {
    add(gear.bar || gear.rings
      ? {
          id: 'primer_fl_pressdowns',
          name: 'Tuck lever straight-arm pulls',
          detail: '5 reps',
          phase: 'primer',
          target: 'Front lever',
          cue: 'With locked arms, press the bar or rings smoothly toward your hips to engage lats and hollow tension.',
        }
      : {
          id: 'primer_prone_lever',
          name: 'Hollow body floor hold',
          detail: '20s',
          phase: 'primer',
          durationSec: 20,
          target: 'Lever tension',
          cue: 'Brace abs tightly while pulling straight arms down toward your sides.',
        });
    if (!compact) {
      add(gear.bar
        ? {
            id: 'primer_explosive_pull',
            name: 'Fast chest-to-bar pulls',
            detail: '3 × 2 reps',
            phase: 'primer',
            target: 'Muscle-up speed',
            cue: 'Fast, crisp pulls with 15–20s breather between pairs—prime power without creating fatigue.',
          }
        : gear.rings
          ? {
              id: 'primer_speed_ring_row',
              name: 'Fast high ring rows',
              detail: '6 reps',
              phase: 'primer',
              target: 'Pulling speed',
              cue: 'Accelerate smoothly toward the lower chest with strict body tension.',
            }
          : null);
    }
  } else if (d.frontLever && d.verticalPull) {
    add(gear.bar
      ? {
          id: 'primer_bw_pullup_ramp',
          name: 'Easy bodyweight pull-ups',
          detail: '5 easy reps',
          phase: 'primer',
          target: 'Weighted pull-ups',
          cue: 'Full dead-hang to chest with zero grind—grease elbows and lats before strapping on weight.',
        }
      : {
          id: 'primer_easy_row_ramp',
          name: 'Easy incline rows',
          detail: '6 reps',
          phase: 'primer',
          target: 'Pulling pattern',
          cue: 'Smooth full-range pulls pausing briefly at the chest.',
        });
  } else if (d.frontLever) {
    add(gear.bar || gear.rings
      ? {
          id: 'primer_tuck_fl_check',
          name: 'Short tuck front lever holds',
          detail: '3 × 4s',
          phase: 'primer',
          durationSec: 20,
          target: 'Front lever line',
          cue: 'Tight tuck, locked elbows, flat horizontal back—dial in lat tension before working holds.',
        }
      : {
          id: 'primer_prone_lat_check',
          name: 'Floor lat squeeze hold',
          detail: '20s',
          phase: 'primer',
          durationSec: 20,
          target: 'Lat engagement',
          cue: 'Drive elbows hard toward ribs and hold steady upper-back tension.',
        });
  } else if (d.push && d.pull && !d.legs) {
    if (d.chinup && gear.bar) {
      add({
        id: 'primer_push_chin_ramp',
        name: 'Slow push-ups & easy chin-ups',
        detail: '6 + 3 reps',
        phase: 'primer',
        target: 'Dips & chin-ups',
        cue: 'Six controlled push-ups followed by three crisp bodyweight chin-ups to prime both upper patterns.',
      });
    } else {
      add({
        id: 'primer_upper_pair',
        name: gear.rings || gear.bar ? 'Easy push-ups & rows' : 'Slow push-ups & floor W squeezes',
        detail: '6 + 6 reps',
        phase: 'primer',
        target: 'Upper ramp-up',
        cue: 'Light, smooth reps through full range before adding load or harder variations.',
      });
    }
  } else if (d.legs) {
    if (d.hinge && !d.pistol) {
      add({
        id: 'primer_hinge_stepup',
        name: 'Bodyweight hip hinges & step-ups',
        detail: '8 reps',
        phase: 'primer',
        target: 'RDL & step-ups',
        cue: 'Push hips straight back with a flat spine to feel hamstring load, then groove balanced step-downs.',
      });
    } else if (d.pistol) {
      add({
        id: 'primer_split_pistol',
        name: 'Easy split squats & slow squats',
        detail: '8 reps',
        phase: 'primer',
        target: 'Split & pistol squats',
        cue: 'Control the bottom range with knees tracking cleanly over the middle toes.',
      });
    } else {
      add({
        id: 'primer_tempo_squat_ramp',
        name: 'Slow bodyweight squats',
        detail: '8 reps',
        phase: 'primer',
        target: d.weightedLower ? 'Loaded squats' : 'Squat depth',
        cue: 'Lower for 3 seconds to full depth and drive smoothly through the whole foot.',
      });
    }
  } else if (d.push) {
    add({
      id: 'primer_push_ramp',
      name: d.hspu ? 'Easy pike push-ups' : 'Slow push-ups',
      detail: '6 reps',
      phase: 'primer',
      target: 'Pressing ramp-up',
      cue: 'Smooth 2-second lowering, zero grind—lock in elbow path and trunk tension.',
    });
  } else if (d.pull) {
    add({
      id: 'primer_pull_ramp',
      name: d.doorGripPull
        ? 'Easy doorframe / incline rows'
        : gear.bar
          ? 'Easy bodyweight pull-ups'
          : gear.rings
            ? 'Incline ring rows'
            : 'Floor shoulder-blade squeezes',
      detail: d.doorGripPull ? '6 easy reps' : gear.bar ? '4 easy reps' : gear.rings ? '6 reps' : '20s',
      phase: 'primer',
      durationSec: !d.doorGripPull && !gear.bar && !gear.rings ? 20 : undefined,
      target: d.doorGripPull ? 'Door pull-up groove' : 'Pulling ramp-up',
      cue: 'Smooth, sub-maximal reps to warm lats, elbows, and grip before working sets.',
    });
  } else if (d.core) {
    add({
      id: 'primer_hollow_brace',
      name: d.lsit ? 'Floor tuck lift-offs' : 'Hollow body hold',
      detail: '20s',
      phase: 'primer',
      durationSec: 20,
      target: d.lsit ? 'L-sit support' : 'Core tension',
      cue: d.lsit
        ? 'Push shoulders down hard with locked arms and lift hips lightly for 2–3 brief holds.'
        : 'Tuck ribs down, flatten lower back into the floor, and breathe calmly under tension.',
    });
  }

  // Keep warm-ups sharp, non-fatiguing, and strictly in the 3–5 min window:
  // max 4 drills on compact 1–2 exercise sessions, max 5 drills on full sessions.
  const limit = compact ? 4 : 5;
  const finalItems = items.slice(0, limit);
  const mins = Math.max(3, Math.min(5, routineMinutes(finalItems)));

  return {
    focus: buildFocusLabel(d),
    items: finalItems,
    minutes: mins,
  };
}

export const getWarmupItems = (exerciseIds, options = {}) => getWarmupPlan(exerciseIds, options).items;
export const getCooldownItems = (exerciseIds) => getRoutineForExercises(exerciseIds, COOLDOWNS).slice(0, 3);

// Plan a workout so warm-up + working sets (and cooldown on longer sessions)
// accurately fit the minutes you chose at your personal training pace.
export const planSessionForTimeBudget = (workout, week, totalMinutes, context = {}) => {
  const total = Math.max(10, Math.min(120, Number(totalMinutes) || 30));
  const routineOptions = context?.equipment !== undefined ? { equipment: context.equipment } : {};
  const includeCooldownInBudget = total > 20;
  const routineFor = (ids) => {
    const warmupMin = getWarmupPlan(ids, routineOptions).minutes;
    const cooldownMin = includeCooldownInBudget ? routineMinutes(getCooldownItems(ids)) : 0;
    return warmupMin + cooldownMin;
  };
  const planCtx = { ...context, totalBudgetMin: total };
  let routine = routineFor(workout?.exercises || []);
  let plan = planWorkoutForTimeBudget(workout, week, Math.max(6, total - routine), planCtx);
  const plannedRoutine = routineFor(plan.exerciseIds);
  if (plannedRoutine !== routine) {
    const adjusted = planWorkoutForTimeBudget(workout, week, Math.max(6, total - plannedRoutine), planCtx);
    const adjustedRoutine = routineFor(adjusted.exerciseIds);
    if (adjustedRoutine + adjusted.estimatedMinutes <= total) {
      routine = adjustedRoutine;
      plan = adjusted;
    } else if (plannedRoutine > routine) {
      // Never allow warmup + workout + cooldown to spill past the chosen budget.
      const saferRoutine = Math.max(plannedRoutine, adjustedRoutine);
      plan = planWorkoutForTimeBudget(workout, week, Math.max(6, total - saferRoutine), planCtx);
      routine = routineFor(plan.exerciseIds);
    } else {
      routine = plannedRoutine;
    }
  }
  const warmupMinutes = getWarmupPlan(plan.exerciseIds, routineOptions).minutes;
  const cooldownMinutes = includeCooldownInBudget ? routineMinutes(getCooldownItems(plan.exerciseIds)) : 0;
  return {
    ...plan,
    warmupMinutes,
    cooldownMinutes,
    includeCooldown: includeCooldownInBudget,
    totalBudgetMin: total,
    workoutBudgetMin: Math.max(6, total - warmupMinutes - cooldownMinutes),
    totalEstimatedMinutes: Math.min(total, plan.estimatedMinutes + warmupMinutes + cooldownMinutes),
  };
};
