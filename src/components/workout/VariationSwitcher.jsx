import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, ArrowLeftRight } from 'lucide-react';
import { getCategorizedAlternatives, getExercise } from '@/lib/programData';
import { isExerciseEquipmentAvailable } from '@/lib/exerciseAdaptations';

export default function VariationSwitcher({ originalId, currentId, onSwitch, equipment = [] }) {
  const activePillRef = useRef(null);
  const current = getExercise(currentId || originalId);

  useEffect(() => {
    activePillRef.current?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'auto' });
  }, [currentId]);

  if (!current) return null;

  const {
    progressionGroup,
    sameDifficulty,
    easier,
    harder,
  } = getCategorizedAlternatives(current.id, equipment, isExerciseEquipmentAvailable);

  const visibleProgression = progressionGroup.filter((item) => item.exercise.id === current.id || item.available);
  const hasProgression = visibleProgression.length >= 2;

  // Prefer alternatives matching user's equipment, but fall back to showing
  // cross-equipment alternatives (with equipment label) so the user never hits
  // a blank "no alternatives" wall.
  const availableSame = sameDifficulty.filter((item) => item.available);
  const sameChoices = (availableSame.length > 0 ? availableSame : sameDifficulty).slice(0, 4);

  const easiestChoice = easier.find((item) => item.available) || easier[0] || null;
  const hardestChoice = harder.find((item) => item.available) || harder[0] || null;
  const hasScaling = Boolean(easiestChoice || hardestChoice);

  if (!hasProgression && sameChoices.length === 0 && !hasScaling) return null;

  const scaleButton = (item, kind) => {
    if (!item) return <span className="flex-1" />;
    const isEasier = kind === 'easier';
    const Icon = isEasier ? ArrowDown : ArrowUp;
    const label = isEasier ? 'Easier' : 'Harder';
    return (
      <button
        type="button"
        onClick={() => onSwitch(item.exercise.id)}
        aria-label={`${label} variation: ${item.exercise.name}`}
        className="apex-press group flex min-h-[52px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--console-line)] bg-[var(--console-surface)] px-2.5 py-2 text-left transition-colors hover:border-[var(--console-line-strong)] hover:bg-[var(--console-surface-2)]"
      >
        {isEasier && <Icon size={13} className="shrink-0 text-[var(--console-steel)] transition-transform group-hover:translate-y-px" />}
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium text-[var(--console-steel)]">{label}</span>
          <span className="mt-0.5 block truncate text-[12px] font-semibold text-[var(--console-chalk)]">{item.exercise.name}</span>
          <span className="block truncate text-[10px] text-[var(--console-steel)] opacity-80">{item.equipmentHint}</span>
        </span>
        {!isEasier && <Icon size={13} className="shrink-0 text-[var(--console-steel)] transition-transform group-hover:-translate-y-px" />}
      </button>
    );
  };

  return (
    <div className="space-y-3.5 border-t border-[var(--console-line)] pt-3">
      {hasProgression && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[var(--console-steel)]">Progression ladder</p>
            <span className="text-[10.5px] font-medium text-[var(--console-steel)] opacity-75">
              {current.difficulty || 'Progression'}
            </span>
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {visibleProgression.map(({ exercise }) => {
              const active = exercise.id === current.id;
              return (
                <button
                  key={exercise.id}
                  ref={active ? activePillRef : undefined}
                  type="button"
                  onClick={() => !active && onSwitch(exercise.id)}
                  aria-pressed={active}
                  className={`apex-press min-h-[40px] shrink-0 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--console-chalk)] text-[var(--console-bg)]'
                      : 'border border-[var(--console-line)] bg-[var(--console-surface)] text-[var(--console-chalk)] hover:border-[var(--console-line-strong)]'
                  }`}
                >
                  {exercise.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {sameChoices.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[var(--console-steel)]">Same difficulty · different setup</p>
            <span className="text-[10.5px] font-medium text-[var(--console-steel)] opacity-75">
              {current.difficulty || 'Match'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {sameChoices.map(({ exercise, equipmentHint }) => (
              <button
                key={exercise.id}
                type="button"
                onClick={() => onSwitch(exercise.id)}
                aria-label={`Swap to ${exercise.name} (${equipmentHint})`}
                className="apex-press group flex min-h-[48px] min-w-0 items-center gap-2.5 rounded-xl border border-[var(--console-line)] bg-[var(--console-surface)] px-3 py-2 text-left transition-colors hover:border-[var(--console-line-strong)] hover:bg-[var(--console-surface-2)]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-[var(--console-chalk)]">
                    {exercise.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[10.5px] text-[var(--console-steel)]">
                    {equipmentHint}
                  </span>
                </span>
                <ArrowLeftRight
                  size={13}
                  className="shrink-0 text-[var(--console-steel)] opacity-75 transition-transform group-hover:rotate-180 group-hover:text-[var(--console-chalk)]"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {hasScaling && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[var(--console-steel)]">Adjust difficulty</p>
            {!hasProgression && (
              <span className="text-[10.5px] font-medium text-[var(--console-steel)] opacity-75">
                {current.difficulty || 'Variation'}
              </span>
            )}
          </div>
          <div className="flex items-stretch gap-2">
            {scaleButton(easiestChoice, 'easier')}
            {scaleButton(hardestChoice, 'harder')}
          </div>
        </section>
      )}
    </div>
  );
}
