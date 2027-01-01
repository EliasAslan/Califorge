import React, { useEffect, useRef, useState } from 'react';
import {
  Check, Play, ArrowUp, ArrowDown, Plus, Trash2, Info, Minus, Flag, StickyNote, ArrowLeftRight, Pencil, ListPlus,
} from 'lucide-react';
import ExerciseVisual from '@/components/ExerciseVisual';
import SetInputs, { missingFields, EffortRow } from '@/components/workout/SetInputs';
import { getExercise, categoryColor } from '@/lib/programData';
import { getSetTagMeta, kgToDisplayWeight } from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';
import useScrollEdges from '@/hooks/useScrollEdges';

// Which number a set row logs directly; the rest live in the expanded editor.
const isTimed = (type) => type === 'hold' || type === 'skill' || type === 'prehab';
const primaryField = (type) => (isTimed(type) ? 'hold' : 'reps');
const primaryLabel = (type) => (isTimed(type) ? 'Time' : 'Reps');

// What this set logged so far, or null when nothing is entered yet.
function loggedValue(set, type) {
  const addedWeight = Number.isFinite(set.weight) && set.weight > 0
    ? kgToDisplayWeight(set.weight)
    : null;
  if (type === 'weighted') {
    if (set.actualReps == null) return null;
    return addedWeight != null ? `+${addedWeight}×${set.actualReps}` : `${set.actualReps}`;
  }
  if (type === 'reps_hold') {
    if (set.actualReps == null && set.actualSec == null) return null;
    const base = `${set.actualReps ?? 0}+${set.actualSec ?? 0}s`;
    return addedWeight != null ? `+${addedWeight}·${base}` : base;
  }
  if (isTimed(type)) {
    if (set.actualSec == null) return null;
    return addedWeight != null && type === 'hold' ? `+${addedWeight}·${set.actualSec}s` : `${set.actualSec}s`;
  }
  if (set.actualReps == null) return null;
  return addedWeight != null ? `+${addedWeight}×${set.actualReps}` : `${set.actualReps}`;
}

// Compact target for the table: "4–6s", "5–7", "12 min".
function shortTarget(def) {
  const range = (t) => (t[0] === t[1] ? `${t[0]}` : `${t[0]}–${t[1]}`);
  if (def.targetSec) return `${range(def.targetSec)}s`;
  if (def.targetReps) return range(def.targetReps);
  if (def.durationMin) return `${def.durationMin}′`;
  return '—';
}

