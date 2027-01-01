import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import ConsoleSheet from '@/components/workout/ConsoleSheet';
import ScrollWheel from '@/components/workout/ScrollWheel';
import { haptic } from '@/lib/workoutFeedback';

const roundTo = (value, step, min, max) => {
  const n = Math.min(max, Math.max(min, Number(value) || 0));
  return Number((Math.round((n - min) / step) * step + min).toFixed(3));
};

const formatNumber = (value) => {
  if (value == null || Number.isNaN(value)) return '—';
  return String(Number(Number(value).toFixed(2)));
};

export default function WheelSheet({
  open,
  onOpenChange,
  title,
  description,
  unit = '',
  value,
  seed,
  min = 0,
  max = 100,
  step = 1,
  presets = [],
  stepOptions = [],
  onStepChange,
  onCommit,
}) {
  const draftRef = useRef(value ?? seed ?? min);
  const previousStepRef = useRef(step);

  const [draft, setDraft] = useState(value ?? seed ?? min);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');

  draftRef.current = draft;

  const effectiveStep = useMemo(() => {
    const initialRaw = value ?? seed;
    if (initialRaw != null && step > 1 && Math.abs((initialRaw - min) % step) > 0.001) {
      return 1;
    }
    return step;
  }, [value, seed, min, step]);

  const values = useMemo(() => {
    const list = [];
    const count = Math.floor((max - min) / effectiveStep + 0.0001);
    for (let index = 0; index <= count; index += 1) {
      list.push(Number((min + index * effectiveStep).toFixed(3)));
    }
    return list;
  }, [min, max, effectiveStep]);

  const indexFor = (candidate) => {
    const index = Math.round((Number(candidate) - min) / effectiveStep);
    return Math.max(0, Math.min(values.length - 1, index));
  };

  useEffect(() => {
    if (!open) return;
    const initial = roundTo(value ?? seed ?? min, effectiveStep, min, max);
    setDraft(initial);
    setTyping(false);
  }, [open]);

  useEffect(() => {
    if (previousStepRef.current === step) return;
    previousStepRef.current = step;
    setDraft(roundTo(draftRef.current, step, min, max));
  }, [step, min, max]);

  const selectedIndex = indexFor(draft);

  const stepBy = (delta) => {
    const nextIdx = Math.max(0, Math.min(values.length - 1, selectedIndex + delta));
    if (nextIdx !== selectedIndex) {
      haptic('tick');
      setDraft(values[nextIdx]);
    }
  };

  const chooseValue = (candidate) => {
    const rounded = roundTo(candidate, effectiveStep, min, max);
    haptic('selection');
    setDraft(rounded);
  };

  const commitTyped = (commitNow = false) => {
    const parsed = Number(String(typed).replace(',', '.'));
    if (Number.isFinite(parsed)) {
      const rounded = roundTo(parsed, step, min, max);
      if (commitNow) {
        setDraft(rounded);
        setTyping(false);
        onCommit?.(rounded);
        onOpenChange(false);
        return;
      }
      setDraft(rounded);
    }
    setTyping(false);
  };

  const currentValue = () => {
    if (typing) {
      const parsed = Number(String(typed).replace(',', '.'));
      if (Number.isFinite(parsed)) return roundTo(parsed, step, min, max);
    }
    return draftRef.current;
  };

  const commit = () => {
    haptic('confirm');
    const nextValue = currentValue();
    setTyping(false);
    onCommit?.(nextValue);
    onOpenChange(false);
  };

  const usablePresets = presets
    .map((preset) => (typeof preset === 'number'
      ? { label: `${formatNumber(preset)}${unit ? ` ${unit}` : ''}`, value: preset }
      : preset))
    .filter((preset) => preset && Number.isFinite(preset.value));

  return (
    <ConsoleSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      className="console-sheet-wheel"
      footer={
        <div className="console-wheel-footer">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="console-secondary-button"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={commit}
            className="console-primary"
          >
            Confirm {formatNumber(draft)}{unit ? ` ${unit}` : ''}
          </button>
        </div>
      }
    >
      {/* Tactile headline stepper: tap − / + for 1-step precision or tap number to type */}
      <div className="flex items-center justify-between gap-3 pb-3">
        <button
          type="button"
          disabled={selectedIndex <= 0}
          onClick={() => stepBy(-1)}
          aria-label={`Decrease ${title} by ${formatNumber(effectiveStep)}${unit ? ` ${unit}` : ''}`}
          className="console-wheel-step-btn"
        >
          <Minus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          {typing ? (
            <input
              autoFocus
              inputMode="decimal"
              aria-label={`${title} exact value`}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              onBlur={() => commitTyped(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitTyped(true);
                }
                if (event.key === 'Escape') setTyping(false);
              }}
              className="mx-auto w-[5ch] border-b border-[var(--console-chalk)] bg-transparent text-center text-[40px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[var(--console-chalk)] outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTyped(formatNumber(draft));
                setTyping(true);
              }}
              className="inline-flex items-baseline justify-center text-[40px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[var(--console-chalk)]"
            >
              {formatNumber(draft)}
              {unit && <span className="ml-1.5 text-[14px] font-medium tracking-normal text-[var(--console-steel)]">{unit}</span>}
            </button>
          )}
          <p className="mt-1 text-[11px] font-medium text-[var(--console-steel)]">
            {typing ? 'Enter to confirm' : 'Tap number to type'}
          </p>
        </div>

        <button
          type="button"
          disabled={selectedIndex >= values.length - 1}
          onClick={() => stepBy(1)}
          aria-label={`Increase ${title} by ${formatNumber(effectiveStep)}${unit ? ` ${unit}` : ''}`}
          className="console-wheel-step-btn"
        >
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {usablePresets.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2 pb-4 pt-1">
          {usablePresets.map((preset) => (
            <button
              key={`${preset.label}-${preset.value}`}
              type="button"
              onClick={() => chooseValue(preset.value)}
              className={`console-chip ${roundTo(preset.value, effectiveStep, min, max) === draft ? 'is-on' : ''}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <ScrollWheel
        open={open}
        values={values}
        selectedIndex={selectedIndex}
        onSelectIndex={(idx) => setDraft(values[idx])}
        formatOption={formatNumber}
        unit={unit}
        ariaLabel={title}
        onEnter={commit}
      />

      {stepOptions.length > 0 && onStepChange && (
        <div className="mt-3 flex items-center gap-2.5 border-t border-[var(--console-line)] pt-4">
          <span className="mr-auto text-[11px] font-medium text-[var(--console-steel)]">
            Step{unit ? ` (${unit})` : ''}
          </span>
          {stepOptions.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onStepChange(option)}
              aria-pressed={option === step}
              className={`console-chip min-w-[44px] ${option === step ? 'is-on' : ''}`}
            >
              {formatNumber(option)}
            </button>
          ))}
        </div>
      )}
    </ConsoleSheet>
  );
}
