// @ts-check
// Canonical program, phase, version, enrollment, and week domain models.
// Pure module: zero localStorage, window, or implicit Date.now() calls.
import { PROGRAMS } from '../lib/programData';

/**
 * @typedef {Object} PhasePrescriptionRules
 * @property {number} volumeMultiplier
 * @property {number} setDelta
 * @property {[number, number]} targetRirRange
 * @property {number} restMultiplier
 * @property {boolean} allowLevelAdvance
 * @property {boolean} allowLoadIncrease
 */

/**
 * @typedef {Object} PhaseTransitionPolicy
 * @property {'hybrid' | 'time' | 'completion'} mode
 * @property {number} defaultAdherenceThreshold
 * @property {boolean} allowUserOverride
 */

/**
 * @typedef {Object} PhaseDefinition
 * @property {string} id
 * @property {number} order
 * @property {string} templateKey
 * @property {string} name
 * @property {string} purpose
 * @property {'foundation_prep' | 'accumulation' | 'strength_progression' | 'consolidation' | 'recovery_deload' | 'peak_testing'} trainingEmphasis
 * @property {number} startWeek
 * @property {number} endWeek
 * @property {number} durationWeeks
 * @property {PhasePrescriptionRules} prescriptionRules
 * @property {PhaseTransitionPolicy} transitionPolicy
 * @property {string | null} nextPhaseId
 */

/**
 * @typedef {Object} ProgramDefinition
 * @property {string} id
 * @property {number} version
 * @property {'builtin' | 'cloned' | 'personalized' | 'imported'} origin
 * @property {string} name
 * @property {string} blurb
 * @property {number} durationWeeks
 * @property {PhaseDefinition[]} phases
 * @property {Array<{ day: string, short: string, workoutId: string | null, rest?: boolean }>} schedule
 * @property {Array<{ week: number, phase: string, note: string }>} weeks
 * @property {Record<string, any>} workouts
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} ProgramVersionRecord
 * @property {string} versionKey
 * @property {string} programId
 * @property {number} version
 * @property {string} createdAt
 * @property {ProgramDefinition} snapshot
 */

/**
 * @typedef {Object} PlannedWorkoutSlot
 * @property {string} slotId
 * @property {string} workoutId
 * @property {string} workoutName
 * @property {string} workoutCategory
 * @property {number} programVersion
 * @property {string} plannedDateKey
 * @property {boolean} isCarryover
 * @property {'planned' | 'completed' | 'skipped' | 'missed'} status
 * @property {string[]} completedSessionIds
 * @property {string | null} skippedAt
 * @property {'rest' | 'time' | 'soreness' | 'other' | null} skipReason
 */

/**
 * @typedef {Object} TrainingWeekInstanceRecord
 * @property {string} id
 * @property {string} enrollmentId
 * @property {string} programId
 * @property {number} programVersion
 * @property {string} phaseId
 * @property {number} weekNumber
 * @property {number} attemptNumber
 * @property {string} startDateKey
 * @property {string} targetEndDateKey
 * @property {string | null} extendedUntilDateKey
 * @property {'active' | 'pending_review' | 'completed' | 'repeated' | 'paused' | 'archived'} status
 * @property {PlannedWorkoutSlot[]} slots
 * @property {string | null} activeReviewId
 */

/**
 * @typedef {Object} ProgramEnrollmentRecord
 * @property {string} id
 * @property {string} programId
 * @property {number} programVersion
 * @property {number} cycleNumber
 * @property {'active' | 'paused' | 'completed' | 'archived'} status
 * @property {string} startedAt
 * @property {string | null} pausedAt
 * @property {string | null} completedAt
 * @property {string | null} activeWeekInstanceId
 * @property {{ currentPhaseId: string | null, completedWeeksInPhase: number, totalPlannedSlotsInPhase: number, completedSlotsInPhase: number }} phaseProgress
 */

