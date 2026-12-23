// Idempotent step-based v2 -> v3 data migrator.
// Populates athleteProfile, immutable built-in programVersions, and legacy
// enrollments/weekInstances without deleting or mutating legacy cali.v1.* keys.
import {
  getMeta,
  putMeta,
  getAthleteProfile,
  putAthleteProfile,
  getProgramVersion,
  putProgramVersion,
  getEnrollment,
  putEnrollment,
  getWeekInstance,
  putWeekInstance,
  listSessions,
} from '../lib/localDatabase';
import {
  loadSettings,
  loadAllProgramWeeks,
  loadProgramCycleStarts,
} from '../lib/storage';
import {
  buildBuiltinProgramTemplates,
  createProgramVersionSnapshot,
  getPhaseForProgramWeek,
} from '../domain/programs';
import { parseValidBodyweightKg } from '../domain/athleteProfile';

const MIGRATION_META_ID = 'migration_state';
const V3_STEPS = Object.freeze(['v3_profile', 'v3_program_versions', 'v3_enrollments']);

const DAY_SHORT_TO_DOW = Object.freeze({ SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 });

const localDateKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const addDaysKey = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return localDateKey(d);
};

const rollingDayOffset = (anchorDate, dayShort) => {
  const targetDow = DAY_SHORT_TO_DOW[String(dayShort || '').toUpperCase()];
  if (targetDow == null) return 0;
  return (targetDow - anchorDate.getDay() + 7) % 7;
};

/**
 * Run idempotent v3 migrations. Safe to call on every boot or after a partial crash.
 *
 * @param {Object} [options]
 * @param {Date} [options.now]
 * @param {boolean} [options.resetState] Re-run steps after restoring an older backup.
 * @returns {Promise<{ ranSteps: string[], completedSteps: string[] }>}
 */
