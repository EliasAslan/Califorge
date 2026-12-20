// @ts-check
// Bounded, privacy-redacted context builder for External AI workflows (zero network).
// Excludes displayName and free-text workout notes by default.
import { defaultCatalogProvider } from '../domain/catalogProvider';
import { normalizeAthleteProfile } from '../domain/athleteProfile';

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

  /** @type {Record<string, any>} */
  const athlete = {
    units: profile.units,
    bodyweightKg: profile.bodyweightKg,
    goals: profile.goals,
    equipment: profile.equipment,
    restrictions: profile.restrictions,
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
      'You are a calisthenics strength coach. Using ONLY exercise IDs from `allowedExerciseIds` in the context below, design a structured Califorge program.',
      'Respect `athlete.equipment` and `athlete.restrictions`. Return ONLY valid JSON matching this schema:',
      '{',
      '  "name": "Program Name",',
      '  "blurb": "Short description",',
      '  "durationWeeks": 6,',
      '  "phases": [{ "name": "Accumulation", "templateKey": "accumulation", "startWeek": 1, "endWeek": 4, "durationWeeks": 4 }, { "name": "Deload", "templateKey": "deload", "startWeek": 5, "endWeek": 5, "durationWeeks": 1 }, { "name": "Intensification", "templateKey": "intensification", "startWeek": 6, "endWeek": 6, "durationWeeks": 1 }],',
      '  "schedule": [{ "day": "Monday", "short": "MON", "workoutId": "push_1" }, { "day": "Tuesday", "short": "TUE", "workoutId": null, "rest": true }],',
      '  "workouts": { "push_1": { "id": "push_1", "name": "Push A", "category": "push", "exercises": ["pppu", "ring_dips"] } }',
      '}',
      '',
      'Context:',
      '```json',
      json,
      '```',
    ].join('\n');
  }
  if (templateId === 'review_program') {
    return [
      'You are a calisthenics strength coach. Review the active program, phases, and weekly structure in the context below.',
      'Point out balance gaps, straight-arm tendon load risks, and concrete adjustments grounded strictly in the provided data.',
      '',
      'Context:',
      '```json',
      json,
      '```',
    ].join('\n');
  }
  return [
    'You are a calisthenics strength coach. Audit the recent sessions and weigh-ins in the context below.',
    'Separate observed facts from hypotheses, check confounders (bodyweight change, gaps, tendon tags), and suggest at most 3 concrete next steps.',
    '',
    'Context:',
    '```json',
    json,
    '```',
  ].join('\n');
}
