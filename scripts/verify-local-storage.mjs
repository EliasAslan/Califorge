import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const db = await import('../src/lib/localDatabase.js');
const storage = await import('../src/lib/storage.js');

await db.deleteAllSessions();
await db.deleteAllCustomWorkouts();

const later = await db.createSession({
  date: '2026-10-12T12:00:00.000Z',
  workoutName: 'Pull',
  exercises: [{ exerciseId: 'pullup', sets: [] }],
});
const earlier = await db.createSession({
  date: '2026-10-10T12:00:00.000Z',
  workoutName: 'Push',
  exercises: [{ exerciseId: 'pushup', sets: [] }],
});
assert.ok(later.id);
assert.deepEqual((await db.listSessions()).map((s) => s.workoutName), ['Push', 'Pull']);

const routine = await db.createCustomWorkout({ name: 'Skill day', exercises: ['pa_handstand'] });
assert.ok(routine.id);
assert.equal((await db.listCustomWorkouts()).length, 1);
await db.deleteCustomWorkout(routine.id);
assert.equal((await db.listCustomWorkouts()).length, 0);

await db.replaceAllTrainingData({
  sessions: [{ id: 'imported-session', date: '2026-10-20T12:00:00.000Z', exercises: [] }],
  customWorkouts: [{ id: 'imported-routine', name: 'Imported', exercises: ['pa_hspu'] }],
});
assert.deepEqual((await db.listSessions()).map((s) => s.id), ['imported-session']);
assert.deepEqual((await db.listCustomWorkouts()).map((w) => w.id), ['imported-routine']);

await assert.rejects(
  db.replaceAllTrainingData({ sessions: [{ exercises: 'not-an-array' }], customWorkouts: [] }),
  /invalid workout session/i,
);
assert.deepEqual((await db.listSessions()).map((s) => s.id), ['imported-session']);

await db.clearAllTrainingData();
assert.equal((await db.listSessions()).length, 0);
assert.equal((await db.listCustomWorkouts()).length, 0);

// Settings, cycle state and an in-progress session are portable too.
storage.saveSettings({ ...storage.DEFAULT_SETTINGS, athleteName: 'Backup athlete' });
storage.saveCurrentWeek(4, 'skill');
storage.saveActiveSession({ id: 'active-session', workoutName: 'Paused pull' });
storage.restoreLocalState({
  settings: { athleteName: 'Restored athlete', activeProgram: 'skill' },
  programWeeks: { skill: 2 },
  programCycleStarts: { skill: '2026-10-01T00:00:00.000Z' },
  activeSession: { id: 'restored-active', workoutName: 'Restored workout', exercises: [{ exerciseId: 'pushup', sets: [] }] },
});
assert.equal(storage.loadSettings().athleteName, 'Restored athlete');
assert.equal(storage.loadCurrentWeek('skill'), 2);
assert.equal(storage.loadCycleStartAt('skill'), '2026-10-01T00:00:00.000Z');
assert.equal(storage.loadActiveSession().id, 'restored-active');

// A corrupt activeSession inside a backup is dropped instead of breaking resume.
storage.restoreLocalState({ activeSession: { id: 'broken-active' } });
assert.equal(storage.loadActiveSession(), null);

// An in-progress local session wins over a backup snapshot.
const localDraft = { id: 'local-active', workoutName: 'Live workout', exercises: [{ exerciseId: 'pushup', sets: [] }] };
storage.restoreLocalState(
  { activeSession: { id: 'backup-active', workoutName: 'Old workout', exercises: [{ exerciseId: 'pushup', sets: [] }] } },
  { localActiveSession: localDraft },
);
assert.equal(storage.loadActiveSession().id, 'local-active');

// Merge-mode backup preserves existing local records while deduplicating matches.
await db.replaceAllTrainingData({
  sessions: [{ id: 's1', date: '2026-10-20T12:00:00.000Z', workoutName: 'Push', exercises: [{ exerciseId: 'pushup', sets: [{ completed: true }] }] }],
  customWorkouts: [{ id: 'w1', name: 'Morning Push', exercises: ['pushup'] }],
  bodyweightEntries: [{ id: 'weight_2026-10-20', date: '2026-10-20T08:00:00.000Z', weightKg: 72 }],
});
const mergeStats = await db.mergeTrainingData({
  sessions: [
    { id: 's1', date: '2026-10-20T12:00:00.000Z', workoutName: 'Push', exercises: [{ exerciseId: 'pushup', sets: [{ completed: true }] }] },
    { id: 's2', date: '2026-10-22T12:00:00.000Z', workoutName: 'Pull', exercises: [{ exerciseId: 'door_pullup', sets: [{ completed: true }] }] },
  ],
  customWorkouts: [
    { id: 'w-dup', name: '  morning push ', exercises: ['pushup'] },
    { id: 'w2', name: 'Home Pull', exercises: ['door_pullup'] },
  ],
  bodyweightEntries: [
    { id: 'weight_2026-10-20', date: '2026-10-20T09:00:00.000Z', weightKg: 72 },
    { id: 'weight_2026-10-22', date: '2026-10-22T08:00:00.000Z', weightKg: 71.5 },
  ],
});
assert.equal(mergeStats.addedSessions, 1);
assert.equal(mergeStats.addedWorkouts, 1);
assert.equal(mergeStats.addedWeighIns, 1);
assert.equal((await db.listSessions()).length, 2);
assert.equal((await db.listCustomWorkouts()).length, 2);
assert.equal((await db.listBodyweightEntries()).length, 2);

