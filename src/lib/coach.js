// ── Coach ─────────────────────────────────────────────────────────────────────
// A rule-based coach that learns the athlete from their own logs. No AI: every
// suggestion comes from a few transparent rules over the saved sessions and the
// sets logged in the running session. It can adjust targets, load, rest and
// level, and always says why ("reasons") so the athlete can trust it.
import { getExercise, normalizeExerciseId, getAdjacentProgressionExercise } from './programData';
import { getRepRecommendation, sessionsForExercise, formatRest, isDeloadWeek, getPhaseForWeek, formatLoad } from './trainingLogic';
import { loadSettings, saveSettings } from './storage';

const DAY_MS = 86400000;
const TENDON_TAGS = { wrist: 'Wrist tight', elbow: 'Elbow tweak', shoulder: 'Shoulder tight', pain: 'Joint discomfort' };
export const FEEL_OPTIONS = [
  { id: 'easy', label: 'Too easy' },
  { id: 'right', label: 'Just right' },
  { id: 'hard', label: 'Too hard' },
];

const isPractice = (type) => type === 'skill' || type === 'prehab';
const isDone = (set) => !!set?.completed && !set.skipped;
const isMaxEffort = (set) =>
  String(set?.rpe) === '10'
  || String(set?.rir) === '0'
  || (Array.isArray(set?.tags) && set.tags.includes('failed'));
const toNum = (value) => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const median = (values) => {
  if (!values.length) return null;
  const ordered = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
};
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const sessionTime = (session) => new Date(session?.date || session?.finishedAt || session?.startedAt || 0).getTime();

// "7–8" → 7.5, "8" → 8
const parseEffort = (value) => {
  const nums = String(value ?? '').match(/\d+(\.\d+)?/g);
  if (!nums) return null;
  return mean(nums.map(Number));
};

// Which logged number an exercise is judged on.
const fieldFor = (ex) => (ex?.type === 'hold' ? 'hold' : 'reps');
const readValue = (set, ex) => toNum(ex?.type === 'hold' ? set?.actualSec : set?.actualReps);
const rangeFor = (ex) => {
  const range = ex?.type === 'hold' ? ex?.targetSec : ex?.targetReps;
  if (!Array.isArray(range)) return null;
  return { lo: range[0], hi: range[1] ?? range[0], step: ex.type === 'hold' ? 2 : 1, unit: ex.type === 'hold' ? 's' : '' };
};

const entryLevel = (entry) => {
  const counts = new Map();
  (entry?.sets || []).filter(isDone).forEach((set) => {
    const level = set.progression || entry.progression;
    if (level) counts.set(level, (counts.get(level) || 0) + 1);
  });
  let best = null;
  counts.forEach((count, level) => { if (!best || count > counts.get(best)) best = level; });
  return best || entry?.progression || null;
};

// Seconds of real rest between consecutive logged sets (completedAt gaps minus
// a rough estimate of the work itself). Implausible gaps are ignored.
const restGaps = (entry, ex) => {
  const sets = (entry?.sets || []).filter((set) => isDone(set) && Number.isFinite(Number(set.completedAt)));
  const gaps = [];
  for (let i = 1; i < sets.length; i += 1) {
    const gapSec = (Number(sets[i].completedAt) - Number(sets[i - 1].completedAt)) / 1000;
    const workSec = ex?.type === 'hold' ? (toNum(sets[i].actualSec) || 0) : (toNum(sets[i].actualReps) || 0) * 3;
    const rest = gapSec - workSec;
    if (rest >= 15 && rest <= 600) gaps.push(rest);
  }
  return gaps;
};