export default function WorkoutListLayout({
  session,
  doneSets,
  totalSets,
  progress,
  paused,
  onSelectSet,
  openSheet,
  updateAt,
  onCompleteAt,
  onUncompleteAt,
  onSkipAt,
  onOpenCue,
  onOpenNote,
  onFinishWorkout,
  restEndsAt = null,
  pausedRestSec = null,
  restTotalSec = 90,
  onAdjustRest,
  onFinishRest,
  now = Date.now(),
  reorderMode = false,
  onMoveExercise,
  onAddSet,
  onRemoveSet,
  onToggleEdit,
  onSwapExercise,
  onRemoveExercise,
  onAddExercise,
  togglePause,
  renderTopBar,
  missingAt,
  previousFor,
  targetFor = null,
  animate = false,
}) {
  const activeEi = session.cursor.exerciseIndex;
  const activeSi = session.cursor.setIndex;
  const [expandedKey, setExpandedKey] = useState(`${activeEi}-${activeSi}`);
  const listScrollRef = useRef(null);
  const topFadeRef = useRef(null);
  const bottomFadeRef = useRef(null);

  useEffect(() => {
    setExpandedKey(`${session.cursor.exerciseIndex}-${session.cursor.setIndex}`);
  }, [session.cursor.exerciseIndex, session.cursor.setIndex]);

  useScrollEdges(
    listScrollRef,
    topFadeRef,
    bottomFadeRef,
    [session.exercises.length, expandedKey, reorderMode, session.phase],
  );

  // On opening List view, gently bring the active exercise into view so the
  // user immediately sees where they are in the session.
  useEffect(() => {
    const container = listScrollRef.current;
    if (!container) return undefined;
    const raf = requestAnimationFrame(() => {
      const activeEl = container.querySelector('[data-active-exercise="true"]');
      if (!activeEl) return;
      const reduced = document.documentElement.dataset.reduceMotion === 'true'
        || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      activeEl.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleRow = (exerciseIndex, setIndex) => {
    const key = `${exerciseIndex}-${setIndex}`;
    if (expandedKey === key) {
      haptic('selection');
      setExpandedKey(null);
      return;
    }
    setExpandedKey(key);
    onSelectSet(exerciseIndex, setIndex);
  };

  const showRestBar = session.phase === 'rest'
    && (Boolean(restEndsAt) || (paused && Number.isFinite(pausedRestSec)));
  const restRemaining = showRestBar
    ? (paused && Number.isFinite(pausedRestSec)
      ? Math.max(0, Math.ceil(pausedRestSec))
      : Math.max(0, Math.ceil(((restEndsAt || now) - now) / 1000)))
    : 0;
  const restDisplay = `${Math.floor(restRemaining / 60)}:${String(restRemaining % 60).padStart(2, '0')}`;
  const restPct = restTotalSec > 0 ? Math.max(0, Math.min(100, (restRemaining / restTotalSec) * 100)) : 0;

  return (
    <>
      {renderTopBar()}
      <div
        className="console-rail-progress"
        role="progressbar"
        aria-label={`${doneSets} of ${totalSets} sets`}
        aria-valuemin={0}
        aria-valuemax={totalSets}
        aria-valuenow={doneSets}
      >
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>

      <div className={`console-stage ${animate ? 'console-stage-enter' : ''}`}>
        <div className="cf-scroll-wrap">
          <div ref={topFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-top" />
          <div ref={listScrollRef} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2 ${showRestBar ? 'pb-10' : 'pb-5'}`}>
          {reorderMode ? (
            <div className="console-edit-banner" role="status">
              <Pencil size={14} className="shrink-0 text-[var(--console-steel)]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-[var(--console-chalk)]">Editing workout</p>
                <p className="truncate text-[11px] text-[var(--console-steel)]">Move, swap or remove exercises and sets</p>
              </div>
              <button type="button" onClick={onToggleEdit} className="console-primary console-primary-compact">
                <Check size={14} strokeWidth={2.6} /> Done
              </button>
            </div>
          ) : onToggleEdit && !paused && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] font-semibold text-[var(--console-steel)]">
                {session.exercises.length} {session.exercises.length === 1 ? 'exercise' : 'exercises'}
              </span>
              <button
                type="button"
                onClick={onToggleEdit}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold text-[var(--console-steel)] transition-colors hover:bg-[var(--console-surface)] hover:text-[var(--console-chalk)]"
              >
                <Pencil size={13} /> Edit
              </button>
            </div>
          )}

          {session.exercises.map((exercise, exerciseIndex) => {
            const definition = getExercise(exercise.exerciseId);
            const accent = categoryColor(exercise.category);
            const loggedCount = exercise.sets.filter((s) => s.completed && !s.skipped).length;
            const skippedCount = exercise.sets.filter((s) => s.completed && s.skipped).length;
            const isSkill = exercise.type === 'skill' || exercise.type === 'prehab';
            const isExerciseCurrent = activeEi === exerciseIndex;
            const visualId = definition?.visualId || exercise.visualId;

            return (
              <section
                key={`${exercise.exerciseId}-${exerciseIndex}`}
                data-active-exercise={isExerciseCurrent ? 'true' : undefined}
                style={{ '--console-signal': accent }}
                className={`console-list-exercise ${isExerciseCurrent ? 'is-current' : ''} ${reorderMode ? 'is-editing' : ''}`}
              >
                <div className="console-list-exercise-head">
                  <button
                    type="button"
                    onClick={() => onOpenCue?.(exerciseIndex)}
                    className="group flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    aria-label={`${exercise.name} form cue and details`}
                  >
                    <div className="h-9 w-9 shrink-0 opacity-85">
                      <ExerciseVisual visualId={visualId} category={exercise.category} className="h-full w-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="min-w-0 truncate text-[15.5px] font-bold tracking-[-0.02em] text-[var(--console-chalk)]">
                          {exercise.name}
                        </h3>
                        {isExerciseCurrent && (
                          <span className="console-list-current-label" style={{ color: 'var(--brand)' }}>Now</span>
                        )}
                      </div>
                      {(() => {
                        const activeWeight = exercise.sets.find((s) => Number.isFinite(s.weight) && s.weight > 0)?.weight;
                        const weightText = activeWeight ? `+${kgToDisplayWeight(activeWeight)} kg` : null;
                        const hasVar = exercise.variation && exercise.variation.toLowerCase() !== exercise.name.toLowerCase();
                        if (!hasVar && !weightText) return null;
                        return (
                          <p className="truncate text-[11px] text-[var(--console-steel)] tnum">
                            {hasVar ? exercise.variation : ''}
                            {hasVar && weightText ? ' · ' : ''}
                            {weightText || ''}
                          </p>
                        );
                      })()}
                    </div>
                    <Info size={14} className="shrink-0 text-[var(--console-steel)] opacity-60 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!reorderMode && onOpenNote && (() => {
                      const tagCount = exercise.sets.reduce((n, s) => n + (s.tags?.length || 0), 0);
                      const hasNote = !!exercise.note?.trim() || tagCount > 0;
                      const expandedSet = expandedKey?.startsWith(`${exerciseIndex}-`)
                        ? Number(expandedKey.split('-')[1])
                        : null;
                      return (
                        <button
                          type="button"
                          onClick={() => onOpenNote(exerciseIndex, Number.isFinite(expandedSet) ? expandedSet : null)}
                          aria-label={`Note and optional feel for ${exercise.name}`}
                          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors"
                          style={{
                            color: hasNote ? 'var(--console-chalk)' : 'var(--console-steel)',
                          }}
                        >
                          <StickyNote size={14} aria-hidden="true" />
                          {hasNote && <span className="tabular-nums">{tagCount + (exercise.note?.trim() ? 1 : 0)}</span>}
                        </button>
                      );
                    })()}
                    <span className="console-list-exercise-count">
                      {loggedCount}/{exercise.sets.length}
                      {skippedCount > 0 ? ` · ${skippedCount} skip` : ''}
                    </span>
                  </div>
                </div>

                {reorderMode && (
                  <div className="console-edit-tools">
                    <button
                      type="button"
                      aria-label={`Move ${exercise.name} up`}
                      title="Move up"
                      disabled={exerciseIndex === 0}
                      onClick={() => onMoveExercise?.(exerciseIndex, -1)}
                      className="console-edit-tool is-icon"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${exercise.name} down`}
                      title="Move down"
                      disabled={exerciseIndex === session.exercises.length - 1}
                      onClick={() => onMoveExercise?.(exerciseIndex, 1)}
                      className="console-edit-tool is-icon"
                    >
                      <ArrowDown size={15} />
                    </button>
                    {onSwapExercise && (
                      <button
                        type="button"
                        disabled={!exercise.sets.some((s) => !s.completed)}
                        onClick={() => onSwapExercise(exerciseIndex)}
                        className="console-edit-tool"
                      >
                        <ArrowLeftRight size={13} /> Swap
                      </button>
                    )}
                    {onRemoveExercise && (
                      <button
                        type="button"
                        disabled={session.exercises.length <= 1}
                        onClick={() => onRemoveExercise(exerciseIndex)}
                        className="console-edit-tool is-danger ml-auto"
                        aria-label={`Remove ${exercise.name} from this workout`}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>
                )}

                <div className="console-set-table" role="table" aria-label={`${exercise.name} sets`}>
                  {exercise.sets.map((rowSet, setIndex) => {
                    const key = `${exerciseIndex}-${setIndex}`;
                    const isCurrent = activeEi === exerciseIndex && activeSi === setIndex;
                    const isExpanded = expandedKey === key;
                    const isDone = rowSet.completed && !rowSet.skipped;
                    const isSkipped = rowSet.completed && rowSet.skipped;
                    const missing =
                      missingAt === `${exerciseIndex}:${setIndex}`
                        ? missingFields(exercise.type, rowSet)
                        : [];
                    const value = loggedValue(rowSet, exercise.type);
                    const previous = previousFor?.(exerciseIndex, setIndex);
                    const targetText = targetFor?.(exerciseIndex, setIndex) || (definition ? shortTarget(definition) : null);
                    const rowTags = (rowSet.tags || []).map(getSetTagMeta).filter(Boolean);

                    return (
                      <div key={rowSet.id || setIndex} className={`console-set-item ${isExpanded ? 'is-open' : ''}`}>
                        <div
                          role="row"
                          className={`console-set-row ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''} ${isSkipped ? 'is-skipped' : ''}`}
                        >
                          <div role="cell" className="min-w-0">
                            <button
                              type="button"
                              onClick={() => handleRow(exerciseIndex, setIndex)}
                              aria-expanded={isExpanded}
                              aria-label={`Set ${setIndex + 1}: ${isExpanded ? 'hide' : 'show'} details`}
                              className="console-set-num w-full"
                            >
                              <span className="console-set-index">{setIndex + 1}</span>
                              <span className="min-w-0 flex-1 truncate">
                                <span className="block truncate text-[13px] font-semibold text-[var(--console-chalk)]">
                                  {targetText ? `Target ${targetText}` : `Set ${setIndex + 1}`}
                                </span>
                                {previous && (
                                  <span className="block truncate text-[11px] text-[var(--console-steel)]">
                                    Last {previous}
                                  </span>
                                )}
                              </span>
                            </button>
                          </div>
                          <div role="cell" className="flex items-center">
                            <button
                              type="button"
                              disabled={paused}
                              onClick={() => {
                                onSelectSet(exerciseIndex, setIndex);
                                openSheet(primaryField(exercise.type), exerciseIndex, setIndex);
                              }}
                              aria-label={`Set ${setIndex + 1} ${primaryLabel(exercise.type)}: ${value ?? 'not logged'}`}
                              className={`console-set-value w-full ${value == null ? 'is-empty' : ''}`}
                            >
                              {isSkipped ? 'Skip' : value ?? '—'}
                            </button>
                          </div>
                          <div role="cell" className="flex items-center justify-end">
                            <button
                              type="button"
                              disabled={paused}
                              onClick={() => {
                                if (rowSet.completed) onUncompleteAt?.(exerciseIndex, setIndex);
                                else onCompleteAt(exerciseIndex, setIndex);
                              }}
                              aria-label={rowSet.completed ? `Undo set ${setIndex + 1}` : `Complete set ${setIndex + 1}`}
                              title={rowSet.completed ? 'Tap to undo' : 'Complete set'}
                              className={`console-set-check ${isDone ? 'is-done' : ''}`}
                            >
                              <Check size={15} strokeWidth={2.8} />
                            </button>
                          </div>
                          {reorderMode && (
                            <div role="cell" className="flex items-center justify-end">
                              <button
                                type="button"
                                aria-label={`Delete set ${setIndex + 1} from ${exercise.name}`}
                                title="Delete set"
                                disabled={exercise.sets.length <= 1}
                                onClick={() => onRemoveSet?.(exerciseIndex, setIndex)}
                                className="console-set-delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>

                        {!isExpanded && rowTags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pb-1.5 pl-9 text-[10.5px] font-semibold">
                            {rowTags.map((tag, ti) => (
                              <span
                                key={tag.id}
                                style={{ color: tag.kind === 'tendon' ? 'var(--grade-caution)' : 'var(--console-steel)' }}
                              >
                                {ti > 0 ? '· ' : ''}{tag.label}
                              </span>
                            ))}
                          </div>
                        )}

                        <div
                          className={'console-list-editor-wrap ' + (isExpanded ? 'is-open' : '')}
                          aria-hidden={!isExpanded}
                          inert={!isExpanded ? '' : undefined}
                        >
                          <div className="console-list-editor">
                            <div className="pb-3 pt-1">
                              {(exercise.type === 'weighted' || exercise.type === 'reps_hold') && (
                                <SetInputs
                                  exercise={exercise}
                                  set={rowSet}
                                  variant="list"
                                  disabled={paused}
                                  onOpen={(field) => openSheet(field, exerciseIndex, setIndex)}
                                />
                              )}
                              <EffortRow
                                exercise={exercise}
                                set={rowSet}
                                disabled={paused}
                                update={(patch) => updateAt(exerciseIndex, setIndex, patch)}
                              />

                              {missing.length > 0 && (
                                <div className="console-warning">
                                  <span>No {missing.join(' or ')} entered.</span>
                                  <button
                                    type="button"
                                    onClick={() => onCompleteAt(exerciseIndex, setIndex, true)}
                                    className="shrink-0 border-b border-[var(--grade-caution)] text-[12px] font-semibold text-[var(--grade-caution)]"
                                  >
                                    Log anyway
                                  </button>
                                </div>
                              )}

                              {!paused && !rowSet.completed && !isSkill && (
                                <div className="mt-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => onSkipAt(exerciseIndex, setIndex)}
                                    className="console-text-action"
                                  >
                                    Skip this set
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!paused && (
                  <button
                    type="button"
                    onClick={() => onAddSet?.(exerciseIndex)}
                    className={`mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)] ${
                      reorderMode
                        ? 'border border-dashed border-[var(--console-line)] hover:border-[var(--console-steel)]'
                        : 'border border-transparent hover:bg-[var(--console-surface-2)]'
                    }`}
                  >
                    <Plus size={13} /> Add set
                  </button>
                )}
              </section>
            );
          })}

          {!paused && onAddExercise && (
            <button type="button" onClick={onAddExercise} className="console-add-exercise">
              <ListPlus size={16} /> Add exercise
            </button>
          )}
          </div>
          <div ref={bottomFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-bottom" />
        </div>

        {showRestBar && (
          <div className="console-overview-rest" role="status" aria-live="off">
            <div className="console-overview-rest-bar">
              <span style={{ transform: `scaleX(${restPct / 100})` }} />
            </div>
            <div className="flex items-center justify-between gap-2 pt-2">
              <div className="flex items-baseline gap-2">
                <span className="text-[11px] font-semibold text-[var(--console-steel)]">
                  {paused ? 'Rest · Paused' : 'Rest'}
                </span>
                <span className="tnum text-[18px] font-extrabold tracking-tight text-[var(--console-chalk)]">
                  {restDisplay}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAdjustRest?.(-30)}
                  aria-label="Subtract 30 seconds"
                  className="console-overview-rest-btn"
                >
                  <Minus size={12} />30s
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustRest?.(30)}
                  aria-label="Add 30 seconds"
                  className="console-overview-rest-btn"
                >
                  <Plus size={12} />30s
                </button>
                {!paused && (
                  <button
                    type="button"
                    onClick={() => onFinishRest?.()}
                    className="console-overview-rest-skip"
                  >
                    Skip
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {(paused || (doneSets > 0 && onFinishWorkout)) && (() => {
          const allSetsClosed = session.exercises.every((ex) => ex.sets.every((s) => s.completed));
          return (
            <footer className="console-action console-list-footer">
              {paused ? (
                <button type="button" onClick={togglePause} className="console-primary">
                  <Play size={16} fill="currentColor" /> Resume workout
                </button>
              ) : allSetsClosed ? (
                <button
                  type="button"
                  onClick={onFinishWorkout}
                  className="console-primary"
                >
                  <Flag size={15} /> Finish workout
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onFinishWorkout}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--console-surface-2)] text-[13.5px] font-semibold text-[var(--console-chalk)] transition-colors hover:bg-[var(--console-press-fill)]"
                >
                  <Flag size={14} /> Finish early ({doneSets}/{totalSets})
                </button>
              )}
            </footer>
          );
        })()}
      </div>
    </>
  );
}