export async function runV3Migrations({ now = new Date(), resetState = false } = {}) {
  const nowIso = now.toISOString();
  const state = resetState
    ? { id: MIGRATION_META_ID, schemaVersion: 3, completedSteps: [], updatedAt: null }
    : ((await getMeta(MIGRATION_META_ID)) || {
        id: MIGRATION_META_ID,
        schemaVersion: 3,
        completedSteps: [],
        updatedAt: null,
      });
  const completed = new Set(Array.isArray(state.completedSteps) ? state.completedSteps : []);
  const ranSteps = [];

  const markStepDone = async (step) => {
    completed.add(step);
    ranSteps.push(step);
    await putMeta({
      id: MIGRATION_META_ID,
      schemaVersion: 3,
      completedSteps: [...completed],
      updatedAt: nowIso,
    });
  };

  // Step 1: Seed AthleteProfile from legacy cali.v1.settings (non-destructive).
  if (!completed.has('v3_profile')) {
    const existing = await getAthleteProfile('default');
    if (!existing) {
      const settings = loadSettings();
      const units = settings.units === 'lb' ? 'lb' : 'kg';
      const bodyweightKg = parseValidBodyweightKg(settings.bodyweight, units);
      await putAthleteProfile({
        id: 'default',
        displayName: settings.athleteName || 'Athlete',
        units,
        bodyweightKg,
        bodyweightSource: bodyweightKg != null ? 'confirmed' : 'unknown',
        equipment: Array.isArray(settings.equipment) ? [...settings.equipment] : [],
        goals: { primary: [], secondary: [] },
        restrictions: { avoidJoints: [], avoidExerciseIds: [] },
        enjoyment: { ...(settings.enjoyment || {}) },
        coachRest: { ...(settings.coachRest || {}) },
        updatedAt: nowIso,
      });
    }
    await markStepDone('v3_profile');
  }

  // Step 2: Persist immutable v1 snapshots of built-in templates in programVersions.
  const templates = buildBuiltinProgramTemplates(nowIso);
  if (!completed.has('v3_program_versions')) {
    for (const program of Object.values(templates)) {
      const snapshot = createProgramVersionSnapshot(program, nowIso);
      const existing = await getProgramVersion(snapshot.versionKey);
      if (!existing) {
        await putProgramVersion(snapshot);
      }
    }
    await markStepDone('v3_program_versions');
  }

  // Step 3: Seed deterministic enrollments + open weekInstances from legacy state.
  if (!completed.has('v3_enrollments')) {
    const settings = loadSettings();
    const activeProgramId = templates[settings.activeProgram] ? settings.activeProgram : 'skill';
    const legacyWeeks = loadAllProgramWeeks() || {};
    const legacyCycleStarts = loadProgramCycleStarts() || {};
    const sessions = await listSessions();

    const programIdsToSeed = new Set([activeProgramId]);
    Object.keys(legacyWeeks).forEach((pid) => { if (templates[pid]) programIdsToSeed.add(pid); });
    Object.keys(legacyCycleStarts).forEach((pid) => { if (templates[pid]) programIdsToSeed.add(pid); });
    sessions.forEach((s) => { if (s?.programId && templates[s.programId]) programIdsToSeed.add(s.programId); });

    for (const pid of programIdsToSeed) {
      const program = templates[pid];
      const rawWeek = Number(legacyWeeks[pid]) || 1;
      const weekNumber = Math.max(1, Math.min(program.durationWeeks, Math.round(rawWeek)));
      const enrollmentId = `enr_legacy_${pid}`;
      const weekInstanceId = `wk_legacy_${pid}_w${weekNumber}_a1`;
      const phase = getPhaseForProgramWeek(program, weekNumber);
      const startedAt = legacyCycleStarts[pid] || nowIso;

      const existingWeek = await getWeekInstance(weekInstanceId);
      if (!existingWeek) {
        const startDateKey = localDateKey(now);
        const targetEndDateKey = addDaysKey(now, 6);
        const cycleStartMs = legacyCycleStarts[pid] ? new Date(legacyCycleStarts[pid]).getTime() : NaN;
        const matchingSessions = sessions.filter((s) => {
          if ((s.programId || 'skill') !== pid || Number(s.week) !== weekNumber) return false;
          if (Number.isFinite(cycleStartMs)) {
            const ts = new Date(s.startedAt || s.date || s.finishedAt || 0).getTime();
            if (!Number.isFinite(ts) || ts < cycleStartMs) return false;
          }
          return true;
        });
        const slots = program.schedule
          .filter((day) => Boolean(day.workoutId))
          .map((day) => ({ day, offset: rollingDayOffset(now, day.short) }))
          .sort((a, b) => a.offset - b.offset)
          .map(({ day, offset }, index) => {
            const workout = program.workouts[day.workoutId];
            const completedIds = matchingSessions
              .filter((s) => s.workoutId === day.workoutId)
              .map((s) => s.id)
              .filter(Boolean);
            return {
              slotId: `${weekInstanceId}_slot_${index + 1}`,
              workoutId: day.workoutId,
              workoutName: workout?.name || day.workoutId,
              workoutCategory: workout?.category || 'push',
              programVersion: program.version,
              plannedDateKey: addDaysKey(now, offset),
              isCarryover: false,
              status: completedIds.length > 0 ? 'completed' : 'planned',
              completedSessionIds: completedIds,
              skippedAt: null,
              skipReason: null,
            };
          });

        await putWeekInstance({
          id: weekInstanceId,
          enrollmentId,
          programId: pid,
          programVersion: program.version,
          phaseId: phase?.id || `${pid}_phase_1`,
          weekNumber,
          attemptNumber: 1,
          startDateKey,
          targetEndDateKey,
          extendedUntilDateKey: null,
          status: pid === activeProgramId ? 'active' : 'paused',
          slots,
          activeReviewId: null,
        });
      }

      const existingEnrollment = await getEnrollment(enrollmentId);
      if (!existingEnrollment) {
        await putEnrollment({
          id: enrollmentId,
          programId: pid,
          programVersion: program.version,
          cycleNumber: 1,
          status: pid === activeProgramId ? 'active' : 'paused',
          startedAt,
          pausedAt: pid === activeProgramId ? null : nowIso,
          completedAt: null,
          activeWeekInstanceId: weekInstanceId,
          phaseProgress: {
            currentPhaseId: phase?.id || null,
            completedWeeksInPhase: Math.max(0, weekNumber - (phase?.startWeek || 1)),
            totalPlannedSlotsInPhase: 0,
            completedSlotsInPhase: 0,
          },
        });
      }
    }

    await markStepDone('v3_enrollments');
  }

  return { ranSteps, completedSteps: [...completed] };
}

export { V3_STEPS };
