import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-m9-intel-'));

async function copyRewrite(relSrc, outRel, rewrites = []) {
  let src = await fs.readFile(path.resolve(relSrc), 'utf8');
  for (const [from, to] of rewrites) {
    src = src.replaceAll(from, to);
  }
  const fullOut = path.join(tempRoot, outRel);
  await fs.mkdir(path.dirname(fullOut), { recursive: true });
  await fs.writeFile(fullOut, src);
}

try {
  const libRewrites = [
    ["'./storage'", "'./storage.mjs'"],
    ["'./appearance'", "'./appearance.mjs'"],
    ["'./exerciseAdaptations'", "'./exerciseAdaptations.mjs'"],
    ["'./programData'", "'./programData.mjs'"],
  ];
  await copyRewrite('src/lib/storage.js', 'lib/storage.mjs', libRewrites);
  await copyRewrite('src/lib/appearance.js', 'lib/appearance.mjs', libRewrites);
  await copyRewrite('src/lib/exerciseAdaptations.js', 'lib/exerciseAdaptations.mjs', libRewrites);
  await copyRewrite('src/lib/programData.js', 'lib/programData.mjs', libRewrites);
  await copyRewrite('src/domain/catalogProvider.js', 'domain/catalogProvider.mjs', [
    ["'../lib/programData'", "'../lib/programData.mjs'"],
    ["'../lib/exerciseAdaptations'", "'../lib/exerciseAdaptations.mjs'"],
  ]);
  await copyRewrite('src/domain/athleteProfile.js', 'domain/athleteProfile.mjs');
  await copyRewrite('src/domain/programs.js', 'domain/programs.mjs', [
    ["'../lib/programData'", "'../lib/programData.mjs'"],
  ]);
  await copyRewrite('src/engine/programAdapter.js', 'engine/programAdapter.mjs', [
    ["'../domain/catalogProvider'", "'../domain/catalogProvider.mjs'"],
    ["'../domain/athleteProfile'", "'../domain/athleteProfile.mjs'"],
    ["'../domain/programs'", "'../domain/programs.mjs'"],
  ]);
  await copyRewrite('src/engine/progressAnalytics.js', 'engine/progressAnalytics.mjs', [
    ["'../domain/catalogProvider'", "'../domain/catalogProvider.mjs'"],
  ]);

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const { defaultCatalogProvider } = await import(pathToFileURL(path.join(tempRoot, 'domain/catalogProvider.mjs')));
  const { validateProgramPhases } = await import(pathToFileURL(path.join(tempRoot, 'domain/programs.mjs')));
  const adapter = await import(pathToFileURL(path.join(tempRoot, 'engine/programAdapter.mjs')));
  const analytics = await import(pathToFileURL(path.join(tempRoot, 'engine/progressAnalytics.mjs')));

  // ── 1. 12 Golden Athlete Persona Invariants ──
  const personas = [
    { name: 'floor_beginner', equipment: ['Floor'], goals: { primary: [], secondary: [] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 3, weeks: 4, exp: 'Beginner' },
    { name: 'rings_fl_hs', equipment: ['Rings', 'Pull-up bar', 'Wall', 'Floor'], goals: { primary: ['front_lever'], secondary: ['handstand'] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 4, weeks: 8, exp: 'Intermediate' },
    { name: 'wrist_restricted_planche', equipment: ['Parallettes', 'Floor', 'Pull-up bar'], goals: { primary: ['planche'], secondary: ['pull_strength'] }, restrictions: { avoidJoints: ['wrist'], avoidExerciseIds: [] }, days: 4, weeks: 6, exp: 'Intermediate' },
    { name: 'hypertrophy_home', equipment: ['Parallettes', 'Dumbbells', 'Backpack', 'Bench / stable chair', 'Pull-up bar'], goals: { primary: ['upper_hypertrophy'], secondary: ['lower_strength'] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 3, weeks: 8, exp: 'Intermediate' },
    { name: 'minimalist_2day', equipment: ['Floor', 'Door / doorframe', 'Towel'], goals: { primary: ['pull_strength'], secondary: [] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 2, weeks: 6, exp: 'Beginner' },
    { name: 'skill_5day_adv', equipment: ['Rings', 'Parallettes', 'Pull-up bar', 'Wall', 'Floor'], goals: { primary: ['front_lever', 'planche'], secondary: ['handstand'] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 5, weeks: 8, exp: 'Advanced' },
    { name: 'zero_goal_full_gear', equipment: ['Rings', 'Parallettes', 'Pull-up bar', 'Dumbbells', 'Wall'], goals: { primary: [], secondary: [] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 4, weeks: 8, exp: 'Intermediate' },
    { name: 'knee_restricted', equipment: ['Pull-up bar', 'Rings', 'Floor'], goals: { primary: ['upper_hypertrophy'], secondary: [] }, restrictions: { avoidJoints: ['knee'], avoidExerciseIds: [] }, days: 4, weeks: 6, exp: 'Intermediate' },
    { name: 'avoid_specific_move', equipment: ['Pull-up bar', 'Floor'], goals: { primary: ['pull_strength'], secondary: ['push_strength'] }, restrictions: { avoidJoints: [], avoidExerciseIds: ['bodyweight_pullup'] }, days: 3, weeks: 6, exp: 'Intermediate' },
    { name: 'hspu_wall_only', equipment: ['Wall', 'Floor', 'Pull-up bar'], goals: { primary: ['hspu'], secondary: ['l_sit'] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 4, weeks: 8, exp: 'Intermediate' },
    { name: 'muscleup_bar', equipment: ['Pull-up bar', 'Weight belt', 'Floor'], goals: { primary: ['muscle_up'], secondary: ['push_strength'] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 3, weeks: 8, exp: 'Advanced' },
    { name: 'tendon_reentry', equipment: ['Rings', 'Pull-up bar', 'Floor'], goals: { primary: ['front_lever'], secondary: [] }, restrictions: { avoidJoints: [], avoidExerciseIds: [] }, days: 3, weeks: 6, exp: 'Intermediate', tendonTag: 'elbow' },
  ];

  const nowIso = '2026-12-20T12:00:00.000Z';
  for (const p of personas) {
    const sessions = p.tendonTag
      ? [{ date: '2026-12-18T10:00:00.000Z', exercises: [{ exerciseId: 'fl_tuck', sets: [{ completed: true, skipped: false, tags: [p.tendonTag] }] }] }]
      : [];
    const res = adapter.adaptProgramForAthlete({
      athleteProfile: { equipment: p.equipment, goals: p.goals, restrictions: p.restrictions },
      daysPerWeek: p.days,
      durationWeeks: p.weeks,
      experience: p.exp,
      sessions,
      nowIso,
      programId: `prog_${p.name}`,
    });

    assert.equal(validateProgramPhases(res.program).valid, true, `${p.name}: phases must be valid & contiguous`);
    assert.equal(res.program.durationWeeks, p.weeks);
    assert.equal(res.versionRecord.versionKey, `prog_${p.name}@v1`);

    const allPrescribedIds = Object.values(res.program.workouts).flatMap((w) => w.exercises);
    assert.ok(allPrescribedIds.length > 0, `${p.name}: must prescribe exercises`);
    for (const id of allPrescribedIds) {
      assert.equal(
        defaultCatalogProvider.isEquipmentAvailable(id, p.equipment),
        true,
        `${p.name}: prescribed ${id} violates equipment inventory`,
      );
      assert.equal(
        p.restrictions.avoidExerciseIds.includes(id),
        false,
        `${p.name}: prescribed avoided exercise ${id}`,
      );
    }
    if (p.tendonTag) {
      assert.equal(res.program.phases[0].templateKey, 'consolidation', 'Tendon re-entry must start with consolidation week');
    }
  }

  // ── 2. +-20% Weight-Perturbation Stability Sweep on Non-Primary Weights ──
  const baseRings = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Rings', 'Pull-up bar', 'Wall', 'Floor'],
      goals: { primary: ['front_lever'], secondary: ['handstand'] },
      restrictions: { avoidJoints: [], avoidExerciseIds: [] },
    },
    daysPerWeek: 4,
    durationWeeks: 8,
    experience: 'Intermediate',
    nowIso,
    programId: 'prog_sens_base',
  });
  for (const factor of [0.8, 1.2]) {
    const perturbed = adapter.adaptProgramForAthlete({
      athleteProfile: {
        equipment: ['Rings', 'Pull-up bar', 'Wall', 'Floor'],
        goals: { primary: ['front_lever'], secondary: ['handstand'] },
        restrictions: { avoidJoints: [], avoidExerciseIds: [] },
      },
      daysPerWeek: 4,
      durationWeeks: 8,
      experience: 'Intermediate',
      scoringConfig: {
        enjoymentMax: adapter.DEFAULT_SCORING_CONFIG.enjoymentMax * factor,
        varietyBonus: adapter.DEFAULT_SCORING_CONFIG.varietyBonus * factor,
      },
      nowIso,
      programId: `prog_sens_${factor}`,
    });
    assert.deepEqual(
      perturbed.program.workouts.upper_a.exercises,
      baseRings.program.workouts.upper_a.exercises,
      `Primary workout selection must remain stable under ${factor}x perturbation of secondary weights`,
    );
  }

  // ── 3. Epistemic Progress Analytics Edge Cases ──
  const nowMs = new Date('2026-12-20T12:00:00.000Z').getTime();
  const daysAgo = (d) => new Date(nowMs - d * 86400000).toISOString();

  // 3a. 0-2 sessions -> insufficient_data
  const twoSessions = [
    { date: daysAgo(10), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8 }] }] },
    { date: daysAgo(5), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8 }] }] },
  ];
  const lowData = analytics.analyzeExerciseEpistemicProgress({
    exerciseId: 'bodyweight_pullup',
    sessions: twoSessions,
    nowMs,
  });
  assert.equal(lowData.trend.status, 'insufficient_data');
  assert.ok(lowData.trend.label.includes('2/3'));

  // 3b. Flat reps with +1.8 kg bodyweight gain -> relative_strength_progress (NEVER false plateau!)
  const flatSessions = [
    { date: daysAgo(21), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rpe: '8' }] }] },
    { date: daysAgo(14), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rpe: '8' }] }] },
    { date: daysAgo(7), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rpe: '8' }] }] },
  ];
  const gainingBw = [
    { date: daysAgo(21), weightKg: 70.0 },
    { date: daysAgo(14), weightKg: 70.8 },
    { date: daysAgo(7), weightKg: 71.8 },
  ];
  const bwAdjusted = analytics.analyzeExerciseEpistemicProgress({
    exerciseId: 'bodyweight_pullup',
    sessions: flatSessions,
    bodyweightEntries: gainingBw,
    nowMs,
  });
  assert.equal(bwAdjusted.hypothesis.code, 'relative_strength_progress', 'Flat reps with +1.8kg bodyweight must NOT trigger a false plateau');

  // 3c. >10d median gap -> low_frequency confounder
  const sparseSessions = [
    { date: daysAgo(32), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rpe: '8' }] }] },
    { date: daysAgo(18), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rpe: '8' }] }] },
    { date: daysAgo(4), exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rpe: '8' }] }] },
  ];
  const sparse = analytics.analyzeExerciseEpistemicProgress({
    exerciseId: 'bodyweight_pullup',
    sessions: sparseSessions,
    nowMs,
  });
  assert.equal(sparse.hypothesis.code, 'low_frequency');

  // 3d. Recent tendon tag -> hold_progression recommendation
  const tendonSessions = [
    { date: daysAgo(15), exercises: [{ exerciseId: 'pl_tuck', sets: [{ completed: true, skipped: false, actualSec: 8 }] }] },
    { date: daysAgo(10), exercises: [{ exerciseId: 'pl_tuck', sets: [{ completed: true, skipped: false, actualSec: 10 }] }] },
    { date: daysAgo(3), exercises: [{ exerciseId: 'pl_tuck', sets: [{ completed: true, skipped: false, actualSec: 10, tags: ['wrist'] }] }] },
  ];
  const tendonCheck = analytics.analyzeExerciseEpistemicProgress({
    exerciseId: 'pl_tuck',
    sessions: tendonSessions,
    nowMs,
  });
  assert.equal(tendonCheck.hypothesis.code, 'tendon_signal');
  assert.equal(tendonCheck.recommendation.action, 'hold_progression');

  // 3e. Bodyweight trend minimum gate (>= 4 weigh-ins across >= 14 days)
  assert.equal(analytics.analyzeBodyweightTrend(gainingBw).status, 'insufficient_data');
  const fullBw = [
    { date: daysAgo(21), weightKg: 70.0 },
    { date: daysAgo(14), weightKg: 70.5 },
    { date: daysAgo(7), weightKg: 71.1 },
    { date: daysAgo(1), weightKg: 71.6 },
  ];
  assert.equal(analytics.analyzeBodyweightTrend(fullBw).status, 'gaining');

  console.log('Califorge M9 deterministic program adapter & epistemic progress checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
