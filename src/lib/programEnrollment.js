// Shared persistence helpers for saving versioned programs and switching active
// enrollments safely without duplicating state transitions across pages.
import { registerUserPrograms } from '@/lib/programData';
import { loadSettings, saveCurrentWeek, saveSettings } from '@/lib/storage';
import {
  getWeekInstance,
  listEnrollments,
  listPrograms,
  putEnrollment,
  putProgram,
  putProgramVersion,
  putWeekInstance,
} from '@/lib/localDatabase';
import {
  createTrainingWeekInstance,
  pauseEnrollment,
  resumeEnrollment,
} from '@/engine/weeklyProgression';

export async function saveProgramDraft({ program, versionRecord }) {
  await putProgram(program);
  if (versionRecord) await putProgramVersion(versionRecord);
  const allSaved = await listPrograms();
  registerUserPrograms(allSaved);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('califorge:settings-changed'));
  }
  return allSaved;
}

export async function activateProgram({ targetProgram }) {
  if (!targetProgram?.id) return { weekNumber: 1 };
  const nowIso = new Date().toISOString();
  const d = new Date();
  const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const enrollments = await listEnrollments();

  const outgoing = enrollments.find((e) => e.status === 'active');
  if (outgoing && outgoing.programId !== targetProgram.id) {
    const outWeek = outgoing.activeWeekInstanceId
      ? await getWeekInstance(outgoing.activeWeekInstanceId)
      : null;
    const paused = pauseEnrollment(outgoing, outWeek, nowIso);
    await putEnrollment(paused.enrollment);
    if (paused.weekInstance) await putWeekInstance(paused.weekInstance);
  }

  let targetWeekNum = 1;
  const alreadyActive = enrollments.find((e) => e.programId === targetProgram.id && e.status === 'active');
  if (alreadyActive) {
    const activeWeek = alreadyActive.activeWeekInstanceId
      ? await getWeekInstance(alreadyActive.activeWeekInstanceId)
      : null;
    targetWeekNum = activeWeek?.weekNumber || 1;
  } else {
    const existingPaused = enrollments.find((e) => e.programId === targetProgram.id && e.status === 'paused');
    if (existingPaused) {
      const targetWeek = existingPaused.activeWeekInstanceId
        ? await getWeekInstance(existingPaused.activeWeekInstanceId)
        : null;
      const resumed = resumeEnrollment(existingPaused, targetWeek);
      await putEnrollment(resumed.enrollment);
      if (resumed.weekInstance) {
        await putWeekInstance(resumed.weekInstance);
        targetWeekNum = resumed.weekInstance.weekNumber || 1;
      }
    } else {
      const enrId = `enr_${targetProgram.id}_${Date.now()}`;
      const freshEnrollment = {
        id: enrId,
        programId: targetProgram.id,
        programVersion: targetProgram.version || 1,
        cycleNumber: 1,
        status: 'active',
        startedAt: nowIso,
        pausedAt: null,
        completedAt: null,
        activeWeekInstanceId: null,
        phaseProgress: {
          currentPhaseId: targetProgram.phases?.[0]?.id || null,
          completedWeeksInPhase: 0,
          totalPlannedSlotsInPhase: 0,
          completedSlotsInPhase: 0,
        },
      };
      const wk1 = createTrainingWeekInstance({
        enrollment: freshEnrollment,
        program: targetProgram,
        weekNumber: 1,
        startDateKey: todayKey,
      });
      freshEnrollment.activeWeekInstanceId = wk1.id;
      await putWeekInstance(wk1);
      await putEnrollment(freshEnrollment);
    }
  }

  const allSaved = await listPrograms();
  registerUserPrograms(allSaved);
  const currentSettings = loadSettings();
  saveCurrentWeek(targetWeekNum, targetProgram.id, targetProgram.durationWeeks || 8);
  saveSettings({ ...currentSettings, activeProgram: targetProgram.id });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('califorge:migrations-complete'));
  }
  return { weekNumber: targetWeekNum };
}
