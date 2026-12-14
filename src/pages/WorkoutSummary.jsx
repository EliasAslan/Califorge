import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { categoryColor, MODES } from '@/lib/programData';
import {
  getProgressionStatus, formatClock, getPhaseCompletion, maybeAdvanceWeek,
  collectExerciseSetTags, getBalanceInsights, buildFinisherExerciseEntry,
} from '@/lib/trainingLogic';
import { loadActiveSession, saveActiveSession, clearActiveSession, loadSettings, saveSettings, startNewCycle } from '@/lib/storage';
import { useSessions, useCreateSession, useBodyweightEntries, useCreateBodyweightEntry } from '@/hooks/useTrainingData';
import useConsoleChrome from '@/hooks/useConsoleChrome';
import ExerciseVisual from '@/components/ExerciseVisual';
import WeightWheelSheet from '@/components/workout/WeightWheelSheet';
import { withViewTransition } from '@/lib/viewTransition';
import { FEEL_OPTIONS, getCoachDebrief, describeAthlete } from '@/lib/coach';

function resultLine(sets, type) {
  const reps = sets.map((set) => set.actualReps ?? 0);
  const secs = sets.map((set) => set.actualSec ?? 0);

  if (type === 'weighted') {
    const weight = sets[0]?.weight ?? 0;
    return weight > 0 ? `+${weight} kg × ${reps.join(' / ')}` : `${reps.join(' / ')} reps`;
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

  if (!session) {
    return (
      <div className="console-page flex min-h-dvh items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--console-line)] border-t-[var(--console-chalk)]" />
      </div>
    );
  }

  const completedExercises = session.exercises.filter((exercise) =>
    exercise.sets.some((set) => set.completed && !set.skipped),
  );
  const totalSets = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
  const doneSets = session.exercises.reduce(
    (total, exercise) => total + exercise.sets.filter((set) => set.completed && !set.skipped).length,
    0,
  );
  const activeMs =
    session.activeMs != null
      ? session.activeMs
      : (session.finishedAt || Date.now()) - (session.startedAt || Date.now());
  const settings = loadSettings();
  const weightUnit = settings.units || 'kg';
  const latestWeight = bodyweightEntries[bodyweightEntries.length - 1];
  const fallbackWeight = Number(settings.bodyweight) || (weightUnit === 'lb' ? 154 : 70);
  const currentWeight = latestWeight
    ? (weightUnit === 'lb' ? latestWeight.weightKg * 2.2046226218 : latestWeight.weightKg)
    : fallbackWeight;
  const saveBodyweight = async (value) => {
    const weightKg = weightUnit === 'lb' ? value / 2.2046226218 : value;
    await createBodyweightEntry({ weightKg, date: new Date().toISOString(), source: 'workout' });
    saveSettings({ ...loadSettings(), bodyweight: Number(value.toFixed(1)) });
    setWeightLogged(true);
  };

  const returnToWorkoutToAdd = () => {
    const next = structuredClone(session);
    next.finishedAt = null;
    next.paused = false;
    next.resumeAt = Date.now();
    next.lastActivityAt = Date.now();
    next.phase = 'work';
    next.restEndsAt = null;
    next.pendingNext = null;
    if (next.exercises.length) {
      const lastIndex = next.exercises.length - 1;
      next.cursor = {
        exerciseIndex: lastIndex,
        setIndex: Math.max(0, next.exercises[lastIndex].sets.length - 1),
      };
      next.exercises[lastIndex].timingStartedAt = null;
    }
    saveActiveSession(next);
    withViewTransition(() => navigate('/workout'), 'console-out');
  };

  const insights = getBalanceInsights(sessions, {
    equipment: settings.equipment || [],
    activeSession: session,
  });
  const alreadyCompletedFinisher = session.exercises.some(
    (entry) => entry.isFinisher && entry.sets.some((s) => s.completed && !s.skipped),
  );
  const finisherSuggestion = !finisherDismissed && !alreadyCompletedFinisher && doneSets > 0
    ? insights.recommendedFinisher
    : null;

  const startFinisher = () => {
    if (!finisherSuggestion?.exercise) return;
    const entry = buildFinisherExerciseEntry(finisherSuggestion.exercise);
    if (!entry) return;
    const next = structuredClone(session);
    next.finishedAt = null;
    next.paused = false;
    next.resumeAt = Date.now();
    next.lastActivityAt = Date.now();
    next.phase = 'work';
    next.restEndsAt = null;
    next.pendingNext = null;
    next.exercises.push(entry);
    const finisherIdx = next.exercises.length - 1;
    next.cursor = { exerciseIndex: finisherIdx, setIndex: 0 };
    next.exercises[finisherIdx].timingStartedAt = Date.now();
    saveActiveSession(next);
    withViewTransition(() => navigate('/workout'), 'console-out');
  };

  const debrief = getCoachDebrief(session, sessions);
  const athleteLine = describeAthlete(debrief.athlete);

  const handleSave = async () => {
    if (saved) {
      navigate('/');
      return;
    }
    setSaving(true);
    setErr('');
    const payload = {
      date: new Date().toISOString(),
      workoutId: session.workoutId,
      workoutName: session.workoutName,
      workoutCategory: session.workoutCategory,
      programId: session.programId || loadSettings().activeProgram || 'skill',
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
      await createSession(payload);
      clearActiveSession();
      setSaved(true);
      const programId = session.programId || loadSettings().activeProgram || 'skill';
      const synthetic = { ...payload, id: `tmp_${Date.now()}` };
      const allSessions = [...sessions, synthetic];
      if (session.week === 8 && getPhaseCompletion(allSessions, 8, programId)?.complete) {
        startNewCycle(programId);
        withViewTransition(() => navigate('/phase-complete'), 'console-out');
      } else {
        maybeAdvanceWeek(allSessions, programId);
        withViewTransition(() => navigate('/'), 'console-out');
      }
    } catch (error) {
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
                <p className="mt-0.5 text-[10px] text-[var(--console-steel)]">{weightLogged ? 'Logged for today' : 'Optional · helps track changes over time'}</p>
              </div>
              <button type="button" onClick={() => setWeightSheetOpen(true)} className="shrink-0 rounded-lg border border-[var(--console-line)] px-3 py-2 text-[11px] font-semibold text-[var(--console-chalk)]">
                {weightLogged ? 'Update' : '＋ Log weight'}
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

          <div className="mt-10 border-t border-[var(--console-line)]">
            {session.exercises.map((exercise, index) => {
              const results = exercise.sets.filter((set) => set.completed && !set.skipped);
              if (!results.length) return null;
              const accent = categoryColor(exercise.category);
              const progression = getProgressionStatus(exercise.exerciseId, [
                ...sessions,
                { ...session, date: new Date().toISOString() },
              ]);
              const tags = collectExerciseSetTags(results);

              return (
                <div
                  key={`${exercise.exerciseId}-${index}`}
                  className="flex items-start gap-3.5 border-b border-[var(--console-line)] py-5"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-10 w-[3px] shrink-0"
                    style={{ background: accent }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="min-w-0 truncate text-[13px] font-semibold text-[var(--console-steel)]">
                        {exercise.name}
                      </h2>
                      {progression.status === 'earned' && (
                        <span
                          className="shrink-0 text-[10px] font-semibold"
                          style={{ color: accent }}
                        >
                          Progress earned
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[20px] font-bold leading-tight tracking-[-0.03em] tabular-nums text-[var(--console-chalk)]">
                      {resultLine(results, exercise.type)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--console-steel)]">
                      {results.length} of {exercise.sets.length} sets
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

          <section aria-label="Coach" className="mt-10">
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
            <p className="mt-2 text-[10.5px] text-[var(--console-steel)]">The coach uses this to set your next targets.</p>

            {debrief.items.length > 0 && (
              <div className="mt-7">
                <p className="text-[11px] font-semibold text-[var(--console-steel)]">Coach · next time</p>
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

          <div className="mt-10">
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
              className="mt-2.5 w-full resize-none border border-[var(--console-line)] bg-transparent p-3.5 text-[14px] leading-relaxed text-[var(--console-chalk)] outline-none placeholder:text-[var(--console-steel)] focus:border-[var(--console-chalk)]"
            />
          </div>

          {err && (
            <p role="alert" className="mt-4 text-[12px] text-[var(--console-oxide)]">
              {err}
            </p>
          )}

          <div className="mt-8">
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
