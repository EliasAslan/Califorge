import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Exercise search: forgiving spelling, German words, ranking by name.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const sourceRoot = path.resolve('src/lib');
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'apex-search-test-'));
try {
  for (const file of ['storage.js', 'appearance.js', 'exerciseAdaptations.js', 'programData.js', 'exerciseSearch.js']) {
    let source = await fs.readFile(path.join(sourceRoot, file), 'utf8');
    source = source
      .replaceAll("'./storage'", "'./storage.mjs'")
      .replaceAll("'./appearance'", "'./appearance.mjs'")
      .replaceAll("'./programData'", "'./programData.mjs'")
      .replaceAll("'./exerciseAdaptations'", "'./exerciseAdaptations.mjs'");
    await fs.writeFile(path.join(tempRoot, file.replace(/\.js$/, '.mjs')), source);
  }
  const { LIBRARY_EXERCISES } = await import(pathToFileURL(path.join(tempRoot, 'programData.mjs')));
  const { searchExercises, normalizeSearchText, recentExerciseIds } = await import(pathToFileURL(path.join(tempRoot, 'exerciseSearch.mjs')));

  assert.equal(normalizeSearchText('Pull-Up · Tier 2'), 'pull up tier 2');
  assert.equal(normalizeSearchText('Liegestütz'), 'liegestutz');

  assert.equal(searchExercises(LIBRARY_EXERCISES, '').length, LIBRARY_EXERCISES.length, 'Empty query keeps everything');
  assert.equal(searchExercises(LIBRARY_EXERCISES, 'zzqx').length, 0, 'Nonsense finds nothing');

  const names = (query) => searchExercises(LIBRARY_EXERCISES, query).map((e) => e.name.toLowerCase());
  for (const query of ['pullup', 'pull up', 'Pull-Up', 'klimmzug']) {
    assert.ok(names(query).some((n) => n.includes('pull')), `"${query}" should find a pull-up`);
  }
  assert.ok(names('liegestütz').some((n) => n.includes('push')), 'German push-up word works');
  assert.ok(names('planche').length >= 2, 'Planche family is found');
  assert.ok(names('planche')[0].includes('planche'), 'Name matches rank first');
  assert.ok(names('tuck planche').every((n) => n.includes('planche')), 'All words have to match');

  const recent = recentExerciseIds([
    { created_date: '2026-12-01', exercises: [{ exerciseId: 'a', sets: [{ completed: true }] }] },
    { created_date: '2026-12-10', exercises: [
      { exerciseId: 'b', sets: [{ completed: true }] },
      { exerciseId: 'c', sets: [{ completed: true, skipped: true }] },
    ] },
  ]);
  assert.deepEqual(recent, ['b', 'a'], 'Recent exercises are newest first and skip skipped-only ones');

  console.log('exercise search checks passed');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
