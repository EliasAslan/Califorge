import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-personalization-'));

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
    ["'./coachCues'", "'./coachCues.mjs'"],
    ["'./trainingLogic'", "'./trainingLogic.mjs'"],
  ];
  await copyRewrite('src/lib/storage.js', 'lib/storage.mjs', libRewrites);
  await copyRewrite('src/lib/appearance.js', 'lib/appearance.mjs', libRewrites);
  await copyRewrite('src/lib/exerciseAdaptations.js', 'lib/exerciseAdaptations.mjs', libRewrites);
  await copyRewrite('src/lib/programData.js', 'lib/programData.mjs', libRewrites);
  await copyRewrite('src/lib/coachCues.js', 'lib/coachCues.mjs', libRewrites);
  await copyRewrite('src/lib/trainingLogic.js', 'lib/trainingLogic.mjs', libRewrites);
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
  await copyRewrite('src/ai/contextBuilder.js', 'ai/contextBuilder.mjs', [
    ["'../domain/catalogProvider'", "'../domain/catalogProvider.mjs'"],
    ["'../domain/athleteProfile'", "'../domain/athleteProfile.mjs'"],
  ]);

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const storage = await import(pathToFileURL(path.join(tempRoot, 'lib/storage.mjs')));
  const { defaultCatalogProvider } = await import(pathToFileURL(path.join(tempRoot, 'domain/catalogProvider.mjs')));
  const profileMod = await import(pathToFileURL(path.join(tempRoot, 'domain/athleteProfile.mjs')));
  const programsMod = await import(pathToFileURL(path.join(tempRoot, 'domain/programs.mjs')));
  const adapter = await import(pathToFileURL(path.join(tempRoot, 'engine/programAdapter.mjs')));
  const aiCtx = await import(pathToFileURL(path.join(tempRoot, 'ai/contextBuilder.mjs')));
  const trainingLogic = await import(pathToFileURL(path.join(tempRoot, 'lib/trainingLogic.mjs')));

  const nowIso = '2026-12-22T12:00:00.000Z';

  // Helper to assert basic structural & equipment validity for any generated plan
  function assertValidPlan(res, equipment, label) {
    assert.equal(programsMod.validateProgramPhases(res.program).valid, true, `${label}: phases must be valid`);
    const workouts = Object.values(res.program.workouts);
    assert.ok(workouts.length >= 2, `${label}: must have at least 2 workouts`);
    for (const w of workouts) {
      assert.ok(w.exercises.length >= 2, `${label}: workout ${w.id} must have exercises`);
      assert.ok(Number.isFinite(w.estimatedMinutes) && w.estimatedMinutes >= 10, `${label}: workout ${w.id} must have realistic estimatedMinutes`);
      for (const exId of w.exercises) {
        assert.equal(
          defaultCatalogProvider.isEquipmentAvailable(exId, equipment),
          true,
          `${label}: exercise ${exId} violates available equipment`,
        );
      }
    }
  }

  // ── 1. Ten+ Realistic Athlete Personas ────────────────────────────────────

  // Persona 1: Beginner with limited equipment (Wall & Floor only)
  const beginnerLimited = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Wall'],
      goals: { primary: [], secondary: [] },
      setupContext: {
        primaryIntent: 'general_fitness',
        experience: 'Beginner',
        benchmarks: { pushups: 'Learning', rows: '1–5', squats: '6–12' },
        trainingDays: ['mon', 'wed', 'fri'],
        preferredMinutesPerSession: 30,
        trainingPace: 'sustainable',
      },
    },
    nowIso,
    programId: 'p1_beginner_limited',
  });
  assertValidPlan(beginnerLimited, ['Wall'], 'Persona 1 (beginner limited)');
  assert.equal(beginnerLimited.abilityProfile.ranks.push, 1);
  assert.equal(beginnerLimited.abilityProfile.ranks.legs, 1);

  // Persona 2: Intermediate athlete focusing on strength
  const interStrength = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Parallettes', 'Weight belt', 'Wall'],
      goals: { primary: ['pull_strength', 'push_strength'], secondary: ['lower_strength'] },
      setupContext: {
        primaryIntent: 'strength',
        experience: 'Intermediate',
        benchmarks: { pushups: '13–20', pullups: '6–12', dips: '6–12' },
        trainingDays: ['mon', 'tue', 'thu', 'sat'],
        preferredMinutesPerSession: 45,
        trainingPace: 'balanced',
      },
    },
    nowIso,
    programId: 'p2_inter_strength',
  });
  assertValidPlan(interStrength, ['Pull-up bar', 'Rings', 'Parallettes', 'Weight belt', 'Wall'], 'Persona 2 (intermediate strength)');
  assert.equal(Object.keys(interStrength.program.workouts).length, 4);

  // Persona 3: Advanced athlete focusing on calisthenics skills
  const advSkills = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'],
      goals: { primary: ['front_lever', 'handstand'], secondary: ['l_sit'] },
      setupContext: {
        primaryIntent: 'skills',
        skillFocus: ['front_lever', 'handstand'],
        skillStates: { front_lever: 'active', handstand: 'active' },
        experience: 'Advanced',
        benchmarks: { pushups: '20+', pullups: '13–20', wall_handstand: '30s+' },
        trainingDays: ['mon', 'tue', 'thu', 'fri', 'sat'],
        preferredMinutesPerSession: 60,
        trainingPace: 'challenging',
      },
    },
    nowIso,
    programId: 'p3_adv_skills',
  });
  assertValidPlan(advSkills, ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'], 'Persona 3 (advanced skills)');
  const advAllEx = Object.values(advSkills.program.workouts).flatMap((w) => w.exercises);
  assert.ok(
    advAllEx.some((id) => ['fl_straddle', 'fl_half_lay', 'fl_adv_tuck', 'fl_tuck', 'fl_rows'].includes(id)),
    'Persona 3: must prescribe front lever work',
  );

  // Persona 4: Athlete with multiple competing goals (front_lever + planche + upper_hypertrophy)
  const multiGoal = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'],
      goals: { primary: ['front_lever', 'planche'], secondary: ['upper_hypertrophy'] },
      setupContext: {
        primaryIntent: 'skills',
        secondaryIntent: 'hypertrophy',
        skillFocus: ['front_lever', 'planche'],
        experience: 'Intermediate',
        preferredMinutesPerSession: 45,
      },
    },
    nowIso,
    programId: 'p4_multi_goal',
  });
  assertValidPlan(multiGoal, ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'], 'Persona 4 (multi-goal)');
  assert.ok(
    multiGoal.warnings.some((w) => w.includes('Multiple straight-arm goals')),
    'Persona 4: must surface competing straight-arm goal trade-off warning',
  );
  assert.ok(
    multiGoal.rationale.some((r) => r.includes('skill work fresh')),
    'Persona 4: must explain skill + hypertrophy ordering rationale',
  );

  // Persona 5: Athlete with joint restrictions (wrist + knee)
  const jointRestricted = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'],
      goals: { primary: ['planche', 'lower_strength'], secondary: [] },
      restrictions: { avoidJoints: ['wrist', 'knee'], avoidExerciseIds: [] },
      setupContext: { experience: 'Intermediate', preferredMinutesPerSession: 30 },
    },
    nowIso,
    programId: 'p5_joint_restricted',
  });
  assertValidPlan(jointRestricted, ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'], 'Persona 5 (joint restricted)');
  const jrEx = Object.values(jointRestricted.program.workouts).flatMap((w) => w.exercises);
  for (const forbidden of ['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'hs_freestanding', 'pistol_squat', 'bulgarian_split_squat']) {
    assert.equal(jrEx.includes(forbidden), false, `Persona 5: must filter joint-stress exercise ${forbidden}`);
  }
  // Must NOT exclude entire legs or push categories due to one joint restriction
  assert.ok(jrEx.some((id) => defaultCatalogProvider.getExercise(id)?.category === 'legs'), 'Persona 5: must still include knee-safe leg exercises');
  assert.ok(jrEx.some((id) => defaultCatalogProvider.getExercise(id)?.category === 'push'), 'Persona 5: must still include wrist-safe push exercises');

  // Persona 6: Athlete with limited session duration (20 min) vs longer duration (60 min)
  const shortSession = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'],
      goals: { primary: ['upper_hypertrophy'], secondary: [] },
      setupContext: { experience: 'Intermediate', preferredMinutesPerSession: 20, trainingDays: ['mon', 'wed', 'fri'] },
    },
    nowIso,
    programId: 'p6_short_20m',
  });
  const longSession = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'],
      goals: { primary: ['upper_hypertrophy'], secondary: [] },
      setupContext: { experience: 'Intermediate', preferredMinutesPerSession: 60, trainingDays: ['mon', 'wed', 'fri'] },
    },
    nowIso,
    programId: 'p6_long_60m',
  });
  assertValidPlan(shortSession, ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'], 'Persona 6 (short 20m)');
  assertValidPlan(longSession, ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'], 'Persona 6 (long 60m)');
  const shortAvgMin = shortSession.estimatedWeeklyMinutes / 3;
  const longAvgMin = longSession.estimatedWeeklyMinutes / 3;
  assert.ok(shortAvgMin <= 26, `Short 20m workout should fit near budget (got ~${shortAvgMin}m)`);
  assert.ok(longAvgMin > shortAvgMin + 12, `60m workout (~${longAvgMin}m) must be meaningfully fuller than 20m (~${shortAvgMin}m)`);
  assert.ok(
    longSession.program.workouts.fb_a.exercises.length > shortSession.program.workouts.fb_a.exercises.length,
    '60m workout should include more exercises than 20m workout',
  );

  // Persona 7: Athlete with unusual training weekdays (Tue / Thu / Sun)
  const unusualDays = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      setupContext: {
        experience: 'Intermediate',
        trainingDays: ['tue', 'thu', 'sun'],
        weekdayMinutes: { tue: 30, thu: 45, sun: 60 },
      },
    },
    nowIso,
    programId: 'p7_unusual_days',
  });
  assertValidPlan(unusualDays, ['Pull-up bar', 'Wall'], 'Persona 7 (unusual weekdays)');
  const activeShorts = unusualDays.program.schedule.filter((d) => Boolean(d.workoutId)).map((d) => d.short);
  assert.deepEqual(activeShorts, ['TUE', 'THU', 'SUN'], 'Persona 7: schedule must preserve exact athlete-selected weekdays');
  const restShorts = unusualDays.program.schedule.filter((d) => !d.workoutId).map((d) => d.short);
  assert.deepEqual(restShorts, ['MON', 'WED', 'FRI', 'SAT'], 'Persona 7: unselected weekdays must be rest days');

  // Persona 8: Athlete with incomplete profile information
  const incomplete = adapter.adaptProgramForAthlete({
    athleteProfile: null,
    nowIso,
    programId: 'p8_incomplete',
  });
  assertValidPlan(incomplete, [], 'Persona 8 (incomplete profile)');
  const emptyProv = profileMod.summarizeAthleteDataProvenance(profileMod.normalizeAthleteProfile(null), []);
  assert.ok(emptyProv.unknown.includes('bodyweightKg'), 'Incomplete profile must mark bodyweightKg as unknown');
  assert.ok(emptyProv.unknown.includes('benchmarks'), 'Incomplete profile must mark benchmarks as unknown');
  assert.ok(emptyProv.unknown.includes('trainingPace'), 'Incomplete profile must mark trainingPace as unknown');

  // Persona 9: Athlete without bodyweight information (NEVER fabricated as 70 kg)
  assert.equal(storage.DEFAULT_SETTINGS.bodyweight, null, 'DEFAULT_SETTINGS.bodyweight must be null, never 70');
  const noBwProfile = profileMod.normalizeAthleteProfile({ equipment: ['Pull-up bar'], bodyweightKg: null });
  assert.equal(noBwProfile.bodyweightKg, null, 'normalizeAthleteProfile must keep unknown bodyweight as null');
  assert.equal(noBwProfile.bodyweightSource, 'unknown');
  const mergedNoBw = profileMod.mergeAthleteProfileWithSettings(noBwProfile, { units: 'kg', bodyweight: null }, []);
  assert.equal(mergedNoBw.bodyweightKg, null, 'mergeAthleteProfileWithSettings must never fabricate 70 kg');
  assert.equal(mergedNoBw.bodyweightSource, 'unknown');
  const mergedMeasuredBw = profileMod.mergeAthleteProfileWithSettings(
    noBwProfile,
    { units: 'kg', bodyweight: null },
    [{ date: '2026-12-20T08:00:00.000Z', weightKg: 76.4 }],
  );
  assert.equal(mergedMeasuredBw.bodyweightKg, 76.4);
  assert.equal(mergedMeasuredBw.bodyweightSource, 'measured', 'Weigh-in fallback must be tagged as measured, not confirmed');

  // Persona 10: Athlete with existing training history (overrides beginner self-assessment on pull)
  const strongPullSessions = [
    {
      date: '2026-12-12T10:00:00.000Z',
      exercises: [{ exerciseId: 'weighted_pullup', sets: [{ completed: true, skipped: false, actualReps: 8 }, { completed: true, skipped: false, actualReps: 8 }] }],
    },
    {
      date: '2026-12-16T10:00:00.000Z',
      exercises: [{ exerciseId: 'weighted_pullup', sets: [{ completed: true, skipped: false, actualReps: 9 }, { completed: true, skipped: false, actualReps: 8 }] }],
    },
  ];
  const withHistory = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Weight belt', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      setupContext: { experience: 'Beginner', trainingDays: ['mon', 'wed', 'fri'] },
    },
    sessions: strongPullSessions,
    nowIso,
    programId: 'p10_with_history',
  });
  assertValidPlan(withHistory, ['Pull-up bar', 'Weight belt', 'Wall'], 'Persona 10 (with history)');
  assert.equal(withHistory.abilityProfile.sources.pull, 'history', 'Persona 10: pull ability must come from measured history');
  assert.equal(withHistory.abilityProfile.ranks.pull, 3, 'Persona 10: strong weighted pull-up history must elevate pull rank to 3');
  assert.equal(withHistory.abilityProfile.ranks.push, 1, 'Persona 10: push rank must remain 1 (beginner)');

  // ── 2. Meaningful Input Sensitivity Checks ────────────────────────────────

  // Sensitivity A: Changing pull-up ability changes pull programming (even with same experience!)
  const weakPull = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      setupContext: {
        experience: 'Beginner',
        benchmarks: { pullups: 'Learning', pushups: '6–12' },
        trainingDays: ['mon', 'wed', 'fri'],
      },
    },
    nowIso,
    programId: 'sens_pull_weak',
  });
  const strongPull = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Rings', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      setupContext: {
        experience: 'Beginner',
        benchmarks: { pullups: '13–20', pushups: '6–12' },
        trainingDays: ['mon', 'wed', 'fri'],
      },
    },
    nowIso,
    programId: 'sens_pull_strong',
  });
  assert.equal(weakPull.abilityProfile.ranks.pull, 1);
  assert.equal(strongPull.abilityProfile.ranks.pull, 3);
  assert.notDeepEqual(
    weakPull.program.workouts.fb_a.exercises,
    strongPull.program.workouts.fb_a.exercises,
    'Changing pull-up benchmark from Learning to 13–20 must change pull programming',
  );

  // Sensitivity B: Changing training pace changes phase RIR & volume, without overriding tendon safety
  const sustainablePlan = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      setupContext: { experience: 'Intermediate', trainingPace: 'sustainable' },
    },
    nowIso,
    programId: 'sens_pace_sust',
  });
  const challengingPlan = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      setupContext: { experience: 'Intermediate', trainingPace: 'challenging' },
    },
    nowIso,
    programId: 'sens_pace_chal',
  });
  assert.ok(
    sustainablePlan.program.phases[0].prescriptionRules.volumeMultiplier < challengingPlan.program.phases[0].prescriptionRules.volumeMultiplier,
    'Sustainable pace must have lower volume multiplier than challenging pace',
  );
  assert.ok(
    sustainablePlan.program.phases[0].prescriptionRules.targetRirRange[0] > challengingPlan.program.phases[0].prescriptionRules.targetRirRange[0],
    'Sustainable pace must keep higher RIR buffer than challenging pace',
  );
  // Tendon safety overrides challenging pace
  const tendonChallenging = adapter.adaptProgramForAthlete({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Wall'],
      goals: { primary: ['front_lever'], secondary: [] },
      setupContext: { experience: 'Advanced', trainingPace: 'challenging' },
    },
    sessions: [{ date: '2026-12-20T10:00:00.000Z', exercises: [{ exerciseId: 'fl_tuck', sets: [{ completed: true, skipped: false, tags: ['elbow'] }] }] }],
    nowIso,
    programId: 'sens_pace_tendon',
  });
  assert.equal(tendonChallenging.program.phases[0].templateKey, 'consolidation', 'Tendon safety must override challenging pace');

  // Sensitivity C: getPersonalizedSetTarget responds to confirmed benchmarks & pace, and yields to measured history
  const lowBmTarget = trainingLogic.getPersonalizedSetTarget({
    exerciseId: 'bodyweight_pullup',
    sessions: [],
    athleteProfile: { setupContext: { experience: 'Intermediate', benchmarks: { pullups: 'Learning' }, trainingPace: 'sustainable' } },
  });
  const highBmTarget = trainingLogic.getPersonalizedSetTarget({
    exerciseId: 'bodyweight_pullup',
    sessions: [],
    athleteProfile: { setupContext: { experience: 'Intermediate', benchmarks: { pullups: '13–20' }, trainingPace: 'challenging' } },
  });
  assert.ok(lowBmTarget && highBmTarget, 'Both benchmark targets must resolve');
  assert.equal(lowBmTarget.source, 'benchmark');
  assert.ok(highBmTarget.fillValue > lowBmTarget.fillValue, 'Higher pull-up benchmark must yield higher starting target');

  // ── 3. Legacy Profile Migration & Backward Compatibility ──────────────────
  const legacyProfile = profileMod.normalizeAthleteProfile({
    displayName: 'Legacy Athlete',
    units: 'kg',
    bodyweightKg: 74,
    equipment: ['Pull-up bar', 'Rings'],
    goals: { primary: ['front_lever'], secondary: [] },
    setupContext: {
      primaryIntent: 'skills',
      skillFocus: ['front_lever'],
      experience: 'Intermediate',
      currentBenchmarks: ['pullups:13–20', 'pushups:Unsure'],
      preferredDaysPerWeek: 4,
      preferredMinutesPerSession: 45,
    },
  });
  assert.equal(legacyProfile.bodyweightKg, 74);
  assert.equal(legacyProfile.bodyweightSource, 'confirmed');
  assert.equal(legacyProfile.setupContext?.benchmarks.pullups, '13–20', 'Legacy flat currentBenchmarks must hydrate structured benchmarks');
  assert.equal(legacyProfile.setupContext?.benchmarks.pushups, undefined, 'Legacy Unsure benchmark must stay unknown');
  assert.equal(legacyProfile.setupContext?.skillStates.front_lever, 'learn', 'Legacy skillFocus must default skillStates to learn');

  // ── 4. External AI Context Packet & Prompt Epistemic Integrity ────────────
  const aiPacket = aiCtx.buildAiContextPacket({
    athleteProfile: {
      equipment: ['Pull-up bar', 'Wall'],
      goals: { primary: ['pull_strength'], secondary: [] },
      bodyweightKg: null,
      setupContext: {
        experience: 'Beginner',
        experienceConfirmed: true,
        benchmarks: { pullups: '1–5' },
        trainingDays: ['tue', 'thu', 'sat'],
        weekdayMinutes: { tue: 30, thu: 30, sat: 45 },
        trainingPace: 'sustainable',
      },
    },
    activeProgram: null,
    sessions: [],
  });
  assert.equal(aiPacket.athlete.bodyweightKg, null, 'AI context packet must keep unknown bodyweight as null');
  assert.equal(aiPacket.athlete.bodyweightStatus, 'unknown');
  assert.deepEqual(aiPacket.athlete.trainingDays, ['tue', 'thu', 'sat']);
  assert.equal(aiPacket.athlete.trainingPace, 'sustainable');
  assert.deepEqual(aiPacket.athlete.confirmedBenchmarks, { pullups: '1–5' });
  assert.ok(aiPacket.athlete.dataProvenance.unknown.includes('bodyweightKg'));
  assert.ok(aiPacket.athlete.dataProvenance.confirmed.includes('benchmarks'));

  const aiPrompt = aiCtx.buildExternalAiPrompt({ templateId: 'design_program', contextPacket: aiPacket });
  assert.ok(aiPrompt.includes('dataProvenance.unknown'), 'AI prompt must instruct coach to distinguish unknown fields');
  assert.ok(aiPrompt.includes('plain everyday language'), 'AI prompt must instruct coach to avoid jargon for beginners');

  console.log('Califorge personalization pipeline checks passed (10 personas, sensitivity, migration, external AI).');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
