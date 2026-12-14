import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Check, Plus, Minus, ArrowLeftRight, SearchX } from 'lucide-react';
import ConsoleSheet from '@/components/workout/ConsoleSheet';
import ExerciseVisual from '@/components/ExerciseVisual';
import {
  LIBRARY_EXERCISES, LIBRARY_CATEGORIES, CATEGORIES, categoryColor, getExercise, getExerciseAlternatives,
} from '@/lib/programData';
import { isExerciseEquipmentAvailable } from '@/lib/exerciseAdaptations';
import { searchExercises, recentExerciseIds } from '@/lib/exerciseSearch';
import { haptic } from '@/lib/workoutFeedback';

// Short target line for a library exercise: "3 × 6–10", "4 × 20–45s", "10 min".
function targetLine(exercise) {
  const range = (t) => (t[0] === t[1] ? `${t[0]}` : `${t[0]}–${t[1]}`);
  const sets = Number(exercise.sets) || null;
  if (exercise.durationMin) return `${exercise.durationMin} min`;
  if (exercise.targetSec) return `${sets ? `${sets} × ` : ''}${range(exercise.targetSec)}s`;
  if (exercise.targetReps) return `${sets ? `${sets} × ` : ''}${range(exercise.targetReps)}`;
  return sets ? `${sets} sets` : '';
}

function PickerRow({ exercise, badge, disabled, selected, swap, onPick }) {
  const color = categoryColor(exercise.category);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onPick(exercise)}
      aria-pressed={selected}
      className={`console-picker-row ${selected ? 'is-selected' : ''}`}
      style={selected ? { borderColor: `${color}80` } : undefined}
    >
      <span className="console-picker-thumb" style={{ borderLeftColor: color }}>
        <ExerciseVisual visualId={exercise.visualId} category={exercise.category} className="h-full w-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold text-[var(--console-chalk)]">{exercise.name}</span>
        <span className="mt-0.5 block truncate text-[11px] text-[var(--console-steel)]">
          {[exercise.variation, targetLine(exercise)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {badge ? (
        <span className="shrink-0 text-[10px] font-semibold text-[var(--console-steel)]">{badge}</span>
      ) : (
        <span className={`console-picker-add ${selected ? 'is-selected' : ''}`} aria-hidden="true">
          {selected ? <Check size={13} strokeWidth={2.6} /> : swap ? <ArrowLeftRight size={12} /> : <Plus size={13} />}
        </span>
      )}
    </button>
  );
}

function Section({ title, children }) {
  return (
    <div className="space-y-1">
      <p className="px-1 pb-0.5 pt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--console-steel)]">{title}</p>
      {children}
    </div>
  );
}

/**
 * Find an exercise to add to the running workout or to swap in for one.
 * Search is forgiving (spelling, German words, muscles, equipment), filters
 * by category, and suggests alternatives and recently trained movements.
 */
