import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-m7-test-'));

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
  await copyRewrite('src/lib/storage.js', 'lib/storage.mjs');
  await copyRewrite('src/lib/changelog.js', 'lib/changelog.mjs');
  await copyRewrite('src/domain/athleteProfile.js', 'domain/athleteProfile.mjs');
  await copyRewrite('src/domain/releases.js', 'domain/releases.mjs', [
    ["'../lib/changelog'", "'../lib/changelog.mjs'"],
  ]);

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const storage = await import(pathToFileURL(path.join(tempRoot, 'lib/storage.mjs')));
  const profile = await import(pathToFileURL(path.join(tempRoot, 'domain/athleteProfile.mjs')));
  const releases = await import(pathToFileURL(path.join(tempRoot, 'domain/releases.mjs')));

  // 1. Weekday budgets vs midnight-resetting today override
  storage.saveTimeBudget(45);
  storage.saveWeekdayBudget('wed', 55);
  const wedDay = new Date(2026, 11, 23, 10, 0); // Wednesday Dec 23
  const thuDay = new Date(2026, 11, 24, 8, 0);  // Thursday Dec 24
  assert.equal(storage.getWeekdayBudget(wedDay), 55);
  assert.equal(storage.getWeekdayBudget(thuDay), 45);
  storage.saveTodayTimeOverride(25, wedDay);
  assert.equal(storage.loadEffectiveTimeBudget(wedDay), 25, 'Home today override must apply on same day');
  assert.equal(storage.getWeekdayBudget(wedDay), 55, 'Home override must NOT overwrite Plan weekday default');
  assert.equal(storage.loadTimeBudget(), 45, 'Home override must NOT overwrite global default');
  assert.equal(storage.loadEffectiveTimeBudget(thuDay), 45, 'Today override must auto-expire after local midnight');

  // 2. AthleteProfile goal caps (0-2 primary, 0-2 secondary, 0-goal valid, no overlap)
  const emptyProfile = profile.normalizeAthleteProfile(null);
  assert.deepEqual(emptyProfile.goals, { primary: [], secondary: [] });
  const capped = profile.sanitizeAthleteGoals({
    primary: ['front_lever', 'handstand', 'planche', 'front_lever'],
    secondary: ['handstand', 'upper_hypertrophy', 'lower_strength', 'pull_strength'],
  });
  assert.deepEqual(capped.primary, ['front_lever', 'handstand']);
  assert.deepEqual(capped.secondary, ['upper_hypertrophy', 'lower_strength']);
  const joints = profile.sanitizeAthleteRestrictions({ avoidJoints: ['wrist', 'invalid_joint', 'wrist'] });
  assert.deepEqual(joints.avoidJoints, ['wrist']);

  // 3. Cohort detection & release onboarding
  const syntheticReleases = [
    {
      version: '3.1.0', releaseDate: '2027-01-15', kind: 'minor', headline: '3.1', summary: '3.1',
      trainingImpact: '', showUpdateIntro: true,
      features: [{ title: 'Feature B', detail: 'Detail B' }], improvements: [], fixes: [], exploreActions: [],
    },
    {
      version: '3.0.1', releaseDate: '2027-01-05', kind: 'patch', headline: 'Patch', summary: 'Patch',
      trainingImpact: '', showUpdateIntro: false,
      features: [], improvements: [], fixes: [{ title: 'Fix', detail: 'Silent' }], exploreActions: [],
    },
    {
      version: '3.0.0', releaseDate: '2027-01-01', kind: 'major', headline: '3.0', summary: '3.0',
      trainingImpact: '', showUpdateIntro: true,
      features: [{ title: 'Feature A', detail: 'Detail A' }], improvements: [], fixes: [], exploreActions: [],
    },
  ];

  // Brand-new user -> Welcome, NEVER retrospective update changelog
  const newUser = releases.evaluateReleaseOnboarding({
    releaseState: null,
    currentVersion: '3.1.0',
    releases: syntheticReleases,
    hasHistory: false,
    hasExistingProfile: false,
  });
  assert.equal(newUser.mode, 'welcome');
  assert.equal(newUser.cohort, 'new');
  assert.equal(newUser.highlights.length, 0);

  // After skipping welcome -> relaunch stays silent
  const ackNew = releases.buildAcknowledgedReleaseState({
    previous: null, cohort: 'new', currentVersion: '3.1.0', action: 'skipped', nowIso: '2027-01-16T08:00:00.000Z',
  });
  assert.equal(
    releases.evaluateReleaseOnboarding({
      releaseState: ackNew, currentVersion: '3.1.0', releases: syntheticReleases, hasHistory: false, hasExistingProfile: false,
    }).mode,
    'none',
  );

  // Existing user multi-version jump (2.6.1 -> 3.1.0) aggregates highlights in one sheet
  const existingJump = releases.evaluateReleaseOnboarding({
    releaseState: {
      id: 'release_state', schemaVersion: 1, firstSeenVersion: '2.6.1', firstSeenAt: '2026-12-01T00:00:00.000Z',
      userCohort: 'existing', onboardingStatus: 'completed', acknowledgedVersion: '2.6.1', acknowledgedHistory: [],
    },
    currentVersion: '3.1.0',
    releases: syntheticReleases,
    hasHistory: true,
    hasExistingProfile: true,
    displayName: 'Elias',
    counts: { sessions: 15, customWorkouts: 2 },
  });
  assert.equal(existingJump.mode, 'upgrade');
  assert.ok(existingJump.headline.includes('Elias'));
  assert.ok(existingJump.reassurance?.includes('15 logged workouts'));
  assert.equal(existingJump.highlights.length, 2, 'Must merge highlights from 3.1.0 and 3.0.0 while skipping silent patch 3.0.1');

  // Mid-workout upgrade defers intro cleanly
  assert.equal(
    releases.evaluateReleaseOnboarding({
      releaseState: null, currentVersion: '3.1.0', releases: syntheticReleases,
      hasHistory: true, hasExistingProfile: true, hasActiveSession: true,
    }).mode,
    'none',
  );

  // Silent patch (3.0.0 -> 3.0.1) does not interrupt
  assert.equal(
    releases.evaluateReleaseOnboarding({
      releaseState: {
        id: 'release_state', schemaVersion: 1, firstSeenVersion: '3.0.0', firstSeenAt: '2027-01-01T00:00:00.000Z',
        userCohort: 'existing', onboardingStatus: 'completed', acknowledgedVersion: '3.0.0', acknowledgedHistory: [],
      },
      currentVersion: '3.0.1',
      releases: syntheticReleases,
      hasHistory: true,
      hasExistingProfile: true,
    }).mode,
    'none',
  );

  // Existing changelog 1.0.0..2.6.1 preserved intact
  const normalizedBuiltin = releases.normalizeReleaseEntries();
  assert.ok(normalizedBuiltin.length >= 10);
  assert.equal(normalizedBuiltin[0].version, releases.CURRENT_VERSION);

  console.log('Califorge M7 athlete context, weekday budgets, and release onboarding checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
