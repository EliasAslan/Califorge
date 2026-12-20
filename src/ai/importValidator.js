// @ts-check
// Unified validation & dry-run Diff Preview gate for External AI JSON imports.
// Never overwrites active programs or history: always produces a new imported draft (v1).
import { defaultCatalogProvider } from '../domain/catalogProvider';
import {
  buildPhasesFromWeeks,
  createProgramVersionSnapshot,
  validateProgramPhases,
} from '../domain/programs';

/**
 * @typedef {import('../domain/catalogProvider').CatalogProvider} CatalogProvider
 * @typedef {import('../domain/programs').ProgramDefinition} ProgramDefinition
 * @typedef {import('../domain/programs').ProgramVersionRecord} ProgramVersionRecord
 */

const STRAIGHT_ARM_IDS = new Set([
  'pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full',
  'fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_half_lay', 'fl_full',
  'bl_tuck', 'skin_the_cat', 'ring_support_hold', 'lsit_tuck', 'lsit_full', 'lsit_vsit',
]);

const STRAIGHT_ARM_WEEKLY_SET_WARNING = 12;

/**
 * Strip markdown code fences (```json ... ```) and parse JSON safely.
 *
 * @param {string} rawText
 * @returns {{ data: any | null, error: string | null }}
 */
export function parseAiJsonText(rawText) {
  let text = String(rawText || '').trim();
  if (!text) return { data: null, error: 'Paste JSON from your AI tool first.' };
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, error: 'Imported JSON must be a single program object.' };
    }
    return { data: parsed, error: null };
  } catch {
    return { data: null, error: 'Could not parse JSON. Check that the entire response was copied.' };
  }
}

/**
 * Validate an AI-generated program JSON payload, normalize legacy exercise aliases,
 * evaluate equipment & Tier 2 straight-arm guardrails, and build a dry-run Diff Preview.
 *
 * @param {string} rawText
 * @param {Object} [options]
 * @param {string[]} [options.equipment]
 * @param {string[]} [options.avoidExerciseIds]
 * @param {CatalogProvider} [options.catalog]
 * @param {string} [options.nowIso]
 * @param {string} [options.draftId]
 * @returns {{
 *   valid: boolean,
 *   errors: string[],
 *   warnings: string[],
 *   program: ProgramDefinition | null,
 *   versionRecord: ProgramVersionRecord | null,
 *   diff: {
 *     name: string,
 *     durationWeeks: number,
 *     phaseCount: number,
 *     workoutCount: number,
 *     exerciseCount: number,
 *     aliasesResolved: Array<{ from: string, to: string }>,
 *     straightArmSetsPerWeek: number
 *   } | null
 * }}
 */