// ── What the coach knows about one exercise ─────────────────────────────────
export const profileExercise = (exerciseId, sessions = [], { now = Date.now(), settings = null, phase = null } = {}) => {
  const id = normalizeExerciseId(exerciseId);
  const ex = getExercise(id);
  if (!ex) return null;
  const history = sessionsForExercise(id, sessions)
    .map((session) => ({ session, entry: session.exercises.find((e) => normalizeExerciseId(e.exerciseId) === id) }))
    .filter(({ entry }) => entry && entry.sets?.some(isDone))
    .map(({ session, entry }) => {
      const done = entry.sets.filter(isDone);
      const values = done.map((set) => readValue(set, ex)).filter((v) => v != null);
      const weights = done.map((set) => toNum(set.weight)).filter((v) => v != null);
      return {
        time: sessionTime(session),
        feel: session.feel || null,
        level: entryLevel(entry),
        values,
        best: values.length ? Math.max(...values) : null,
        weight: weights.length ? median(weights) : 0,
        rpe: done.map((set) => parseEffort(set.rpe)).filter((v) => v != null),
        rir: done.map((set) => parseEffort(set.rir)).filter((v) => v != null),
        tags: done.flatMap((set) => (Array.isArray(set.tags) ? set.tags : [])),
        rest: restGaps(entry, ex),
      };
    });

  const enjoyment = (settings || loadSettings()).enjoyment?.[id] ?? null;
  if (!history.length) return { id, ex, count: 0, enjoyment };

  const latest = history[history.length - 1];
  // Same level and (for weighted work) same load as the latest session, so
  // progress is judged like-for-like.
  const comparable = history
    .filter((h) => h.best != null && (h.level || null) === (latest.level || null)
      && (ex.type !== 'weighted' || Math.abs((h.weight || 0) - (latest.weight || 0)) < 0.01))
    .slice(-6);

  let trendPerSession = null;
  let stall = 0;
  if (comparable.length >= 2) {
    trendPerSession = (comparable[comparable.length - 1].best - comparable[0].best) / (comparable.length - 1);
    let bestSoFar = comparable[0].best;
    for (let i = 1; i < comparable.length; i += 1) {
      if (comparable[i].best > bestSoFar) {
        bestSoFar = comparable[i].best;
        stall = 0;
      } else {
        stall += 1;
      }
    }
  }
  const range = rangeFor(ex);
  const step = range?.step || 1;
  const responder = comparable.length < 3 || trendPerSession == null
    ? 'unknown'
    : trendPerSession >= step * 1.5 ? 'fast' : trendPerSession > 0 ? 'steady' : 'slow';

  const recent = history.slice(-3);
  const drops = recent
    .filter((h) => h.values.length >= 2 && Math.max(...h.values) > 0)
    .map((h) => (Math.max(...h.values) - h.values[h.values.length - 1]) / Math.max(...h.values));
  const dropoff = drops.length ? mean(drops) : null;

  // Effort gap: positive means sets run harder than the plan asks for.
  // When an executable PhaseDefinition is provided, its targetRirRange calibrates the target.
  const loggedRpe = mean(recent.flatMap((h) => h.rpe));
  const loggedRir = mean(recent.flatMap((h) => h.rir));
  const phaseRirRange = Array.isArray(phase?.prescriptionRules?.targetRirRange)
    ? phase.prescriptionRules.targetRirRange
    : null;
  const targetRpe = parseEffort(ex.rpe);
  const targetRir = phaseRirRange ? mean(phaseRirRange) : parseEffort(ex.rir);
  let effortGap = null;
  if (loggedRir != null && targetRir != null && phaseRirRange) effortGap = targetRir - loggedRir;
  else if (loggedRpe != null && targetRpe != null) effortGap = loggedRpe - targetRpe;
  else if (loggedRir != null && targetRir != null) effortGap = targetRir - loggedRir;

  const tendonSince = now - 14 * DAY_MS;
  const tendon = [...new Set(history
    .filter((h) => h.time >= tendonSince)
    .flatMap((h) => h.tags)
    .filter((tag) => TENDON_TAGS[tag]))];

  return {
    id,
    ex,
    count: history.length,
    lastTime: latest.time,
    daysSince: (now - latest.time) / DAY_MS,
    lastValues: latest.values,
    lastWeight: latest.weight,
    lastFeel: latest.feel,
    best: comparable.length ? Math.max(...comparable.map((h) => h.best)) : latest.best,
    trendPerSession,
    responder,
    stall,
    dropoff,
    effortGap,
    restTaken: median(recent.flatMap((h) => h.rest)),
    tendon,
    enjoyment,
  };
};

// ── What the coach knows about the athlete overall ──────────────────────────
const timeOfDay = (hour) => (hour < 11 ? 'morning' : hour < 15 ? 'midday' : hour < 18 ? 'afternoon' : 'evening');

