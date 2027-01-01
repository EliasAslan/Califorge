import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { categoryColor, getProgramById, MODES } from '@/lib/programData';
import {
  getProgressionStatus, formatClock, getPhaseCompletion, maybeAdvanceWeek,
  collectExerciseSetTags, getBalanceInsights, buildFinisherExerciseEntry,
  formatLoad, getWeightUnit, getPhaseForWeek, getProgramDurationWeeks,
} from '@/lib/trainingLogic';
import { getActiveEnrollment, getProgramRecord, getWeekInstance, getWeeklyReview, listWeeklyReviews, putWeekInstance, putWeeklyReview } from '@/lib/localDatabase';
import { buildBuiltinProgramTemplates } from '@/domain/programs';
import { recordSlotCompletion } from '@/engine/weeklyProgression';
import { loadActiveSession, saveActiveSession, clearActiveSession, loadSettings, saveSettings, getSessionElapsedMs } from '@/lib/storage';
import { toast } from '@/components/ui/use-toast';
import { useSessions, useCreateSession, useBodyweightEntries, useCreateBodyweightEntry } from '@/hooks/useTrainingData';
import useConsoleChrome from '@/hooks/useConsoleChrome';
import ExerciseVisual from '@/components/ExerciseVisual';
import WeightWheelSheet from '@/components/workout/WeightWheelSheet';
import { withViewTransition } from '@/lib/viewTransition';
import { FEEL_OPTIONS, getCoachDebrief, describeAthlete } from '@/lib/coach';

function resultLine(sets, type, weightUnit = getWeightUnit()) {
  const reps = sets.map((set) => set.actualReps ?? 0);
  const secs = sets.map((set) => set.actualSec ?? 0);

  if (type === 'weighted') {
    const weights = sets.map((set) => Number(set.weight) || 0);
    const allSame = weights.every((w) => w === weights[0]);
    if (allSame) {
      return weights[0] > 0
        ? `${formatLoad(weights[0], weightUnit)} × ${reps.join(' / ')}`
        : `${reps.join(' / ')} reps`;
    }
    return sets
      .map((set) => {
        const w = Number(set.weight) || 0;
        return w > 0
          ? `${formatLoad(w, weightUnit, { space: false })}×${set.actualReps ?? 0}`
          : `${set.actualReps ?? 0}`;
      })
      .join(' / ');
  }
  if (type === 'reps_hold') return `${reps.join(' / ')} reps + ${secs.join(' / ')}s`;
  if (type === 'skill' || type === 'prehab') {
    const best = Math.max(...secs);
    return best > 0 ? `${best}s best` : `${sets.length} set${sets.length === 1 ? '' : 's'} practiced`;
  }
  if (type === 'hold') {
    const best = Math.max(...secs);
    return sets.length > 1 ? `${best}s best` : `${best}s`;
  }
  return `${reps.join(' / ')} reps`;
}