storage.saveSettings({ ...storage.DEFAULT_SETTINGS, athleteName: 'Local', enjoyment: { pushup: 5 } });
storage.mergeLocalState({
  settings: { athleteName: 'Backup', enjoyment: { pushup: 2, door_pullup: 4 }, coachRest: { door_pullup: 150 } },
});
assert.equal(storage.loadSettings().athleteName, 'Local', 'mergeLocalState must preserve local profile name');
assert.equal(storage.loadSettings().enjoyment.pushup, 5, 'mergeLocalState must preserve existing enjoyment rating');
assert.equal(storage.loadSettings().enjoyment.door_pullup, 4, 'mergeLocalState must add missing enjoyment rating');
assert.equal(storage.loadSettings().coachRest.door_pullup, 150, 'mergeLocalState must merge learned coach rest');

// Idempotent session upsert: saving the same deterministic session id twice must not duplicate history.
await db.deleteAllSessions();
await db.createSession({ id: 'session_dup_test', date: '2026-11-01T10:00:00.000Z', workoutName: 'Push A', exercises: [] });
await db.createSession({ id: 'session_dup_test', date: '2026-11-01T10:00:00.000Z', workoutName: 'Push A', note: 'Updated', exercises: [] });
const afterUpsert = await db.listSessions();
assert.equal(afterUpsert.length, 1, 'createSession with same id must be idempotent');
assert.equal(afterUpsert[0].note, 'Updated');

// Weigh-in deletion removes only the targeted entry.
await db.deleteAllBodyweightEntries();
const wA = await db.createBodyweightEntry({ date: '2026-11-01T08:00:00.000Z', weightKg: 73.2 });
const wB = await db.createBodyweightEntry({ date: '2026-11-02T08:00:00.000Z', weightKg: 72.8 });
assert.equal((await db.listBodyweightEntries()).length, 2);
await db.deleteBodyweightEntry(wA.id);
assert.deepEqual((await db.listBodyweightEntries()).map((e) => e.id), [wB.id], 'deleteBodyweightEntry removes targeted weigh-in');

// Pausing during rest freezes remaining seconds; resuming rebuilds restEndsAt from that exact remainder.
const t0 = 1_700_000_000_000;
const restSession = {
  id: 's_rest_pause',
  startedAt: t0,
  resumeAt: t0,
  lastActivityAt: t0 + 30_000,
  activeMs: 10_000,
  paused: false,
  phase: 'rest',
  restEndsAt: t0 + 95_000, // 65s left at t0 + 30_000
  cursor: { exerciseIndex: 0, setIndex: 0 },
  exercises: [{ exerciseId: 'pushup', durationMs: 0, timingStartedAt: t0, sets: [{ completed: true }] }],
};
storage.pauseSessionTimers(restSession, t0 + 30_000);
assert.equal(restSession.paused, true);
assert.equal(restSession.restEndsAt, null, 'restEndsAt clears while paused');
assert.equal(restSession.pausedRestSec, 65, 'pausedRestSec captures exact remaining rest seconds');
assert.equal(restSession.activeMs, 40_000, 'activeMs banks active elapsed time on pause');

// Resume 5 minutes later: rest timer resumes with the exact 65s remaining.
const resumeTime = t0 + 330_000;
storage.resumeSessionTimers(restSession, resumeTime);
assert.equal(restSession.paused, false);
assert.equal(restSession.pausedRestSec, null);
assert.equal(restSession.restEndsAt, resumeTime + 65_000, 'resume restores frozen rest countdown');
assert.equal(restSession.activeMs, 40_000, 'paused duration does not add to activeMs');

// First-time equipment nudge dismissal persists and resets cleanly on clearLocalData.
assert.equal(storage.hasDismissedEquipmentNudge(), false);
storage.dismissEquipmentNudge();
assert.equal(storage.hasDismissedEquipmentNudge(), true);
storage.clearLocalData();
assert.equal(storage.hasDismissedEquipmentNudge(), false);

console.log('Califorge local storage checks passed.');