export const buildAthleteProfile = (sessions = [], { now = Date.now() } = {}) => {
  const ordered = sessions.slice().sort((a, b) => sessionTime(a) - sessionTime(b));
  const last28 = ordered.filter((s) => sessionTime(s) >= now - 28 * DAY_MS);
  const last = ordered[ordered.length - 1];
  const hours = ordered.slice(-12).map((s) => new Date(s.startedAt || sessionTime(s)).getHours());
  const buckets = {};
  hours.forEach((h) => { const key = timeOfDay(h); buckets[key] = (buckets[key] || 0) + 1; });
  const usualTime = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const durations = ordered.slice(-6).map((s) => toNum(s.durationSec)).filter((v) => v && v > 60);
  const feels = ordered.slice(-5).map((s) => s.feel).filter(Boolean);
  const recentTendon = {};
  ordered.filter((s) => sessionTime(s) >= now - 7 * DAY_MS).forEach((s) => {
    (s.exercises || []).forEach((e) => (e.sets || []).forEach((set) => {
      (set.tags || []).forEach((tag) => { if (TENDON_TAGS[tag]) recentTendon[tag] = (recentTendon[tag] || 0) + 1; });
    }));
  });
  return {
    sessions: ordered.length,
    perWeek: Math.round((last28.length / 4) * 10) / 10,
    daysSinceLast: last ? (now - sessionTime(last)) / DAY_MS : null,
    usualTime: hours.length >= 3 ? usualTime : null,
    usualMinutes: durations.length >= 2 ? Math.round(median(durations) / 60) : null,
    recentFeel: {
      easy: feels.filter((f) => f === 'easy').length,
      right: feels.filter((f) => f === 'right').length,
      hard: feels.filter((f) => f === 'hard').length,
    },
    recentTendon,
  };
};

// Does an exercise load the joint behind a tendon tag?
const loadsJoint = (ex, tag) => {
  const muscles = (ex?.muscles || []).join(' ').toLowerCase();
  if (tag === 'wrist') return muscles.includes('wrist') || ex?.category === 'push' || ex?.category === 'skill';
  if (tag === 'elbow') return muscles.includes('biceps') || muscles.includes('triceps') || ex?.category === 'pull';
  if (tag === 'shoulder') return muscles.includes('shoulder') || muscles.includes('delt') || ex?.category === 'push';
  return false;
};

const loadStep = (load) => (load < 10 ? 1.25 : 2.5);
const round125 = (value) => Math.max(0, Math.round(value / 1.25) * 1.25);
const kg = (value) => formatLoad(value);
const listText = (values, unit) => `${values.join(' · ')}${unit}`;

