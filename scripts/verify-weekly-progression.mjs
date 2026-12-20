import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-weekly-progression-'));

async function copyRewrite(relSrc, outRel, rewrites = []) {
  let src = await fs.readFile(path.resolve(relSrc), 'utf8');
  for (const [from, to] of rewrites) {
    src = src.replaceAll(from, to);
  }
  const fullOut = path.join(tempRoot, outRel);
  await fs.mkdir(path.dirname(fullOut), { recursive: true });
  await fs.writeFile(fullOut, src);
}

try {
  const libRewrites = [
    ["'./storage'", "'./storage.mjs'"],
    ["'./appearance'", "'./appearance.mjs'"],
    ["'./exerciseAdaptations'", "'./exerciseAdaptations.mjs'"],
    ["'./programData'", "'./programData.mjs'"],
    ["'./coachCues'", "'./coachCues.mjs'"],
    ["'./trainingLogic'", "'./trainingLogic.mjs'"],
  ];
  await copyRewrite('src/lib/storage.js', 'lib/storage.mjs', libRewrites);
  await copyRewrite('src/lib/appearance.js', 'lib/appearance.mjs', libRewrites);
  await copyRewrite('src/lib/exerciseAdaptations.js', 'lib/exerciseAdaptations.mjs', libRewrites);
  await copyRewrite('src/lib/programData.js', 'lib/programData.mjs', libRewrites);
  await copyRewrite('src/lib/coachCues.js', 'lib/coachCues.mjs', libRewrites);
  await copyRewrite('src/lib/trainingLogic.js', 'lib/trainingLogic.mjs', libRewrites);
  await copyRewrite('src/lib/coach.js', 'lib/coach.mjs', libRewrites);
  await copyRewrite('src/lib/localDatabase.js', 'lib/localDatabase.mjs', []);
  await copyRewrite('src/domain/programs.js', 'domain/programs.mjs', [
    ["'../lib/programData'", "'../lib/programData.mjs'"],
  ]);
  await copyRewrite('src/engine/weeklyProgression.js', 'engine/weeklyProgression.mjs', [
    ["'../domain/programs'", "'../domain/programs.mjs'"],
  ]);

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const programs = await import(pathToFileURL(path.join(tempRoot, 'domain/programs.mjs')));
  const fsm = await import(pathToFileURL(path.join(tempRoot, 'engine/weeklyProgression.mjs')));
  const db = await import(pathToFileURL(path.join(tempRoot, 'lib/localDatabase.mjs')));
  const coach = await import(pathToFileURL(path.join(tempRoot, 'lib/coach.mjs')));

  const templates = programs.buildBuiltinProgramTemplates('2026-12-20T00:00:00.000Z');
  const hyp = templates.hypertrophy; // 4 days: TUE, WED, SAT, SUN; 8 weeks

  const makeEnrollment = (program, weekNumber = 1) => ({
    id: `enr_${program.id}_c1`,
    programId: program.id,
    programVersion: program.version,
    cycleNumber: 1,
    status: 'active',
    startedAt: '2026-12-24T08:00:00.000Z',
    pausedAt: null,
    completedAt: null,
    activeWeekInstanceId: `wk_enr_${program.id}_c1_w${weekNumber}_a1`,
    phaseProgress: {
      currentPhaseId: programs.getPhaseForProgramWeek(program, weekNumber)?.id || null,
      completedWeeksInPhase: 0,
      totalPlannedSlotsInPhase: 0,
      completedSlotsInPhase: 0,
    },
  });

  // Edge Case 1: Mid-week enrollment (Thursday Dec 24 on Tue/Wed/Sat/Sun plan)
  const enr1 = makeEnrollment(hyp, 1);
  const thuWeek = fsm.createTrainingWeekInstance({
    enrollment: enr1,
    program: hyp,
    weekNumber: 1,
    startDateKey: '2026-12-24', // Thursday
    startMode: 'rolling',
  });
  assert.equal(thuWeek.startDateKey, '2026-12-24');
  assert.equal(thuWeek.targetEndDateKey, '2026-12-30');
  assert.equal(thuWeek.slots.length, 4);
  assert.deepEqual(
    thuWeek.slots.map((s) => s.plannedDateKey),
    ['2026-12-26', '2026-12-27', '2026-12-29', '2026-12-30'],
    'Rolling Thursday start must rotate Sat/Sun/Tue/Wed inside the 7-day window',
  );
  // Optional Monday start mode
  const monWeek = fsm.createTrainingWeekInstance({
    enrollment: enr1,
    program: hyp,
    weekNumber: 1,
    startDateKey: '2026-12-24',
    startMode: 'monday',
  });
  assert.equal(monWeek.startDateKey, '2026-12-28');

  // Edge Case 2: Early completion triggers pending_review immediately on final slot
  let w = thuWeek;
  let rev = null;
  for (let i = 0; i < w.slots.length; i += 1) {
    const res = fsm.recordSlotCompletion({
      enrollment: enr1,
      weekInstance: w,
      program: hyp,
      pendingReview: rev,
      slotId: w.slots[i].slotId,
      sessionId: `sess_${i + 1}`,
      todayDateKey: '2026-12-29', // Day 6 (early!)
    });
    w = res.weekInstance;
    rev = res.review;
  }
  assert.equal(w.status, 'pending_review');
  assert.equal(rev?.trigger, 'all_completed_early');
  assert.equal(rev?.outcome, 'all_completed');

  // Edge Case 3: Missed entire week
  const missedEval = fsm.evaluateWeeklyProgression({
    enrollment: enr1,
    weekInstance: thuWeek,
    program: hyp,
    todayDateKey: '2026-12-31', // Past targetEndDateKey 2026-12-30
  });
  assert.equal(missedEval.weekInstance.status, 'pending_review');
  assert.equal(missedEval.review?.trigger, 'week_window_ended');
  assert.equal(missedEval.review?.outcome, 'missed_all');

  // Edge Case 4: Late completion while review is pending upgrades outcome live; resolved review is immutable
  let lateWeek = thuWeek;
  for (let i = 0; i < 3; i += 1) {
    lateWeek = fsm.recordSlotCompletion({
      enrollment: enr1,
      weekInstance: lateWeek,
      program: hyp,
      slotId: lateWeek.slots[i].slotId,
      sessionId: `late_${i + 1}`,
      todayDateKey: '2026-12-29',
    }).weekInstance;
  }
  const pendingIncomplete = fsm.evaluateWeeklyProgression({
    enrollment: enr1,
    weekInstance: lateWeek,
    program: hyp,
    todayDateKey: '2026-12-31',
  });
  assert.equal(pendingIncomplete.review?.outcome, 'incomplete');
  const reconciled = fsm.recordSlotCompletion({
    enrollment: enr1,
    weekInstance: pendingIncomplete.weekInstance,
    program: hyp,
    pendingReview: pendingIncomplete.review,
    slotId: lateWeek.slots[3].slotId,
    sessionId: 'late_4',
    todayDateKey: '2026-12-31',
  });
  assert.equal(reconciled.review?.outcome, 'all_completed', 'Late completion during pending review must upgrade outcome');

  // Edge Case 5: Intentional skip distinct from missed
  let skipWeek = fsm.skipPlannedSlot({
    weekInstance: thuWeek,
    slotId: thuWeek.slots[0].slotId,
    reason: 'rest',
    nowIso: '2026-12-26T10:00:00.000Z',
  });
  for (let i = 1; i < skipWeek.slots.length; i += 1) {
    skipWeek = fsm.recordSlotCompletion({
      enrollment: enr1,
      weekInstance: skipWeek,
      program: hyp,
      slotId: skipWeek.slots[i].slotId,
      sessionId: `sk_${i}`,
      todayDateKey: '2026-12-29',
    }).weekInstance;
  }
  const skipEval = fsm.evaluateWeeklyProgression({
    enrollment: enr1,
    weekInstance: skipWeek,
    program: hyp,
    todayDateKey: '2026-12-29',
  });
  assert.equal(skipEval.review?.outcome, 'completed_with_skips');
  assert.equal(skipEval.review?.summary.skippedSlotIds.length, 1);
  assert.equal(skipEval.review?.summary.incompleteSlotIds.length, 0);

  // Edge Case 6: Program switch mid-week (pause / resume)
  const paused = fsm.pauseEnrollment(enr1, thuWeek, '2026-12-27T12:00:00.000Z');
  const pausedEval = fsm.evaluateWeeklyProgression({
    enrollment: paused.enrollment,
    weekInstance: paused.weekInstance,
    program: hyp,
    todayDateKey: '2027-01-10',
  });
  assert.equal(pausedEval.review, null, 'Paused enrollment must never fire weekly review');
  const resumed = fsm.resumeEnrollment(paused.enrollment, paused.weekInstance);
  assert.equal(resumed.enrollment.status, 'active');
  assert.equal(resumed.weekInstance?.status, 'active');

  // Edge Case 7: Deload week review
  const enrDeload = makeEnrollment(hyp, 4);
  const deloadWeek = fsm.createTrainingWeekInstance({
    enrollment: enrDeload,
    program: hyp,
    weekNumber: 4,
    startDateKey: '2026-12-24',
  });
  let dW = deloadWeek;
  for (let i = 0; i < 2; i += 1) { // 2 of 4 = 50%
    dW = fsm.recordSlotCompletion({
      enrollment: enrDeload,
      weekInstance: dW,
      program: hyp,
      slotId: dW.slots[i].slotId,
      sessionId: `del_${i}`,
      todayDateKey: '2026-12-28',
    }).weekInstance;
  }
  const deloadEval = fsm.evaluateWeeklyProgression({
    enrollment: enrDeload,
    weekInstance: dW,
    program: hyp,
    todayDateKey: '2026-12-31',
  });
  assert.equal(deloadEval.review?.outcome, 'deload_completed');
  assert.equal(deloadEval.review?.summary.phaseTransition.recommendRepeatFinalWeek, false);

  // Edge Case 8: Strict idempotency (5 consecutive decision attempts + atomic DB commit guard)
  await db.putEnrollment(enr1);
  await db.putWeekInstance(w);
  await db.putWeeklyReview(rev);
  const firstAdvance = fsm.applyWeeklyReviewDecision({
    enrollment: enr1,
    weekInstance: w,
    review: rev,
    program: hyp,
    decision: { type: 'advance_next_week' },
    todayDateKey: '2026-12-29',
    nowIso: '2026-12-29T18:00:00.000Z',
  });
  assert.equal(firstAdvance.applied, true);
  assert.equal(firstAdvance.nextWeekInstance?.weekNumber, 2);
  const commit1 = await db.commitWeeklyTransition(firstAdvance);
  assert.equal(commit1.committed, true);
  // 5 repeated re-applications must all be no-ops
  for (let n = 0; n < 5; n += 1) {
    const dupPure = fsm.applyWeeklyReviewDecision({
      enrollment: firstAdvance.enrollment,
      weekInstance: firstAdvance.closedWeekInstance,
      review: firstAdvance.review,
      program: hyp,
      decision: { type: 'advance_next_week' },
      todayDateKey: '2026-12-29',
      nowIso: '2026-12-29T18:05:00.000Z',
    });
    assert.equal(dupPure.applied, false);
    const dupCommit = await db.commitWeeklyTransition(firstAdvance);
    assert.equal(dupCommit.committed, false);
  }

  // Edge Case 9: Repeat unfinished workout(s) vs Repeat entire week
  const carryoverRes = fsm.applyWeeklyReviewDecision({
    enrollment: enr1,
    weekInstance: pendingIncomplete.weekInstance,
    review: pendingIncomplete.review,
    program: hyp,
    decision: { type: 'repeat_unfinished_workouts', selectedSlotIds: [lateWeek.slots[3].slotId] },
    todayDateKey: '2026-12-31',
    nowIso: '2026-12-31T10:00:00.000Z',
  });
  assert.equal(carryoverRes.applied, true);
  assert.equal(carryoverRes.review.status, 'superseded');
  assert.equal(carryoverRes.closedWeekInstance.weekNumber, 1);
  assert.equal(carryoverRes.closedWeekInstance.attemptNumber, 1);
  assert.equal(carryoverRes.closedWeekInstance.slots[0].status, 'completed');
  assert.equal(carryoverRes.closedWeekInstance.slots[3].isCarryover, true);
  assert.equal(carryoverRes.closedWeekInstance.slots[3].status, 'planned');
  // Open-ended carryover: even 5 days later, no nagging timer review fires while carryover slot is planned
  const noNag = fsm.evaluateWeeklyProgression({
    enrollment: carryoverRes.enrollment,
    weekInstance: carryoverRes.closedWeekInstance,
    program: hyp,
    todayDateKey: '2027-01-05',
  });
  assert.equal(noNag.review, null, 'Open-ended carryover must not fire automatic timer review');

  // Repeat entire week: attemptNumber + 1, same weekNumber, phase counter unchanged
  const repeatAll = fsm.applyWeeklyReviewDecision({
    enrollment: enr1,
    weekInstance: pendingIncomplete.weekInstance,
    review: pendingIncomplete.review,
    program: hyp,
    decision: { type: 'repeat_entire_week' },
    todayDateKey: '2026-12-31',
    nowIso: '2026-12-31T10:00:00.000Z',
  });
  assert.equal(repeatAll.applied, true);
  assert.equal(repeatAll.closedWeekInstance.status, 'repeated');
  assert.equal(repeatAll.nextWeekInstance?.weekNumber, 1);
  assert.equal(repeatAll.nextWeekInstance?.attemptNumber, 2);
  assert.ok(repeatAll.nextWeekInstance?.slots.every((s) => s.status === 'planned'));
  assert.equal(repeatAll.enrollment.phaseProgress.completedWeeksInPhase, 0);

  // Hybrid phase transition: low adherence recommends repeat, user override still advances
  const enrPhaseEnd = makeEnrollment(hyp, 3); // End of Accumulation (weeks 1..3)
  enrPhaseEnd.phaseProgress = {
    currentPhaseId: programs.getPhaseForProgramWeek(hyp, 3)?.id || null,
    completedWeeksInPhase: 2,
    totalPlannedSlotsInPhase: 8,
    completedSlotsInPhase: 2, // low prior adherence
  };
  const w3 = fsm.createTrainingWeekInstance({ enrollment: enrPhaseEnd, program: hyp, weekNumber: 3, startDateKey: '2026-12-24' });
  const w3Eval = fsm.evaluateWeeklyProgression({ enrollment: enrPhaseEnd, weekInstance: w3, program: hyp, todayDateKey: '2026-12-31' });
  assert.equal(w3Eval.review?.summary.phaseTransition.isPhaseEnd, true);
  assert.equal(w3Eval.review?.summary.phaseTransition.recommendRepeatFinalWeek, true);
  const overrideAdvance = fsm.applyWeeklyReviewDecision({
    enrollment: enrPhaseEnd,
    weekInstance: w3Eval.weekInstance,
    review: w3Eval.review,
    program: hyp,
    decision: { type: 'advance_next_week' },
    todayDateKey: '2026-12-31',
    nowIso: '2026-12-31T12:00:00.000Z',
  });
  assert.equal(overrideAdvance.nextWeekInstance?.weekNumber, 4);
  assert.equal(overrideAdvance.enrollment.phaseProgress.currentPhaseId, programs.getPhaseForProgramWeek(hyp, 4)?.id);

  // Cycle complete on final week
  const enrFinal = makeEnrollment(hyp, 8);
  const w8 = fsm.createTrainingWeekInstance({ enrollment: enrFinal, program: hyp, weekNumber: 8, startDateKey: '2026-12-24' });
  const w8Eval = fsm.evaluateWeeklyProgression({ enrollment: enrFinal, weekInstance: w8, program: hyp, todayDateKey: '2026-12-31' });
  assert.equal(w8Eval.review?.summary.phaseTransition.isCycleComplete, true);
  const doneCycle = fsm.applyWeeklyReviewDecision({
    enrollment: enrFinal,
    weekInstance: w8Eval.weekInstance,
    review: w8Eval.review,
    program: hyp,
    decision: { type: 'advance_next_week' },
    todayDateKey: '2026-12-31',
    nowIso: '2026-12-31T12:00:00.000Z',
  });
  assert.equal(doneCycle.enrollment.status, 'completed');
  assert.equal(doneCycle.nextWeekInstance, null);

  // Executable phase prescription modifiers & coach targetRirRange calibration
  const deloadPhase = programs.getPhaseForProgramWeek(hyp, 4);
  const intensPhase = programs.getPhaseForProgramWeek(hyp, 5);
  const sampleEx = { sets: 4, restSec: 120, type: 'reps' };
  const deloadRx = fsm.applyPhasePrescriptionRules(sampleEx, deloadPhase);
  assert.equal(deloadRx.sets, 2); // Math.round(4 * 0.75) + (-1) = 2
  assert.equal(deloadRx.allowLevelAdvance, false);
  const intensRx = fsm.applyPhasePrescriptionRules(sampleEx, intensPhase);
  assert.equal(intensRx.restSec, 130); // 120 * 1.1 = 132 -> nearest 5s = 130
  assert.equal(intensRx.allowLoadIncrease, true);

  const coachProfile = coach.profileExercise('bodyweight_pullup', [{
    date: '2026-12-19T12:00:00.000Z',
    exercises: [{ exerciseId: 'bodyweight_pullup', sets: [{ completed: true, skipped: false, actualReps: 8, rir: '1' }] }],
  }], { now: new Date('2026-12-20T12:00:00.000Z').getTime(), phase: deloadPhase });
  // Deload targetRirRange is [3, 4] (mean 3.5); logged rir=1 -> effortGap = +2.5 (harder than deload target)
  assert.equal(coachProfile?.effortGap, 2.5);

  // Copy-on-write program cloning & version bumping preserves historical v1 snapshot immutability
  const { program: clonedV1, versionRecord: v1Snap } = programs.cloneProgramForEditing(hyp, {
    id: 'prog_custom_hyp',
    name: 'My Hypertrophy',
    nowIso: '2026-12-20T14:00:00.000Z',
  });
  assert.equal(clonedV1.origin, 'cloned');
  assert.equal(clonedV1.version, 1);
  assert.equal(v1Snap.versionKey, 'prog_custom_hyp@v1');
  const { program: editedV2, versionRecord: v2Snap } = programs.bumpProgramVersion(
    clonedV1,
    { name: 'My Hypertrophy v2' },
    '2026-12-21T14:00:00.000Z',
  );
  assert.equal(editedV2.version, 2);
  assert.equal(v2Snap.versionKey, 'prog_custom_hyp@v2');
  assert.equal(v1Snap.snapshot.name, 'My Hypertrophy', 'v1 historical snapshot must remain immutable after v2 edit');
  assert.equal(hyp.name, 'Hypertrophy', 'Built-in template must remain immutable after cloning');

  console.log('Califorge weekly progression state machine & executable phase checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
