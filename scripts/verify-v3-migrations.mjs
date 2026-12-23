import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-v3-migrations-'));

async function copyRewrite(relSrc, outRel, rewrites) {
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
  await copyRewrite('src/lib/localDatabase.js', 'lib/localDatabase.mjs', []);
  await copyRewrite('src/domain/athleteProfile.js', 'domain/athleteProfile.mjs', []);
  await copyRewrite('src/domain/programs.js', 'domain/programs.mjs', [
    ["'../lib/programData'", "'../lib/programData.mjs'"],
  ]);
  await copyRewrite('src/storage/migrations.js', 'storage/migrations.mjs', [
    ["'../lib/localDatabase'", "'../lib/localDatabase.mjs'"],
    ["'../lib/storage'", "'../lib/storage.mjs'"],
    ["'../domain/programs'", "'../domain/programs.mjs'"],
    ["'../domain/athleteProfile'", "'../domain/athleteProfile.mjs'"],
  ]);

  // Seed legacy v2 localStorage state (IndexedDB undefined -> uses fallback store cleanly)
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const storage = await import(pathToFileURL(path.join(tempRoot, 'lib/storage.mjs')));
  const db = await import(pathToFileURL(path.join(tempRoot, 'lib/localDatabase.mjs')));
  const programs = await import(pathToFileURL(path.join(tempRoot, 'domain/programs.mjs')));
  const { runV3Migrations } = await import(pathToFileURL(path.join(tempRoot, 'storage/migrations.mjs')));

  // 1. Built-in templates have valid contiguous phases 1..8
  const templates = programs.buildBuiltinProgramTemplates('2026-12-20T12:00:00.000Z');
  for (const pid of ['skill', 'hypertrophy']) {
    const t = templates[pid];
    assert.ok(t, `Missing built-in template ${pid}`);
    const check = programs.validateProgramPhases(t);
    assert.equal(check.valid, true, `Invalid phases for ${pid}: ${check.errors.join('; ')}`);
    assert.equal(t.durationWeeks, 8);
    assert.equal(programs.getPhaseForProgramWeek(t, 4)?.templateKey, 'deload');
  }

  // 2. Arbitrary-length (12-week) program validation & week storage without 8-week clamp
  const twelveWeekProgram = {
    id: 'custom_12w',
    version: 1,
    origin: 'cloned',
    name: '12-Week Block',
    blurb: 'Extended block',
    durationWeeks: 12,
    phases: programs.buildPhasesFromWeeks(
      'custom_12w',
      Array.from({ length: 12 }, (_, i) => ({
        week: i + 1,
        phase: i < 5 ? 'accumulation' : i === 5 ? 'deload' : i < 11 ? 'intensification' : 'test',
        note: `Week ${i + 1}`,
      })),
    ),
    schedule: templates.skill.schedule,
    weeks: [],
    workouts: templates.skill.workouts,
    updatedAt: '2026-12-20T12:00:00.000Z',
  };
  assert.equal(programs.validateProgramPhases(twelveWeekProgram).valid, true);
  assert.equal(programs.getPhaseForProgramWeek(twelveWeekProgram, 12)?.templateKey, 'test');
  storage.saveCurrentWeek(12, 'custom_12w');
  assert.equal(storage.loadCurrentWeek('custom_12w'), 12, 'storage must not clamp arbitrary programs to 8 weeks');

  // 3. Real v2 fixture migration
  storage.saveSettings({
    ...storage.DEFAULT_SETTINGS,
    athleteName: 'Elias',
    activeProgram: 'skill',
    bodyweight: 74,
    enjoyment: { bodyweight_pullup: 5 },
    coachRest: { bodyweight_pullup: 150 },
  });
  storage.saveCurrentWeek(3, 'skill');
  storage.saveCurrentWeek(2, 'hypertrophy');
  storage.saveProgramCycleStarts({ skill: '2026-12-01T08:00:00.000Z' });
  await db.createSession({
    id: 's_stale_cycle_0',
    date: '2026-10-15T10:00:00.000Z', // before cycleStartAt 2026-12-01 — must NOT mark Week 3 pull_a completed
    workoutId: 'pull_a',
    workoutName: 'Pull A',
    programId: 'skill',
    week: 3,
    exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8 }] }],
  });
  await db.createSession({
    id: 's_legacy_1',
    date: '2026-12-19T10:00:00.000Z',
    workoutId: 'push_a',
    workoutName: 'Push A',
    programId: 'skill',
    week: 3,
    exercises: [{ exerciseId: 'pppu', sets: [{ completed: true, skipped: false, actualReps: 8 }] }],
  });

  const firstRun = await runV3Migrations({ now: new Date('2026-12-20T12:00:00.000Z') });
  assert.deepEqual(firstRun.ranSteps, ['v3_profile', 'v3_program_versions', 'v3_enrollments']);

  const profile = await db.getAthleteProfile();
  assert.equal(profile?.displayName, 'Elias');
  assert.equal(profile?.bodyweightKg, 74);
  assert.equal(profile?.enjoyment?.bodyweight_pullup, 5);

  const versions = await db.listProgramVersions();
  assert.equal(versions.length, 2);
  assert.ok(await db.getProgramVersion('skill@v1'));
  assert.ok(await db.getProgramVersion('hypertrophy@v1'));

  const enrollments = await db.listEnrollments();
  assert.equal(enrollments.length, 2);
  const activeSkill = await db.getActiveEnrollment('skill');
  assert.equal(activeSkill?.id, 'enr_legacy_skill');
  assert.equal(activeSkill?.status, 'active');

  const skillWeek = await db.getWeekInstance('wk_legacy_skill_w3_a1');
  assert.ok(skillWeek);
  assert.equal(skillWeek.weekNumber, 3);
  const pushASlot = skillWeek.slots.find((s) => s.workoutId === 'push_a');
  assert.equal(pushASlot?.status, 'completed');
  assert.deepEqual(pushASlot?.completedSessionIds, ['s_legacy_1']);
  const pullASlot = skillWeek.slots.find((s) => s.workoutId === 'pull_a');
  assert.equal(pullASlot?.status, 'planned', 'Stale pre-cycle sessions must not mark current cycle slots completed');

  // Legacy cali.v1.* keys must remain untouched
  assert.equal(storage.loadSettings().athleteName, 'Elias');
  assert.equal(storage.loadCurrentWeek('skill'), 3);

  // 4. Idempotency: second run is a strict no-op
  const secondRun = await runV3Migrations({ now: new Date('2026-12-20T12:05:00.000Z') });
  assert.deepEqual(secondRun.ranSteps, []);
  assert.equal((await db.listEnrollments()).length, 2);
  assert.equal((await db.listWeekInstances()).length, 2);

  // 5. Partial crash recovery: simulate interruption after v3_profile
  await db.putMeta({ id: 'migration_state', schemaVersion: 3, completedSteps: ['v3_profile'], updatedAt: '2026-12-20T12:00:00.000Z' });
  const recoveryRun = await runV3Migrations({ now: new Date('2026-12-20T12:10:00.000Z') });
  assert.deepEqual(recoveryRun.ranSteps, ['v3_program_versions', 'v3_enrollments']);
  assert.equal((await db.listEnrollments()).length, 2, 'Recovery must not duplicate enrollments');
  assert.equal((await db.listProgramVersions()).length, 2, 'Recovery must not duplicate program versions');

  // ── Milestone 4: formatVersion 5 export, v4 compatibility, merge, rollback & IDB v2->v3 upgrade ──
  // 6. Export v5 snapshot & verify all collections included
  const exportedV5 = await db.exportAllTrainingData();
  assert.equal(exportedV5.formatVersion, 5);
  assert.equal(exportedV5.sessions.length, 2);
  assert.equal(exportedV5.athleteProfile?.displayName, 'Elias');
  assert.equal(exportedV5.programVersions.length, 2);
  assert.equal(exportedV5.enrollments.length, 2);
  assert.equal(exportedV5.weekInstances.length, 2);

  // 7. Malformed v5 backup rejected before mutating any store
  await assert.rejects(
    db.replaceAllTrainingData({ sessions: [], programs: 'not-an-array' }),
    /invalid program or progression collection/i,
  );
  await assert.rejects(
    db.replaceAllTrainingData({ sessions: [], athleteProfile: ['bad'] }),
    /invalid athlete profile/i,
  );
  assert.equal((await db.listSessions()).length, 2, 'Failed validation must not mutate existing sessions');

  // 8. Restoring a legacy formatVersion 4 backup + post-restore migration produces consistent v3 stores
  const legacyV4Backup = {
    formatVersion: 4,
    sessions: [{
      id: 's_v4_only',
      date: '2026-12-18T09:00:00.000Z',
      workoutId: 'upper_a',
      workoutName: 'Upper A',
      programId: 'hypertrophy',
      week: 2,
      exercises: [{ exerciseId: 'weighted_pushup', sets: [{ completed: true, skipped: false, actualReps: 10 }] }],
    }],
    customWorkouts: [{ id: 'cw_v4', name: 'Quick Core', exercises: ['hollow_hold'] }],
    bodyweightEntries: [{ id: 'weight_2026-12-18', date: '2026-12-18T08:00:00.000Z', weightKg: 72.5 }],
    settings: { ...storage.DEFAULT_SETTINGS, athleteName: 'Mara', activeProgram: 'hypertrophy', bodyweight: 72.5 },
    programWeeks: { hypertrophy: 2 },
    programCycleStarts: { hypertrophy: '2026-12-10T08:00:00.000Z' },
  };
  await db.replaceAllTrainingData(legacyV4Backup);
  storage.clearLocalData();
  storage.restoreLocalState(legacyV4Backup);
  await runV3Migrations({ now: new Date('2026-12-20T13:00:00.000Z'), resetState: true });

  assert.equal((await db.listSessions()).length, 1);
  assert.equal((await db.getAthleteProfile())?.displayName, 'Mara');
  assert.equal((await db.getActiveEnrollment('hypertrophy'))?.id, 'enr_legacy_hypertrophy');
  const hypWeek = await db.getWeekInstance('wk_legacy_hypertrophy_w2_a1');
  assert.equal(hypWeek?.slots.find((s) => s.workoutId === 'upper_a')?.status, 'completed');

  // 9. Merge v5 backup deduplicates by key and preserves existing athleteProfile
  const mergeResult = await db.mergeTrainingData({
    ...exportedV5,
    sessions: [
      ...exportedV5.sessions,
      { ...legacyV4Backup.sessions[0] }, // duplicate id must not be added twice
    ],
  });
  assert.equal(mergeResult.addedSessions, 2);
  assert.equal((await db.listSessions()).length, 3);
  assert.equal((await db.getAthleteProfile())?.displayName, 'Mara', 'Merge must preserve local athleteProfile');
  const mergedEnrollments = await db.listEnrollments();
  assert.ok(mergedEnrollments.some((e) => e.id === 'enr_legacy_skill'));
  assert.ok(mergedEnrollments.some((e) => e.id === 'enr_legacy_hypertrophy'));
  assert.equal(mergedEnrollments.filter((e) => e.status === 'active').length, 1, 'Merge must never leave two active enrollments');

  // 10. Simulated storage write error mid-Replace rolls back fallback stores cleanly
  const sessionsBeforeFail = await db.listSessions();
  const originalSetItem = globalThis.localStorage.setItem;
  let writeCount = 0;
  globalThis.localStorage.setItem = (k, v) => {
    writeCount += 1;
    if (writeCount === 3) throw new Error('Simulated QuotaExceededError');
    return originalSetItem(k, v);
  };
  await assert.rejects(
    db.replaceAllTrainingData({ sessions: [], customWorkouts: [], bodyweightEntries: [] }),
    /Could not save/,
  );
  globalThis.localStorage.setItem = originalSetItem;
  assert.equal((await db.listSessions()).length, sessionsBeforeFail.length, 'Failed Replace must roll back prior sessions');

  // 11. Mocked IndexedDB v2 -> v3 onupgradeneeded creates all 10 stores and secondary indexes
  const createdStores = new Map();
  const makeMockStore = (name) => {
    const indexes = new Map();
    return {
      name,
      indexes,
      indexNames: { contains: (idx) => indexes.has(idx) },
      createIndex: (idx, keyPath) => { indexes.set(idx, keyPath); },
      getAll: () => {
        const req = {};
        queueMicrotask(() => { req.result = []; req.onsuccess?.(); });
        return req;
      },
    };
  };
  // Pre-seed v2 stores to simulate upgrading an existing v2 DB
  ['sessions', 'customWorkouts', 'bodyweightEntries'].forEach((s) => createdStores.set(s, makeMockStore(s)));
  const mockDb = {
    objectStoreNames: { contains: (name) => createdStores.has(name) },
    createObjectStore: (name) => {
      const s = makeMockStore(name);
      createdStores.set(name, s);
      return s;
    },
    transaction: (name) => ({
      objectStore: (storeName) => createdStores.get(storeName || name),
    }),
    close: () => {},
  };
  globalThis.indexedDB = {
    open(name, version) {
      assert.equal(name, 'apex-personal-training');
      assert.equal(version, 3);
      const req = { result: mockDb, transaction: { objectStore: (s) => createdStores.get(s) } };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
  // Import a fresh copy of localDatabase.mjs so openDatabase() runs against our mock IDB
  const idbFresh = await import(pathToFileURL(path.join(tempRoot, 'lib/localDatabase.mjs')) + '?idbMock=1');
  await idbFresh.listSessions();
  for (const expectedStore of Object.values(idbFresh.STORES)) {
    assert.ok(createdStores.has(expectedStore), `IDB v3 upgrade must ensure store ${expectedStore}`);
  }
  assert.ok(createdStores.get('sessions').indexes.has('by_date'));
  assert.ok(createdStores.get('sessions').indexes.has('by_programId'));
  assert.ok(createdStores.get('sessions').indexes.has('by_enrollmentId'));
  assert.ok(createdStores.get('bodyweightEntries').indexes.has('by_date'));
  assert.ok(createdStores.get('programVersions').indexes.has('by_programId'));
  assert.ok(createdStores.get('enrollments').indexes.has('by_status'));
  assert.ok(createdStores.get('weekInstances').indexes.has('by_enrollmentId'));
  assert.ok(createdStores.get('weeklyReviews').indexes.has('by_weekInstanceId'));

  console.log('Califorge v3 migration, backup v5, and IDB upgrade checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
