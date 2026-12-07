import React, { useEffect, useState } from 'react';
import { Check, Pause, Play, ArrowUp, ArrowDown, Plus, Trash2 } from 'lucide-react';
import SetInputs, { missingFields, EffortRow } from '@/components/workout/SetInputs';
import { getExercise, categoryColor } from '@/lib/programData';

import { haptic } from '@/lib/workoutFeedback';

// Which number a set row logs directly; the rest live in the expanded editor.
const isTimed = (type) => type === 'hold' || type === 'skill' || type === 'prehab';
const primaryField = (type) => (isTimed(type) ? 'hold' : 'reps');
const primaryLabel = (type) => (isTimed(type) ? 'Time' : 'Reps');

// What this set logged so far, or null when nothing is entered yet.
function loggedValue(set, type) {
  if (type === 'weighted') {
    if (set.actualReps == null) return null;
    return set.weight > 0 ? `+${set.weight}×${set.actualReps}` : `${set.actualReps}`;
  }
  if (type === 'reps_hold') {
    if (set.actualReps == null && set.actualSec == null) return null;
    return `${set.actualReps ?? 0}+${set.actualSec ?? 0}s`;
  }
  if (isTimed(type)) return set.actualSec != null ? `${set.actualSec}s` : null;
  return set.actualReps != null ? `${set.actualReps}` : null;
}

