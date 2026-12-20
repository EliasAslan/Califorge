// @ts-check
// Pure, deterministic Weekly Progression & Phase Transition State Machine.
// Zero localStorage, window, or implicit Date.now() calls.
import { getPhaseForProgramWeek } from '../domain/programs';

/**
 * @typedef {import('../domain/programs').ProgramDefinition} ProgramDefinition
 * @typedef {import('../domain/programs').PhaseDefinition} PhaseDefinition
 * @typedef {import('../domain/programs').ProgramEnrollmentRecord} ProgramEnrollmentRecord
 * @typedef {import('../domain/programs').TrainingWeekInstanceRecord} TrainingWeekInstanceRecord
 * @typedef {import('../domain/programs').PlannedWorkoutSlot} PlannedWorkoutSlot
 */

/**
 * @typedef {'all_completed' | 'completed_with_skips' | 'incomplete' | 'missed_all' | 'deload_completed'} WeeklyReviewOutcome
 * @typedef {'all_completed_early' | 'week_window_ended'} WeeklyReviewTrigger
 * @typedef {'advance_next_week' | 'repeat_unfinished_workouts' | 'repeat_entire_week'} WeeklyReviewDecisionType
 */

/**
 * @typedef {Object} PhaseTransitionPreview
 * @property {boolean} isPhaseEnd
 * @property {boolean} isCycleComplete
 * @property {number} phaseAdherence
 * @property {number} completedSlotsInPhase
 * @property {number} plannedSlotsInPhase
 * @property {number} skippedSlotsInPhase
 * @property {number} threshold
 * @property {boolean} recommendRepeatFinalWeek
 * @property {string | null} nextPhaseId
 * @property {string | null} nextPhaseName
 */

/**
 * @typedef {Object} WeeklyReviewRecord
 * @property {string} id
 * @property {string} idempotencyKey
 * @property {string} enrollmentId
 * @property {string} weekInstanceId
 * @property {number} weekNumber
 * @property {number} attemptNumber
 * @property {string} phaseId
 * @property {WeeklyReviewTrigger} trigger
 * @property {WeeklyReviewOutcome} outcome
 * @property {{
 *   completedSlotIds: string[],
 *   skippedSlotIds: string[],
 *   incompleteSlotIds: string[],
 *   phaseTransition: PhaseTransitionPreview
 * }} summary
 * @property {'pending' | 'resolved' | 'superseded'} status
 * @property {{ type: WeeklyReviewDecisionType, selectedSlotIds?: string[], decidedAt: string } | null} decision
 * @property {string | null} transitionAppliedAt
 */

/** @type {Record<string, number>} */
const DAY_SHORT_TO_DOW = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

/**
 * Parse a local YYYY-MM-DD key into a UTC-noon Date to avoid DST / timezone shifts.
 *
 * @param {string} dateKey
 * @returns {Date}
 */
export function parseDateKey(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
}

/**
 * Format a Date (interpreted at UTC noon) back to YYYY-MM-DD.
 *
 * @param {Date} date
 * @returns {string}
 */