// ── Advice for the exercise on screen ───────────────────────────────────────
// entry: the running session's exercise entry. Returns null when there is
// nothing useful to say (e.g. skill practice).
export const getCoachAdvice = ({
  entry,
  setIndex = 0,
  sessions = [],
  week = 1,
  programId,
  athlete = null,
  now = Date.now(),
  settings = null,
  live: useLive = true,
} = {}) => {
  if (!entry) return null;
  const ex = getExercise(entry.exerciseId);
  if (!ex || isPractice(ex.type)) return null;
  const range = rangeFor(ex);
  const field = fieldFor(ex);
  const level = entry.sets?.[setIndex]?.progression || entry.progression || null;
  const base = getRepRecommendation(ex.id, sessions, week, programId, { level }) || null;
  const p = profileExercise(ex.id, sessions, { now, settings });
  const g = athlete || buildAthleteProfile(sessions, { now });
  // The rest the session started with; applied changes don't stack on themselves.
  const plannedRest = toNum(entry.coachBaseRest) || toNum(entry.restSec) || toNum(ex.restSec) || 90;
  const currentRest = toNum(entry.restSec) || plannedRest;
  const programRest = toNum(ex.restSec) || plannedRest;
  const unit = range?.unit || '';
  const sets = entry.sets || [];
  const pending = sets.map((set, index) => ({ set, index })).filter(({ set }) => !set.completed);
  const isSpecialWeek = isDeloadWeek(week, programId)
    || ['comparison', 'test'].includes(getPhaseForWeek(week, programId)?.key);

  const advice = {
    text: base?.text || null,
    note: null,
    grade: base?.grade || null,
    reasons: [],
    weight: base?.weight,
    targets: base?.targets || null,
    field: base?.field || field,
    nextExerciseId: base?.nextExerciseId || null,
    prevExerciseId: base?.prevExerciseId || null,
    adjust: null,
  };
  const prevEx = getAdjacentProgressionExercise(ex.id, -1);
  // Align targets to full sets.length when given pending-only values so both
  // buildAdjust and WorkoutSession wheel lookup (targets[setIndex]) match.
  const alignTargetsToSets = (values, isPendingAligned = false) => {
    if (!Array.isArray(values) || !values.length) return null;
    if (!isPendingAligned || !sets.length) return values;
    const aligned = sets.map((set, idx) => {
      const doneVal = isDone(set) ? readValue(set, ex) : null;
      return doneVal != null ? doneVal : values[Math.min(idx, values.length - 1)];
    });
    pending.forEach(({ index }, pIdx) => {
      aligned[index] = values[Math.min(pIdx, values.length - 1)];
    });
    return aligned;
  };
  const setTargets = (values, isPendingAligned = false) => {
    advice.targets = alignTargetsToSets(values, isPendingAligned);
    advice.field = field;
  };
  // Adjustments only touch sets that are still open.
  const buildAdjust = ({ targets, weight, restSec, persistRest = false, pendingAligned = false }) => {
    const adjust = {};
    if (Array.isArray(targets) && targets.length && range) {
      const list = pending
        .map(({ set, index }, pIdx) => ({
          index,
          value: pendingAligned
            ? targets[Math.min(pIdx, targets.length - 1)]
            : targets[Math.min(index, targets.length - 1)],
          set,
        }))
        .filter(({ set, value }) => Number.isFinite(value)
          && (field === 'hold' ? set.actualSec == null && set.suggestedSec !== value : set.actualReps == null && set.suggestedReps !== value))
        .map(({ index, value }) => ({ index, value }));
      if (list.length) adjust.targets = { field, list };
    }
    if (Number.isFinite(weight) && ex.type === 'weighted'
      && pending.some(({ set }) => toNum(set.weight) !== weight)) adjust.weight = weight;
    if (Number.isFinite(restSec) && restSec !== plannedRest && Math.abs(restSec - currentRest) >= 10) {
      adjust.restSec = restSec;
      if (persistRest) adjust.persistRest = true;
    }
    return Object.keys(adjust).length ? adjust : null;
  };

  // ── 1. Live: react to what was just logged in this session ──
  const live = sets.filter((set) => isDone(set) && readValue(set, ex) != null);
  if (useLive && live.length && pending.length && range) {
    const last = live[live.length - 1];
    const lastVal = readValue(last, ex);
    const n = sets.indexOf(last) + 1;
    const tendonTag = (last.tags || []).find((tag) => TENDON_TAGS[tag]);
    advice.reasons = ['This session'];
    advice.nextExerciseId = null;
    advice.prevExerciseId = null;

    if (tendonTag) {
      advice.text = `${TENDON_TAGS[tendonTag]} on set ${n}. Keep it pain-free: ${prevEx ? `switch to ${prevEx.name}` : 'lighten up'} or stop this exercise here.`;
      advice.grade = 'caution';
      advice.prevExerciseId = prevEx?.id || null;
      const easier = Math.max(1, Math.min(lastVal, range.lo) - range.step);
      const lighter = ex.type === 'weighted' && toNum(last.weight) > 0 ? round125(toNum(last.weight) * 0.85) : undefined;
      setTargets(pending.map(() => easier), true);
      if (lighter != null) advice.weight = lighter;
      advice.adjust = buildAdjust({ targets: advice.targets, weight: lighter });
      return advice;
    }

    const lastWeight = toNum(last.weight) || 0;
    if (isMaxEffort(last) || lastVal < range.lo) {
      const rest = plannedRest + 30;
      if (ex.type === 'weighted' && lastWeight > 0 && lastVal < range.lo) {
        const lighter = round125(lastWeight * 0.9);
        advice.text = `Set ${n} fell short (${lastVal}). Drop to ${kg(lighter)} and rest ${formatRest(rest)} to stay in ${range.lo}–${range.hi}.`;
        advice.weight = lighter;
        setTargets(pending.map(() => range.lo), true);
        advice.adjust = buildAdjust({ targets: advice.targets, weight: lighter, restSec: rest });
      } else {
        const aim = Math.max(1, lastVal < range.lo ? lastVal : lastVal - range.step);
        advice.text = `Set ${n} was a grind (${lastVal}${unit}${isMaxEffort(last) ? ', max effort' : ''}). Rest ${formatRest(rest)} and aim ${aim}${unit}. Quality over numbers.`;
        setTargets(pending.map(() => aim), true);
        advice.adjust = buildAdjust({ targets: advice.targets, restSec: rest });
      }
      advice.grade = 'caution';
      return advice;
    }

    const first = readValue(live[0], ex);
    if (live.length >= 2 && first - lastVal >= Math.max(3 * range.step, Math.round(first * 0.3))) {
      const rest = plannedRest + 30;
      advice.text = `Output is dropping (${first} → ${lastVal}${unit}). Take ${formatRest(rest)} rest before the next set and aim ${lastVal}${unit}.`;
      advice.grade = 'caution';
      setTargets(pending.map(() => lastVal), true);
      advice.adjust = buildAdjust({ targets: advice.targets, restSec: rest });
      return advice;
    }

    if (lastVal >= range.hi + 2 * range.step && !isSpecialWeek) {
      if (ex.type === 'weighted') {
        const heavier = Number((lastWeight + loadStep(lastWeight)).toFixed(2));
        advice.text = `Set ${n} flew (${lastVal} reps). Add load: ${kg(heavier)} for the next set, aim ${range.hi}.`;
        advice.weight = heavier;
        setTargets(pending.map(() => range.hi), true);
        advice.adjust = buildAdjust({ targets: advice.targets, weight: heavier });
      } else {
        const harder = getAdjacentProgressionExercise(ex.id, 1);
        advice.text = `Above the range (${lastVal}${unit}). Hold this pace for the remaining sets${harder ? `, then try ${harder.name} next time` : ''}.`;
        setTargets(pending.map(() => lastVal), true);
        advice.adjust = buildAdjust({ targets: advice.targets });
      }
      advice.grade = 'elite';
      return advice;
    }

    // In range: keep the plan, nudge up when the set had spare effort.
    // Today's plan as the coach set it before the first set.
    const plan = getCoachAdvice({
      entry: { ...entry, sets: sets.map((item) => ({ ...item, completed: false })) },
      setIndex: 0, sessions, week, programId, athlete: g, now, settings, live: false,
    });
    const planned = Array.isArray(plan?.targets) && plan.field === field ? plan.targets : null;
    const lastPlanned = planned ? planned[Math.min(n - 1, planned.length - 1)] : null;
    if (lastPlanned != null && lastVal >= lastPlanned + range.step) {
      const raised = pending.map(({ index }) => Math.min(range.hi + range.step,
        Math.max(planned[Math.min(index, planned.length - 1)], lastVal)));
      advice.text = `Ahead of plan on set ${n} (${lastVal}${unit}). Raised the next targets: ${listText(raised, unit)}.`;
      advice.grade = 'strong';
      setTargets(raised, true);
      advice.adjust = buildAdjust({ targets: raised, pendingAligned: true });
      return advice;
    }
    advice.text = `Set ${n}: ${lastVal}${unit}. On track, aim ${listText(pending.map(({ index }) => (planned ? planned[Math.min(index, planned.length - 1)] : lastVal)), unit)}.`;
    advice.grade = 'solid';
    if (planned) advice.adjust = buildAdjust({ targets: planned });
    return advice;
  }

  // ── 2. Before the first set: personalize from history ──
  if (!p || !p.count) {
    advice.text = range
      ? `First session here — aim for ${range.lo}–${range.hi}${unit} clean.`
      : 'First session here — log your sets to set a baseline.';
    advice.reasons = ['First time'];
    advice.grade = null;
    return advice;
  }

  const reasons = [];
  const notes = [];
  let targets = Array.isArray(advice.targets) ? advice.targets.slice() : null;
  let restSec = plannedRest;
  let holdOverride = false;

  // Joint warnings beat everything else.
  const recentJoint = Object.keys(g.recentTendon || {}).find((tag) => loadsJoint(ex, tag));
  if (p.tendon.length) {
    advice.grade = 'caution';
    notes.push(`${TENDON_TAGS[p.tendon[0]]} was logged here recently. Repeat your last numbers and stop if it hurts.`);
    reasons.push('Recent joint note');
    if (p.lastValues?.length && range) {
      targets = p.lastValues.map((v) => Math.min(v, range.hi));
      holdOverride = true;
    }
    advice.nextExerciseId = null;
  } else if (recentJoint) {
    notes.push(`${TENDON_TAGS[recentJoint]} came up this week. Warm that joint up well before the first set.`);
    reasons.push('Recent joint note');
  }

  if (!isSpecialWeek && !p.tendon.length && targets && range) {
    // Sessions felt hard lately: hold numbers instead of adding or swapping exercises.
    if (p.lastFeel === 'hard' || (g.recentFeel?.hard || 0) >= 2) {
      targets = (p.lastValues?.length ? p.lastValues : targets).map((v) => Math.max(range.lo, Math.min(v, range.hi)));
      advice.nextExerciseId = null;
      advice.prevExerciseId = null;
      holdOverride = true;
      reasons.push('Last sessions felt hard');
      notes.push('Recent sessions felt hard — holding your last numbers today.');
    } else if (p.daysSince >= 7 && p.daysSince <= 14) {
      targets = (p.lastValues?.length ? p.lastValues : targets).map((v) => Math.min(v, range.hi));
      advice.nextExerciseId = null;
      advice.prevExerciseId = null;
      holdOverride = true;
      reasons.push(`${Math.round(p.daysSince)} days off`);
      notes.push(`First time in ${Math.round(p.daysSince)} days — match last time before adding.`);
    } else if (!base || base.action === 'build') {
      let bump = 0;
      if (p.responder === 'fast') { bump += range.step; reasons.push('You progress fast here'); }
      if (p.lastFeel === 'easy') { bump += range.step; reasons.push('Last time felt easy'); }
      if (p.effortGap != null && p.effortGap <= -1.5) { bump += range.step; reasons.push('Effort below plan'); }
      bump = Math.min(bump, 2 * range.step);
      if (bump && advice.grade !== 'caution') {
        targets = targets.map((v) => Math.min(range.hi, v + bump));
        notes.push('Targets raised based on recent sessions.');
      }
      if (p.effortGap != null && p.effortGap >= 1.5) {
        reasons.push('Effort above plan');
        notes.push('Your sets usually end harder than planned. Leave 1–2 reps in the tank.');
      }
    }
  }

  if (p.stall >= 3 && !p.tendon.length && base?.action !== 'plateau') {
    reasons.push(`Same best for ${p.stall} sessions`);
    notes.push(ex.type === 'weighted'
      ? `Stuck at ${p.best} reps for ${p.stall} sessions. Drop ~10% load and build back up.`
      : `Stuck at ${p.best}${unit} for ${p.stall} sessions. Try a 3s lowering on every rep${prevEx ? ` or a few sets of ${prevEx.name}` : ''}.`);
  }

  // Rest that matches how this athlete recovers (also respecting progression-level
  // rest guidance from getRepRecommendation, e.g. test week or plateau rest).
  const baseSuggestedRest = toNum(base?.suggestedRestSec);
  if (baseSuggestedRest && baseSuggestedRest > restSec) {
    restSec = Math.min(300, baseSuggestedRest);
  }
  if (p.dropoff != null && p.dropoff >= 0.3 && (p.restTaken == null || p.restTaken < plannedRest * 1.15)) {
    restSec = Math.max(restSec, Math.min(300, programRest + 60, plannedRest + 30));
    if (restSec !== plannedRest) reasons.push('Big drop-off between sets');
  } else if (p.dropoff != null && p.dropoff <= 0.08 && p.count >= 2 && plannedRest > 60
    && (p.effortGap == null || p.effortGap <= 0) && (!baseSuggestedRest || baseSuggestedRest <= plannedRest)) {
    restSec = Math.min(plannedRest, Math.max(45, programRest - 30, plannedRest - 15));
    if (restSec !== plannedRest) reasons.push('You recover quickly');
  }
  if (restSec !== plannedRest) notes.push(`Rest ${formatRest(restSec)} fits how you recover here.`);

  if (p.enjoyment != null && p.enjoyment <= 2 && !advice.nextExerciseId) {
    notes.push('You rated this one low. Swap it for a variation if it keeps you from training.');
  }

  if (targets && range) {
    setTargets(targets);
    if (holdOverride) {
      advice.text = `Hold ${listText(targets, unit)} today with clean form.`;
    } else if (advice.text && /^Aim /.test(advice.text)) {
      advice.text = `Aim ${listText(targets, unit)} (last ${listText(p.lastValues || [], unit)}).`;
    }
  }
  if (!advice.text && p.lastValues?.length) advice.text = `Last time ${listText(p.lastValues, unit)}. Match or beat it.`;
  advice.note = notes[0] || null;
  advice.reasons = reasons.length ? reasons : [`${p.count} session${p.count === 1 ? '' : 's'} of data`];
  advice.adjust = buildAdjust({ targets: advice.targets, weight: advice.weight, restSec, persistRest: true });
  return advice;
};