/** @type {Record<string, { emphasis: PhaseDefinition['trainingEmphasis'], rules: PhasePrescriptionRules, threshold: number }>} */
const PHASE_DEFAULTS = {
  accumulation: {
    emphasis: 'accumulation',
    rules: { volumeMultiplier: 1, setDelta: 0, targetRirRange: [2, 3], restMultiplier: 1, allowLevelAdvance: true, allowLoadIncrease: true },
    threshold: 0.65,
  },
  deload: {
    emphasis: 'recovery_deload',
    rules: { volumeMultiplier: 0.75, setDelta: -1, targetRirRange: [3, 4], restMultiplier: 1, allowLevelAdvance: false, allowLoadIncrease: false },
    threshold: 0,
  },
  intensification: {
    emphasis: 'strength_progression',
    rules: { volumeMultiplier: 0.95, setDelta: 0, targetRirRange: [1, 2], restMultiplier: 1.1, allowLevelAdvance: true, allowLoadIncrease: true },
    threshold: 0.65,
  },
  consolidation: {
    emphasis: 'consolidation',
    rules: { volumeMultiplier: 1, setDelta: 0, targetRirRange: [2, 3], restMultiplier: 1, allowLevelAdvance: false, allowLoadIncrease: false },
    threshold: 0.65,
  },
  comparison: {
    emphasis: 'peak_testing',
    rules: { volumeMultiplier: 0.85, setDelta: 0, targetRirRange: [0, 1], restMultiplier: 1.25, allowLevelAdvance: false, allowLoadIncrease: true },
    threshold: 0.5,
  },
  test: {
    emphasis: 'peak_testing',
    rules: { volumeMultiplier: 0.85, setDelta: 0, targetRirRange: [0, 1], restMultiplier: 1.25, allowLevelAdvance: false, allowLoadIncrease: true },
    threshold: 0.5,
  },
};

/**
 * Group contiguous weeks with the same phase key into executable PhaseDefinitions.
 *
 * @param {string} programId
 * @param {Array<{ week: number, phase: string, note: string }>} weeks
 * @returns {PhaseDefinition[]}
 */
export function buildPhasesFromWeeks(programId, weeks) {
  const ordered = (weeks || []).slice().sort((a, b) => a.week - b.week);
  /** @type {Array<{ phaseKey: string, startWeek: number, endWeek: number, note: string }>} */
  const groups = [];
  for (const entry of ordered) {
    const prev = groups[groups.length - 1];
    if (prev && prev.phaseKey === entry.phase && entry.week === prev.endWeek + 1) {
      prev.endWeek = entry.week;
    } else {
      groups.push({ phaseKey: entry.phase, startWeek: entry.week, endWeek: entry.week, note: entry.note });
    }
  }

  return groups.map((group, idx) => {
    const defaults = PHASE_DEFAULTS[group.phaseKey] || PHASE_DEFAULTS.accumulation;
    const id = `${programId}_phase_${idx + 1}_${group.phaseKey}`;
    const nextGroup = groups[idx + 1];
    return {
      id,
      order: idx + 1,
      templateKey: group.phaseKey,
      name: group.phaseKey.charAt(0).toUpperCase() + group.phaseKey.slice(1),
      purpose: group.note || '',
      trainingEmphasis: defaults.emphasis,
      startWeek: group.startWeek,
      endWeek: group.endWeek,
      durationWeeks: group.endWeek - group.startWeek + 1,
      prescriptionRules: { ...defaults.rules, targetRirRange: [...defaults.rules.targetRirRange] },
      transitionPolicy: {
        mode: 'hybrid',
        defaultAdherenceThreshold: defaults.threshold,
        allowUserOverride: true,
      },
      nextPhaseId: nextGroup ? `${programId}_phase_${idx + 2}_${nextGroup.phaseKey}` : null,
    };
  });
}

/**
 * Build immutable built-in ProgramDefinitions from the static PROGRAMS registry.
 *
 * @param {string} [timestamp]
 * @returns {Record<string, ProgramDefinition>}
 */
export function buildBuiltinProgramTemplates(timestamp = '2026-01-01T00:00:00.000Z') {
  /** @type {Record<string, ProgramDefinition>} */
  const templates = {};
  for (const [id, raw] of Object.entries(PROGRAMS)) {
    const weeks = Array.isArray(raw.weeks) ? raw.weeks : [];
    const phases = buildPhasesFromWeeks(id, weeks);
    templates[id] = {
      id,
      version: 1,
      origin: 'builtin',
      name: raw.name,
      blurb: raw.blurb,
      durationWeeks: weeks.length,
      phases,
      schedule: raw.schedule.map((d) => ({ ...d })),
      weeks: weeks.map((w) => ({ ...w })),
      workouts: Object.fromEntries(
        Object.entries(raw.workouts || {}).map(([wid, w]) => [wid, { ...w, exercises: [...(w.exercises || [])] }]),
      ),
      updatedAt: timestamp,
    };
  }
  return templates;
}

