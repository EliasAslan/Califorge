import { getExercise, normalizeExerciseId } from './programData';

// Skill tracks map the app's individual progression exercises into a visual
// tree and progression leaderboard. Legacy multi-level logs (e.g. pa_fl_hold
// with set.progression === 'Tuck') are also counted seamlessly.
export const SKILL_TRACKS = [
  {
    id: 'front_lever',
    name: 'Front Lever',
    visualId: 'fl_full',
    category: 'pull',
    unit: 's',
    levels: [
      { label: 'Tuck', exerciseId: 'fl_tuck', legacyExerciseId: 'pa_fl_hold', progression: 'Tuck', benchmark: 15 },
      { label: 'Adv Tuck', exerciseId: 'fl_adv_tuck', legacyExerciseId: 'pa_fl_hold', progression: 'Advanced Tuck', benchmark: 12 },
      { label: 'Straddle', exerciseId: 'fl_straddle', legacyExerciseId: 'pa_fl_hold', progression: 'Straddle', benchmark: 10 },
      { label: 'Half-Lay', exerciseId: 'fl_half_lay', legacyExerciseId: 'pa_fl_hold', progression: 'Half-Lay', benchmark: 8 },
      { label: 'Full', exerciseId: 'fl_full', legacyExerciseId: 'pa_fl_hold', progression: 'Full', benchmark: 8 },
    ],
  },
  {
    id: 'planche',
    name: 'Planche',
    visualId: 'pl_full',
    category: 'push',
    unit: 's',
    levels: [
      { label: 'Lean', exerciseId: 'pl_lean', benchmark: 20 },
      { label: 'Tuck', exerciseId: 'pl_tuck', legacyExerciseId: 'pa_planche', progression: 'Tuck', benchmark: 12 },
      { label: 'Adv Tuck', exerciseId: 'pl_adv_tuck', legacyExerciseId: 'pa_planche', progression: 'Advanced Tuck', benchmark: 10 },
      { label: 'Straddle', exerciseId: 'pl_straddle', legacyExerciseId: 'pa_planche', progression: 'Straddle', benchmark: 8 },
      { label: 'Full', exerciseId: 'pl_full', legacyExerciseId: 'pa_planche', progression: 'Full', benchmark: 6 },
    ],
  },
  {
    id: 'handstand',
    name: 'Handstand',
    visualId: 'hs_freestanding',
    category: 'skill',
    unit: 's',
    levels: [
      { label: 'Back-to-Wall', exerciseId: 'hs_wall_back', benchmark: 45 },
      { label: 'Chest-to-Wall', exerciseId: 'hs_wall_chest', benchmark: 45 },
      { label: 'Freestanding', exerciseId: 'hs_freestanding', legacyExerciseId: 'pa_handstand', benchmark: 30 },
    ],
  },
  {
    id: 'hspu',
    name: 'Handstand Push-up',
    visualId: 'hspu_freestanding',
    category: 'push',
    unit: ' reps',
    levels: [
      { label: 'Elevated Pike', exerciseId: 'hspu_pike', benchmark: 10 },
      { label: 'Back-to-Wall', exerciseId: 'hspu_wall_back', benchmark: 8 },
      { label: 'Chest-to-Wall', exerciseId: 'hspu_wall_chest', benchmark: 6 },
      { label: 'Freestanding', exerciseId: 'hspu_freestanding', legacyExerciseId: 'pa_hspu', benchmark: 5 },
    ],
  },
  {
    id: 'pulling',
    name: 'Pulling',
    visualId: 'muscleup',
    category: 'pull',
    unit: ' reps',
    levels: [
      { label: 'Explosive Pull-up', exerciseId: 'explosive_pullup', legacyExerciseId: 'alt_explosive_pullup', benchmark: 8 },
      { label: 'Weighted Pull-up', exerciseId: 'weighted_pullup', legacyExerciseId: 'pb_weightedpull', benchmark: 6 },
      { label: 'Muscle-up', exerciseId: 'muscleup', legacyExerciseId: 'pa_muscleup', benchmark: 5 },
    ],
  },
  {
    id: 'lsit',
    name: 'L-sit & Compression',
    visualId: 'lsit_full',
    category: 'core',
    unit: 's',
    levels: [
      { label: 'Tuck L-sit', exerciseId: 'lsit_tuck', benchmark: 25 },
      { label: 'Full L-sit', exerciseId: 'lsit_full', legacyExerciseId: 'lc_lsit', benchmark: 20 },
      { label: 'V-sit', exerciseId: 'lsit_vsit', benchmark: 10 },
    ],
  },
];

