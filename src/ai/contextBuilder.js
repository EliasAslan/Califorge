// @ts-check
// Bounded, privacy-redacted context builder for External AI workflows (zero network).
// Excludes displayName and free-text workout notes by default.
import { defaultCatalogProvider } from '../domain/catalogProvider';
import {
  normalizeAthleteProfile,
  summarizeAthleteDataProvenance,
} from '../domain/athleteProfile';

/**
 * @typedef {import('../domain/catalogProvider').CatalogProvider} CatalogProvider
 * @typedef {import('../domain/athleteProfile').AthleteProfileRecord} AthleteProfileRecord
 * @typedef {import('../domain/programs').ProgramDefinition} ProgramDefinition
 */

/**
 * @typedef {'design_program' | 'review_program' | 'audit_progress'} AiPromptTemplateId
 */

export const AI_PROMPT_TEMPLATES = Object.freeze([
  {
    id: 'design_program',
    label: 'Design a program',
    description: 'Generate a personalized Califorge program JSON matching your goals and equipment.',
  },
  {
    id: 'review_program',
    label: 'Review my program',
    description: 'Audit your current split, phases, and weekly structure for gaps or overload.',
  },
  {
    id: 'audit_progress',
    label: 'Audit recent progress',
    description: 'Inspect recent sessions, adherence, and potential stalls without guessing.',
  },
]);

const TENDON_TAG_SET = new Set(['wrist', 'elbow', 'shoulder']);

/**
 * Build a compact, redacted-by-default JSON context packet (target 1.5-4 KB).
 *
 * @param {Object} params
 * @param {Partial<AthleteProfileRecord> | null | undefined} params.athleteProfile
 * @param {ProgramDefinition | null | undefined} params.activeProgram
 * @param {number} [params.currentWeek]
 * @param {Array<any>} [params.sessions]
 * @param {Array<{ date?: string, weightKg?: number }>} [params.bodyweightEntries]
 * @param {CatalogProvider} [params.catalog]
 * @param {{ includeDisplayName?: boolean, includeNotes?: boolean, maxSessions?: number }} [params.options]
 */
