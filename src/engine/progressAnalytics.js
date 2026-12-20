// @ts-check
// Epistemic Progress Analytics (5-layer separation):
// Observed Fact -> Computed Metric -> Evidence-Gated Trend -> Confounder-Checked Hypothesis -> Recommendation.
// Pure module: grounded strictly in data Califorge actually collects.
import { defaultCatalogProvider } from '../domain/catalogProvider';

/**
 * @typedef {import('../domain/catalogProvider').CatalogProvider} CatalogProvider
 */

const DAY_MS = 86400000;
const TENDON_TAGS = new Set(['wrist', 'elbow', 'shoulder']);

/**
 * @param {number[]} values
 * @returns {number | null}
 */
const median = (values) => {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Analyze bodyweight trend with explicit minimum-data gate (>= 4 weigh-ins across >= 14 days).
 *
 * @param {Array<{ date?: string, weightKg?: number }>} bodyweightEntries
 * @returns {{
 *   status: 'insufficient_data' | 'gaining' | 'losing' | 'stable',
 *   count: number,
 *   spanDays: number,
 *   deltaKg: number | null,
 *   label: string
 * }}
 */
export function analyzeBodyweightTrend(bodyweightEntries = []) {
  const valid = (Array.isArray(bodyweightEntries) ? bodyweightEntries : [])
    .map((e) => ({
      time: new Date(e?.date || 0).getTime(),
      weightKg: Number(e?.weightKg),
    }))
    .filter((e) => Number.isFinite(e.time) && Number.isFinite(e.weightKg) && e.weightKg > 0)
    .sort((a, b) => a.time - b.time);

  if (valid.length < 4) {
    return {
      status: 'insufficient_data',
      count: valid.length,
      spanDays: 0,
      deltaKg: null,
      label: `Building baseline (${valid.length}/4 weigh-ins)`,
    };
  }

  const spanDays = (valid[valid.length - 1].time - valid[0].time) / DAY_MS;
  if (spanDays < 14) {
    return {
      status: 'insufficient_data',
      count: valid.length,
      spanDays: Math.round(spanDays),
      deltaKg: null,
      label: `Building baseline (${Math.round(spanDays)}/14 days)`,
    };
  }

  const deltaKg = Number((valid[valid.length - 1].weightKg - valid[0].weightKg).toFixed(2));
  const status = deltaKg >= 0.8 ? 'gaining' : deltaKg <= -0.8 ? 'losing' : 'stable';
  const sign = deltaKg > 0 ? '+' : '';
  return {
    status,
    count: valid.length,
    spanDays: Math.round(spanDays),
    deltaKg,
    label: `${sign}${deltaKg} kg over ${Math.round(spanDays)} days`,
  };
}

/**
 * Run the 5-layer epistemic analysis for a single exercise.
 *
 * @param {Object} params
 * @param {string} params.exerciseId
 * @param {Array<any>} [params.sessions]
 * @param {Array<{ date?: string, weightKg?: number }>} [params.bodyweightEntries]
 * @param {CatalogProvider} [params.catalog]
 * @param {number} [params.nowMs]
 * @returns {{
 *   exerciseId: string,
 *   observed: { sessionCount: number, recentTendonTags: string[], medianGapDays: number | null },
 *   metric: { bestFirst: number | null, bestLatest: number | null, delta: number | null, unit: string },
 *   trend: { status: 'insufficient_data' | 'improving' | 'flat' | 'declining', label: string },
 *   hypothesis: {
 *     code: 'insufficient_data' | 'progressing' | 'relative_strength_progress' | 'tendon_signal' | 'low_frequency' | 'submaximal_effort' | 'possible_stall',
 *     summary: string,
 *     confoundersChecked: string[]
 *   },
 *   recommendation: {
 *     action: 'collect_more_data' | 'stay_the_course' | 'hold_progression' | 'increase_frequency' | 'push_closer_to_target' | 'adjust_stimulus',
 *     text: string,
 *     confidence: 'low' | 'medium' | 'high',
 *     evidence: string[]
 *   }
 * }}
 */
export function analyzeExerciseEpistemicProgress({
  exerciseId,
  sessions = [],
  bodyweightEntries = [],
  catalog = defaultCatalogProvider,
  nowMs = Date.now(),
}) {
  const canonicalId = catalog.resolveAlias(exerciseId);
  const def = catalog.getExercise(canonicalId);
  const isHold = def?.type === 'hold' || def?.type === 'skill';
  const unit = isHold ? 's' : ' reps';
  const windowCutoff = nowMs - 35 * DAY_MS;

  // 1. Observed Facts (comparable canonical sessions within 35d)
  const comparable = (Array.isArray(sessions) ? sessions : [])
    .map((s) => {
      const time = new Date(s?.date || s?.finishedAt || s?.startedAt || 0).getTime();
      if (!Number.isFinite(time) || time < windowCutoff) return null;
      const entry = (s.exercises || []).find((e) => catalog.resolveAlias(e.exerciseId) === canonicalId);
      if (!entry) return null;
      const done = (entry.sets || []).filter((st) => st?.completed && !st?.skipped);
      if (!done.length) return null;
      const vals = done
        .map((st) => Number(isHold ? st.actualSec : st.actualReps))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (!vals.length) return null;
      const rpes = done.map((st) => Number(st.rpe)).filter((n) => Number.isFinite(n));
      const rirs = done.map((st) => Number(st.rir)).filter((n) => Number.isFinite(n));
      const tags = done.flatMap((st) => (Array.isArray(st.tags) ? st.tags : [])).filter((t) => TENDON_TAGS.has(t));
      return {
        time,
        best: Math.max(...vals),
        meanRpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
        meanRir: rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null,
        tags,
      };
    })
    .filter(Boolean)
    .sort((a, b) => /** @type {any} */ (a).time - /** @type {any} */ (b).time);

  const recentTendonTags = [...new Set(
    comparable
      .filter((c) => /** @type {any} */ (c).time >= nowMs - 14 * DAY_MS)
      .flatMap((c) => /** @type {any} */ (c).tags),
  )];

  /** @type {number[]} */
  const gaps = [];
  for (let i = 1; i < comparable.length; i += 1) {
    gaps.push((/** @type {any} */ (comparable[i]).time - /** @type {any} */ (comparable[i - 1]).time) / DAY_MS);
  }
  const medianGapDays = gaps.length ? Number(/** @type {number} */ (median(gaps)).toFixed(1)) : null;

  // 2. Minimum-data gate (< 3 comparable sessions)
  if (comparable.length < 3) {
    return {
      exerciseId: canonicalId,
      observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
      metric: {
        bestFirst: comparable.length ? /** @type {any} */ (comparable[0]).best : null,
        bestLatest: comparable.length ? /** @type {any} */ (comparable[comparable.length - 1]).best : null,
        delta: null,
        unit,
      },
      trend: {
        status: 'insufficient_data',
        label: `Building baseline (${comparable.length}/3 sessions)`,
      },
      hypothesis: {
        code: 'insufficient_data',
        summary: 'Need at least 3 comparable sessions within 35 days before judging a trend.',
        confoundersChecked: ['minimum_sample_gate'],
      },
      recommendation: {
        action: recentTendonTags.length > 0 ? 'hold_progression' : 'collect_more_data',
        text: recentTendonTags.length > 0
          ? `Recent discomfort tag (${recentTendonTags.join(', ')}) logged. Keep load steady until comfortable.`
          : 'Log 3 comparable sessions to establish a reliable baseline.',
        confidence: 'low',
        evidence: [`${comparable.length} comparable sessions in the last 35 days`],
      },
    };
  }

  const first = /** @type {any} */ (comparable[0]);
  const latest = /** @type {any} */ (comparable[comparable.length - 1]);
  const delta = Number((latest.best - first.best).toFixed(1));
  const trendStatus = delta > 0 ? 'improving' : delta < 0 ? 'declining' : 'flat';

  // 3. Confounder checks: bodyweight delta, tendon tags, frequency, submaximal effort
  const bwInWindow = (Array.isArray(bodyweightEntries) ? bodyweightEntries : [])
    .map((e) => ({ time: new Date(e?.date || 0).getTime(), weightKg: Number(e?.weightKg) }))
    .filter((e) => Number.isFinite(e.time) && e.time >= first.time - 7 * DAY_MS && e.time <= latest.time + 7 * DAY_MS && e.weightKg > 0)
    .sort((a, b) => a.time - b.time);
  const bwDeltaKg = bwInWindow.length >= 2
    ? Number((bwInWindow[bwInWindow.length - 1].weightKg - bwInWindow[0].weightKg).toFixed(2))
    : null;

  const rpeSamples = comparable.map((c) => /** @type {any} */ (c).meanRpe).filter((v) => v != null);
  const rirSamples = comparable.map((c) => /** @type {any} */ (c).meanRir).filter((v) => v != null);
  const avgRpe = rpeSamples.length ? rpeSamples.reduce((a, b) => a + b, 0) / rpeSamples.length : null;
  const avgRir = rirSamples.length ? rirSamples.reduce((a, b) => a + b, 0) / rirSamples.length : null;

  const confoundersChecked = ['bodyweight_delta', 'session_spacing', 'tendon_tags', 'effort_logs'];

  // Priority 1: Recent tendon tag always holds auto-progression without banning manual logging
  if (recentTendonTags.length > 0) {
    return {
      exerciseId: canonicalId,
      observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
      metric: { bestFirst: first.best, bestLatest: latest.best, delta, unit },
      trend: { status: trendStatus, label: `${delta >= 0 ? '+' : ''}${delta}${unit} across ${comparable.length} sessions` },
      hypothesis: {
        code: 'tendon_signal',
        summary: `Discomfort tag (${recentTendonTags.join(', ')}) logged recently. Holding progression protects tissue tolerance.`,
        confoundersChecked,
      },
      recommendation: {
        action: 'hold_progression',
        text: 'Hold current progression and load while monitoring joint comfort, or swap to a friendlier variation.',
        confidence: 'high',
        evidence: [`Recent tags: ${recentTendonTags.join(', ')}`],
      },
    };
  }

  // Priority 2: Improving directly
  if (delta > 0) {
    return {
      exerciseId: canonicalId,
      observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
      metric: { bestFirst: first.best, bestLatest: latest.best, delta, unit },
      trend: { status: 'improving', label: `+${delta}${unit} across ${comparable.length} sessions` },
      hypothesis: {
        code: 'progressing',
        summary: 'Output is trending upward across comparable sessions.',
        confoundersChecked,
      },
      recommendation: {
        action: 'stay_the_course',
        text: 'Keep current progression plan; step up once you hit the top of your target range cleanly.',
        confidence: 'high',
        evidence: [`Best improved from ${first.best}${unit} to ${latest.best}${unit}`],
      },
    };
  }

  // Priority 3: Bodyweight-adjusted relative strength check (prevent false plateaus!)
  if (delta === 0 && bwDeltaKg != null && bwDeltaKg >= 1.0) {
    return {
      exerciseId: canonicalId,
      observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
      metric: { bestFirst: first.best, bestLatest: latest.best, delta, unit },
      trend: { status: 'flat', label: `Steady at ${latest.best}${unit} (+${bwDeltaKg} kg bodyweight)` },
      hypothesis: {
        code: 'relative_strength_progress',
        summary: `Maintaining ${latest.best}${unit} while gaining +${bwDeltaKg} kg bodyweight reflects stronger absolute output, not a stall.`,
        confoundersChecked,
      },
      recommendation: {
        action: 'stay_the_course',
        text: 'No change needed — your relative output is keeping pace with added bodyweight.',
        confidence: 'medium',
        evidence: [`Bodyweight changed by +${bwDeltaKg} kg across the same window`],
      },
    };
  }

  // Priority 4: Low training frequency (> 10d median gap)
  if (medianGapDays != null && medianGapDays > 10) {
    return {
      exerciseId: canonicalId,
      observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
      metric: { bestFirst: first.best, bestLatest: latest.best, delta, unit },
      trend: { status: trendStatus, label: `${delta}${unit} across ${comparable.length} sessions` },
      hypothesis: {
        code: 'low_frequency',
        summary: `Median gap between sessions is ${medianGapDays} days, which limits progression momentum.`,
        confoundersChecked,
      },
      recommendation: {
        action: 'increase_frequency',
        text: 'Aim to train this movement at least once every 5–7 days before changing exercises.',
        confidence: 'medium',
        evidence: [`Median spacing: ${medianGapDays} days`],
      },
    };
  }

  // Priority 5: Submaximal logged effort
  if ((avgRpe != null && avgRpe <= 7) || (avgRir != null && avgRir >= 3)) {
    return {
      exerciseId: canonicalId,
      observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
      metric: { bestFirst: first.best, bestLatest: latest.best, delta, unit },
      trend: { status: trendStatus, label: `${delta}${unit} across ${comparable.length} sessions` },
      hypothesis: {
        code: 'submaximal_effort',
        summary: 'Recent logged sets stayed well below target effort, so output may be capped by pacing rather than strength.',
        confoundersChecked,
      },
      recommendation: {
        action: 'push_closer_to_target',
        text: 'Push working sets closer to RPE 8 / RIR 2 on clean reps before altering your program.',
        confidence: 'medium',
        evidence: [avgRpe != null ? `Mean RPE ${avgRpe.toFixed(1)}` : `Mean RIR ${avgRir?.toFixed(1)}`],
      },
    };
  }

  // Priority 6: Genuine possible stall after confounders cleared
  return {
    exerciseId: canonicalId,
    observed: { sessionCount: comparable.length, recentTendonTags, medianGapDays },
    metric: { bestFirst: first.best, bestLatest: latest.best, delta, unit },
    trend: { status: trendStatus, label: `${delta}${unit} across ${comparable.length} sessions` },
    hypothesis: {
      code: 'possible_stall',
      summary: 'Output has stayed flat across 3+ regular sessions with no bodyweight or frequency confounder detected.',
      confoundersChecked,
    },
    recommendation: {
      action: 'adjust_stimulus',
      text: 'Consider adding 30s rest, trimming a set during deload, or rotating to an adjacent progression.',
      confidence: 'medium',
      evidence: [`${comparable.length} comparable sessions, delta ${delta}${unit}`],
    },
  };
}