export default function ExercisePickerSheet({
  open,
  onOpenChange,
  mode = 'add',
  target = null,
  sessionExercises = [],
  sessions = [],
  equipment = [],
  canReplace = true,
  onReplace,
  onAdd,
}) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [selected, setSelected] = useState(null);
  const [placement, setPlacement] = useState('next');
  const [setCount, setSetCount] = useState(3);
  const inputRef = useRef(null);
  const isAdd = mode === 'add';

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCat('all');
    setSelected(null);
    setPlacement('next');
  }, [open, mode]);

  const available = useMemo(
    () => LIBRARY_EXERCISES.filter((exercise) => isExerciseEquipmentAvailable(exercise.id, equipment)),
    [equipment],
  );
  const inWorkout = useMemo(() => new Set(sessionExercises.map((item) => item.exerciseId)), [sessionExercises]);

  const results = useMemo(() => {
    const byCategory = cat === 'all' ? available : available.filter((exercise) => exercise.category === cat);
    return searchExercises(byCategory, query);
  }, [available, cat, query]);

  const browsing = !query.trim() && cat === 'all';
  const suggestions = useMemo(() => {
    if (!browsing) return [];
    if (!isAdd && target) {
      return getExerciseAlternatives(target.exerciseId)
        .filter((exercise) => isExerciseEquipmentAvailable(exercise.id, equipment))
        .filter((exercise) => exercise.id !== target.exerciseId)
        .slice(0, 6);
    }
    return [];
  }, [browsing, isAdd, target, equipment]);
  const recent = useMemo(() => {
    if (!browsing) return [];
    const shown = new Set(suggestions.map((exercise) => exercise.id));
    return recentExerciseIds(sessions, 8)
      .map((id) => getExercise(id))
      .filter((exercise) => exercise && !shown.has(exercise.id) && isExerciseEquipmentAvailable(exercise.id, equipment))
      .filter((exercise) => isAdd ? !inWorkout.has(exercise.id) : exercise.id !== target?.exerciseId)
      .slice(0, 4);
  }, [browsing, sessions, suggestions, equipment, isAdd, inWorkout, target]);

  const pick = (exercise) => {
    haptic('selection');
    if (isAdd) {
      if (selected?.id === exercise.id) {
        setSelected(null);
        return;
      }
      setSelected(exercise);
      setSetCount(Math.max(1, Math.min(8, Number(exercise.sets) || 3)));
      return;
    }
    onReplace?.(exercise);
  };

  const rowProps = (exercise) => ({
    exercise,
    badge: !isAdd && exercise.id === target?.exerciseId
      ? 'Current'
      : (isAdd && inWorkout.has(exercise.id) && selected?.id !== exercise.id ? 'In workout' : null),
    disabled: !isAdd && (exercise.id === target?.exerciseId || !canReplace),
    selected: isAdd && selected?.id === exercise.id,
    swap: !isAdd,
    onPick: pick,
  });

  const footer = isAdd ? (
    <div className="space-y-3">
      {selected && (
        <div className="flex items-center gap-3">
          <div className="console-segment" role="radiogroup" aria-label="Where to add it">
            {[['next', 'Up next'], ['end', 'At the end']].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={placement === id}
                onClick={() => { haptic('selection'); setPlacement(id); }}
                className={placement === id ? 'is-active' : ''}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1" aria-label="Number of sets">
            <button
              type="button"
              className="console-stepper-btn"
              aria-label="Fewer sets"
              disabled={setCount <= 1}
              onClick={() => { haptic('selection'); setSetCount((n) => Math.max(1, n - 1)); }}
            >
              <Minus size={14} />
            </button>
            <span className="w-12 text-center text-[13px] font-bold tabular-nums text-[var(--console-chalk)]">
              {setCount} {setCount === 1 ? 'set' : 'sets'}
            </span>
            <button
              type="button"
              className="console-stepper-btn"
              aria-label="More sets"
              disabled={setCount >= 8}
              onClick={() => { haptic('selection'); setSetCount((n) => Math.min(8, n + 1)); }}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        disabled={!selected}
        onClick={() => selected && onAdd?.(selected, { placement, sets: setCount })}
        className="console-primary"
      >
        <Plus size={16} /> {selected ? `Add ${selected.name}` : 'Choose an exercise'}
      </button>
    </div>
  ) : null;

  return (
    <ConsoleSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isAdd ? 'Add exercise' : `Swap ${target?.name || 'exercise'}`}
      description={isAdd ? 'Add a movement to this workout' : 'Choose an exercise for the remaining sets'}
      footer={footer}
      className="console-sheet-tall"
    >
      <div className="space-y-3 pb-2">
        {!isAdd && (
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[var(--console-steel)]">
            <ArrowLeftRight size={12} className="mt-0.5 shrink-0" />
            {canReplace
              ? 'Logged sets stay with the exercise you did. Open sets move to the new one.'
              : 'Every set of this exercise is logged already. Add a new exercise instead.'}
          </p>
        )}
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--console-steel)]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, muscle or equipment"
            aria-label="Search exercises"
            enterKeyHint="search"
            className="console-search-input"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(''); inputRef.current?.focus(); }}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--console-steel)] hover:text-[var(--console-chalk)]"
            >
              <X size={15} />
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-6 flex gap-1.5 overflow-x-auto px-6">
          {['all', ...LIBRARY_CATEGORIES].map((key) => {
            const active = cat === key;
            const color = key === 'all' ? 'var(--console-chalk)' : categoryColor(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => { haptic('selection'); setCat(key); }}
                className={`console-chip ${active ? 'is-active' : ''}`}
                style={active && key !== 'all' ? { color, borderColor: `${categoryColor(key)}66`, background: `${categoryColor(key)}14` } : undefined}
              >
                {key === 'all' ? 'All' : CATEGORIES[key].label}
              </button>
            );
          })}
        </div>

        {suggestions.length > 0 && (
          <Section title="Same pattern">
            {suggestions.map((exercise) => <PickerRow key={`s-${exercise.id}`} {...rowProps(exercise)} />)}
          </Section>
        )}
        {recent.length > 0 && (
          <Section title="Recently trained">
            {recent.map((exercise) => <PickerRow key={`r-${exercise.id}`} {...rowProps(exercise)} />)}
          </Section>
        )}

        {results.length > 0 ? (
          <Section title={browsing ? 'All exercises' : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}>
            {results.map((exercise) => <PickerRow key={exercise.id} {...rowProps(exercise)} />)}
          </Section>
        ) : (
          <div className="py-10 text-center">
            <SearchX size={20} className="mx-auto mb-2 text-[var(--console-steel)]" />
            <p className="text-[13px] font-semibold text-[var(--console-chalk)]">No exercise found</p>
            <p className="mt-1 text-[11px] text-[var(--console-steel)]">Try another word, like a muscle or a piece of equipment.</p>
            {(query || cat !== 'all') && (
              <button
                type="button"
                onClick={() => { setQuery(''); setCat('all'); }}
                className="console-text-action mt-2"
              >
                Reset search
              </button>
            )}
          </div>
        )}
      </div>
    </ConsoleSheet>
  );
}