export function buildAiContextPacket({
  athleteProfile,
  activeProgram,
  currentWeek = 1,
  sessions = [],
  bodyweightEntries = [],
  catalog = defaultCatalogProvider,
  options = {},
}) {
  const profile = normalizeAthleteProfile(athleteProfile);
  const includeDisplayName = Boolean(options.includeDisplayName);
  const includeNotes = Boolean(options.includeNotes);
  const maxSessions = Math.max(1, Math.min(12, Number(options.maxSessions) || 8));

  const allowedExercises = catalog.listExercises({ equipment: profile.equipment });
  const allowedExerciseIds = allowedExercises
    .filter((ex) => !profile.restrictions.avoidExerciseIds.includes(ex.id))
    .map((ex) => ex.id);

  const recentSessions = (Array.isArray(sessions) ? sessions : [])
    .slice()
    .sort((a, b) => new Date(b?.date || 0).getTime() - new Date(a?.date || 0).getTime())
    .slice(0, maxSessions)
    .map((s) => {
      const doneSets = (s.exercises || []).reduce(
        (sum, ex) => sum + (ex?.sets || []).filter((st) => st?.completed && !st?.skipped).length,
        0,
      );
      const tendonTags = [...new Set(
        (s.exercises || []).flatMap((ex) =>
          (ex?.sets || []).flatMap((st) => (Array.isArray(st?.tags) ? st.tags : [])),
        ).filter((t) => TENDON_TAG_SET.has(t)),
      )];
      /** @type {Record<string, any>} */
      const item = {
        date: typeof s.date === 'string' ? s.date.slice(0, 10) : null,
        workoutId: s.workoutId || null,
        week: s.week ?? null,
        durationMin: Number.isFinite(Number(s.durationSec)) ? Math.round(Number(s.durationSec) / 60) : null,
        feel: s.feel || null,
        doneSets,
        exercises: (s.exercises || []).map((ex) => catalog.resolveAlias(ex.exerciseId)).filter(Boolean),
      };
      if (tendonTags.length > 0) item.tendonTags = tendonTags;
      if (includeNotes && typeof s.note === 'string' && s.note.trim()) {
        item.note = s.note.trim().slice(0, 160);
      }
      return item;
    });

  const recentWeighIns = (Array.isArray(bodyweightEntries) ? bodyweightEntries : [])
    .slice(-4)
    .map((w) => ({
      date: typeof w.date === 'string' ? w.date.slice(0, 10) : null,
      weightKg: Number(w.weightKg) || null,
    }));

  const provenance = summarizeAthleteDataProvenance(profile, sessions);

  /** @type {Record<string, any>} */
  const athlete = {
    units: profile.units,
    bodyweightKg: profile.bodyweightKg,
    bodyweightStatus: profile.bodyweightSource,
    goals: profile.goals,
    equipment: profile.equipment,
    restrictions: profile.restrictions,
  };
  if (profile.setupContext) {
    const sc = profile.setupContext;
    if (sc.experienceConfirmed) {
      athlete.experience = sc.experience;
    }
    athlete.preferredDaysPerWeek = sc.preferredDaysPerWeek;
    if (sc.trainingDays.length > 0) {
      athlete.trainingDays = sc.trainingDays;
    }
    if (sc.preferredMinutesConfirmed) {
      athlete.preferredMinutesPerSession = sc.preferredMinutesPerSession;
    }
    if (Object.keys(sc.weekdayMinutes).length > 0) {
      athlete.weekdayMinutes = sc.weekdayMinutes;
    }
    if (sc.trainingPace) {
      athlete.trainingPace = sc.trainingPace;
    }
    if (Object.keys(sc.benchmarks).length > 0) {
      athlete.confirmedBenchmarks = sc.benchmarks;
    }
    if (sc.muscleGroups.length > 0) {
      athlete.muscleFocus = sc.muscleGroups;
    }
    if (sc.specificMuscles.length > 0) {
      athlete.specificMuscles = sc.specificMuscles;
    }
    if (sc.skillFocus.length > 0) {
      athlete.skillFocus = sc.skillFocus;
      athlete.skillStates = sc.skillStates;
    }
    if (sc.trainingLocation) {
      athlete.trainingLocation = sc.trainingLocation;
    }
  }
  athlete.dataProvenance = {
    confirmed: provenance.confirmed,
    measuredFromHistory: provenance.measured,
    unknown: provenance.unknown,
  };
  if (includeDisplayName) athlete.displayName = profile.displayName;

  const programSummary = activeProgram
    ? {
        id: activeProgram.id,
        name: activeProgram.name,
        durationWeeks: activeProgram.durationWeeks,
        currentWeek,
        phases: (activeProgram.phases || []).map((p) => ({
          name: p.name,
          emphasis: p.trainingEmphasis,
          weeks: `${p.startWeek}-${p.endWeek}`,
        })),
        workouts: Object.entries(activeProgram.workouts || {}).map(([id, w]) => ({
          id,
          name: w.name,
          category: w.category,
          exercises: w.exercises || [],
        })),
      }
    : null;

  return {
    schema: 'califorge.ai.context.v1',
    athlete,
    activeProgram: programSummary,
    recentSessions,
    recentWeighIns,
    allowedExerciseIds,
  };
}

/**
 * Format a ready-to-paste external AI prompt combining template instructions and context JSON.
 *
 * @param {{ templateId: AiPromptTemplateId, contextPacket: Record<string, any> }} params
 * @returns {string}
 */
