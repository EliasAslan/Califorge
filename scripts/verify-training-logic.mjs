import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Run the pure training-logic modules in Node by making their extensionless
// relative imports explicit. This avoids needing a browser or remote account.
const sourceRoot = path.resolve('src/lib');
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-training-test-'));
const modules = ['storage.js', 'appearance.js', 'exerciseAdaptations.js', 'programData.js', 'coachCues.js', 'exerciseSearch.js', 'trainingLogic.js', 'routines.js', 'skills.js'];
try {
  for (const file of modules) {
    let source = await fs.readFile(path.join(sourceRoot, file), 'utf8');
    source = source
      .replaceAll("'./storage'", "'./storage.mjs'")
      .replaceAll("'./appearance'", "'./appearance.mjs'")
      .replaceAll("'./programData'", "'./programData.mjs'")
      .replaceAll("'./exerciseAdaptations'", "'./exerciseAdaptations.mjs'")
      .replaceAll("'./coachCues'", "'./coachCues.mjs'")
      .replaceAll("'./exerciseSearch'", "'./exerciseSearch.mjs'")
      .replaceAll("'./trainingLogic'", "'./trainingLogic.mjs'");
    const outputName = file.replace(/\.js$/, '.mjs');
    await fs.writeFile(path.join(tempRoot, outputName), source);
  }

  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  const logic = await import(pathToFileURL(path.join(tempRoot, 'trainingLogic.mjs')));
  const programs = await import(pathToFileURL(path.join(tempRoot, 'programData.mjs')));
  const storage = await import(pathToFileURL(path.join(tempRoot, 'storage.mjs')));
  const routines = await import(pathToFileURL(path.join(tempRoot, 'routines.mjs')));
  const adaptations = await import(pathToFileURL(path.join(tempRoot, 'exerciseAdaptations.mjs')));
  const search = await import(pathToFileURL(path.join(tempRoot, 'exerciseSearch.mjs')));
  const coachCues = await import(pathToFileURL(path.join(tempRoot, 'coachCues.mjs')));
  const skills = await import(pathToFileURL(path.join(tempRoot, 'skills.mjs')));
  const completedSession = (workoutId, week = 1, date = '2026-10-01T12:00:00.000Z') => ({
    workoutId,
    workoutName: programs.getWorkout(workoutId)?.name || workoutId,
    week,
    date,
    exercises: [{ sets: [{ completed: true, skipped: false }, { completed: true, skipped: false }] }],
  });

  // Home uses a plan-led recommendation: the weekday program remains the
  // default even if a previous scheduled workout was missed or completed out
  // of order. Rest days remain recovery by default and point to the next day.
  const mondayPlan = logic.getPlanLedWorkoutRecommendation('skill', new Date(2026, 9, 26, 12));
  assert.equal(mondayPlan.workoutId, 'push_a');
  assert.equal(mondayPlan.isRestDay, false);
  // The recommendation is schedule-derived, so a missed earlier weekday or
  // an out-of-order optional session cannot rewrite today's prescribed block.
  assert.equal(logic.getPlanLedWorkoutRecommendation('skill', new Date(2026, 9, 26, 12)).workoutId, 'push_a');
  const wednesdayPlan = logic.getPlanLedWorkoutRecommendation('skill', new Date(2026, 9, 28, 12));
  assert.equal(wednesdayPlan.isRestDay, true);
  assert.equal(wednesdayPlan.nextWorkoutId, 'legs_core');
  assert.equal(wednesdayPlan.nextWorkoutDay, 'Thursday');
  const hypertrophyTuesday = logic.getPlanLedWorkoutRecommendation('hypertrophy', new Date(2026, 9, 27, 12));
  assert.equal(hypertrophyTuesday.workoutId, 'upper_a');
  assert.equal(hypertrophyTuesday.isRestDay, false);

  // Library deduplication & visual pose coverage: zero duplicate IDs or names,
  // and every canonical exercise maps to a dedicated pose in ExerciseVisual.jsx.
  const libraryIds = programs.LIBRARY_EXERCISES.map((ex) => ex.id);
  const libraryNames = programs.LIBRARY_EXERCISES.map((ex) => ex.name.toLowerCase());
  assert.equal(libraryIds.length, new Set(libraryIds).size, 'LIBRARY_EXERCISES must not contain duplicate IDs');
  assert.equal(libraryNames.length, new Set(libraryNames).size, 'LIBRARY_EXERCISES must not contain duplicate names');
  const visualSource = await fs.readFile(path.resolve('src/components/ExerciseVisual.jsx'), 'utf8');
  const watermarkSection = visualSource.slice(visualSource.indexOf('export const WATERMARK_LAYOUTS'));
  for (const ex of programs.LIBRARY_EXERCISES) {
    assert.ok(ex.visualId, `Missing visualId on ${ex.id}`);
    assert.ok(
      new RegExp(`\\b${ex.visualId}\\s*:\\s*\\(`).test(visualSource),
      `Exercise ${ex.id} visualId "${ex.visualId}" must have a dedicated pose renderer in ExerciseVisual.jsx`,
    );
    assert.ok(
      new RegExp(`\\b${ex.visualId}\\s*:\\s*\\{`).test(watermarkSection),
      `Exercise ${ex.id} visualId "${ex.visualId}" must have an explicit watermark layout in WATERMARK_LAYOUTS`,
    );
  }

  // Time selection preserves the user's stated handstand / HSPU priorities,
  // scales skill blocks proportionally on short sessions, and lands accurately
  // on the chosen budget without skipping high-priority movements.
  const pushA = programs.getWorkout('push_a');
  const ten = logic.getExercisesForTimeBudget(pushA, 1, 10);
  const fifteen = logic.getExercisesForTimeBudget(pushA, 1, 15);
  const twentyFive = logic.getExercisesForTimeBudget(pushA, 1, 25);
  assert.deepEqual(ten, ['hs_freestanding']);
  assert.ok(fifteen.includes('hs_freestanding'));
  assert.ok(fifteen.includes('hspu_wall_chest'), '15-min Push A should scale handstand practice to fit priority HSPU work');
  assert.ok(twentyFive.includes('hs_freestanding'));
  assert.ok(twentyFive.includes('hspu_wall_chest'));
  assert.ok(logic.planWorkoutForTimeBudget(pushA, 1, 25).estimatedMinutes <= 25);

  // Full session accuracy across all built-in workouts and standard budgets:
  // warmup + workout + cooldown must never exceed the budget and must land
  // within 2 minutes of the user's chosen time (no 7-10 min under-fills).
  const defaultGear = storage.loadSettings().equipment;
  for (const [progId, prog] of Object.entries(programs.PROGRAMS)) {
    for (const workout of Object.values(prog.workouts)) {
      for (const budget of [15, 20, 30, 45, 60, 75, 90]) {
        const planned = routines.planSessionForTimeBudget(workout, 1, budget, { equipment: defaultGear, programId: progId });
        const totalEst = planned.warmupMinutes + planned.estimatedMinutes + planned.cooldownMinutes;
        assert.ok(
          totalEst <= budget,
          `${progId}/${workout.id} @ ${budget}m spilled over: ${totalEst}m`,
        );
        assert.ok(
          budget - totalEst <= 2,
          `${progId}/${workout.id} @ ${budget}m under-filled: ${totalEst}m (diff ${totalEst - budget}m)`,
        );
        assert.equal(planned.totalEstimatedMinutes, totalEst);
      }
    }
  }
  // Priority integrity on tight budgets: Push A @ 20m keeps HSPU over Ring Dips,
  // Legs+Core @ 30m includes leg work, and scaled practice duration propagates into buildSession.
  const pushA20 = routines.planSessionForTimeBudget(pushA, 1, 20, { equipment: defaultGear, programId: 'skill' });
  assert.ok(pushA20.exerciseIds.includes('hs_freestanding') && pushA20.exerciseIds.includes('hspu_wall_chest'));
  const legsCore30 = routines.planSessionForTimeBudget(programs.getWorkout('legs_core'), 1, 30, { equipment: defaultGear, programId: 'skill' });
  assert.ok(legsCore30.exerciseIds.includes('pistol_squat'), '30-min Legs + Core must include leg strength work');
  const pushA30 = routines.planSessionForTimeBudget(pushA, 1, 30, { equipment: defaultGear, programId: 'skill' });
  const builtPushA30 = logic.buildSession('push_a', 1, pushA30.mode, {
    programId: 'skill',
    exercisePlan: pushA30.exercisePlan,
    timeBudgetMin: 30,
    workoutBudgetMin: pushA30.workoutBudgetMin,
  });
  const hsItem = pushA30.exercisePlan.find((e) => e.id === 'hs_freestanding');
  assert.ok(hsItem?.durationMin && Number(hsItem.durationMin) < 12, '30-min Push A should scale handstand block');
  assert.equal(builtPushA30.exercises.find((e) => e.exerciseId === 'hs_freestanding')?.durationMin, hsItem.durationMin);

  // Edge-case resilience: invalid budgets, null workouts, and floor-only distinct fallbacks.
  for (const weirdBudget of [0, -10, Number.NaN, null, undefined, 999]) {
    const safePlan = routines.planSessionForTimeBudget(pushA, 1, weirdBudget, { equipment: defaultGear, programId: 'skill' });
    assert.ok(Number.isFinite(safePlan.totalEstimatedMinutes) && safePlan.totalEstimatedMinutes <= safePlan.totalBudgetMin);
    assert.ok(safePlan.exercisePlan.length >= 1);
  }
  const emptySafe = routines.planSessionForTimeBudget(null, 1, 45, { equipment: defaultGear });
  assert.deepEqual(emptySafe.exercisePlan, []);
  const floorPullB = routines.planSessionForTimeBudget(programs.getWorkout('pull_b'), 1, 45, { equipment: ['Floor'], programId: 'skill' });
  assert.equal(floorPullB.exerciseIds.length, new Set(floorPullB.exerciseIds).size);
  assert.ok(floorPullB.exerciseIds.length >= 3, 'Floor-only Pull B should pick distinct fallback movements');

  // Onboarding-generated / custom workouts with explicit prescriptions and custom IDs
  // must still scale smoothly up to 45, 60, 75, and 90 min when the athlete requests more time.
  const onboardingPush = {
    id: 'adapted_push_1',
    name: 'Push Strength',
    category: 'push',
    exercises: ['hspu_pike', 'ring_dips', 'pppu', 'deficit_pushup'],
    prescriptions: {
      hspu_pike: { sets: 3, restSec: 120 },
      ring_dips: { sets: 3, restSec: 120 },
      pppu: { sets: 3, restSec: 120 },
      deficit_pushup: { sets: 3, restSec: 90 },
    },
  };
  for (const b of [15, 20, 30, 45, 60, 75, 90]) {
    const p = routines.planSessionForTimeBudget(onboardingPush, 1, b, { equipment: defaultGear });
    const tot = p.warmupMinutes + p.estimatedMinutes + p.cooldownMinutes;
    assert.ok(tot <= b, `Onboarding push @ ${b}m spilled: ${tot}m`);
    assert.ok(b - tot <= 3, `Onboarding push @ ${b}m under-filled: ${tot}m (expected near ${b}m)`);
  }

  // The same planner drives the estimate and the session plan. Longer
  // budgets add useful volume without spilling over the selected duration.
  const forty = logic.planWorkoutForTimeBudget(pushA, 1, 40, { equipment: storage.loadSettings().equipment });
  const sixty = logic.planWorkoutForTimeBudget(pushA, 1, 60, { equipment: storage.loadSettings().equipment });
  assert.ok(forty.exercisePlan.length > 0);
  assert.ok(forty.estimatedMinutes <= 40);
  assert.ok(sixty.estimatedMinutes <= 60);
  assert.ok(sixty.estimatedMinutes > forty.estimatedMinutes);
  assert.ok(
    sixty.exercisePlan.length > forty.exercisePlan.length
      || sixty.exercisePlan.reduce((sum, item) => sum + item.sets, 0) > forty.exercisePlan.reduce((sum, item) => sum + item.sets, 0),
    'A longer budget should add exercises or sets',
  );

  // Personal pace comes from the time between logged sets (rest + next set).
  // Practice blocks keep their prescribed minutes and are never personalised.
  const stamped = (startMs, gapsSec) => {
    let at = startMs;
    return [{ completed: true, skipped: false, completedAt: at }, ...gapsSec.map((gap) => {
      at += gap * 1000;
      return { completed: true, skipped: false, completedAt: at };
    })];
  };
  const paceHistory = [
    { date: '2026-10-01', exercises: [{ exerciseId: 'hspu_wall_chest', sets: stamped(1e12, [150, 160, 170]) }] },
    { date: '2026-10-08', exercises: [{ exerciseId: 'hspu_wall_chest', sets: stamped(2e12, [140, 140, 2000]) }] },
  ];
  assert.deepEqual(logic.getPersonalExerciseSecondsPerSet('hspu_wall_chest', paceHistory), { seconds: 150, sampleCount: 2 });
  assert.equal(logic.getPersonalExerciseSecondsPerSet('hs_freestanding', paceHistory), null);
  const legacyHistory = [
    { date: '2026-10-01', exercises: [{ exerciseId: 'pa_hspu', durationMs: 480000, sets: [{ completed: true, skipped: false }, { completed: true, skipped: false }, { completed: true, skipped: false }, { completed: true, skipped: false }] }] },
  ];
  assert.deepEqual(logic.getPersonalExerciseSecondsPerSet('hspu_freestanding', legacyHistory), { seconds: 120, sampleCount: 1 });

  // A slower personal pace makes the same plan longer, so fewer things fit.
  const slowHistory = [1, 2, 3].map((n) => ({
    date: `2026-10-0${n}`,
    exercises: ['hspu_wall_chest', 'pl_tuck', 'ring_dips'].map((exerciseId, index) => ({
      exerciseId, sets: stamped(n * 1e11 + index * 1e9, [400, 400, 400]),
    })),
  }));
  const typical = logic.planWorkoutForTimeBudget(pushA, 1, 45, { equipment: storage.loadSettings().equipment });
  const slow = logic.planWorkoutForTimeBudget(pushA, 1, 45, { equipment: storage.loadSettings().equipment, sessions: slowHistory });
  assert.ok(slow.estimatedMinutes <= 45);
  assert.ok(
    slow.exercisePlan.reduce((sum, item) => sum + item.sets, 0) < typical.exercisePlan.reduce((sum, item) => sum + item.sets, 0),
    'A slower personal pace should leave room for fewer sets',
  );

  // Remaining time of a running session counts only open sets.
  const running = logic.buildSession('push_a', 1, 'full', { programId: 'skill', exerciseIds: ['hspu_wall_chest'] });
  const fresh = logic.estimateRemainingSessionSeconds(running);
  running.exercises[0].sets[0].completed = true;
  running.exercises[0].sets[1].completed = true;
  const later = logic.estimateRemainingSessionSeconds(running);
  assert.ok(fresh > later && later > 0);
  running.exercises[0].sets.forEach((set) => { set.completed = true; });
  assert.equal(logic.estimateRemainingSessionSeconds(running), 0);

  // The session budget covers warm-up + workout + cooldown.
  const session45 = routines.planSessionForTimeBudget(pushA, 1, 45, { equipment: storage.loadSettings().equipment });
  const warm = routines.routineMinutes(routines.getWarmupItems(session45.exerciseIds));
  const cool = routines.routineMinutes(routines.getCooldownItems(session45.exerciseIds));
  assert.ok(warm + session45.estimatedMinutes + cool <= 45, 'Warm-up + workout + cooldown must fit the chosen minutes');
  assert.ok(session45.workoutBudgetMin < 45);

  // Workout-specific RAMP warm-ups: distinct workouts receive distinct tailored
  // drills with phases and cues, adapt to available equipment, and slim down on short sessions.
  const fullGear = storage.loadSettings().equipment;
  const pushAWarmup = routines.getWarmupPlan(programs.getWorkout('push_a').exercises, { equipment: fullGear });
  const pushBWarmup = routines.getWarmupPlan(programs.getWorkout('push_b').exercises, { equipment: fullGear });
  const pullAWarmup = routines.getWarmupPlan(programs.getWorkout('pull_a').exercises, { equipment: fullGear });
  const pullBWarmup = routines.getWarmupPlan(programs.getWorkout('pull_b').exercises, { equipment: fullGear });
  const lowerAWarmup = routines.getWarmupPlan(programs.getWorkout('lower_a').exercises, { equipment: fullGear });
  const lowerBWarmup = routines.getWarmupPlan(programs.getWorkout('lower_b').exercises, { equipment: fullGear });
  const legsCoreWarmup = routines.getWarmupPlan(programs.getWorkout('legs_core').exercises, { equipment: fullGear });
  const upperAWarmup = routines.getWarmupPlan(programs.getWorkout('upper_a').exercises, { equipment: fullGear });
  const upperBWarmup = routines.getWarmupPlan(programs.getWorkout('upper_b').exercises, { equipment: fullGear });

  const allWorkoutWarmups = [
    pushAWarmup, pushBWarmup, pullAWarmup, pullBWarmup,
    legsCoreWarmup, upperAWarmup, upperBWarmup, lowerAWarmup, lowerBWarmup,
  ];
  for (const plan of allWorkoutWarmups) {
    assert.ok(plan.focus && plan.focus.length > 5, 'Every warm-up needs a clear focus summary');
    assert.ok(plan.items.length >= 4 && plan.items.length <= 6, `Warm-up should stay focused (4–6 drills), got ${plan.items.length}`);
    assert.ok(plan.items.every((item) => item.phase && item.cue && item.detail), 'Every warm-up drill needs phase, cue, and detail');
  }
  assert.notEqual(pushAWarmup.focus, pushBWarmup.focus, 'Push A and Push B should get distinct warm-up focuses');
  assert.notEqual(pullAWarmup.focus, pullBWarmup.focus, 'Pull A (muscle-up) and Pull B (weighted pull) should get distinct warm-up focuses');
  assert.notEqual(lowerAWarmup.focus, lowerBWarmup.focus, 'Lower A (quad/hang) and Lower B (RDL/L-sit) should get distinct warm-up focuses');
  assert.notEqual(upperAWarmup.focus, upperBWarmup.focus, 'Upper A and Upper B should get distinct warm-up focuses');
  assert.ok(
    pullAWarmup.items.some((item) => /explosive|transition|false-grip/i.test(`${item.name} ${item.cue}`)),
    'Pull A warm-up should prepare muscle-up transitions and explosive pulls',
  );
  assert.ok(
    lowerBWarmup.items.some((item) => /hamstring|hinge/i.test(`${item.name} ${item.cue}`)),
    'Lower B warm-up should prepare hip-hinge and hamstring work for RDLs',
  );
  const handstandOnlyWarmup = routines.getWarmupPlan(['hs_freestanding'], { equipment: fullGear });
  assert.ok(handstandOnlyWarmup.items.length <= 4, 'Compact 1-exercise session should produce a compact warm-up');
  assert.match(handstandOnlyWarmup.focus, /Handstand/i);
  const floorOnlyPullWarmup = routines.getWarmupPlan(programs.getWorkout('pull_a').exercises, { equipment: ['Floor'] });
  assert.ok(
    floorOnlyPullWarmup.items.every((item) => !/\bband\b|\bbar\b|\bring/i.test(item.name)),
    'Floor-only warm-ups must not prescribe band, bar, or ring drills',
  );
  assert.deepEqual(routines.parseTimerSpec({ detail: '30s / side' }), { seconds: 30, sides: 2 });
  assert.deepEqual(routines.parseTimerSpec({ detail: '60s', durationSec: 60 }), { seconds: 60, sides: 1 });

  // Records rank load first, then reps; a logged 0 kg never hides reps.
  // Legacy duplicate IDs (pa_ringdips + h_ring_dip) merge cleanly into canonical ring_dips.
  const prHistory = [
    {
      date: '2026-10-01T12:00:00.000Z',
      exercises: [{ exerciseId: 'pa_ringdips', sets: [
        { completed: true, skipped: false, actualReps: 12, weight: 0 },
        { completed: true, skipped: false, actualReps: 9, weight: 0 },
      ] }],
    },
    {
      date: '2026-10-05T12:00:00.000Z',
      exercises: [{ exerciseId: 'h_ring_dip', sets: [
        { completed: true, skipped: false, actualReps: 10, weight: 0 },
      ] }],
    },
  ];
  const mergedPrs = logic.getAllPersonalRecords(prHistory);
  assert.equal(mergedPrs.length, 1);
  assert.equal(mergedPrs[0].exerciseId, 'ring_dips');
  assert.equal(mergedPrs[0].record.label, '12 reps');

  const weightedId = Object.values(programs.PROGRAMS)
    .flatMap((program) => Object.values(program.workouts).flatMap((workout) => workout.exercises))
    .find((id) => programs.getExercise(id)?.type === 'weighted');
  assert.ok(weightedId, 'Program needs a weighted exercise for this check');
  const weightedPr = logic.getPersonalRecord(weightedId, [{
    date: '2026-10-01T12:00:00.000Z',
    exercises: [{ exerciseId: weightedId, sets: [
      { completed: true, skipped: false, actualReps: 3, weight: 10 },
      { completed: true, skipped: false, actualReps: 8, weight: 10 },
    ] }],
  }]);
  assert.equal(weightedPr.label, '+10 kg × 8');

  // Double progression. Week 1 is a normal accumulation week.
  const recent = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString();
  const dips = programs.getExercise('ring_dips');
  const [dipLo, dipHi] = dips.targetReps;
  const dipSession = (reps, extra = {}) => [{
    date: recent(3),
    exercises: [{ exerciseId: 'ring_dips', sets: reps.map((actualReps) => ({ completed: true, skipped: false, actualReps, ...extra })) }],
  }];
  // One set at the top is not enough to progress any more.
  const oneTop = logic.getRepRecommendation('ring_dips', dipSession([dipHi, dipLo, dipLo]), 1, 'skill');
  assert.ok(!/Every set/.test(oneTop.text), oneTop.text);
  assert.deepEqual(oneTop.targets, [dipHi, dipLo + 1, dipLo + 1]);
  // Every set at the top with effort to spare progresses.
  const allTop = logic.getRepRecommendation('ring_dips', dipSession([dipHi, dipHi, dipHi]), 1, 'skill');
  assert.match(allTop.text, /Every set/);
  // Every set at the top but at RPE 10 does not.
  const maxed = logic.getRepRecommendation('ring_dips', dipSession([dipHi, dipHi, dipHi], { rpe: '10' }), 1, 'skill');
  assert.ok(!/Every set/.test(maxed.text), maxed.text);
  // A long break repeats the last numbers first.
  const stale = logic.getRepRecommendation('ring_dips', [{ ...dipSession([dipHi, dipHi, dipHi])[0], date: recent(30) }], 1, 'skill');
  assert.match(stale.text, /days since last time/);

  // Progression groups: multi-session hysteresis prevents single-session knee-jerk swaps.
  // 1 clean top session asks to confirm once more; 2 consecutive clean top sessions advance.
  const flTier = programs.getExercise('fl_adv_tuck');
  const [flLo, flHi] = flTier.targetSec;
  const flOneTop = [{
    date: recent(2),
    exercises: [{ exerciseId: 'fl_adv_tuck', sets: [flHi, flHi, flHi].map((actualSec) => ({ completed: true, skipped: false, actualSec })) }],
  }];
  const flConfirm = logic.getRepRecommendation('fl_adv_tuck', flOneTop, 1, 'skill');
  assert.equal(flConfirm.action, 'confirm');
  assert.equal(flConfirm.nextExerciseId, undefined);
  assert.match(flConfirm.text, /Straddle Front Lever/);

  const flTwoTop = [
    {
      date: recent(5),
      exercises: [{ exerciseId: 'fl_adv_tuck', sets: [flHi, flHi, flHi].map((actualSec) => ({ completed: true, skipped: false, actualSec })) }],
    },
    ...flOneTop,
  ];
  const flRec = logic.getRepRecommendation('fl_adv_tuck', flTwoTop, 1, 'skill');
  assert.equal(flRec.action, 'advance');
  assert.equal(flRec.nextExerciseId, 'fl_straddle');
  assert.match(flRec.text, /Straddle Front Lever/);

  // Isolated off day protection: 1 bad session after a solid baseline holds instead of regressing;
  // 2 consecutive short sessions trigger a clean step back.
  const flIsolatedDip = [
    {
      date: recent(6),
      exercises: [{ exerciseId: 'fl_adv_tuck', sets: [flLo + 2, flLo + 2, flLo + 2].map((actualSec) => ({ completed: true, skipped: false, actualSec })) }],
    },
    {
      date: recent(2),
      exercises: [{ exerciseId: 'fl_adv_tuck', sets: [Math.max(1, flLo - 2), Math.max(1, flLo - 2), Math.max(1, flLo - 3)].map((actualSec) => ({ completed: true, skipped: false, actualSec })) }],
    },
  ];
  const flDipRec = logic.getRepRecommendation('fl_adv_tuck', flIsolatedDip, 1, 'skill');
  assert.equal(flDipRec.action, 'hold', 'Single off day must hold proven baseline instead of regressing');
  assert.equal(flDipRec.prevExerciseId, undefined, 'Single off day must not suggest swapping down an exercise');
  assert.deepEqual(flDipRec.targets, [flLo + 2, flLo + 2, flLo + 2], 'Single off day must preserve prior solid baseline');

  const flTwoShort = [
    ...flIsolatedDip,
    {
      date: recent(1),
      exercises: [{ exerciseId: 'fl_adv_tuck', sets: [Math.max(1, flLo - 2), Math.max(1, flLo - 2), Math.max(1, flLo - 3)].map((actualSec) => ({ completed: true, skipped: false, actualSec })) }],
    },
  ];
  const flRegressRec = logic.getRepRecommendation('fl_adv_tuck', flTwoShort, 1, 'skill');
  assert.equal(flRegressRec.action, 'regress', '2 consecutive short sessions should recommend stepping back');
  assert.equal(flRegressRec.prevExerciseId, 'fl_tuck');
  // Skill / prehab practice has no rep advice.
  assert.equal(logic.getRepRecommendation('hs_freestanding', paceHistory, 1, 'skill'), null);

  // A floor-only travel setup should never receive movements that still
  // require unavailable gear. Alternative resolution must also avoid duplicate
  // substitute movements when multiple originals map to the same fallback.
  const allScheduledExerciseIds = [...new Set(Object.values(programs.PROGRAMS)
    .flatMap((program) => Object.values(program.workouts).flatMap((workout) => workout.exercises)))];
  for (const exerciseId of allScheduledExerciseIds) {
    const alternatives = adaptations.getExerciseAlternativeIds(exerciseId);
    assert.ok(alternatives.length > 0, `Missing alternatives for ${exerciseId}`);
    assert.ok(alternatives.every((alternativeId) => programs.getExercise(alternativeId)), `Unresolved alternative for ${exerciseId}`);
  }

  const customFloorPlan = logic.getEquipmentCompatibleExercisePlan(
    ['ring_dips', 'pl_tuck', 'hs_freestanding', 'pppu', 'deficit_pushup'],
    ['Floor'],
    'full',
    1,
  );
  assert.ok(customFloorPlan.every((item) => adaptations.isExerciseEquipmentAvailable(item.id, ['Floor'])));
  assert.equal(customFloorPlan.length, new Set(customFloorPlan.map((item) => item.id)).size);
  assert.deepEqual(customFloorPlan.map((item) => item.id), [
    'close_grip_pushup',
    'pl_lean',
    'hs_freestanding',
    'pppu',
    'archer_pushup',
  ]);

  const pullB = programs.getWorkout('pull_b');
  const floorOnly = logic.planWorkoutForTimeBudget(pullB, 1, 60, { equipment: ['Floor'] });
  assert.ok(floorOnly.exercisePlan.length > 0);
  assert.equal(floorOnly.exerciseIds.length, new Set(floorOnly.exerciseIds).size);
  assert.ok(floorOnly.exercisePlan.every((item) => adaptations.isExerciseEquipmentAvailable(item.id, ['Floor'])));
  assert.ok(floorOnly.exerciseIds.includes('prone_lat_hold'));

  // Planned substitutions retain the source movement for future variation
  // choices, while the session uses the alternative's actual training model.
  const substituted = logic.buildSession('push_a', 1, 'full', {
    programId: 'skill',
    exercisePlan: [{ id: 'pl_lean', originalId: 'pl_tuck', sets: 2 }],
    timeBudgetMin: 40,
  });
  assert.equal(substituted.exercises[0].exerciseId, 'pl_lean');
  assert.equal(substituted.exercises[0].originalId, 'pl_tuck');
  assert.equal(substituted.exercises[0].sets.length, 2);

  // Progress records and notable-improvement summaries must include the
  // actual alternative movement performed, and normalize legacy IDs cleanly.
  const alternativeHistory = [
    {
      workoutId: 'push_a',
      programId: 'skill',
      week: 1,
      date: '2026-10-01T12:00:00.000Z',
      exercises: [{
        exerciseId: 'alt_planche_lean_floor',
        sets: [{ completed: true, skipped: false, actualSec: 8 }],
      }],
    },
    {
      workoutId: 'push_a',
      programId: 'skill',
      week: 1,
      date: '2026-10-08T12:00:00.000Z',
      exercises: [{
        exerciseId: 'pl_lean',
        sets: [{ completed: true, skipped: false, actualSec: 15 }],
      }],
    },
  ];
  const alternativeRecord = logic.getAllPersonalRecords(alternativeHistory)
    .find((record) => record.exerciseId === 'pl_lean');
  assert.equal(alternativeRecord?.record.value, 15);
  const alternativeImprovement = logic.getProgramImprovements(alternativeHistory, 'skill')
    .find((item) => item.exerciseId === 'pl_lean');
  assert.deepEqual(
    { from: alternativeImprovement?.from, to: alternativeImprovement?.to, delta: alternativeImprovement?.delta },
    { from: 8, to: 15, delta: 7 },
  );

  // Changing one exercise's load updates every pending set but preserves
  // completed history and can still edit an already-completed set alone.
  const weightedEntry = {
    sets: [
      { completed: true, skipped: false, weight: 5 },
      { completed: false, skipped: false, weight: null },
      { completed: false, skipped: false, weight: null },
    ],
  };
  const loadedEntry = logic.applyLoadToExerciseSets(weightedEntry, 1, 10);
  assert.deepEqual(loadedEntry.sets.map((set) => set.weight), [5, 10, 10]);
  const editedCompleted = logic.applyLoadToExerciseSets(loadedEntry, 0, 7);
  assert.deepEqual(editedCompleted.sets.map((set) => set.weight), [7, 10, 10]);

  // Short mode trims one working set (except skill/prehab) while preserving
  // the normal exercise definition and target values.
  const shortSession = logic.buildSession('push_a', 1, 'quick', {
    exerciseIds: ['hspu_wall_chest'],
    timeBudgetMin: 25,
  });
  assert.equal(shortSession.exercises[0].sets.length, 3);
  assert.equal(shortSession.timeBudgetMin, 25);
  assert.equal(shortSession.dayLabel, 'MON');
  const tenMinuteSession = logic.buildSession('push_a', 1, 'extremely_short', {
    exerciseIds: ten,
    timeBudgetMin: 10,
  });
  assert.equal(tenMinuteSession.exercises[0].durationMin, '10');

  // 60% of distinct weekly workouts advances the cycle; each workout needs
  // at least two completed sets. Repeats, partial and skipped sessions do not count.
  storage.saveCurrentWeek(1, 'skill');
  const repeatedOnly = [completedSession('push_a'), completedSession('push_a'), completedSession('push_a')];
  assert.equal(logic.maybeAdvanceWeek(repeatedOnly, 'skill').advanced, false);
  const skippedOnly = [{ ...completedSession('pull_a'), exercises: [{ sets: [{ completed: true, skipped: true }, { completed: true, skipped: true }] }] }];
  assert.equal(logic.maybeAdvanceWeek(skippedOnly, 'skill').advanced, false);
  const partialOnly = [{ ...completedSession('pull_a'), exercises: [{ sets: [{ completed: true, skipped: false }] }] }];
  assert.equal(logic.maybeAdvanceWeek(partialOnly, 'skill').advanced, false);
  const twoPatterns = [completedSession('push_a'), completedSession('pull_a')];
  assert.equal(logic.maybeAdvanceWeek(twoPatterns, 'skill').advanced, false);
  const noPullPattern = [completedSession('push_a'), completedSession('push_b'), completedSession('legs_core')];
  assert.equal(logic.maybeAdvanceWeek(noPullPattern, 'skill').advanced, false);
  const varied = [completedSession('push_a'), completedSession('pull_a'), completedSession('legs_core')];
  const advance = logic.maybeAdvanceWeek(varied, 'skill');
  assert.equal(advance.advanced, true);
  assert.equal(advance.week, 2);
  const consistency = logic.getCycleConsistency(varied, 1, 'skill');
  assert.equal(consistency.byWeek[0].completed, 3);

  const weekEight = [
    completedSession('push_a', 8),
    completedSession('pull_a', 8),
    completedSession('legs_core', 8),
  ];
  assert.equal(logic.getPhaseCompletion(weekEight, 8, 'skill').complete, true);
  assert.equal(logic.getRequiredWorkoutsPerWeek('hypertrophy'), 3);
  // The cycle-aware filter must be at Week 8 before checking Week 8 history.
  storage.saveCurrentWeek(8, 'hypertrophy');
  assert.equal(logic.getPhaseCompletion([completedSession('upper_a', 8), completedSession('upper_b', 8), completedSession('lower_a', 8)], 8, 'hypertrophy').complete, true);
  assert.equal(logic.getPhaseCompletion([completedSession('upper_a', 8), completedSession('upper_b', 8)], 8, 'hypertrophy'), null);

  // Legacy history without a saved cycle-start timestamp should still
  // detect a week-number rollover and keep the previous cycle out of charts.
  storage.saveProgramCycleStarts({});
  storage.saveCurrentWeek(1, 'skill');
  const legacyCycles = [
    completedSession('push_a', 7, '2026-08-01T12:00:00.000Z'),
    completedSession('pull_a', 8, '2026-08-08T12:00:00.000Z'),
    completedSession('push_a', 1, '2026-08-15T12:00:00.000Z'),
    completedSession('pull_a', 1, '2026-08-16T12:00:00.000Z'),
  ];
  assert.deepEqual(logic.getCurrentCycleSessions(legacyCycles, 'skill').map((session) => session.week), [1, 1]);
  assert.equal(logic.getCycleWeeks(legacyCycles, 1, 'skill')[7].sets, 0);
  assert.equal(logic.getCycleConsistency(legacyCycles, 1, 'skill').byWeek[7].completed, 0);
  const waitingForWeekOne = [
    completedSession('push_a', 7, '2026-07-25T12:00:00.000Z'),
    completedSession('pull_a', 8, '2026-08-01T12:00:00.000Z'),
  ];
  assert.equal(logic.getCurrentCycleSessions(waitingForWeekOne, 'skill').length, 0);

  // Starting a new cycle isolates same-numbered weeks from previous cycles,
  // including cycle-specific progress tracking.
  storage.startNewCycle('skill');
  assert.equal(logic.getCurrentCycleSessions(varied, 'skill').length, 0);
  const afterRestart = [
    completedSession('push_a', 1, new Date(Date.now() + 1000).toISOString()),
  ];
  assert.equal(logic.maybeAdvanceWeek([...varied, ...afterRestart], 'skill').advanced, false);
  const currentCycleSessions = [
    ...afterRestart,
    completedSession('pull_a', 1, new Date(Date.now() + 2000).toISOString()),
    completedSession('legs_core', 1, new Date(Date.now() + 3000).toISOString()),
  ];
  assert.equal(logic.maybeAdvanceWeek([...varied, ...currentCycleSessions], 'skill').advanced, true);

  // One clock for workout, dock strip and Home: a short hop away keeps
  // counting, a long absence (app closed) stops at the last sign of life.
  const t = 1_800_000_000_000;
  const live = { activeMs: 60_000, resumeAt: t, lastActivityAt: t + 120_000, paused: false };
  assert.equal(storage.getSessionElapsedMs(live, t + 300_000), 360_000);
  assert.equal(storage.getSessionElapsedMs(live, t + 120_000 + storage.AWAY_MS + 1), 180_000);
  assert.equal(storage.getSessionElapsedMs({ ...live, paused: true }, t + 300_000), 60_000);

  // Post-set form & tendon tags: deduplicate and preserve canonical SET_TAGS order.
  const collectedTags = logic.collectExerciseSetTags([
    { completed: true, skipped: false, tags: ['wrist', 'clean'] },
    { completed: true, skipped: false, tags: ['clean', 'elbow'] },
  ]);
  assert.deepEqual(collectedTags.map((tag) => tag.id), ['clean', 'wrist', 'elbow']);

  // Balance & tendon insights: push-heavy window raises caution + finisher,
  // respects equipment constraints, and surfaces repeated tendon flags.
  const pushHeavySessions = [
    {
      date: recent(2),
      exercises: [
        {
          exerciseId: 'ring_dips',
          sets: [
            { completed: true, skipped: false, actualReps: 8, tags: ['wrist'] },
            { completed: true, skipped: false, actualReps: 8, tags: ['wrist'] },
            { completed: true, skipped: false, actualReps: 8 },
            { completed: true, skipped: false, actualReps: 8 },
          ],
        },
        {
          exerciseId: 'hspu_wall_chest',
          sets: [
            { completed: true, skipped: false, actualReps: 5 },
            { completed: true, skipped: false, actualReps: 5 },
            { completed: true, skipped: false, actualReps: 5 },
            { completed: true, skipped: false, actualReps: 5 },
          ],
        },
        {
          exerciseId: 'pullup',
          sets: [
            { completed: true, skipped: false, actualReps: 8 },
            { completed: true, skipped: false, actualReps: 8 },
          ],
        },
      ],
    },
  ];
  const fullGearInsights = logic.getBalanceInsights(pushHeavySessions, {
    equipment: storage.loadSettings().equipment,
  });
  assert.equal(fullGearInsights.status, 'caution');
  assert.ok(fullGearInsights.alerts.some((alert) => alert.id === 'push_heavy'));
  assert.ok(fullGearInsights.alerts.some((alert) => alert.id === 'tendon_wrist'));
  assert.deepEqual(
    fullGearInsights.tendonSignals.find((signal) => signal.id === 'wrist')?.count,
    2,
  );
  assert.ok(fullGearInsights.recommendedFinisher?.exercise?.id);
  assert.ok(
    adaptations.isExerciseEquipmentAvailable(
      fullGearInsights.recommendedFinisher.exercise.id,
      storage.loadSettings().equipment,
    ),
  );

  const floorOnlyInsights = logic.getBalanceInsights(pushHeavySessions, {
    equipment: ['Floor'],
  });
  assert.ok(floorOnlyInsights.recommendedFinisher?.exercise?.id);
  assert.ok(
    adaptations.isExerciseEquipmentAvailable(
      floorOnlyInsights.recommendedFinisher.exercise.id,
      ['Floor'],
    ),
    'Recommended finisher must respect floor-only equipment',
  );

  // Finisher builder produces a 1-set prehab block or 2-set accessory block with tags array.
  const prehabFinisher = logic.buildFinisherExerciseEntry(programs.getExercise('wrist_prehab'));
  assert.equal(prehabFinisher.isFinisher, true);
  assert.equal(prehabFinisher.sets.length, 1);
  assert.deepEqual(prehabFinisher.sets[0].tags, []);
  const accessoryFinisher = logic.buildFinisherExerciseEntry(programs.getExercise('prone_w_raise'));
  assert.equal(accessoryFinisher.isFinisher, true);
  assert.equal(accessoryFinisher.sets.length, 2);
  assert.deepEqual(accessoryFinisher.sets[0].tags, []);

  // 2-frame pose transitions: dynamic poses have Start frames while pure isometrics stay static.
  const startFramesStart = visualSource.indexOf('export const POSE_START_FRAMES');
  const startFramesEnd = visualSource.indexOf('export const WATERMARK_LAYOUTS');
  assert.ok(startFramesStart > 0 && startFramesEnd > startFramesStart, 'POSE_START_FRAMES block must exist');
  const startFramesSection = visualSource.slice(startFramesStart, startFramesEnd);
  for (const dynamicPose of ['pushup', 'pullup', 'pistol', 'hspu_pike', 'wall_slide']) {
    assert.ok(
      new RegExp(`\\b${dynamicPose}\\s*:\\s*\\(`).test(startFramesSection),
      `Dynamic pose "${dynamicPose}" must have a Start frame in POSE_START_FRAMES`,
    );
  }
  for (const staticPose of ['hs_freestanding', 'pl_full', 'fl_full', 'lsit_full', 'hollow']) {
    assert.ok(
      !new RegExp(`\\b${staticPose}\\s*:\\s*\\(`).test(startFramesSection),
      `Static isometric pose "${staticPose}" must remain static and omitted from POSE_START_FRAMES`,
    );
  }

  // Progress visual analytics helpers: training heatmap, muscle-zone body map load, and bodyweight trend.
  const fixedNow = new Date(2026, 9, 14, 15, 0, 0).getTime(); // Wed Oct 14, 2026
  const dayIso = (daysAgo) => new Date(fixedNow - daysAgo * 86400000).toISOString();
  const heatmapSessions = [
    {
      date: dayIso(0),
      exercises: [{ exerciseId: 'ring_dips', sets: Array.from({ length: 14 }, () => ({ completed: true, skipped: false })) }],
    },
    {
      date: dayIso(1),
      exercises: [{ exerciseId: 'weighted_pullup', sets: Array.from({ length: 6 }, () => ({ completed: true, skipped: false })) }],
    },
    {
      date: dayIso(2),
      exercises: [{ exerciseId: 'pistol_squat', sets: Array.from({ length: 4 }, () => ({ completed: true, skipped: false })) }],
    },
  ];
  const heatmap = logic.getTrainingHeatmap(heatmapSessions, { weeks: 10, nowMs: fixedNow });
  assert.equal(heatmap.weeks.length, 10);
  assert.equal(heatmap.days.length, 70);
  assert.equal(heatmap.activeDays, 3);
  assert.equal(heatmap.currentStreak, 3);
  assert.equal(heatmap.longestStreak, 3);
  assert.equal(heatmap.days.find((d) => d.isToday)?.intensity, 3);

  const zoneLoad = logic.getMuscleZoneLoad([
    {
      date: dayIso(1),
      exercises: [
        { exerciseId: 'hs_freestanding', sets: [{ completed: true, skipped: false, tags: ['wrist'] }, { completed: true, skipped: false }] },
        { exerciseId: 'ring_dips', sets: [{ completed: true, skipped: false }, { completed: true, skipped: false }] },
        { exerciseId: 'weighted_pullup', sets: [{ completed: true, skipped: false }, { completed: true, skipped: false }] },
      ],
    },
  ], { windowDays: 14, nowMs: fixedNow });
  assert.equal(zoneLoad.byCat.push, 2);
  assert.equal(zoneLoad.byCat.pull, 2);
  assert.equal(zoneLoad.intensity.push, 1);
  assert.equal(zoneLoad.tendonFlags.wrist, 1);

  const bwSeries = logic.getBodyweightSeries([
    { id: '1', date: dayIso(10), weightKg: 70 },
    { id: '2', date: dayIso(5), weightKg: 71 },
    { id: '3', date: dayIso(1), weightKg: 72 },
  ], { unit: 'kg', range: '30d', windowSize: 3, nowMs: fixedNow });
  assert.equal(bwSeries.points.length, 3);
  assert.equal(bwSeries.latest.value, 72);
  assert.equal(bwSeries.latest.avg, 71);
  assert.equal(bwSeries.delta, 1);
  assert.equal(bwSeries.min, 70);
  assert.equal(bwSeries.max, 72);

  // ── Task 1: Hierarchical Personal Pace & Tight 15-min Session Planning ──
  const fastStrengthHistory = [1, 2, 3].map((n) => ({
    date: recent(n * 3),
    exercises: [
      { exerciseId: 'ring_dips', sets: stamped(n * 1e11, [75, 75, 75]) },
      { exerciseId: 'bodyweight_pullup', sets: stamped(n * 1e11 + 310000, [80, 80, 80]) },
    ],
  }));
  const paceProfile = logic.getPersonalPaceProfile(fastStrengthHistory);
  assert.ok(paceProfile.globalRatio < 0.9, 'Fast logger should produce a personal pace ratio < 0.9');
  assert.ok(paceProfile.transitionSec >= 20 && paceProfile.transitionSec <= 120, 'Learned transition time should stay within sane bounds');
  // Unseen exercise in the same movement tier borrows blended personal ratio rather than pure static default.
  const unseenPace = logic.getBlendedExercisePace(programs.getExercise('archer_pushup'), Infinity, fastStrengthHistory);
  assert.ok(unseenPace.source === 'tier' || unseenPace.source === 'global');
  assert.ok(unseenPace.cycleSec < logic.estimateSetSeconds(programs.getExercise('archer_pushup')) + (programs.getExercise('archer_pushup').restSec || 90));

  // 15-minute session includes contextual warm-up and fits within the budget without spilling.
  const session15 = routines.planSessionForTimeBudget(programs.getWorkout('upper_a'), 1, 15, {
    equipment: storage.loadSettings().equipment,
    sessions: fastStrengthHistory,
  });
  assert.ok(session15.warmupMinutes >= 3 && session15.warmupMinutes <= 5);
  assert.equal(session15.includeCooldown, false, 'Tight 15-min sessions omit cooldown from the budget');
  assert.ok(session15.exercisePlan.length >= 1);
  assert.ok(session15.totalEstimatedMinutes <= 16, `15-min session total (${session15.totalEstimatedMinutes}m) should fit cleanly`);

  // ── Task 1 & 2: Plateau detection, drop-off rest coaching, and Live Target Context ──
  const plateauHistory = [1, 4, 7].map((daysAgo) => ({
    date: recent(daysAgo),
    exercises: [{
      exerciseId: 'bodyweight_pullup',
      sets: [7, 7, 7].map((actualReps) => ({ completed: true, skipped: false, actualReps })),
    }],
  }));
  const plateauRec = logic.getRepRecommendation('bodyweight_pullup', plateauHistory, 1, 'skill');
  assert.equal(plateauRec.plateau, true, '3 flat sessions should trigger plateau detection');
  assert.match(plateauRec.headline, /Plateau/i);
  assert.ok(plateauRec.suggestedRestSec >= 150, 'High-CNS pull-up plateau should suggest extended rest');

  const dropOffHistory = [{
    date: recent(2),
    exercises: [{
      exerciseId: 'hspu_wall_chest',
      sets: [6, 3, 2].map((actualReps) => ({ completed: true, skipped: false, actualReps })),
    }],
  }];
  const dropOffRec = logic.getRepRecommendation('hspu_wall_chest', dropOffHistory, 1, 'skill');
  assert.ok(dropOffRec.suggestedRestSec >= 180, 'Sharp drop-off on HSPU should suggest 3+ min rest');

  const targetCtx = logic.getSetTargetContext(
    programs.getExercise('bodyweight_pullup'),
    0,
    plateauRec,
    plateauHistory[0].exercises[0].sets,
    null,
  );
  assert.equal(targetCtx.lastValue, 7);
  assert.ok(targetCtx.activeTarget >= 7);
  const adjustedCtx = logic.getSetTargetContext(
    programs.getExercise('bodyweight_pullup'),
    0,
    plateauRec,
    plateauHistory[0].exercises[0].sets,
    9,
  );
  assert.equal(adjustedCtx.activeTarget, 9);
  assert.equal(adjustedCtx.isAdjusted, true);

  // Structured Coach Cues exist for every exercise in the library.
  for (const ex of programs.LIBRARY_EXERCISES) {
    const cue = coachCues.getStructuredCoachCue(ex);
    assert.ok(cue.setup.length >= 2, `Missing setup cues for ${ex.id}`);
    assert.ok(cue.mistakes.length >= 1, `Missing mistake cues for ${ex.id}`);
    assert.ok(cue.tempo && cue.tempo.length > 5, `Missing tempo cue for ${ex.id}`);
  }

  // ── Task 3: Normalized, Fuzzy & Acronym Exercise Search ──
  const lib = programs.LIBRARY_EXERCISES;
  for (const q of ['pull up', 'pull-up', 'pullup', 'PULL UP']) {
    const hits = search.searchExercises(lib, q);
    assert.ok(hits.some((e) => e.id === 'bodyweight_pullup'), `"${q}" must match bodyweight_pullup`);
    assert.ok(hits.some((e) => e.id === 'door_pullup'), `"${q}" must match door_pullup`);
  }
  const hspuHits = search.searchExercises(lib, 'HSPU');
  assert.ok(hspuHits.length > 0 && /hspu|handstand|pike/i.test(hspuHits[0].name), 'HSPU acronym must rank HSPU / Handstand Push-Up matches first');
  const pullCategoryHits = search.searchExercises(lib, '', { category: 'pull' });
  assert.ok(pullCategoryHits.length > 0 && pullCategoryHits.every((e) => e.category === 'pull'), 'Category filter must scope results cleanly');
  const lsitHits = search.searchExercises(lib, 'Lsit');
  assert.ok(lsitHits.some((e) => /l-sit/i.test(e.name)), 'Lsit without hyphen must match L-Sit exercises');
  const doorPullHits = search.searchExercises(lib, 'door pull');
  assert.equal(doorPullHits[0]?.id, 'door_pullup', '"door pull" must rank Door Pull-Ups #1');

  // ── Task 4: Door Pull-Up Independent Tracking (Never Skew Bar Pull-Up Stats) ──
  assert.equal(programs.normalizeExerciseId('door_pullup'), 'door_pullup');
  assert.equal(programs.normalizeExerciseId('towel_pullup'), 'towel_pullup');
  assert.equal(programs.normalizeExerciseId('bodyweight_pullup'), 'bodyweight_pullup');
  const doorOnlyHistory = [{
    date: recent(1),
    exercises: [{
      exerciseId: 'door_pullup',
      sets: [5, 5, 4].map((actualReps) => ({ completed: true, skipped: false, actualReps })),
    }],
  }];
  assert.equal(logic.getPersonalRecord('door_pullup', doorOnlyHistory)?.label, '5 reps');
  assert.equal(logic.getPersonalRecord('bodyweight_pullup', doorOnlyHistory), null, 'Door Pull-Up logs must NOT pollute Bar Pull-Up PRs');

  // ── Task 5: Contextual 3-5 min Warm-Up for Door Pull-Ups & No Awkward Filler Drills ──
  const doorWarmup = routines.getWarmupPlan(['door_pullup', 'pike_pushup_floor', 'cossack_squat'], {
    equipment: ['Door / doorframe', 'Wall', 'Floor'],
  });
  assert.ok(doorWarmup.minutes >= 3 && doorWarmup.minutes <= 5, `Warm-up should stay 3-5 min, got ${doorWarmup.minutes}`);
  assert.ok(
    doorWarmup.items.every((item) => !/swimmers|reverse-table|straight-arm elbow leans/i.test(item.name)),
    'Awkward legacy filler drills must not appear in warm-ups',
  );

  // ── Same-difficulty alternatives & bespoke step-by-step How-to cues ──
  for (const ex of programs.LIBRARY_EXERCISES) {
    const cue = coachCues.getStructuredCoachCue(ex);
    assert.ok(Array.isArray(cue.steps) && cue.steps.length >= 2, `Missing step-by-step How-to cues for ${ex.id}`);
    const alts = programs.getCategorizedAlternatives(ex.id, ['Floor', 'Rings', 'Pull-up bar', 'Parallettes', 'Door / doorframe', 'Bench / stable chair']);
    const totalOptions = alts.sameDifficulty.length + alts.progressionGroup.length + alts.easier.length + alts.harder.length;
    assert.ok(totalOptions >= 2, `Exercise ${ex.id} must offer multiple alternatives`);
  }
  const pullupAlts = programs.getCategorizedAlternatives('bodyweight_pullup', ['Floor', 'Door / doorframe', 'Pull-up bar', 'Rings']);
  assert.ok(
    pullupAlts.sameDifficulty.some((item) => item.exercise.id === 'door_pullup'),
    'Pull-ups must surface Door Pull-Ups as a same-difficulty alternative',
  );
  const ringDipAlts = programs.getCategorizedAlternatives('ring_dips', ['Floor', 'Rings']);
  assert.ok(
    ringDipAlts.sameDifficulty.some((item) => item.exercise.id === 'archer_pushup'),
    'Ring Dips must surface Archer Push-Ups as a same-difficulty floor alternative',
  );

  // ── Milestone 1: Catalog integrity & alias normalization regressions ──
  assert.equal(adaptations.isExerciseEquipmentAvailable('hspu_pike', ['Floor']), false, 'hspu_pike requires bench or step');
  assert.equal(adaptations.isExerciseEquipmentAvailable('hspu_pike', ['Bench / stable chair']), true);
  assert.equal(adaptations.isExerciseEquipmentAvailable('hspu_pike', ['Step / box']), true);
  assert.equal(adaptations.isExerciseEquipmentAvailable('door_pullup', ['Floor']), false, 'door_pullup requires door/doorframe');
  assert.equal(adaptations.isExerciseEquipmentAvailable('door_pullup', ['Door / doorframe']), true);
  assert.equal(adaptations.isExerciseEquipmentAvailable('door_row', ['Door / doorframe']), false, 'door_row requires door and towel');
  assert.equal(adaptations.isExerciseEquipmentAvailable('door_row', ['Door / doorframe', 'Towel']), true);
  assert.equal(adaptations.isExerciseEquipmentAvailable('shoulder_dislocates', ['Floor']), false, 'shoulder_dislocates requires band or towel');
  assert.equal(adaptations.isExerciseEquipmentAvailable('shoulder_dislocates', ['Towel']), true);
  assert.deepEqual(programs.getExercise('pl_tuck')?.equipment, ['Parallettes'], 'pl_tuck metadata must match EQUIPMENT_REQUIREMENTS');

  const lowerTrapLoad = logic.getMuscleZoneLoad([{
    date: recent(1),
    exercises: [{ exerciseId: 'scap_pullup', sets: [{ completed: true, skipped: false, actualReps: 10 }] }],
  }]);
  assert.ok((lowerTrapLoad.muscles?.upper_back?.effectiveSets ?? 0) > 0, '"Lower traps" tag must credit upper_back');

  // Verify user program registry resolves custom programs without overwriting built-ins
  programs.registerUserPrograms([{
    id: 'prog_test_custom',
    name: 'Test Custom',
    blurb: 'Custom',
    durationWeeks: 6,
    schedule: [{ day: 'Monday', short: 'MON', workoutId: 'custom_w1' }],
    weeks: [{ week: 1, phase: 'accumulation', note: 'W1' }],
    workouts: { custom_w1: { id: 'custom_w1', name: 'Custom Push', category: 'push', exercises: ['pushup'] } },
  }]);
  assert.equal(programs.getProgramById('prog_test_custom')?.name, 'Test Custom');
  assert.equal(programs.getWorkout('custom_w1')?.name, 'Custom Push');
  programs.registerUserPrograms([]);

  const upperBackLoad = logic.getMuscleZoneLoad([{
    date: recent(1),
    exercises: [{
      exerciseId: 'door_pullup',
      sets: [1, 2, 3].map(() => ({ completed: true, skipped: false, actualReps: 6 })),
    }],
  }]);
  const upperBackZone = upperBackLoad.muscles?.upper_back;
  assert.ok((upperBackZone?.effectiveSets ?? 0) > 0, '"Upper back" tag must credit non-zero effective sets');
  const ankleLoad = logic.getMuscleZoneLoad([{
    date: recent(1),
    exercises: [{
      exerciseId: 'cossack_squat',
      sets: [1, 2, 3].map(() => ({ completed: true, skipped: false, actualReps: 8 })),
    }],
  }]);
  assert.ok((ankleLoad.muscles?.calves?.effectiveSets ?? 0) > 0, '"Ankles" tag must credit non-zero calves effective sets');

  const skillAliasSessions = [
    {
      id: 'alias_hs',
      date: recent(1),
      exercises: [{ exerciseId: 'lc_handstand', sets: [{ completed: true, skipped: false, actualSec: 25 }] }],
    },
    {
      id: 'legacy_fl_tuck',
      date: recent(2),
      exercises: [{ exerciseId: 'pa_fl_hold', sets: [{ completed: true, skipped: false, progression: 'Tuck', actualSec: 12 }] }],
    },
    {
      id: 'legacy_pl_alias',
      date: recent(3),
      exercises: [{ exerciseId: 'pb_planche', sets: [{ completed: true, skipped: false, progression: 'Advanced Tuck', actualSec: 8 }] }],
    },
  ];
  const skillTracks = skills.getSkillTracksStatus(skillAliasSessions);
  const hsTrack = skillTracks.find((t) => t.id === 'handstand');
  const flTrack = skillTracks.find((t) => t.id === 'front_lever');
  const plTrack = skillTracks.find((t) => t.id === 'planche');
  const hsFreeIdx = hsTrack.levels.findIndex((l) => l.exerciseId === 'hs_freestanding');
  const flTuckIdx = flTrack.levels.findIndex((l) => l.exerciseId === 'fl_tuck');
  const flStraddleIdx = flTrack.levels.findIndex((l) => l.exerciseId === 'fl_straddle');
  const plTuckIdx = plTrack.levels.findIndex((l) => l.exerciseId === 'pl_tuck');
  assert.equal(hsTrack.status.details[hsFreeIdx].bestValue, 25, 'skills.js must normalize non-legacy aliases like lc_handstand');
  assert.equal(flTrack.status.details[flTuckIdx].bestValue, 12, 'skills.js must keep legacy Tuck progression matched');
  assert.equal(flTrack.status.details[flStraddleIdx].bestValue, 0, 'skills.js must not leak legacy Tuck pa_fl_hold logs into fl_straddle');
  assert.equal(plTrack.status.details[plTuckIdx].bestValue, 0, 'skills.js must not leak pb_planche Advanced Tuck into pl_tuck');

  // Verify explicit programId forwarding works without throwing or altering skill/hyp weeks.
  assert.equal(logic.isDeloadWeek(4, 'skill'), true);
  assert.equal(logic.isDeloadWeek(4, 'hypertrophy'), true);
  assert.equal(logic.isDeloadWeek(3, 'skill'), false);

  // ── Milestone 2: CatalogProvider boundary checks ──
  const catalogSrc = (await fs.readFile(path.resolve('src/domain/catalogProvider.js'), 'utf8'))
    .replaceAll("'../lib/programData'", "'./programData.mjs'")
    .replaceAll("'../lib/exerciseAdaptations'", "'./exerciseAdaptations.mjs'");
  await fs.writeFile(path.join(tempRoot, 'catalogProvider.mjs'), catalogSrc);
  const { createCatalogProvider, defaultCatalogProvider } = await import(pathToFileURL(path.join(tempRoot, 'catalogProvider.mjs')));

  assert.equal(defaultCatalogProvider.resolveAlias('lc_handstand'), 'hs_freestanding');
  assert.equal(defaultCatalogProvider.getExercise('lc_handstand')?.id, 'hs_freestanding');
  assert.equal(defaultCatalogProvider.getExercise(''), null);
  assert.equal(defaultCatalogProvider.listExercises().length, programs.LIBRARY_EXERCISES.length);
  assert.equal(defaultCatalogProvider.listExercises(null).length, programs.LIBRARY_EXERCISES.length, 'listExercises(null) must not throw');
  const altsCopy = defaultCatalogProvider.getAlternativeIds('bodyweight_pullup');
  altsCopy.push('mutated_id');
  assert.equal(defaultCatalogProvider.getAlternativeIds('bodyweight_pullup').includes('mutated_id'), false, 'getAlternativeIds must return a defensive copy');
  const floorOnlyPull = defaultCatalogProvider.listExercises({ category: 'pull', equipment: ['Floor'] });
  assert.ok(floorOnlyPull.every((ex) => ex.category === 'pull' && adaptations.isExerciseEquipmentAvailable(ex.id, ['Floor'])));
  assert.equal(defaultCatalogProvider.isEquipmentAvailable('door_pullup', ['Floor']), false);
  assert.equal(defaultCatalogProvider.isEquipmentAvailable('door_pullup', ['Door / doorframe']), true);
  assert.ok(defaultCatalogProvider.getAlternativeIds('bodyweight_pullup').includes('door_pullup'));
  assert.ok(defaultCatalogProvider.listExercises({ progressionGroup: 'front_lever' }).length >= 4);

  const mockCatalog = createCatalogProvider({
    getExercise: (id) => (id === 'custom_ex' ? { id: 'custom_ex', name: 'Custom', category: 'push', type: 'reps' } : null),
    listExercises: () => [{ id: 'custom_ex', name: 'Custom', category: 'push', type: 'reps' }],
    resolveAlias: (id) => (id === 'old_custom' ? 'custom_ex' : id),
  });
  assert.equal(mockCatalog.getExercise('old_custom')?.id, 'custom_ex');
  assert.equal(mockCatalog.listExercises({ category: 'pull' }).length, 0);

  // ── Personalized working set targets & cross-program consistency heatmap ──
  const begTarget = logic.getPersonalizedSetTarget({
    exerciseId: 'pushup',
    sessions: [],
    week: 1,
    programId: 'skill',
    athleteExperience: 'Beginner',
  });
  const advTarget = logic.getPersonalizedSetTarget({
    exerciseId: 'pushup',
    sessions: [],
    week: 1,
    programId: 'skill',
    athleteExperience: 'Advanced',
  });
  assert.ok(begTarget && advTarget, 'Initial targets must be estimated from athlete experience');
  assert.ok(begTarget.fillValue < advTarget.fillValue, 'Beginner initial target must be lower than Advanced');

  const deloadTarget = logic.getPersonalizedSetTarget({
    exerciseId: 'pushup',
    sessions: [],
    week: 4,
    programId: 'skill',
    athleteExperience: 'Advanced',
  });
  assert.equal(deloadTarget?.source, 'deload');
  assert.ok(deloadTarget.fillValue <= begTarget.fillValue, 'Deload week target must stay conservative');

  const historyTarget = logic.getPersonalizedSetTarget({
    exerciseId: 'pushup',
    sessions: [{
      id: 'hist_push',
      programId: 'skill',
      date: new Date().toISOString(),
      exercises: [{
        exerciseId: 'pushup',
        sets: [
          { completed: true, skipped: false, actualReps: 10 },
          { completed: true, skipped: false, actualReps: 10 },
          { completed: true, skipped: false, actualReps: 10 },
        ],
      }],
    }],
    week: 2,
    programId: 'skill',
    setIndex: 0,
    athleteExperience: 'Beginner',
  });
  assert.notEqual(historyTarget?.source, 'estimate', 'History must drive target when prior sessions exist');

  // Cross-program consistency heatmap keeps active days across programs and
  // immediately reflects deleted sessions or zero-completed-set sessions.
  const nowFixed = new Date('2026-12-20T12:00:00Z').getTime();
  const multiProgSessions = [
    {
      id: 'p1_s1',
      programId: 'skill',
      date: '2026-12-19T10:00:00Z',
      exercises: [{ exerciseId: 'pushup', sets: [{ completed: true, skipped: false, actualReps: 10 }] }],
    },
    {
      id: 'p2_s2',
      programId: 'prog_adapted_custom',
      date: '2026-12-20T10:00:00Z',
      exercises: [{ exerciseId: 'pushup', sets: [{ completed: true, skipped: false, actualReps: 10 }] }],
    },
    {
      id: 'skipped_only',
      programId: 'skill',
      date: '2026-12-18T10:00:00Z',
      exercises: [{ exerciseId: 'pushup', sets: [{ completed: true, skipped: true, actualReps: 0 }] }],
    },
  ];
  const allHm = logic.getTrainingHeatmap(multiProgSessions, { weeks: 4, nowMs: nowFixed, programId: null });
  assert.equal(allHm.activeDays, 2, 'Skipped-only sessions must not count as active days');
  assert.equal(allHm.currentStreak, 2, 'Cross-program consecutive days must preserve streak');
  const afterDelete = logic.getTrainingHeatmap(multiProgSessions.slice(0, 1), { weeks: 4, nowMs: nowFixed, programId: null });
  assert.equal(afterDelete.activeDays, 1);
  assert.equal(afterDelete.currentStreak, 1);

  // Planner stability, deload protection, personalized prescription respect,
  // and transparent adjustment reasoning (no silent or random exercise swaps).
  const deloadSixty = logic.planWorkoutForTimeBudget(pushA, 4, 60, { equipment: fullGear, programId: 'skill' });
  assert.equal(deloadSixty.adjustments.deloadActive, true, 'Week 4 deload must be flagged');
  assert.equal(deloadSixty.adjustments.bonusSetsAdded, 0, 'Deload week must never add bonus sets');
  assert.equal(deloadSixty.adjustments.addedAccessories.length, 0, 'Deload week must never inject extra accessories');
  assert.ok(deloadSixty.adjustments.reasons.some((r) => /deload/i.test(r)), 'Deload week must explain why sets are lighter');

  const floorOnlyPushA = logic.planWorkoutForTimeBudget(pushA, 1, 45, { equipment: ['Wall'], programId: 'skill' });
  assert.ok(floorOnlyPushA.adjustments.substitutions.length > 0, 'Missing gear must record explicit substitutions');
  assert.ok(floorOnlyPushA.exercisePlan.some((item) => Boolean(item.substitutedFrom)), 'Substituted exercise must carry substitutedFrom label');
  assert.ok(floorOnlyPushA.adjustments.reasons.some((r) => /swapped|adapted/i.test(r)), 'Equipment swap must be explained in reasons');

  // Planned order stays deterministic regardless of enjoyment rating differences.
  const customPrescribed = {
    id: 'test_prescribed',
    name: 'Prescribed Test',
    exercises: ['pushup', 'hollow_hold', 'tempo_squat'],
    prescriptions: { pushup: { sets: 2, restSec: 75 }, hollow_hold: { sets: 2, restSec: 60 }, tempo_squat: { sets: 4, restSec: 90 } },
  };
  const runA = logic.planWorkoutForTimeBudget(customPrescribed, 1, 35, { equipment: ['Wall'], enjoyment: { pushup: 1, tempo_squat: 5 } });
  const runB = logic.planWorkoutForTimeBudget(customPrescribed, 1, 35, { equipment: ['Wall'], enjoyment: { pushup: 5, tempo_squat: 1 } });
  assert.deepEqual(runA.exerciseIds, ['pushup', 'hollow_hold', 'tempo_squat'], 'Core exercise order must remain stable and planned');
  assert.deepEqual(runA.exerciseIds, runB.exerciseIds, 'Enjoyment ratings must not randomly reorder planned exercises');
  assert.equal(runA.exercisePlan.find((e) => e.id === 'pushup')?.sets, 2, 'Personalized workout.prescriptions sets must be respected');

  console.log('Califorge training logic checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
