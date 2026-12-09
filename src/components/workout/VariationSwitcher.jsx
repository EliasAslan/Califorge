import React from 'react';
import { ArrowDown, ArrowUp, ArrowLeftRight } from 'lucide-react';
import { getExercise, getExerciseAlternatives, getProgressionGroupExercises } from '@/lib/programData';
import { isExerciseEquipmentAvailable } from '@/lib/exerciseAdaptations';

const DIFF_RANK = { Beginner: 0, Intermediate: 1, Advanced: 2, Elite: 3 };

export default function VariationSwitcher({ originalId, currentId, onSwitch, equipment = [] }) {
  const original = getExercise(originalId || currentId);
  const current = getExercise(currentId);
  if (!original || !current) return null;

  // If this exercise belongs to a dedicated progression family (e.g. Front Lever,
  // Planche, Handstand, HSPU, L-sit), show all separate progression exercises
  // as direct-switch pills so each tier is logged as its own exercise.
  const groupExercises = getProgressionGroupExercises(current.progressionGroup || original.progressionGroup)
    .filter((ex) => ex.id === current.id || isExerciseEquipmentAvailable(ex.id, equipment));

  if (groupExercises.length >= 2) {
    return (
      <section className="border-t border-[var(--console-line)] pt-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-semibold text-[var(--console-steel)]">Progression exercise</p>
          <span className="text-[10px] font-medium text-[var(--console-steel)] opacity-75">
            {current.difficulty || 'Progression'}
          </span>
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          {groupExercises.map((ex) => {
            const active = ex.id === current.id;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => !active && onSwitch(ex.id)}
                aria-pressed={active}
                className={`apex-press shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  active
                    ? 'bg-[var(--pastel-butter)] text-[#1E1A2E]'
                    : 'border border-[var(--console-line)] bg-[var(--console-surface)] text-[var(--console-chalk)] hover:border-[var(--console-line-strong)]'
                }`}
              >
                {ex.name}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  const options = [original, ...getExerciseAlternatives(original.id)]
    .filter((exercise) => exercise.id === current.id || isExerciseEquipmentAvailable(exercise.id, equipment));
  if (options.length < 2) return null;

  const ranked = [...options].sort(
    (a, b) => (DIFF_RANK[a.difficulty] ?? 1) - (DIFF_RANK[b.difficulty] ?? 1),
  );
  const curIdx = ranked.findIndex((option) => option.id === current.id);
  if (curIdx < 0) return null;

  const previous = curIdx > 0 ? ranked[curIdx - 1] : null;
  const next = curIdx < ranked.length - 1 ? ranked[curIdx + 1] : null;

  const labelFor = (exercise) => {
    const rank = DIFF_RANK[exercise.difficulty] ?? 1;
    const currentRank = DIFF_RANK[current.difficulty] ?? 1;
    if (rank < currentRank) return 'Easier';
    if (rank > currentRank) return 'Harder';
    return 'Alternative';
  };

  const optionButton = (exercise, side) => {
    if (!exercise) return <span className="flex-1" />;
    const easier = labelFor(exercise) === 'Easier';
    const Icon = easier ? ArrowDown : labelFor(exercise) === 'Harder' ? ArrowUp : ArrowLeftRight;
    return (
      <button
        type="button"
        onClick={() => onSwitch(exercise.id)}
        aria-label={`${labelFor(exercise)} variation: ${exercise.name}`}
        className="apex-press group flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--console-line)] bg-[var(--console-surface)] px-2.5 py-2 text-left transition-colors hover:border-[var(--console-line-strong)] hover:bg-[var(--console-surface-2)]"
      >
        {side === 'left' && <Icon size={13} className="shrink-0 text-[var(--console-steel)] transition-transform group-hover:-translate-y-px" />}
        <span className="min-w-0 flex-1">
          <span className="block text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--console-steel)]">{labelFor(exercise)}</span>
          <span className="mt-0.5 block truncate text-[11px] font-semibold text-[var(--console-chalk)]">{exercise.name}</span>
        </span>
        {side === 'right' && <Icon size={13} className="shrink-0 text-[var(--console-steel)] transition-transform group-hover:translate-y-px" />}
      </button>
    );
  };

  return (
    <section className="border-t border-[var(--console-line)] pt-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] font-semibold text-[var(--console-steel)]">Adjust difficulty</p>
        <span className="text-[10px] font-medium text-[var(--console-steel)] opacity-75">{current.difficulty || 'Variation'}</span>
      </div>
      <div className="flex items-stretch gap-2">
        {optionButton(previous, 'left')}
        {optionButton(next, 'right')}
      </div>
    </section>
  );
}