export function validateAiProgramImport(rawText, {
  equipment = [],
  avoidExerciseIds = [],
  catalog = defaultCatalogProvider,
  nowIso = new Date().toISOString(),
  draftId = `prog_ai_${Date.now()}`,
} = {}) {
  const { data, error } = parseAiJsonText(rawText);
  if (error || !data) {
    return { valid: false, errors: [error || 'Invalid JSON.'], warnings: [], program: null, versionRecord: null, diff: null };
  }

  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  /** @type {Array<{ from: string, to: string }>} */
  const aliasesResolved = [];

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!name) errors.push('Program "name" is required.');

  const durationWeeks = Number(data.durationWeeks);
  if (!Number.isInteger(durationWeeks) || durationWeeks < 1 || durationWeeks > 24) {
    errors.push('Program "durationWeeks" must be a whole number between 1 and 24.');
  }

  const rawWorkouts = data.workouts && typeof data.workouts === 'object' && !Array.isArray(data.workouts)
    ? data.workouts
    : null;
  if (!rawWorkouts || Object.keys(rawWorkouts).length === 0) {
    errors.push('Program must define at least one workout in "workouts".');
  }

  /** @type {Record<string, any>} */
  const normalizedWorkouts = {};
  const avoidSet = new Set(avoidExerciseIds);
  const equipmentList = Array.isArray(equipment) ? equipment : [];
  let totalExercises = 0;

  if (rawWorkouts) {
    for (const [wid, rawW] of Object.entries(rawWorkouts)) {
      if (!rawW || typeof rawW !== 'object' || !Array.isArray(rawW.exercises) || rawW.exercises.length === 0) {
        errors.push(`Workout "${wid}" must include a non-empty exercises array.`);
        continue;
      }
      /** @type {string[]} */
      const normalizedIds = [];
      for (const rawExId of rawW.exercises) {
        const canonicalId = catalog.resolveAlias(String(rawExId || '').trim());
        const def = catalog.getExercise(canonicalId);
        if (!def) {
          errors.push(`Unknown exercise ID "${rawExId}" in workout "${wid}".`);
          continue;
        }
        if (canonicalId !== rawExId) {
          aliasesResolved.push({ from: String(rawExId), to: canonicalId });
        }
        if (equipmentList.length > 0 && !catalog.isEquipmentAvailable(canonicalId, equipmentList)) {
          warnings.push(`"${def.name}" requires equipment not currently enabled in your setup.`);
        }
        if (avoidSet.has(canonicalId)) {
          warnings.push(`"${def.name}" is on your avoided exercises list.`);
        }
        if (normalizedIds.includes(canonicalId)) {
          warnings.push(`Removed duplicate "${def.name}" in workout "${wid}".`);
          continue;
        }
        normalizedIds.push(canonicalId);
        totalExercises += 1;
      }
      normalizedWorkouts[wid] = {
        id: wid,
        name: typeof rawW.name === 'string' && rawW.name.trim() ? rawW.name.trim() : wid,
        subtitle: typeof rawW.subtitle === 'string' ? rawW.subtitle : 'Imported draft',
        category: typeof rawW.category === 'string' ? rawW.category : 'push',
        exercises: normalizedIds,
      };
    }
  }

  const rawSchedule = Array.isArray(data.schedule) ? data.schedule : [];
  if (rawSchedule.length === 0) {
    errors.push('Program must include a non-empty "schedule" array.');
  }
  const schedule = rawSchedule.map((day, idx) => {
    const workoutId = day?.workoutId || null;
    if (workoutId && !normalizedWorkouts[workoutId]) {
      errors.push(`Schedule references unknown workoutId "${workoutId}".`);
    }
    return {
      day: typeof day?.day === 'string' ? day.day : `Day ${idx + 1}`,
      short: typeof day?.short === 'string' ? day.short.toUpperCase().slice(0, 3) : `D${idx + 1}`,
      workoutId,
      ...(workoutId ? {} : { rest: true }),
    };
  });

  // Compute straight-arm weekly volume across scheduled workouts (Tier 2 soft warning).
  let straightArmSetsPerWeek = 0;
  for (const day of schedule) {
    if (!day.workoutId || !normalizedWorkouts[day.workoutId]) continue;
    for (const exId of normalizedWorkouts[day.workoutId].exercises) {
      if (STRAIGHT_ARM_IDS.has(exId)) {
        const def = catalog.getExercise(exId);
        straightArmSetsPerWeek += Number(def?.sets) || 3;
      }
    }
  }
  if (straightArmSetsPerWeek > STRAIGHT_ARM_WEEKLY_SET_WARNING) {
    warnings.push(
      `Straight-arm volume is ${straightArmSetsPerWeek} sets/week (default conservative guardrail is <= ${STRAIGHT_ARM_WEEKLY_SET_WARNING} sets/week). Monitor wrist and elbow recovery.`,
    );
  }

  // Build / validate phases
  const weeks = Number.isInteger(durationWeeks) && durationWeeks >= 1
    ? Array.from({ length: durationWeeks }, (_, i) => {
        const w = i + 1;
        const matched = Array.isArray(data.phases)
          ? data.phases.find((p) => w >= Number(p?.startWeek) && w <= Number(p?.endWeek))
          : null;
        return {
          week: w,
          phase: String(matched?.templateKey || 'accumulation'),
          note: String(matched?.purpose || matched?.name || `Week ${w}`),
        };
      })
    : [];

  const phases = Array.isArray(data.phases) && data.phases.length > 0
    ? data.phases.map((p, idx) => ({
        id: `${draftId}_phase_${idx + 1}_${String(p?.templateKey || 'accumulation')}`,
        order: idx + 1,
        templateKey: String(p?.templateKey || 'accumulation'),
        name: String(p?.name || `Phase ${idx + 1}`),
        purpose: String(p?.purpose || ''),
        trainingEmphasis: /** @type {any} */ (
          p?.templateKey === 'deload' ? 'recovery_deload'
            : p?.templateKey === 'intensification' ? 'strength_progression'
            : p?.templateKey === 'test' || p?.templateKey === 'comparison' ? 'peak_testing'
            : p?.templateKey === 'consolidation' ? 'consolidation'
            : 'accumulation'
        ),
        startWeek: Number(p?.startWeek),
        endWeek: Number(p?.endWeek),
        durationWeeks: Number.isInteger(Number(p?.durationWeeks)) && Number(p?.durationWeeks) > 0
          ? Number(p?.durationWeeks)
          : (Number(p?.endWeek) - Number(p?.startWeek) + 1),
        prescriptionRules: {
          volumeMultiplier: p?.templateKey === 'deload' ? 0.75 : 1,
          setDelta: p?.templateKey === 'deload' ? -1 : 0,
          targetRirRange: /** @type {[number, number]} */ (p?.templateKey === 'deload' ? [3, 4] : [2, 3]),
          restMultiplier: p?.templateKey === 'intensification' ? 1.1 : 1,
          allowLevelAdvance: p?.templateKey !== 'deload' && p?.templateKey !== 'consolidation',
          allowLoadIncrease: p?.templateKey !== 'deload',
        },
        transitionPolicy: {
          mode: /** @type {'hybrid'} */ ('hybrid'),
          defaultAdherenceThreshold: p?.templateKey === 'deload' ? 0 : 0.65,
          allowUserOverride: true,
        },
        nextPhaseId: idx + 1 < data.phases.length
          ? `${draftId}_phase_${idx + 2}_${String(data.phases[idx + 1]?.templateKey || 'accumulation')}`
          : null,
      }))
    : buildPhasesFromWeeks(draftId, weeks);

  /** @type {ProgramDefinition} */
  const candidateProgram = {
    id: draftId,
    version: 1,
    origin: 'imported',
    name: name || 'Imported Program',
    blurb: typeof data.blurb === 'string' && data.blurb.trim() ? data.blurb.trim() : 'Imported from external AI',
    durationWeeks: Number.isInteger(durationWeeks) ? durationWeeks : 1,
    phases,
    schedule,
    weeks,
    workouts: normalizedWorkouts,
    updatedAt: nowIso,
  };

  const phaseCheck = validateProgramPhases(candidateProgram);
  if (!phaseCheck.valid) {
    errors.push(...phaseCheck.errors);
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, program: null, versionRecord: null, diff: null };
  }

  const versionRecord = createProgramVersionSnapshot(candidateProgram, nowIso);
  return {
    valid: true,
    errors: [],
    warnings,
    program: candidateProgram,
    versionRecord,
    diff: {
      name: candidateProgram.name,
      durationWeeks: candidateProgram.durationWeeks,
      phaseCount: candidateProgram.phases.length,
      workoutCount: Object.keys(candidateProgram.workouts).length,
      exerciseCount: totalExercises,
      aliasesResolved,
      straightArmSetsPerWeek,
    },
  };
}