// ── Apply the coach's adjustments to the running session ────────────────────
export const applyCoachAdjustments = (session, exerciseIndex, adjust) => {
  if (!session || !adjust) return session;
  const next = structuredClone(session);
  const entry = next.exercises?.[exerciseIndex];
  if (!entry) return session;
  if (adjust.targets) {
    const key = adjust.targets.field === 'hold' ? 'suggestedSec' : 'suggestedReps';
    adjust.targets.list.forEach(({ index, value }) => {
      if (entry.sets[index] && !entry.sets[index].completed) entry.sets[index][key] = value;
    });
  }
  if (Number.isFinite(adjust.weight)) {
    entry.sets.forEach((set) => { if (!set.completed) set.weight = adjust.weight; });
  }
  if (Number.isFinite(adjust.restSec)) {
    if (entry.coachBaseRest == null) entry.coachBaseRest = entry.restSec || null;
    entry.restSec = adjust.restSec;
    // Only a pattern seen over several sessions is remembered for next time;
    // a single tough set changes today's rest only.
    if (adjust.persistRest) saveCoachRest(entry.exerciseId, adjust.restSec);
  }
  entry.coachApplied = true;
  next.lastActivityAt = Date.now();
  return next;
};

// Remembered rest per exercise, used when the next session is built.
export const loadCoachRest = (exerciseId) => {
  const value = loadSettings().coachRest?.[normalizeExerciseId(exerciseId)];
  return Number.isFinite(value) && value > 0 ? value : null;
};
export const saveCoachRest = (exerciseId, seconds) => {
  const settings = loadSettings();
  saveSettings({ ...settings, coachRest: { ...(settings.coachRest || {}), [normalizeExerciseId(exerciseId)]: Math.round(seconds) } });
};