export function buildExternalAiPrompt({ templateId, contextPacket }) {
  const json = JSON.stringify(contextPacket, null, 2);
  if (templateId === 'design_program') {
    return [
      '# 1. Role & Responsibilities',
      'You are an experienced calisthenics programming coach helping an athlete design a realistic, safe, and effective training plan for Califorge.',
      'Act as a thoughtful coach — not a form generator. First understand the athlete through a brief, natural conversation, resolve priorities, design a clear training strategy, and only then output valid Califorge JSON.',
      '',
      '# 2. Athlete Context (confirmed vs unknown — never treat null/unknown fields as facts)',
      '```json',
      json,
      '```',
      '',
      '# 3. Interview Protocol',
      '- Distinguish strictly between `dataProvenance.confirmed` / `measuredFromHistory` (known facts) and `dataProvenance.unknown` (missing info). Never fabricate or assume missing values (for example, do not assume a bodyweight if `bodyweightKg` is `null`).',
      '- Start by briefly acknowledging what is already confirmed above and asking only focused follow-up questions for important items listed in `dataProvenance.unknown` (e.g., main goal, movement ability, weekly days, session duration, or joint sensitivities).',
      '- Skip questions already answered in the context. If the athlete is a beginner (`experience: "Beginner"` or no history), explain choices in plain everyday language and avoid unnecessary training jargon.',
      '- Do not generate the final JSON until you understand their goals, movement ability, schedule, session time, and constraints.',
      '',
      '# 4. Goal Prioritization',
      '- Separate primary goals from secondary goals, and respect `skillStates` (`learn` vs `active`) when present.',
      '- Spot competing demands (for example, heavy straight-arm skills + high-volume pushing) and propose a realistic prioritization with a brief explanation.',
      '',
      '# 5. Programming Principles',
      '- Match exercise selection strictly to `athlete.equipment` and `athlete.restrictions` (`avoidJoints`, `avoidExerciseIds`).',
      '- Use movement-specific ability (`confirmedBenchmarks` and `recentSessions`) rather than assuming every movement matches the athlete\'s overall experience tier.',
      '- Respect `athlete.trainingDays`, `athlete.weekdayMinutes` / `preferredMinutesPerSession`, and `athlete.trainingPace` so each workout realistically fits warm-up, working sets, rest, and transitions.',
      '- Balance push, pull, legs, and core; protect connective tissue (keep straight-arm weekly volume <= 12 sets/week unless the athlete is advanced and explicitly requests more).',
      '- Prescribe realistic, non-maximal working targets and sustainable weekly volume.',
      '',
      '# 6. Phase Design',
      '- Structure meaningful phases that serve the goals, using ONLY these `templateKey` values: `"accumulation"`, `"consolidation"`, `"deload"`, `"intensification"`, `"test"`.',
      '- Include a `"deload"` week for blocks of 6+ weeks where appropriate.',
      '',
      '# 7. Confirmation & Output Schema',
      '- Before generating JSON, give a concise summary of your understanding and proposed split/phases so the athlete can correct anything.',
      '- Once confirmed (or once the direction is clear), output ONLY valid JSON matching Califorge\'s exact schema:',
      '```json',
      '{',
      '  "name": "Program Name",',
      '  "blurb": "Short plain-language summary",',
      '  "durationWeeks": 6,',
      '  "phases": [',
      '    { "name": "Accumulation", "templateKey": "accumulation", "purpose": "Build base volume", "startWeek": 1, "endWeek": 4, "durationWeeks": 4 },',
      '    { "name": "Deload", "templateKey": "deload", "purpose": "Recover joints and CNS", "startWeek": 5, "endWeek": 5, "durationWeeks": 1 },',
      '    { "name": "Intensification", "templateKey": "intensification", "purpose": "Push harder progressions", "startWeek": 6, "endWeek": 6, "durationWeeks": 1 }',
      '  ],',
      '  "schedule": [',
      '    { "day": "Monday", "short": "MON", "workoutId": "day_a" },',
      '    { "day": "Tuesday", "short": "TUE", "workoutId": null, "rest": true }',
      '  ],',
      '  "workouts": {',
      '    "day_a": { "id": "day_a", "name": "Upper A", "subtitle": "Push & Pull", "category": "push", "exercises": ["pushup", "ring_rows"] }',
      '  }',
      '}',
      '```',
      '',
      '# 8. Self-Validation Requirements (check before returning JSON)',
      '- Use ONLY exercise IDs present in `allowedExerciseIds` above. Never invent exercise IDs.',
      '- `durationWeeks` must be an integer between 1 and 24.',
      '- `phases` must be contiguous and cover every week from 1 through `durationWeeks` with no gaps or overlaps.',
      '- Every non-null `schedule[].workoutId` must exist as a key in `workouts`, and every workout must have a non-empty `exercises` array with no duplicates.',
    ].join('\n');
  }
  if (templateId === 'review_program') {
    return [
      '# Role',
      'You are an experienced calisthenics coach reviewing the athlete\'s active Califorge program.',
      'Point out push/pull or lower-body balance gaps, straight-arm tendon load risks, phase pacing issues, and at most 3 concrete adjustments grounded strictly in the provided data.',
      '',
      '# Athlete & Program Context',
      '```json',
      json,
      '```',
    ].join('\n');
  }
  return [
    '# Role',
    'You are an experienced calisthenics coach auditing the athlete\'s recent training history.',
    'Separate observed facts from hypotheses, check confounders (bodyweight changes, missed days, tendon tags), avoid overreacting to one session, and suggest at most 3 concrete next steps.',
    '',
    '# Athlete & History Context',
    '```json',
    json,
    '```',
  ].join('\n');
}
