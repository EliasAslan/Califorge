// @ts-check
// Reusable release metadata and cohort-aware onboarding evaluator.
// Extends src/lib/changelog.js without replacing or losing 1.0.0-2.6.1 history.
import { CHANGELOG, CURRENT_VERSION } from '../lib/changelog';

/**
 * @typedef {Object} ReleaseChangeItem
 * @property {string} title
 * @property {string} detail
 */

/**
 * @typedef {Object} ReleaseEntry
 * @property {string} version
 * @property {string} releaseDate
 * @property {'major' | 'minor' | 'patch'} kind
 * @property {string} headline
 * @property {string} summary
 * @property {string} trainingImpact
 * @property {boolean} showUpdateIntro
 * @property {ReleaseChangeItem[]} features
 * @property {ReleaseChangeItem[]} improvements
 * @property {ReleaseChangeItem[]} fixes
 * @property {Array<{ label: string, route: string }>} exploreActions
 */

/**
 * @typedef {Object} ReleaseStateRecord
 * @property {string} id
 * @property {number} schemaVersion
 * @property {string} firstSeenVersion
 * @property {string} firstSeenAt
 * @property {'new' | 'existing'} userCohort
 * @property {'pending' | 'completed' | 'skipped'} onboardingStatus
 * @property {string | null} acknowledgedVersion
 * @property {Array<{ version: string, acknowledgedAt: string, action: string }>} acknowledgedHistory
 */

/**
 * Compare two semver strings (major.minor.patch). Returns -1, 0, or 1.
 *
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {-1 | 0 | 1}
 */