/**
 * Validate that a program's phases form a contiguous partition of 1..durationWeeks.
 *
 * @param {ProgramDefinition | null | undefined} program
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateProgramPhases(program) {
  /** @type {string[]} */
  const errors = [];
  if (!program || typeof program !== 'object') {
    return { valid: false, errors: ['Program definition is missing.'] };
  }
  const total = Number(program.durationWeeks);
  if (!Number.isInteger(total) || total < 1) {
    errors.push('Program durationWeeks must be an integer >= 1.');
  }
  const phases = Array.isArray(program.phases) ? program.phases : [];
  if (!phases.length) {
    errors.push('Program must define at least one phase.');
    return { valid: false, errors };
  }
  let expectedStart = 1;
  let sumWeeks = 0;
  for (const phase of phases) {
    if (!Number.isInteger(phase.durationWeeks) || phase.durationWeeks < 1) {
      errors.push(`Phase ${phase.id || '?'} must have durationWeeks >= 1.`);
    }
    if (phase.startWeek !== expectedStart) {
      errors.push(`Phase ${phase.id || '?'} starts at week ${phase.startWeek}, expected ${expectedStart}.`);
    }
    const expectedEnd = phase.startWeek + phase.durationWeeks - 1;
    if (phase.endWeek !== expectedEnd) {
      errors.push(`Phase ${phase.id || '?'} endWeek ${phase.endWeek} does not match startWeek + durationWeeks - 1 (${expectedEnd}).`);
    }
    expectedStart = expectedEnd + 1;
    sumWeeks += phase.durationWeeks;
  }
  if (Number.isInteger(total) && sumWeeks !== total) {
    errors.push(`Sum of phase weeks (${sumWeeks}) does not equal program durationWeeks (${total}).`);
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Resolve the active PhaseDefinition for a given week number in any program.
 *
 * @param {ProgramDefinition | null | undefined} program
 * @param {number} weekNumber
 * @returns {PhaseDefinition | null}
 */
export function getPhaseForProgramWeek(program, weekNumber) {
  if (!program || !Array.isArray(program.phases) || !program.phases.length) return null;
  const w = Math.max(1, Math.min(program.durationWeeks || 1, Math.round(Number(weekNumber) || 1)));
  return program.phases.find((p) => w >= p.startWeek && w <= p.endWeek) || program.phases[0] || null;
}

/**
 * Create an immutable ProgramVersionRecord snapshot.
 *
 * @param {ProgramDefinition} program
 * @param {string} [createdAt]
 * @returns {ProgramVersionRecord}
 */
export function createProgramVersionSnapshot(program, createdAt = new Date().toISOString()) {
  const version = Number.isInteger(program.version) && program.version >= 1 ? program.version : 1;
  return {
    versionKey: `${program.id}@v${version}`,
    programId: program.id,
    version,
    createdAt,
    snapshot: JSON.parse(JSON.stringify(program)),
  };
}

/**
 * Clone a built-in or user program into an editable copy (version 1) plus its
 * initial immutable ProgramVersionRecord.
 *
 * @param {ProgramDefinition} source
 * @param {{ id: string, name?: string, nowIso?: string }} options
 * @returns {{ program: ProgramDefinition, versionRecord: ProgramVersionRecord }}
 */
export function cloneProgramForEditing(source, { id, name, nowIso = new Date().toISOString() }) {
  /** @type {ProgramDefinition} */
  const cloned = {
    ...JSON.parse(JSON.stringify(source)),
    id,
    version: 1,
    origin: 'cloned',
    name: name || `${source.name} (Custom)`,
    updatedAt: nowIso,
  };
  return {
    program: cloned,
    versionRecord: createProgramVersionSnapshot(cloned, nowIso),
  };
}

/**
 * Apply edits to an existing user program via copy-on-write versioning.
 * Never mutates the previous ProgramDefinition or its historical version snapshot.
 *
 * @param {ProgramDefinition} current
 * @param {Partial<Pick<ProgramDefinition, 'name' | 'blurb' | 'durationWeeks' | 'phases' | 'schedule' | 'weeks' | 'workouts'>>} patch
 * @param {string} [nowIso]
 * @returns {{ program: ProgramDefinition, versionRecord: ProgramVersionRecord }}
 */
export function bumpProgramVersion(current, patch, nowIso = new Date().toISOString()) {
  /** @type {ProgramDefinition} */
  const next = {
    ...JSON.parse(JSON.stringify(current)),
    ...JSON.parse(JSON.stringify(patch || {})),
    id: current.id,
    version: (Number(current.version) || 1) + 1,
    updatedAt: nowIso,
  };
  return {
    program: next,
    versionRecord: createProgramVersionSnapshot(next, nowIso),
  };
}