const readSetMetric = (set, unit) => {
  if (!set || !set.completed || set.skipped) return null;
  if (unit === 's') {
    const val = Number(set.actualSec);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  const val = Number(set.actualReps);
  return Number.isFinite(val) && val > 0 ? val : null;
};

const getLevelStats = (lvl, unit, sessions) => {
  let bestValue = 0;
  let bestDate = null;
  let totalSets = 0;
  const sessionDates = new Set();

  const scanRaw = (rawExerciseId, requireProgression = null, excludeRawId = null) => {
    if (!rawExerciseId) return;
    const targetId = requireProgression ? rawExerciseId : normalizeExerciseId(rawExerciseId);
    for (const s of sessions || []) {
      for (const entry of s.exercises || []) {
        if (excludeRawId && entry.exerciseId === excludeRawId) continue;
        const matches = requireProgression
          ? entry.exerciseId === targetId
          : normalizeExerciseId(entry.exerciseId) === targetId;
        if (!matches) continue;
        const isAliasEntry = !requireProgression && entry.exerciseId !== rawExerciseId;
        for (const set of entry.sets || []) {
          if (!set.completed || set.skipped) continue;
          if (requireProgression && set.progression !== requireProgression) continue;
          if (isAliasEntry && lvl.progression && set.progression && set.progression !== lvl.progression) continue;
          totalSets += 1;
          sessionDates.add(s.id || s.date);
          const val = readSetMetric(set, unit);
          if (val != null && val >= bestValue) {
            bestValue = val;
            bestDate = s.date;
          }
        }
      }
    }
  };

  scanRaw(lvl.exerciseId, null, lvl.legacyExerciseId || null);
  if (lvl.legacyExerciseId) {
    scanRaw(lvl.legacyExerciseId, lvl.progression || null);
  }

  const benchmark = lvl.benchmark || 10;
  const pct = bestValue > 0 ? Math.min(100, Math.round((bestValue / benchmark) * 100)) : 0;
  const grade = gradeForProgress(bestValue, pct);

  return {
    achieved: totalSets > 0,
    bestValue,
    bestLabel: bestValue > 0 ? `${bestValue}${unit}` : '—',
    bestDate,
    sessionCount: sessionDates.size,
    totalSets,
    benchmark,
    benchmarkLabel: `${benchmark}${unit}`,
    pct,
    grade,
  };
};

export const gradeForProgress = (value, pct) => {
  if (!value || value <= 0) return { key: 'novice', label: 'Unlogged', colorVar: '--grade-novice' };
  if (pct >= 100) return { key: 'elite', label: 'Mastered', colorVar: '--grade-elite' };
  if (pct >= 75) return { key: 'strong', label: 'Strong', colorVar: '--grade-strong' };
  if (pct >= 45) return { key: 'solid', label: 'Solid', colorVar: '--grade-solid' };
  return { key: 'building', label: 'Building', colorVar: '--grade-building' };
};

export const getSkillStatus = (track, sessions) => {
  const details = track.levels.map((lvl) => getLevelStats(lvl, track.unit || 's', sessions));
  const achieved = details.map((d) => d.achieved);
  let current = -1;
  for (let i = 0; i < achieved.length; i++) if (achieved[i]) current = i;
  return { achieved, details, current, next: current + 1 < track.levels.length ? current + 1 : -1 };
};

export const getSkillTracksStatus = (sessions) =>
  SKILL_TRACKS.map((t) => ({ ...t, status: getSkillStatus(t, sessions) }));

export const getSkillLeaderboard = (trackId, sessions) => {
  const track = SKILL_TRACKS.find((t) => t.id === trackId) || SKILL_TRACKS[0];
  const rows = track.levels.map((lvl, index) => {
    const stats = getLevelStats(lvl, track.unit || 's', sessions);
    const exercise = getExercise(lvl.exerciseId);
    return {
      tier: index + 1,
      label: lvl.label,
      exerciseId: lvl.exerciseId,
      exerciseName: exercise?.name || lvl.label,
      difficulty: exercise?.difficulty || 'Intermediate',
      ...stats,
    };
  });
  return { track, rows };
};