export function formatDateKey(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Add whole days to a YYYY-MM-DD date key safely across month/year/DST boundaries.
 *
 * @param {string} dateKey
 * @param {number} days
 * @returns {string}
 */
export function addDaysToDateKey(dateKey, days) {
  const dt = parseDateKey(dateKey);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatDateKey(dt);
}

/**
 * Create a rolling 7-day TrainingWeekInstance anchored to startDateKey (or next Monday).
 *
 * @param {Object} params
 * @param {ProgramEnrollmentRecord} params.enrollment
 * @param {ProgramDefinition} params.program
 * @param {number} params.weekNumber
 * @param {number} [params.attemptNumber]
 * @param {string} params.startDateKey
 * @param {'rolling' | 'monday'} [params.startMode]
 * @returns {TrainingWeekInstanceRecord}
 */
export function createTrainingWeekInstance({
  enrollment,
  program,
  weekNumber,
  attemptNumber = 1,
  startDateKey,
  startMode = 'rolling',
}) {
  let effectiveStartKey = startDateKey;
  if (startMode === 'monday') {
    const dow = parseDateKey(startDateKey).getUTCDay();
    const daysToMonday = dow === 1 ? 0 : (8 - dow) % 7;
    effectiveStartKey = addDaysToDateKey(startDateKey, daysToMonday);
  }

  const startDow = parseDateKey(effectiveStartKey).getUTCDay();
  const phase = getPhaseForProgramWeek(program, weekNumber);
  const id = `wk_${enrollment.id}_w${weekNumber}_a${attemptNumber}`;

  const scheduledDays = (program.schedule || [])
    .filter((day) => Boolean(day.workoutId))
    .map((day) => {
      const targetDow = DAY_SHORT_TO_DOW[String(day.short || '').toUpperCase()];
      const offset = targetDow == null ? 0 : (targetDow - startDow + 7) % 7;
      return { day, offset };
    })
    .sort((a, b) => a.offset - b.offset);

  /** @type {PlannedWorkoutSlot[]} */
  const slots = scheduledDays.map(({ day, offset }, idx) => {
    const workoutId = /** @type {string} */ (day.workoutId);
    const workout = program.workouts?.[workoutId];
    return {
      slotId: `${id}_slot_${idx + 1}`,
      workoutId,
      workoutName: workout?.name || workoutId,
      workoutCategory: workout?.category || 'push',
      programVersion: program.version || 1,
      plannedDateKey: addDaysToDateKey(effectiveStartKey, offset),
      isCarryover: false,
      status: 'planned',
      completedSessionIds: [],
      skippedAt: null,
      skipReason: null,
    };
  });

  return {
    id,
    enrollmentId: enrollment.id,
    programId: program.id,
    programVersion: program.version || 1,
    phaseId: phase?.id || `${program.id}_phase_1`,
    weekNumber,
    attemptNumber,
    startDateKey: effectiveStartKey,
    targetEndDateKey: addDaysToDateKey(effectiveStartKey, 6),
    extendedUntilDateKey: null,
    status: 'active',
    slots,
    activeReviewId: null,
  };
}

/**
 * Compute phase transition preview using configurable defaultAdherenceThreshold.
 *
 * @param {ProgramEnrollmentRecord} enrollment
 * @param {TrainingWeekInstanceRecord} weekInstance
 * @param {ProgramDefinition} program
 * @returns {PhaseTransitionPreview}
 */
export function computePhaseTransitionPreview(enrollment, weekInstance, program) {
  const phase = getPhaseForProgramWeek(program, weekInstance.weekNumber);
  const isPhaseEnd = Boolean(phase && weekInstance.weekNumber >= phase.endWeek);
  const isCycleComplete = weekInstance.weekNumber >= (program.durationWeeks || 1);

  const weekCompleted = weekInstance.slots.filter((s) => s.status === 'completed').length;
  const weekSkipped = weekInstance.slots.filter((s) => s.status === 'skipped').length;
  const weekPlanned = weekInstance.slots.length;

  const priorCompleted = enrollment.phaseProgress?.currentPhaseId === phase?.id
    ? (enrollment.phaseProgress?.completedSlotsInPhase || 0)
    : 0;
  const priorPlanned = enrollment.phaseProgress?.currentPhaseId === phase?.id
    ? (enrollment.phaseProgress?.totalPlannedSlotsInPhase || 0)
    : 0;

  const completedSlotsInPhase = priorCompleted + weekCompleted;
  const plannedSlotsInPhase = priorPlanned + weekPlanned;
  const phaseAdherence = plannedSlotsInPhase > 0
    ? Number((completedSlotsInPhase / plannedSlotsInPhase).toFixed(3))
    : 1;

  const isDeload = phase?.trainingEmphasis === 'recovery_deload';
  const threshold = isDeload ? 0 : (phase?.transitionPolicy?.defaultAdherenceThreshold ?? 0.65);
  const recommendRepeatFinalWeek = isPhaseEnd && !isDeload && phaseAdherence < threshold;
  const nextPhase = phase?.nextPhaseId
    ? (program.phases || []).find((p) => p.id === phase.nextPhaseId) || null
    : null;

  return {
    isPhaseEnd,
    isCycleComplete,
    phaseAdherence,
    completedSlotsInPhase,
    plannedSlotsInPhase,
    skippedSlotsInPhase: weekSkipped,
    threshold,
    recommendRepeatFinalWeek,
    nextPhaseId: nextPhase?.id || null,
    nextPhaseName: nextPhase?.name || null,
  };
}

/**
 * Derive WeeklyReviewOutcome from current slot states and phase emphasis.
 *
 * @param {TrainingWeekInstanceRecord} weekInstance
 * @param {PhaseDefinition | null} phase
 * @returns {WeeklyReviewOutcome}
 */
function deriveReviewOutcome(weekInstance, phase) {
  const completed = weekInstance.slots.filter((s) => s.status === 'completed');
  const skipped = weekInstance.slots.filter((s) => s.status === 'skipped');
  const incomplete = weekInstance.slots.filter((s) => s.status === 'planned' || s.status === 'missed');
  const total = weekInstance.slots.length;

  if (phase?.trainingEmphasis === 'recovery_deload') {
    const doneOrSkipped = completed.length + skipped.length;
    if (total === 0 || doneOrSkipped >= Math.ceil(total * 0.5)) {
      return 'deload_completed';
    }
  }
  if (completed.length === 0 && skipped.length === 0) return 'missed_all';
  if (incomplete.length === 0) {
    return skipped.length > 0 ? 'completed_with_skips' : 'all_completed';
  }
  return 'incomplete';
}

/**
 * Deterministically evaluate whether the active TrainingWeekInstance should open
 * or update a pending WeeklyReviewRecord.
 *
 * @param {Object} params
 * @param {ProgramEnrollmentRecord} params.enrollment
 * @param {TrainingWeekInstanceRecord} params.weekInstance
 * @param {ProgramDefinition} params.program
 * @param {WeeklyReviewRecord | null} [params.existingReview]
 * @param {string} params.todayDateKey
 * @param {number} [params.revision]
 * @returns {{ weekInstance: TrainingWeekInstanceRecord, review: WeeklyReviewRecord | null, changed: boolean }}
 */
export function evaluateWeeklyProgression({
  enrollment,
  weekInstance,
  program,
  existingReview = null,
  todayDateKey,
  revision = 1,
}) {
  // Never trigger reviews for paused, completed, repeated, or archived weeks/enrollments.
  if (enrollment.status !== 'active') {
    return { weekInstance, review: existingReview, changed: false };
  }
  if (weekInstance.status !== 'active' && weekInstance.status !== 'pending_review') {
    return { weekInstance, review: existingReview, changed: false };
  }
  // Never mutate an already resolved review.
  if (existingReview && existingReview.status === 'resolved') {
    return { weekInstance, review: existingReview, changed: false };
  }

  const phase = getPhaseForProgramWeek(program, weekInstance.weekNumber);
  const remainingPlanned = weekInstance.slots.filter((s) => s.status === 'planned');
  const hasCarryoverInProgress = remainingPlanned.some((s) => s.isCarryover);
  const allPlannedResolved = remainingPlanned.length === 0;
  const windowEnded = todayDateKey > weekInstance.targetEndDateKey;

  // Open-ended carryover makeup: while carryover slots remain planned, do not
  // fire a second timer-based review automatically (user has manual "Finish week").
  if (hasCarryoverInProgress && weekInstance.status === 'active') {
    return { weekInstance, review: existingReview, changed: false };
  }

  /** @type {WeeklyReviewTrigger | null} */
  let trigger = existingReview?.trigger || null;
  if (!trigger) {
    if (allPlannedResolved) trigger = 'all_completed_early';
    else if (windowEnded) trigger = 'week_window_ended';
  }

  if (!trigger) {
    return { weekInstance, review: existingReview, changed: false };
  }

  const outcome = deriveReviewOutcome(weekInstance, phase);
  const summary = {
    completedSlotIds: weekInstance.slots.filter((s) => s.status === 'completed').map((s) => s.slotId),
    skippedSlotIds: weekInstance.slots.filter((s) => s.status === 'skipped').map((s) => s.slotId),
    incompleteSlotIds: weekInstance.slots.filter((s) => s.status === 'planned' || s.status === 'missed').map((s) => s.slotId),
    phaseTransition: computePhaseTransitionPreview(enrollment, weekInstance, program),
  };

  const reviewId = existingReview?.id || `rev_${weekInstance.id}_r${revision}`;
  const idempotencyKey = existingReview?.idempotencyKey
    || `${enrollment.id}:w${weekInstance.weekNumber}:a${weekInstance.attemptNumber}:r${revision}`;

  /** @type {WeeklyReviewRecord} */
  const nextReview = {
    id: reviewId,
    idempotencyKey,
    enrollmentId: enrollment.id,
    weekInstanceId: weekInstance.id,
    weekNumber: weekInstance.weekNumber,
    attemptNumber: weekInstance.attemptNumber,
    phaseId: weekInstance.phaseId,
    trigger,
    outcome,
    summary,
    status: 'pending',
    decision: null,
    transitionAppliedAt: null,
  };

  /** @type {TrainingWeekInstanceRecord} */
  const nextWeekInstance = {
    ...weekInstance,
    status: 'pending_review',
    activeReviewId: reviewId,
  };

  const changed = !existingReview
    || existingReview.outcome !== nextReview.outcome
    || existingReview.summary.completedSlotIds.length !== nextReview.summary.completedSlotIds.length
    || existingReview.summary.skippedSlotIds.length !== nextReview.summary.skippedSlotIds.length
    || weekInstance.status !== 'pending_review';

  return { weekInstance: nextWeekInstance, review: nextReview, changed };
}

/**
 * Record completion of a planned workout slot and live-reconcile any pending review.
 * Never mutates an already resolved review.
 *
 * @param {Object} params
 * @param {ProgramEnrollmentRecord} params.enrollment
 * @param {TrainingWeekInstanceRecord} params.weekInstance
 * @param {ProgramDefinition} params.program
 * @param {WeeklyReviewRecord | null} [params.pendingReview]
 * @param {string} [params.slotId]
 * @param {string} [params.workoutId]
 * @param {string} params.sessionId
 * @param {string} params.todayDateKey
 * @returns {{ weekInstance: TrainingWeekInstanceRecord, review: WeeklyReviewRecord | null, matchedSlotId: string | null }}
 */
export function recordSlotCompletion({
  enrollment,
  weekInstance,
  program,
  pendingReview = null,
  slotId,
  workoutId,
  sessionId,
  todayDateKey,
}) {
  const targetIdx = weekInstance.slots.findIndex((s) =>
    (slotId && s.slotId === slotId)
    || (!slotId && workoutId && s.workoutId === workoutId && s.status !== 'completed'),
  );
  const fallbackIdx = targetIdx >= 0
    ? targetIdx
    : weekInstance.slots.findIndex((s) => workoutId && s.workoutId === workoutId);

  if (fallbackIdx < 0) {
    return { weekInstance, review: pendingReview, matchedSlotId: null };
  }

  const slots = weekInstance.slots.map((slot, idx) => {
    if (idx !== fallbackIdx) return slot;
    const ids = slot.completedSessionIds.includes(sessionId)
      ? slot.completedSessionIds
      : [...slot.completedSessionIds, sessionId];
    return {
      ...slot,
      status: /** @type {'completed'} */ ('completed'),
      completedSessionIds: ids,
      skippedAt: null,
      skipReason: null,
    };
  });

  const updatedWeek = { ...weekInstance, slots };
  const activePending = pendingReview && pendingReview.status === 'pending' ? pendingReview : null;
  const evaluated = evaluateWeeklyProgression({
    enrollment,
    weekInstance: updatedWeek,
    program,
    existingReview: activePending,
    todayDateKey,
  });

  return {
    weekInstance: evaluated.weekInstance,
    review: pendingReview && pendingReview.status === 'resolved' ? pendingReview : evaluated.review,
    matchedSlotId: slots[fallbackIdx].slotId,
  };
}

/**
 * Deliberately skip a planned workout slot (distinct from 'missed').
 *
 * @param {Object} params
 * @param {TrainingWeekInstanceRecord} params.weekInstance
 * @param {string} params.slotId
 * @param {'rest' | 'time' | 'soreness' | 'other' | null} [params.reason]
 * @param {string} params.nowIso
 * @returns {TrainingWeekInstanceRecord}
 */
export function skipPlannedSlot({ weekInstance, slotId, reason = null, nowIso }) {
  return {
    ...weekInstance,
    slots: weekInstance.slots.map((slot) => (
      slot.slotId === slotId && slot.status !== 'completed'
        ? { ...slot, status: 'skipped', skippedAt: nowIso, skipReason: reason }
        : slot
    )),
  };
}

/**
 * Apply a user's explicit Weekly Review decision with strict idempotency.
 *
 * @param {Object} params
 * @param {ProgramEnrollmentRecord} params.enrollment
 * @param {TrainingWeekInstanceRecord} params.weekInstance
 * @param {WeeklyReviewRecord} params.review
 * @param {ProgramDefinition} params.program
 * @param {{ type: WeeklyReviewDecisionType, selectedSlotIds?: string[] }} params.decision
 * @param {string} params.todayDateKey
 * @param {string} params.nowIso
 * @returns {{
 *   applied: boolean,
 *   reason?: string,
 *   enrollment: ProgramEnrollmentRecord,
 *   closedWeekInstance: TrainingWeekInstanceRecord,
 *   nextWeekInstance: TrainingWeekInstanceRecord | null,
 *   review: WeeklyReviewRecord
 * }}
 */
export function applyWeeklyReviewDecision({
  enrollment,
  weekInstance,
  review,
  program,
  decision,
  todayDateKey,
  nowIso,
}) {
  // Strict idempotency guard: never apply twice or to a stale week.
  if (review.status !== 'pending' || enrollment.activeWeekInstanceId !== review.weekInstanceId || weekInstance.id !== review.weekInstanceId) {
    return {
      applied: false,
      reason: 'already_resolved',
      enrollment,
      closedWeekInstance: weekInstance,
      nextWeekInstance: null,
      review,
    };
  }

  // Option A: Repeat unfinished workout(s) in open-ended makeup mode (same weekNumber & attemptNumber).
  if (decision.type === 'repeat_unfinished_workouts') {
    const unfinishedIds = weekInstance.slots
      .filter((s) => s.status !== 'completed')
      .map((s) => s.slotId);
    const chosen = new Set(
      Array.isArray(decision.selectedSlotIds) && decision.selectedSlotIds.length > 0
        ? decision.selectedSlotIds
        : unfinishedIds,
    );
    const updatedSlots = weekInstance.slots.map((slot) => {
      if (slot.status === 'completed') return slot;
      if (chosen.has(slot.slotId)) {
        return { ...slot, status: /** @type {'planned'} */ ('planned'), isCarryover: true, skippedAt: null, skipReason: null };
      }
      return { ...slot, status: /** @type {'missed'} */ ('missed'), isCarryover: false };
    });
    /** @type {TrainingWeekInstanceRecord} */
    const resumedWeek = {
      ...weekInstance,
      status: 'active',
      extendedUntilDateKey: null,
      activeReviewId: null,
      slots: updatedSlots,
    };
    /** @type {WeeklyReviewRecord} */
    const supersededReview = {
      ...review,
      status: 'superseded',
      decision: { type: 'repeat_unfinished_workouts', selectedSlotIds: [...chosen], decidedAt: nowIso },
      transitionAppliedAt: nowIso,
    };
    return {
      applied: true,
      enrollment,
      closedWeekInstance: resumedWeek,
      nextWeekInstance: null,
      review: supersededReview,
    };
  }

  // Option B: Repeat entire week (same weekNumber, attemptNumber + 1, does NOT advance phase week counter).
  if (decision.type === 'repeat_entire_week') {
    /** @type {TrainingWeekInstanceRecord} */
    const repeatedWeek = {
      ...weekInstance,
      status: 'repeated',
      activeReviewId: null,
    };
    const freshAttempt = createTrainingWeekInstance({
      enrollment,
      program,
      weekNumber: weekInstance.weekNumber,
      attemptNumber: weekInstance.attemptNumber + 1,
      startDateKey: todayDateKey,
      startMode: 'rolling',
    });
    /** @type {ProgramEnrollmentRecord} */
    const updatedEnrollment = {
      ...enrollment,
      activeWeekInstanceId: freshAttempt.id,
    };
    /** @type {WeeklyReviewRecord} */
    const resolvedReview = {
      ...review,
      status: 'resolved',
      decision: { type: 'repeat_entire_week', decidedAt: nowIso },
      transitionAppliedAt: nowIso,
    };
    return {
      applied: true,
      enrollment: updatedEnrollment,
      closedWeekInstance: repeatedWeek,
      nextWeekInstance: freshAttempt,
      review: resolvedReview,
    };
  }

  // Option C: Advance to Week N+1 (or complete cycle if leaving final week).
  const finalizedSlots = weekInstance.slots.map((slot) => (
    slot.status === 'planned' ? { ...slot, status: /** @type {'missed'} */ ('missed') } : slot
  ));
  /** @type {TrainingWeekInstanceRecord} */
  const completedWeek = {
    ...weekInstance,
    status: 'completed',
    activeReviewId: null,
    slots: finalizedSlots,
  };
  /** @type {WeeklyReviewRecord} */
  const resolvedReview = {
    ...review,
    status: 'resolved',
    decision: { type: 'advance_next_week', decidedAt: nowIso },
    transitionAppliedAt: nowIso,
  };

  const preview = computePhaseTransitionPreview(enrollment, completedWeek, program);
  const totalWeeks = program.durationWeeks || 1;
  if (weekInstance.weekNumber >= totalWeeks) {
    /** @type {ProgramEnrollmentRecord} */
    const finishedEnrollment = {
      ...enrollment,
      status: 'completed',
      completedAt: nowIso,
      activeWeekInstanceId: null,
      phaseProgress: {
        currentPhaseId: null,
        completedWeeksInPhase: 0,
        totalPlannedSlotsInPhase: preview.plannedSlotsInPhase,
        completedSlotsInPhase: preview.completedSlotsInPhase,
      },
    };
    return {
      applied: true,
      enrollment: finishedEnrollment,
      closedWeekInstance: completedWeek,
      nextWeekInstance: null,
      review: resolvedReview,
    };
  }

  const nextWeekNumber = weekInstance.weekNumber + 1;
  const nextWeek = createTrainingWeekInstance({
    enrollment,
    program,
    weekNumber: nextWeekNumber,
    attemptNumber: 1,
    startDateKey: todayDateKey,
    startMode: 'rolling',
  });
  const enteredNewPhase = nextWeek.phaseId !== weekInstance.phaseId;
  /** @type {ProgramEnrollmentRecord} */
  const advancedEnrollment = {
    ...enrollment,
    activeWeekInstanceId: nextWeek.id,
    phaseProgress: enteredNewPhase
      ? {
          currentPhaseId: nextWeek.phaseId,
          completedWeeksInPhase: 0,
          totalPlannedSlotsInPhase: 0,
          completedSlotsInPhase: 0,
        }
      : {
          currentPhaseId: weekInstance.phaseId,
          completedWeeksInPhase: (enrollment.phaseProgress?.completedWeeksInPhase || 0) + 1,
          totalPlannedSlotsInPhase: preview.plannedSlotsInPhase,
          completedSlotsInPhase: preview.completedSlotsInPhase,
        },
  };

  return {
    applied: true,
    enrollment: advancedEnrollment,
    closedWeekInstance: completedWeek,
    nextWeekInstance: nextWeek,
    review: resolvedReview,
  };
}

/**
 * Pause an enrollment and its open week cleanly when switching programs mid-week.
 *
 * @param {ProgramEnrollmentRecord} enrollment
 * @param {TrainingWeekInstanceRecord | null} weekInstance
 * @param {string} nowIso
 * @returns {{ enrollment: ProgramEnrollmentRecord, weekInstance: TrainingWeekInstanceRecord | null }}
 */
export function pauseEnrollment(enrollment, weekInstance, nowIso) {
  return {
    enrollment: { ...enrollment, status: 'paused', pausedAt: nowIso },
    weekInstance: weekInstance ? { ...weekInstance, status: 'paused' } : null,
  };
}

/**
 * Resume a previously paused enrollment and week without losing any logged slots.
 *
 * @param {ProgramEnrollmentRecord} enrollment
 * @param {TrainingWeekInstanceRecord | null} weekInstance
 * @returns {{ enrollment: ProgramEnrollmentRecord, weekInstance: TrainingWeekInstanceRecord | null }}
 */
export function resumeEnrollment(enrollment, weekInstance) {
  return {
    enrollment: { ...enrollment, status: 'active', pausedAt: null },
    weekInstance: weekInstance
      ? { ...weekInstance, status: weekInstance.activeReviewId ? 'pending_review' : 'active' }
      : null,
  };
}

/**
 * Apply executable PhaseDefinition.prescriptionRules to an exercise's base set count & rest.
 * Pure helper used by timePlanner, progressionEngine, and liveCoach.
 *
 * @param {{ sets?: number, restSec?: number, type?: string } | null | undefined} exercise
 * @param {PhaseDefinition | null | undefined} phase
 * @returns {{ sets: number, restSec: number, allowLevelAdvance: boolean, allowLoadIncrease: boolean, targetRirRange: [number, number] | null }}
 */
export function applyPhasePrescriptionRules(exercise, phase) {
  const baseSets = Math.max(1, Number(exercise?.sets) || 3);
  const baseRest = Math.max(0, Number(exercise?.restSec) || 90);
  if (!phase?.prescriptionRules) {
    return {
      sets: baseSets,
      restSec: baseRest,
      allowLevelAdvance: true,
      allowLoadIncrease: true,
      targetRirRange: null,
    };
  }
  const rules = phase.prescriptionRules;
  const isPractice = exercise?.type === 'skill' || exercise?.type === 'prehab';
  const scaledSets = isPractice
    ? baseSets
    : Math.max(1, Math.round(baseSets * (rules.volumeMultiplier ?? 1)) + (rules.setDelta ?? 0));
  const scaledRest = baseRest > 0
    ? Math.max(30, Math.round((baseRest * (rules.restMultiplier ?? 1)) / 5) * 5)
    : 0;
  return {
    sets: scaledSets,
    restSec: scaledRest,
    allowLevelAdvance: Boolean(rules.allowLevelAdvance),
    allowLoadIncrease: Boolean(rules.allowLoadIncrease),
    targetRirRange: Array.isArray(rules.targetRirRange) ? rules.targetRirRange : null,
  };
}