// ── After the workout: what the coach learned and the plan for next time ────
export const getCoachDebrief = (session, sessions = [], { now = Date.now() } = {}) => {
  if (!session) return { items: [], athlete: null };
  const withThis = [...sessions, { ...session, date: session.date || new Date(now).toISOString() }];
  const items = [];
  (session.exercises || []).forEach((entry) => {
    const ex = getExercise(entry.exerciseId);
    if (!ex || isPractice(ex.type) || !entry.sets?.some(isDone)) return;
    const before = profileExercise(ex.id, sessions, { now });
    const after = profileExercise(ex.id, withThis, { now });
    const values = entry.sets.filter(isDone).map((set) => readValue(set, ex)).filter((v) => v != null);
    if (!values.length) return;
    const best = Math.max(...values);
    let learned = null;
    if (!before?.count) learned = 'First baseline saved.';
    else if (before.best != null && best > before.best) learned = `New best: ${best}${rangeFor(ex)?.unit || ''} (was ${before.best}).`;
    else if (after?.stall >= 3) learned = `Same best for ${after.stall} sessions — try slower lowering or a lighter week.`;
    else if (after?.responder === 'fast') learned = 'Progressing steadily here.';
    const next = getRepRecommendation(ex.id, withThis, session.week, session.programId, {});
    items.push({ exerciseId: ex.id, name: entry.name || ex.name, learned, next: next?.text || null });
  });
  const athlete = buildAthleteProfile(withThis, { now });
  return { items, athlete };
};

// One line describing recent training cadence, for summary screens.
export const describeAthlete = (athlete) => {
  if (!athlete || athlete.sessions < 3) return null;
  const parts = [];
  if (athlete.perWeek) parts.push(`${athlete.perWeek}× / week`);
  if (athlete.usualTime) parts.push(`${athlete.usualTime} sessions`);
  if (athlete.usualMinutes) parts.push(`~${athlete.usualMinutes} min`);
  return parts.length ? `Recent pace: ${parts.join(' · ')}.` : null;
};