export function compareSemver(a, b) {
  const pa = String(a || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/**
 * Map existing CHANGELOG entries into the structured ReleaseEntry schema.
 *
 * @param {Array<{ version: string, date: string, type: string, title: string, changes: Array<{ label: string, detail: string }> }>} [rawChangelog]
 * @returns {ReleaseEntry[]}
 */
export function normalizeReleaseEntries(rawChangelog = CHANGELOG) {
  return (rawChangelog || []).map((entry) => {
    /** @type {'major' | 'minor' | 'patch'} */
    const kind = entry.type === 'major' ? 'major' : entry.type === 'fix' ? 'patch' : 'minor';
    const items = (entry.changes || []).map((c) => ({ title: c.label, detail: c.detail }));
    return {
      version: entry.version,
      releaseDate: entry.date,
      kind,
      headline: entry.title,
      summary: items[0]?.detail || entry.title,
      trainingImpact: 'Your past workouts and current program stayed right where you left them.',
      showUpdateIntro: kind !== 'patch',
      features: kind === 'patch' ? [] : items,
      improvements: [],
      fixes: kind === 'patch' ? items : [],
      exploreActions: [{ label: 'See version history', route: '/profile/updates' }],
    };
  });
}

/**
 * Determine whether to show New-User Welcome, Existing-User Upgrade Intro, or nothing.
 * Pure function: never shows retrospective changelogs to brand-new users and never
 * interrupts an active workout.
 *
 * @param {Object} params
 * @param {ReleaseStateRecord | null | undefined} params.releaseState
 * @param {string} [params.currentVersion]
 * @param {ReleaseEntry[]} [params.releases]
 * @param {boolean} params.hasHistory
 * @param {boolean} params.hasExistingProfile
 * @param {boolean} [params.hasActiveSession]
 * @param {string | null} [params.displayName]
 * @param {{ sessions?: number, customWorkouts?: number }} [params.counts]
 * @returns {{
 *   mode: 'none' | 'welcome' | 'upgrade',
 *   cohort: 'new' | 'existing',
 *   headline: string,
 *   reassurance: string | null,
 *   highlights: ReleaseChangeItem[],
 *   fromVersion: string | null,
 *   toVersion: string,
 * }}
 */
export function evaluateReleaseOnboarding({
  releaseState,
  currentVersion = CURRENT_VERSION,
  releases = normalizeReleaseEntries(),
  hasHistory,
  hasExistingProfile,
  hasActiveSession = false,
  displayName = null,
  counts = {},
}) {
  const isExisting = releaseState?.userCohort === 'existing'
    || (!releaseState && (hasHistory || hasExistingProfile));
  /** @type {'new' | 'existing'} */
  const cohort = isExisting ? 'existing' : 'new';

  // Never interrupt an active workout in progress.
  if (hasActiveSession) {
    return {
      mode: 'none',
      cohort,
      headline: '',
      reassurance: null,
      highlights: [],
      fromVersion: releaseState?.acknowledgedVersion || null,
      toVersion: currentVersion,
    };
  }

  // Brand-new user: show calm Welcome once, never a retrospective changelog.
  if (cohort === 'new') {
    const alreadyOnboarded = releaseState?.onboardingStatus === 'completed'
      || releaseState?.onboardingStatus === 'skipped'
      || (releaseState?.acknowledgedVersion != null && compareSemver(releaseState.acknowledgedVersion, currentVersion) >= 0);
    if (alreadyOnboarded) {
      return { mode: 'none', cohort, headline: '', reassurance: null, highlights: [], fromVersion: releaseState?.acknowledgedVersion || null, toVersion: currentVersion };
    }
    return {
      mode: 'welcome',
      cohort,
      headline: 'Welcome to Califorge',
      reassurance: 'Everything stays on this device. Start with a built-in program or set optional goals.',
      highlights: [],
      fromVersion: null,
      toVersion: currentVersion,
    };
  }

  // Existing user: check for intervening showUpdateIntro releases since acknowledgedVersion.
  const ackVersion = releaseState?.acknowledgedVersion || null;
  if (ackVersion && compareSemver(ackVersion, currentVersion) >= 0) {
    return { mode: 'none', cohort, headline: '', reassurance: null, highlights: [], fromVersion: ackVersion, toVersion: currentVersion };
  }

  const unseen = (releases || []).filter((r) => {
    if (!r.showUpdateIntro) return false;
    if (compareSemver(r.version, currentVersion) > 0) return false;
    if (!ackVersion) return compareSemver(r.version, currentVersion) === 0;
    return compareSemver(r.version, ackVersion) > 0;
  });

  if (!unseen.length) {
    return { mode: 'none', cohort, headline: '', reassurance: null, highlights: [], fromVersion: ackVersion, toVersion: currentVersion };
  }

  // Merge top 4 highlights across single or multi-version jumps.
  /** @type {ReleaseChangeItem[]} */
  const highlights = [];
  for (const rel of unseen) {
    const items = [...rel.features, ...rel.improvements];
    for (const item of items) {
      if (highlights.length < 4) highlights.push(item);
    }
  }

  const cleanName = typeof displayName === 'string' && displayName.trim() && displayName.trim() !== 'Athlete'
    ? displayName.trim()
    : null;
  const headline = cleanName
    ? `What is new in Califorge ${currentVersion}, ${cleanName}`
    : `What is new in Califorge ${currentVersion}`;

  const sessionCount = Number(counts?.sessions) || 0;
  const routineCount = Number(counts?.customWorkouts) || 0;
  const parts = [];
  if (sessionCount > 0) parts.push(`${sessionCount} logged ${sessionCount === 1 ? 'workout' : 'workouts'}`);
  if (routineCount > 0) parts.push(`${routineCount} custom ${routineCount === 1 ? 'routine' : 'routines'}`);
  const reassurance = parts.length > 0
    ? `Your ${parts.join(' and ')} stayed right where you left them.`
    : 'Your training plan and local data stayed right where you left them.';

  return {
    mode: 'upgrade',
    cohort,
    headline,
    reassurance,
    highlights,
    fromVersion: ackVersion,
    toVersion: currentVersion,
  };
}

/**
 * Create the updated ReleaseStateRecord after acknowledging Welcome or Upgrade Intro.
 *
 * @param {Object} params
 * @param {ReleaseStateRecord | null | undefined} params.previous
 * @param {'new' | 'existing'} params.cohort
 * @param {string} [params.currentVersion]
 * @param {'completed' | 'skipped' | 'dismissed'} params.action
 * @param {string} params.nowIso
 * @returns {ReleaseStateRecord}
 */
export function buildAcknowledgedReleaseState({
  previous,
  cohort,
  currentVersion = CURRENT_VERSION,
  action,
  nowIso,
}) {
  const prevHistory = Array.isArray(previous?.acknowledgedHistory) ? previous.acknowledgedHistory : [];
  return {
    id: 'release_state',
    schemaVersion: 1,
    firstSeenVersion: previous?.firstSeenVersion || currentVersion,
    firstSeenAt: previous?.firstSeenAt || nowIso,
    userCohort: cohort,
    onboardingStatus: action === 'skipped' ? 'skipped' : 'completed',
    acknowledgedVersion: currentVersion,
    acknowledgedHistory: [
      ...prevHistory,
      { version: currentVersion, acknowledgedAt: nowIso, action },
    ],
  };
}

export { CURRENT_VERSION };