export default function WorkoutSummary() {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [feel, setFeel] = useState(null);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [weightLogged, setWeightLogged] = useState(false);
  const [finisherDismissed, setFinisherDismissed] = useState(false);
  const { data: sessions = [] } = useSessions();
  const { data: bodyweightEntries = [] } = useBodyweightEntries();
  const { mutateAsync: createSession } = useCreateSession();
  const { mutateAsync: createBodyweightEntry } = useCreateBodyweightEntry();
  useConsoleChrome();

  useEffect(() => {
    const stored = loadActiveSession();
    if (!stored) {
      navigate('/');
      return;
    }
    setSession(stored);
  }, [navigate]);

  const settings = useMemo(() => loadSettings(), []);
  const weightUnit = settings.units === 'lb' ? 'lb' : 'kg';

  const insights = useMemo(
    () => (session
      ? getBalanceInsights(sessions, {
          equipment: settings.equipment || [],
          activeSession: session,
        })
      : null),
    [session, sessions, settings.equipment],
  );

  const debrief = useMemo(
    () => (session ? getCoachDebrief(session, sessions) : { items: [], athlete: null }),
    [session, sessions],
  );

  const progressionMap = useMemo(() => {
    if (!session) return {};
    const withCurrent = [...sessions, { ...session, date: new Date().toISOString() }];
    const map = {};
    (session.exercises || []).forEach((exercise) => {
      if (!map[exercise.exerciseId]) {
        map[exercise.exerciseId] = getProgressionStatus(exercise.exerciseId, withCurrent);
      }
    });
    return map;
  }, [session, sessions]);

  if (!session) {
    return (
      <div className="console-page flex min-h-dvh items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--console-line)] border-t-[var(--console-chalk)]" />
      </div>
    );
  }

  const exercises = session.exercises || [];
  const completedExercises = exercises.filter((exercise) =>
    (exercise.sets || []).some((set) => set.completed && !set.skipped),
  );
  const totalSets = exercises.reduce((total, exercise) => total + (exercise.sets || []).length, 0);
  const doneSets = exercises.reduce(
    (total, exercise) => total + (exercise.sets || []).filter((set) => set.completed && !set.skipped).length,
    0,
  );
  // Wall-clock fallback would count paused/away time; use the shared clock instead.
  const activeMs =
    session.activeMs != null
      ? session.activeMs
      : getSessionElapsedMs(session, session.finishedAt || Date.now());
  // A workout belongs to the day it was trained, not the day Save was pressed.
  const trainedAt = session.startedAt || session.finishedAt || Date.now();
  const trainedDayLabel = new Date(trainedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const latestWeight = bodyweightEntries[bodyweightEntries.length - 1];
  const settingsWeight = Number(settings.bodyweight);
  const currentWeight = latestWeight
    ? (weightUnit === 'lb' ? latestWeight.weightKg * 2.2046226218 : latestWeight.weightKg)
    : (Number.isFinite(settingsWeight) && settingsWeight > 0 ? settingsWeight : null);
  const saveBodyweight = async (value) => {
    const weightKg = weightUnit === 'lb' ? value / 2.2046226218 : value;
    try {
      await createBodyweightEntry({ weightKg, date: new Date().toISOString(), source: 'workout' });
      saveSettings({ ...loadSettings(), bodyweight: Number(value.toFixed(1)) });
      setWeightLogged(true);
    } catch (error) {
      toast({ title: 'Weight not saved', description: error?.message || 'Please try again.', variant: 'destructive' });
    }
  };

  // Reopen this finished session in the workout console, optionally adding a new exercise.
  const reopenSession = (extraEntry = null) => {
    const now = Date.now();
    const next = structuredClone(session);
    next.finishedAt = null;
    next.paused = false;
    next.resumeAt = now;
    next.lastActivityAt = now;
    next.phase = 'work';
    next.restEndsAt = null;
    next.pausedRestSec = null;
    next.pendingNext = null;
    if (extraEntry) next.exercises.push(extraEntry);
    if (next.exercises.length) {
      const lastIndex = next.exercises.length - 1;
      next.cursor = extraEntry
        ? { exerciseIndex: lastIndex, setIndex: 0 }
        : { exerciseIndex: lastIndex, setIndex: Math.max(0, next.exercises[lastIndex].sets.length - 1) };
      next.exercises[lastIndex].timingStartedAt = extraEntry ? now : null;
    }
    saveActiveSession(next);
    withViewTransition(() => navigate('/workout'), 'console-out');
  };

  const returnToWorkoutToAdd = () => reopenSession();

  const alreadyCompletedFinisher = exercises.some(
    (entry) => entry.isFinisher && (entry.sets || []).some((s) => s.completed && !s.skipped),
  );
  const finisherSuggestion = !finisherDismissed && !alreadyCompletedFinisher && doneSets > 0
    ? insights?.recommendedFinisher
    : null;

  const startFinisher = () => {
    if (!finisherSuggestion?.exercise) return;
    const entry = buildFinisherExerciseEntry(finisherSuggestion.exercise);
    if (!entry) return;
    reopenSession(entry);
  };

  const athleteLine = describeAthlete(debrief.athlete);

  const handleSave = async () => {
    if (saved) {
      navigate('/');
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setErr('');
    const resolvedProgramId = session.programId || loadSettings().activeProgram || 'skill';
    let activeEnrollment = null;
    try {
      activeEnrollment = await getActiveEnrollment(resolvedProgramId);
    } catch {
      activeEnrollment = null;
    }
    const phaseKey = getPhaseForWeek(session.week, resolvedProgramId)?.key || null;
    const payload = {
      id: session.id || undefined,
      date: new Date(trainedAt).toISOString(),
      workoutId: session.workoutId,
      workoutName: session.workoutName,
      workoutCategory: session.workoutCategory,
      programId: resolvedProgramId,
      programVersion: session.programVersion ?? activeEnrollment?.programVersion ?? 1,
      enrollmentId: session.enrollmentId ?? activeEnrollment?.id ?? null,
      phaseId: session.phaseId ?? activeEnrollment?.phaseProgress?.currentPhaseId ?? phaseKey,
      week: session.week,
      dayLabel: session.dayLabel,
      mode: session.mode || 'full',
      timeBudgetMin: session.timeBudgetMin || null,
      note: note || '',
      feel: feel || null,
      startedAt: session.startedAt,
      finishedAt: session.finishedAt,
      durationSec: Math.round(activeMs / 1000),
      exercises: session.exercises,
    };
    try {
      const savedSession = await createSession(payload);
      clearActiveSession();
      setSaved(true);
      const programId = resolvedProgramId;
      // Record slot completion against the active TrainingWeekInstance (non-fatal).
      let openedWeeklyReview = null;
      if (activeEnrollment?.activeWeekInstanceId && savedSession?.workoutId) {
        try {
          const wk = await getWeekInstance(activeEnrollment.activeWeekInstanceId);
          if (wk) {
            const storedProg = await getProgramRecord(programId);
            const templates = buildBuiltinProgramTemplates();
            const prog = storedProg || getProgramById(programId) || templates[programId] || templates.skill;
            const pendingRev = wk.activeReviewId ? await getWeeklyReview(wk.activeReviewId) : null;
            const d = new Date(trainedAt);
            const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const updated = recordSlotCompletion({
              enrollment: activeEnrollment,
              weekInstance: wk,
              program: prog,
              pendingReview: pendingRev,
              workoutId: savedSession.workoutId,
              sessionId: savedSession.id,
              todayDateKey: todayKey,
            });
            if (updated.matchedSlotId) {
              // Preserve superseded review history with a unique revision suffix if needed
              let reviewToSave = updated.review;
              if (reviewToSave && !pendingRev) {
                const priorCount = (await listWeeklyReviews()).filter((r) => r?.weekInstanceId === wk.id).length;
                if (priorCount > 0) {
                  const revNum = priorCount + 1;
                  reviewToSave = {
                    ...reviewToSave,
                    id: `rev_${wk.id}_r${revNum}`,
                    idempotencyKey: `${activeEnrollment.id}:w${wk.weekNumber}:a${wk.attemptNumber}:r${revNum}`,
                  };
                  updated.weekInstance = { ...updated.weekInstance, activeReviewId: reviewToSave.id };
                }
              }
              await putWeekInstance(updated.weekInstance);
              if (reviewToSave) {
                await putWeeklyReview(reviewToSave);
                if (reviewToSave.status === 'pending') openedWeeklyReview = reviewToSave;
              }
            }
          }
        } catch { /* keep session save resilient */ }
      }
      const totalWeeks = getProgramDurationWeeks(programId);
      const allSessions = [
        ...sessions.filter((item) => item.id !== savedSession.id),
        savedSession,
      ];
      if (activeEnrollment) {
        if (openedWeeklyReview) {
          toast({
            title: `Week ${openedWeeklyReview.weekNumber} ready to review`,
            description: 'Open the review card on Today to advance, catch up, or repeat.',
          });
        }
        withViewTransition(() => navigate('/'), 'console-out');
      } else if (session.week === totalWeeks && getPhaseCompletion(allSessions, totalWeeks, programId)?.complete) {
        withViewTransition(() => navigate('/phase-complete'), 'console-out');
      } else {
        const progress = maybeAdvanceWeek(allSessions, programId);
        if (progress?.advanced) {
          toast({ title: `Week ${progress.week} unlocked`, description: `You completed all ${progress.requiredWorkouts} workouts for week ${progress.week - 1}. Nice work.` });
        }
        withViewTransition(() => navigate('/'), 'console-out');
      }
    } catch (error) {
      savingRef.current = false;
      setErr(error.message || 'Failed to save session');
      setSaving(false);
    }
  };

  return (
    <div className="console-page">
      <div className="console-doc">
        <div className="console-doc-inner">
          <header>
            <button
              type="button"
              onClick={returnToWorkoutToAdd}
              disabled={saving || saved}
              className="mb-3 -ml-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-1 text-[13px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)] disabled:pointer-events-none disabled:opacity-25"
            >
              <ArrowLeft size={16} /> Back to workout
            </button>
            <p className="text-[12px] font-semibold text-[var(--console-steel)]">Session complete</p>
            <h1 className="mt-2 text-[clamp(2rem,9vw,2.75rem)] font-extrabold leading-[0.98] tracking-[-0.045em] text-[var(--console-chalk)]">
              {session.workoutName}
            </h1>
            <p className="mt-3 text-[13px] text-[var(--console-steel)]">
              {doneSets} of {totalSets} sets, {formatClock(activeMs)}
              {session.mode && session.mode !== 'full' ? `, ${MODES[session.mode]?.label}` : ''}
            </p>
          </header>

          <div className="mt-5 border-y border-[var(--console-line)] py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--console-steel)]">Bodyweight</p>
                <p className="mt-0.5 text-xs text-[var(--console-steel)]">{weightLogged ? 'Logged for today' : 'Optional · helps track changes over time'}</p>
              </div>
              <button type="button" onClick={() => setWeightSheetOpen(true)} className="shrink-0 rounded-lg border border-[var(--console-line)] px-3 py-2 text-[11px] font-semibold text-[var(--console-chalk)]">
                {weightLogged ? 'Update' : '+ Log weight'}
              </button>
            </div>
          </div>

          {finisherSuggestion && (
            <section
              aria-label="Optional balance finisher"
              className="mt-6 rounded-2xl border border-[var(--console-line)] bg-[var(--console-surface)] p-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="h-14 w-14 shrink-0 rounded-xl border border-[var(--console-line)] bg-[var(--console-bg)] p-1">
                  <ExerciseVisual
                    visualId={finisherSuggestion.exercise.visualId}
                    category={finisherSuggestion.exercise.category}
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[var(--console-steel)]">Optional 2-min finisher</p>
                  <p className="mt-0.5 text-[15px] font-bold tracking-tight text-[var(--console-chalk)]">
                    {finisherSuggestion.exercise.name}
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-[var(--console-steel)]">
                    {finisherSuggestion.reason}
                  </p>
                </div>
              </div>
              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={startFinisher}
                  disabled={saving || saved}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--console-chalk)] px-3 text-[12.5px] font-bold text-[var(--console-bg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  <Plus size={14} /> Do 2-min finisher
                </button>
                <button
                  type="button"
                  onClick={() => setFinisherDismissed(true)}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-[var(--console-line)] px-3.5 text-[12px] font-semibold text-[var(--console-steel)] hover:text-[var(--console-chalk)]"
                >
                  Skip
                </button>
              </div>
            </section>
          )}

          <div className="mt-7 border-t border-[var(--console-line)]">
            {exercises.map((exercise, index) => {
              const results = (exercise.sets || []).filter((set) => set.completed && !set.skipped);
              if (!results.length) return null;
              const accent = categoryColor(exercise.category);
              const progression = progressionMap[exercise.exerciseId] || { status: 'new' };
              const tags = collectExerciseSetTags(results);

              return (
                <div
                  key={`${exercise.exerciseId}-${index}`}
                  className="border-b border-[var(--console-line)] py-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="min-w-0 truncate text-[13px] font-semibold text-[var(--console-steel)]">
                        {exercise.name}
                      </h2>
                      {progression.status === 'earned' && (
                        <span
                          className="shrink-0 text-xs font-semibold"
                          style={{ color: accent }}
                        >
                          Progress earned
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[20px] font-bold leading-tight tracking-[-0.03em] tabular-nums text-[var(--console-chalk)]">
                      {resultLine(results, exercise.type, weightUnit)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--console-steel)]">
                      {results.length} of {(exercise.sets || []).length} sets
                      {tags.map((tag) => (
                        <span
                          key={tag.id}
                          className="font-semibold"
                          style={{ color: tag.kind === 'tendon' ? 'var(--grade-caution)' : 'var(--console-steel)' }}
                        >
                          {' · '}{tag.label}
                        </span>
                      ))}
                    </p>
                  </div>
                </div>
              );
            })}
            {completedExercises.length === 0 && (
              <p className="border-b border-[var(--console-line)] py-8 text-[13px] text-[var(--console-steel)]">
                No sets logged this session.
              </p>
            )}
          </div>

          <section aria-label="Coach" className="mt-7">
            <p className="text-[11px] font-semibold text-[var(--console-steel)]">How did it feel?</p>
            <div className="mt-2.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="How did the workout feel">
              {FEEL_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={feel === option.id}
                  disabled={saving || saved}
                  onClick={() => setFeel(feel === option.id ? null : option.id)}
                  className={`h-10 rounded-xl border text-[12px] font-semibold transition-colors ${
                    feel === option.id
                      ? 'border-[var(--console-chalk)] bg-[var(--console-chalk)] text-[var(--console-bg)]'
                      : 'border-[var(--console-line)] text-[var(--console-steel)] hover:text-[var(--console-chalk)]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-[var(--console-steel)]">Used to calibrate your targets next session.</p>

            {debrief.items.length > 0 && (
              <div className="mt-6">
                <p className="text-[11.5px] font-semibold text-[var(--console-steel)]">Next session</p>
                <ul className="mt-2 divide-y divide-[var(--console-line)] border-y border-[var(--console-line)]">
                  {debrief.items.map((item) => (
                    <li key={item.exerciseId} className="py-3">
                      <p className="text-[12.5px] font-semibold text-[var(--console-chalk)]">{item.name}</p>
                      {item.learned && (
                        <p className="mt-0.5 text-[11.5px] font-semibold text-[var(--console-chalk)]">{item.learned}</p>
                      )}
                      {item.next && (
                        <p className="mt-0.5 text-[12px] leading-snug text-[var(--console-steel)]">{item.next}</p>
                      )}
                    </li>
                  ))}
                </ul>
                {athleteLine && (
                  <p className="mt-2.5 text-[11px] leading-snug text-[var(--console-steel)]">{athleteLine}</p>
                )}
              </div>
            )}
          </section>

          <div className="mt-7">
            <label
              htmlFor="session-note"
              className="text-[11px] font-semibold text-[var(--console-steel)]"
            >
              Workout note
            </label>
            <textarea
              id="session-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="How did it feel? Anything to remember for next time…"
              rows={3}
              className="mt-2.5 w-full resize-none rounded-xl border border-[var(--console-line)] bg-transparent p-3.5 text-[14px] leading-relaxed text-[var(--console-chalk)] outline-none placeholder:text-[var(--console-steel)] focus:border-[var(--console-chalk)]"
            />
          </div>

          {err && (
            <p role="alert" className="mt-4 text-[12px] text-[var(--console-oxide)]">
              {err}
            </p>
          )}

          <div className="mt-8">
            <p className="mb-2.5 text-center text-[12px] text-[var(--console-steel)]">
              Saves to {trainedDayLabel}
            </p>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="console-primary"
            >
              <Check size={18} strokeWidth={2.6} />
              {saving ? 'Saving…' : saved ? 'Done' : 'Save workout'}
            </button>
          </div>
        </div>
      </div>
      <WeightWheelSheet
        open={weightSheetOpen}
        onOpenChange={setWeightSheetOpen}
        value={currentWeight}
        unit={weightUnit}
        onCommit={saveBodyweight}
      />
    </div>
  );
}