// Compact target for the table: "4–6s", "5–7", "12 min".
function shortTarget(def) {
  const range = (t) => (t[0] === t[1] ? `${t[0]}` : `${t[0]}–${t[1]}`);
  if (def.targetSec) return `${range(def.targetSec)}s`;
  if (def.targetReps) return range(def.targetReps);
  if (def.durationMin) return `${def.durationMin} min`;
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
  onSkipAt,
  reorderMode = false,
  onMoveExercise,
  onAddSet,
  onRemoveSet,
  togglePause,
  renderTopBar,
  missingAt,
  previousFor,
  animate = false,
}) {
  const activeEi = session.cursor.exerciseIndex;
  const activeSi = session.cursor.setIndex;
  const [expandedKey, setExpandedKey] = useState(`${activeEi}-${activeSi}`);

  useEffect(() => {
    setExpandedKey(`${session.cursor.exerciseIndex}-${session.cursor.setIndex}`);
  }, [session.cursor.exerciseIndex, session.cursor.setIndex]);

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
        <span style={{ width: `${progress * 100}%` }} />
      </div>

      <div className={`console-stage ${animate ? 'console-stage-enter' : ''}`}>
        <div className="min-h-0 flex-1 overflow-y-auto pt-2">

        {session.exercises.map((exercise, exerciseIndex) => {
          const definition = getExercise(exercise.exerciseId);
          const accent = categoryColor(exercise.category);
          const completed = exercise.sets.filter((s) => s.completed).length;
          const isSkill = exercise.type === 'skill' || exercise.type === 'prehab';
          const isExerciseCurrent = activeEi === exerciseIndex;

          return (
            <section
              key={`${exercise.exerciseId}-${exerciseIndex}`}
              className="console-list-exercise"
            >
              <div className="console-list-exercise-head">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span aria-hidden="true" className="h-4 w-[3px] shrink-0 rounded-full" style={{ background: accent }} />
                  <h3 className="min-w-0 truncate text-[16px] font-bold tracking-[-0.02em] text-[var(--console-chalk)]">
                    {exercise.name}
                  </h3>
                  {isExerciseCurrent && <span className="console-list-current-label">Now</span>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="console-list-exercise-count">
                    {completed}/{exercise.sets.length}
                  </span>
                  {reorderMode && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${exercise.name} up`}
                        title="Move up"
                        disabled={exerciseIndex === 0}
                        onClick={() => onMoveExercise?.(exerciseIndex, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--console-line)] text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)] disabled:opacity-25"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${exercise.name} down`}
                        title="Move down"
                        disabled={exerciseIndex === session.exercises.length - 1}
                        onClick={() => onMoveExercise?.(exerciseIndex, 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--console-line)] text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)] disabled:opacity-25"
                      >
                        <ArrowDown size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="console-set-table" role="table" aria-label={`${exercise.name} sets`}>
                <div className="console-set-head" role="row">
                  <span role="columnheader">Set</span>
                  <span role="columnheader">Previous</span>
                  <span role="columnheader">Target</span>
                  <span role="columnheader">{primaryLabel(exercise.type)}</span>
                  <span role="columnheader" className="sr-only">Done</span>
                </div>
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

                  return (
                    <div key={rowSet.id || setIndex} className={`console-set-item ${isExpanded ? 'is-open' : ''}`}>
                      <div
                        role="row"
                        className={`console-set-row ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''} ${isSkipped ? 'is-skipped' : ''}`}
                      >
                        <button
                          type="button"
                          role="cell"
                          onClick={() => handleRow(exerciseIndex, setIndex)}
                          aria-expanded={isExpanded}
                          aria-label={`Set ${setIndex + 1}: ${isExpanded ? 'hide' : 'show'} details`}
                          className="console-set-num"
                        >
                          {setIndex + 1}
                        </button>
                        <span role="cell" className="console-set-muted truncate">{previous || '—'}</span>
                        <span role="cell" className="console-set-muted truncate">{definition ? shortTarget(definition) : '—'}</span>
                        <button
                          type="button"
                          role="cell"
                          disabled={paused}
                          onClick={() => {
                            onSelectSet(exerciseIndex, setIndex);
                            openSheet(primaryField(exercise.type), exerciseIndex, setIndex);
                          }}
                          aria-label={`Set ${setIndex + 1} ${primaryLabel(exercise.type)}: ${value ?? 'not logged'}`}
                          className={`console-set-value ${value == null ? 'is-empty' : ''}`}
                        >
                          {isSkipped ? 'Skip' : value ?? '—'}
                        </button>
                        <button
                          type="button"
                          role="cell"
                          disabled={paused || rowSet.completed}
                          onClick={() => onCompleteAt(exerciseIndex, setIndex)}
                          aria-label={rowSet.completed ? `Set ${setIndex + 1} logged` : `Complete set ${setIndex + 1}`}
                          className={`console-set-check ${isDone ? 'is-done' : ''}`}
                        >
                          <Check size={15} strokeWidth={2.8} />
                        </button>
                        {reorderMode && (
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
                        )}
                      </div>
                      <div
                        className={'console-list-editor-wrap ' + (isExpanded ? 'is-open' : '')}
                        aria-hidden={!isExpanded}
                        inert={!isExpanded}
                      >
                        <div className="console-list-editor">
                        <div className="pb-3 pt-1">
                          {(exercise.type === 'weighted' || exercise.type === 'reps_hold') && (
                            <SetInputs
                              exercise={exercise}
                              set={rowSet}
                              variant="list"
                              onOpen={(field) => openSheet(field, exerciseIndex, setIndex)}
                            />
                          )}
                          <EffortRow
                            exercise={exercise}
                            set={rowSet}
                            update={(patch) => updateAt(exerciseIndex, setIndex, patch)}
                          />

                          {missing.length > 0 && (
                            <div className="console-warning">
                              <span>No {missing.join(' or ')} entered.</span>
                              <button
                                type="button"
                                onClick={() => onCompleteAt(exerciseIndex, setIndex, true)}
                                className="shrink-0 border-b border-[#E3B56B] text-[12px] font-semibold text-[#E3B56B]"
                              >
                                Log anyway
                              </button>
                            </div>
                          )}

                          {!paused && !rowSet.completed && !isSkill && (
                            <button
                              type="button"
                              onClick={() => onSkipAt(exerciseIndex, setIndex)}
                              className="console-text-action mt-1"
                            >
                              Skip this set
                            </button>
                          )}
                        </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {reorderMode && (
                <button
                  type="button"
                  onClick={() => onAddSet?.(exerciseIndex)}
                  className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--console-line)] text-[11px] font-semibold text-[var(--console-steel)] transition-colors hover:border-[var(--console-steel)] hover:text-[var(--console-chalk)]"
                >
                  <Plus size={14} /> Add set
                </button>
              )}
            </section>
          );
        })}
        </div>

        <footer className="console-action console-list-footer">
          {paused ? (
            <button type="button" onClick={togglePause} className="console-primary">
              <Play size={17} fill="currentColor" /> Resume workout
            </button>
          ) : (
            <button
              type="button"
              onClick={togglePause}
              className="flex h-12 w-full items-center justify-center gap-2.5 text-[12px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)]"
            >
              <Pause size={14} /> Pause workout
            </button>
          )}
        </footer>
      </div>
    </>
  );
}
