import { useCallback, useEffect, useState } from 'react';
import {
  getActiveEnrollment,
  getProgramRecord,
  getWeekInstance,
  getWeeklyReview,
  listWeeklyReviews,
  putWeekInstance,
  putWeeklyReview,
  commitWeeklyTransition,
} from '@/lib/localDatabase';
import { saveCurrentWeek } from '@/lib/storage';
import { buildBuiltinProgramTemplates } from '@/domain/programs';
import {
  evaluateWeeklyProgression,
  skipPlannedSlot,
  applyWeeklyReviewDecision,
} from '@/engine/weeklyProgression';

const todayLocalDateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function useWeeklyProgression(programId) {
  const [state, setState] = useState({
    enrollment: null,
    weekInstance: null,
    review: null,
    program: null,
    loading: true,
  });
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const enrollment = await getActiveEnrollment(programId);
      if (!enrollment) {
        setState({ enrollment: null, weekInstance: null, review: null, program: null, loading: false });
        return;
      }
      const templates = buildBuiltinProgramTemplates();
      const customProgram = await getProgramRecord(enrollment.programId);
      const program = customProgram || templates[enrollment.programId] || templates.skill;
      const weekInstance = enrollment.activeWeekInstanceId
        ? await getWeekInstance(enrollment.activeWeekInstanceId)
        : null;
      const existingReview = weekInstance?.activeReviewId
        ? await getWeeklyReview(weekInstance.activeReviewId)
        : null;

      if (!weekInstance) {
        setState({ enrollment, weekInstance: null, review: null, program, loading: false });
        return;
      }

      const nextRevision = existingReview
        ? 1
        : (await listWeeklyReviews()).filter((r) => r?.weekInstanceId === weekInstance.id).length + 1;

      const evaluated = evaluateWeeklyProgression({
        enrollment,
        weekInstance,
        program,
        existingReview,
        todayDateKey: todayLocalDateKey(),
        revision: nextRevision,
      });

      if (evaluated.changed && evaluated.review) {
        await putWeeklyReview(evaluated.review);
        await putWeekInstance(evaluated.weekInstance);
      }

      setState({
        enrollment,
        weekInstance: evaluated.weekInstance,
        review: evaluated.review,
        program,
        loading: false,
      });
    } catch {
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [programId]);

  useEffect(() => {
    refresh();
    const onSync = () => { refresh(); };
    window.addEventListener('califorge:settings-changed', onSync);
    window.addEventListener('califorge:session-changed', onSync);
    window.addEventListener('califorge:migrations-complete', onSync);
    window.addEventListener('focus', onSync);
    return () => {
      window.removeEventListener('califorge:settings-changed', onSync);
      window.removeEventListener('califorge:session-changed', onSync);
      window.removeEventListener('califorge:migrations-complete', onSync);
      window.removeEventListener('focus', onSync);
    };
  }, [refresh]);

  const skipSlot = useCallback(async (slotId, reason = 'rest') => {
    if (!state.weekInstance || !state.enrollment || !state.program) return false;
    setBusy(true);
    try {
      const updated = skipPlannedSlot({
        weekInstance: state.weekInstance,
        slotId,
        reason,
        nowIso: new Date().toISOString(),
      });
      const nextRevision = state.review
        ? 1
        : (await listWeeklyReviews()).filter((r) => r?.weekInstanceId === state.weekInstance.id).length + 1;
      const evaluated = evaluateWeeklyProgression({
        enrollment: state.enrollment,
        weekInstance: updated,
        program: state.program,
        existingReview: state.review,
        todayDateKey: todayLocalDateKey(),
        revision: nextRevision,
      });
      await putWeekInstance(evaluated.weekInstance);
      if (evaluated.review) await putWeeklyReview(evaluated.review);
      setState((prev) => ({
        ...prev,
        weekInstance: evaluated.weekInstance,
        review: evaluated.review,
      }));
      return true;
    } finally {
      setBusy(false);
    }
  }, [state.enrollment, state.program, state.review, state.weekInstance]);

  const resolveReview = useCallback(async (decision) => {
    if (!state.enrollment || !state.weekInstance || !state.review || !state.program) {
      return { applied: false, isCycleComplete: false };
    }
    setBusy(true);
    try {
      const result = applyWeeklyReviewDecision({
        enrollment: state.enrollment,
        weekInstance: state.weekInstance,
        review: state.review,
        program: state.program,
        decision,
        todayDateKey: todayLocalDateKey(),
        nowIso: new Date().toISOString(),
      });
      if (!result.applied) return { applied: false, isCycleComplete: false };

      const commit = await commitWeeklyTransition({
        enrollment: result.enrollment,
        closedWeekInstance: result.closedWeekInstance,
        nextWeekInstance: result.nextWeekInstance,
        review: result.review,
      });
      if (!commit.committed) return { applied: false, isCycleComplete: false };

      if (result.nextWeekInstance) {
        saveCurrentWeek(
          result.nextWeekInstance.weekNumber,
          state.program.id,
          state.program.durationWeeks,
        );
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('califorge:settings-changed'));
      }
      await refresh();
      return {
        applied: true,
        isCycleComplete: result.enrollment.status === 'completed',
      };
    } finally {
      setBusy(false);
    }
  }, [refresh, state.enrollment, state.program, state.review, state.weekInstance]);

  return {
    ...state,
    busy,
    skipSlot,
    resolveReview,
    refresh,
  };
}
