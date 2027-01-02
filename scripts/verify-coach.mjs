import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Rule-based coach checks: runs the pure lib modules in Node, like the other verify scripts.
const sourceRoot = path.resolve('src/lib');
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-coach-test-'));
const modules = ['storage.js', 'appearance.js', 'exerciseAdaptations.js', 'programData.js', 'coachCues.js', 'trainingLogic.js', 'coach.js'];
try {
  for (const file of modules) {
    let source = await fs.readFile(path.join(sourceRoot, file), 'utf8');
    for (const name of ['storage', 'appearance', 'programData', 'coachCues', 'exerciseAdaptations', 'trainingLogic']) {
      source = source.replaceAll(`'./${name}'`, `'./${name}.mjs'`);
    }
    await fs.writeFile(path.join(tempRoot, file.replace(/\.js$/, '.mjs')), source);
  }
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const coach = await import(pathToFileURL(path.join(tempRoot, 'coach.mjs')));
  const logic = await import(pathToFileURL(path.join(tempRoot, 'trainingLogic.mjs')));
  const storage = await import(pathToFileURL(path.join(tempRoot, 'storage.mjs')));

  const DAY = 86400000;
  const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
  const done = (actualReps, extra = {}) => ({ completed: true, skipped: false, actualReps, ...extra });
  const open = () => ({ completed: false, skipped: false, actualReps: null, actualSec: null, weight: null });
  const dipSession = (days, reps, extra = {}) => ({
    date: ago(days),
    startedAt: Date.now() - days * DAY,
    durationSec: 1800,
    ...extra,
    exercises: [{ exerciseId: 'ring_dips', sets: reps.map((r) => done(r)) }],
  });
  const entry = (sets) => ({ exerciseId: 'ring_dips', name: 'Ring Dips', type: 'reps', restSec: 120, sets });
  const ask = (sessions, sets, setIndex = 0) => coach.getCoachAdvice({ entry: entry(sets), setIndex, sessions, week: 1, programId: 'skill' });

  // First time: the coach says it is learning.
  const fresh = ask([], [open(), open(), open()]);
  assert.deepEqual(fresh.reasons, ['First time']);

  // A fast responder starts with higher targets than plain double progression.
  const fast = [dipSession(9, [6, 6, 6]), dipSession(6, [7, 7, 6]), dipSession(3, [9, 8, 7])];
  const base = logic.getRepRecommendation('ring_dips', fast, 1, 'skill');
  const fastAdvice = ask(fast, [open(), open(), open()]);
  assert.ok(fastAdvice.reasons.includes('You progress fast here'), fastAdvice.reasons.join());
  assert.ok(fastAdvice.targets.every((t, i) => t >= base.targets[i]));
  assert.ok(fastAdvice.targets.some((t, i) => t > base.targets[i]));
  assert.ok(fastAdvice.adjust?.targets?.list.length === 3);

  // The last session felt hard: hold the numbers instead of adding.
  const hard = [dipSession(6, [7, 7, 6]), dipSession(3, [8, 7, 7], { feel: 'hard' })];
  const hardAdvice = ask(hard, [open(), open(), open()]);
  assert.deepEqual(hardAdvice.targets, [8, 7, 7]);
  assert.ok(hardAdvice.reasons.includes('Last sessions felt hard'));

  // Live: a set below the range lowers the rest of today's targets and adds rest.
  const grind = ask(fast, [done(4), open(), open()], 1);
  assert.equal(grind.grade, 'caution');
  assert.equal(grind.adjust.restSec, 150);
  assert.deepEqual(grind.adjust.targets.list.map((t) => t.value), [4, 4]);

  // Applying changes today's sets and rest, but a single tough set is not remembered.
  const session = { exercises: [entry([done(4), open(), open()])] };
  const applied = coach.applyCoachAdjustments(session, 0, grind.adjust);
  assert.equal(applied.exercises[0].restSec, 150);
  assert.equal(applied.exercises[0].sets[1].suggestedReps, 4);
  assert.equal(storage.loadSettings().coachRest?.ring_dips, undefined);
  // Asking again does not stack more rest on top.
  const again = coach.getCoachAdvice({ entry: applied.exercises[0], setIndex: 1, sessions: fast, week: 1, programId: 'skill' });
  assert.equal(again.adjust, null);

  // A logged joint tag switches the coach to protection mode.
  const tweak = ask(fast, [done(8, { tags: ['elbow'] }), open(), open()], 1);
  assert.equal(tweak.grade, 'caution');
  assert.match(tweak.text, /Elbow tweak/);

  // Clearly ahead of plan raises the remaining targets.
  const ahead = ask(fast, [done(11), open(), open()], 1);
  assert.equal(ahead.grade, "strong");
  assert.match(ahead.text, /Ahead of plan|Above the range/);

  // Recurring big drop-off: rest is increased and remembered for the next session.
  const fading = [dipSession(6, [10, 7, 5]), dipSession(3, [10, 7, 5])];
  const fadingAdvice = ask(fading, [open(), open(), open()]);
  assert.equal(fadingAdvice.adjust.restSec, 150);
  assert.equal(fadingAdvice.adjust.persistRest, true);
  coach.applyCoachAdjustments({ exercises: [entry([open(), open(), open()])] }, 0, fadingAdvice.adjust);
  assert.equal(storage.loadSettings().coachRest.ring_dips, 150);
  const rebuilt = logic.buildCustomSession('Test', ['ring_dips'], 1, 'full', 'skill');
  assert.equal(rebuilt.exercises[0].restSec, 150);

  // Debrief notices a new best and summarizes the athlete.
  const debrief = coach.getCoachDebrief({ week: 1, programId: 'skill', exercises: [entry([done(10), done(9), done(8)])] }, fast);
  assert.match(debrief.items[0].learned, /New best: 10/);
  assert.ok(debrief.athlete.sessions === 4);
  const profile = coach.buildAthleteProfile(fast);
  assert.equal(profile.perWeek, 0.8);

  // Skill practice gets no rep coaching.
  assert.equal(coach.getCoachAdvice({ entry: { exerciseId: 'hs_freestanding', sets: [open()] }, sessions: [] }), null);

  // 'pain' and 'failed' tags trigger live coach protection just like tendon/RPE10.
  const painSet = ask(fast, [done(8, { tags: ['pain'] }), open(), open()], 1);
  assert.equal(painSet.grade, 'caution');
  assert.match(painSet.text, /Joint discomfort/);
  const failedSet = ask(fast, [done(8, { tags: ['failed'] }), open(), open()], 1);
  assert.equal(failedSet.grade, 'caution');
  assert.match(failedSet.text, /max effort/);

  // Live raised targets stay aligned to full set indices (no off-by-one shift).
  assert.equal(ahead.targets.length, 3);
  assert.equal(ahead.targets[1], ahead.adjust.targets.list.find((item) => item.index === 1)?.value);

  console.log('Coach checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
