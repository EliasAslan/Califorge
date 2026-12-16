// Forgiving exercise search shared by the workout picker and the library.
// "pullup", "Pull up", "klimmzug" and "lats" all find Pull-ups; every word of
// the query has to match somewhere, and name hits rank above detail hits.

import { CATEGORIES } from './programData';

// Lowercase, drop accents and umlaut dots, and treat - / · _ as spaces.
export const normalizeSearchText = (value) => String(value ?? '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/ß/g, 'ss')
  .replace(/[-/·_.,()+]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const compact = (value) => normalizeSearchText(value).replace(/\s+/g, '');

// German and colloquial words mapped to the English terms the library uses.
const ALIASES = {
  klimmzug: 'pull up', klimmzuge: 'pull up', klimmzuege: 'pull up', chinup: 'chin up',
  liegestutz: 'push up', liegestutze: 'push up', liegestuetz: 'push up', liegestuetze: 'push up', pushup: 'push up', pushups: 'push up',
  pullup: 'pull up', pullups: 'pull up',
  dip: 'dip', barren: 'dip',
  kniebeuge: 'squat', kniebeugen: 'squat', ausfallschritt: 'lunge', ausfallschritte: 'lunge',
  rudern: 'row', ruderzug: 'row',
  handstand: 'handstand', handstandliegestutz: 'hspu',
  bauch: 'core', rumpf: 'core', bauchmuskeln: 'core', abs: 'core',
  rucken: 'pull', ruecken: 'pull', lat: 'lats',
  brust: 'chest', schulter: 'shoulders', schultern: 'shoulders', trizeps: 'triceps', bizeps: 'biceps',
  beine: 'legs', bein: 'legs', po: 'glutes', gesass: 'glutes', wade: 'calves', waden: 'calves',
  oberschenkel: 'quads', beinbeuger: 'hamstrings',
  ringe: 'rings', stange: 'pull up bar', klimmzugstange: 'pull up bar', boden: 'floor', wand: 'wall',
  band: 'band', gummiband: 'band', rucksack: 'backpack', hanteln: 'dumbbells', kurzhanteln: 'dumbbells',
  halten: 'hold', haltezeit: 'hold', anfanger: 'beginner', anfaenger: 'beginner', fortgeschritten: 'advanced',
  aufwarmen: 'prehab', mobilitat: 'prehab', mobility: 'prehab',
  fl: 'front lever', frontlever: 'front lever', bl: 'back lever', backlever: 'back lever',
  lsit: 'l sit', vsit: 'v sit', mu: 'muscle up', muscleup: 'muscle up',
};

const expandToken = (token) => {
  const alias = ALIASES[token];
  return alias ? [token, alias] : [token];
};

// Precompute what an exercise can be found by.
const haystackFor = (exercise) => {
  const name = normalizeSearchText(exercise.name);
  const detail = normalizeSearchText([
    exercise.variation,
    exercise.category,
    CATEGORIES[exercise.category]?.label,
    exercise.difficulty,
    exercise.progressionGroup,
    ...(exercise.muscles || []),
    ...(exercise.equipment || []),
  ].filter(Boolean).join(' '));
  return { name, detail, nameCompact: compact(exercise.name), all: `${name} ${detail}`, allCompact: compact(`${name} ${detail}`) };
};

const cache = new WeakMap();
const getHaystack = (exercise) => {
  let entry = cache.get(exercise);
  if (!entry) {
    entry = haystackFor(exercise);
    cache.set(exercise, entry);
  }
  return entry;
};

// How well an exercise matches the query: 0 = no match, higher = better.
export function scoreExercise(exercise, query) {
  const needle = normalizeSearchText(query);
  if (!needle) return 1;
  const hay = getHaystack(exercise);
  const tokens = needle.split(' ');
  let score = 0;
  for (const token of tokens) {
    const options = expandToken(token);
    let best = 0;
    for (const option of options) {
      const optionCompact = option.replace(/\s+/g, '');
      if (hay.name.startsWith(option) || hay.nameCompact.startsWith(optionCompact)) best = Math.max(best, 6);
      else if (hay.name.split(' ').some((word) => word.startsWith(option))) best = Math.max(best, 5);
      else if (hay.name.includes(option) || hay.nameCompact.includes(optionCompact)) best = Math.max(best, 4);
      else if (hay.detail.split(' ').some((word) => word.startsWith(option))) best = Math.max(best, 2);
      else if (hay.all.includes(option) || hay.allCompact.includes(optionCompact)) best = Math.max(best, 1);
    }
    if (!best) return 0;
    score += best;
  }
  // Whole query as a phrase in the name ranks highest.
  if (hay.name.includes(needle) || hay.nameCompact.includes(compact(needle))) score += 3;
  return score;
}

// Filter and rank. Without a query the original order is kept.
export function searchExercises(list, query, options = {}) {
  const category = options?.category;
  const scoped = category && category !== 'all'
    ? list.filter((exercise) => exercise.category === category)
    : list;
  if (!normalizeSearchText(query)) return scoped;
  return scoped
    .map((exercise, index) => ({ exercise, index, score: scoreExercise(exercise, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.exercise);
}

// Exercises the athlete logged most recently, newest first, unique.
export function recentExerciseIds(sessions = [], limit = 6) {
  const seen = new Set();
  const sorted = [...sessions].sort((a, b) =>
    new Date(b.finishedAt || b.date || b.created_date || 0) - new Date(a.finishedAt || a.date || a.created_date || 0));
  for (const session of sorted) {
    for (const exercise of session.exercises || []) {
      const id = exercise.exerciseId;
      if (!id || seen.has(id)) continue;
      if (!(exercise.sets || []).some((set) => set.completed && !set.skipped)) continue;
      seen.add(id);
      if (seen.size >= limit) return [...seen];
    }
  }
  return [...seen];
}
