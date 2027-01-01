import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import ConsoleSheet from '@/components/workout/ConsoleSheet';
import ScrollWheel from '@/components/workout/ScrollWheel';
import { haptic } from '@/lib/workoutFeedback';

const DECIMALS = Array.from({ length: 10 }, (_, index) => index);

export default function WeightWheelSheet({ open, onOpenChange, value, unit = 'kg', onCommit }) {
  const minWhole = unit === 'lb' ? 55 : 25;
  const maxWhole = unit === 'lb' ? 550 : 250;
  const wholeValues = useMemo(
    () => Array.from({ length: maxWhole - minWhole + 1 }, (_, index) => minWhole + index),
    [minWhole, maxWhole],
  );
  const initial = Number.isFinite(Number(value)) ? Number(value) : (unit === 'lb' ? 154 : 70);
  const [whole, setWhole] = useState(Math.min(maxWhole, Math.max(minWhole, Math.floor(initial))));
  const [decimal, setDecimal] = useState(Math.round((initial - Math.floor(initial)) * 10) % 10);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const next = Number.isFinite(Number(value)) ? Number(value) : (unit === 'lb' ? 154 : 70);
    const clamped = Math.min(maxWhole + 0.9, Math.max(minWhole, next));
    setWhole(Math.floor(clamped));
    setDecimal(Math.round((clamped - Math.floor(clamped)) * 10) % 10);
    setError('');
  }, [open, value, minWhole, maxWhole, unit]);

  const current = Number(`${whole}.${decimal}`);
  const wholeIndex = Math.max(0, whole - minWhole);

  const nudge = (deltaTenths) => {
    const nextTenths = Math.round(current * 10) + deltaTenths;
    const minTenths = minWhole * 10;
    const maxTenths = maxWhole * 10 + 9;
    const clamped = Math.max(minTenths, Math.min(maxTenths, nextTenths));
    if (clamped !== Math.round(current * 10)) {
      haptic('tick');
      setWhole(Math.floor(clamped / 10));
      setDecimal(clamped % 10);
    }
  };

  const confirm = async () => {
    setError('');
    try {
      haptic('confirm');
      await onCommit?.(current);
      onOpenChange(false);
    } catch (saveError) {
      setError(saveError.message || 'Could not save bodyweight. Try again.');
    }
  };

  return (
    <ConsoleSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Log bodyweight"
      description="Choose your bodyweight using the two wheels or steppers."
      className="console-sheet-wheel"
      footer={
        <div className="console-wheel-footer">
          <button type="button" onClick={() => onOpenChange(false)} className="console-secondary-button">
            Cancel
          </button>
          <button type="button" onClick={confirm} className="console-primary">
            Save {current.toFixed(1)} {unit}
          </button>
        </div>
      }
    >
      {/* Headline readout with fine ±0.1 steppers */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => nudge(-1)}
          disabled={current <= minWhole}
          aria-label={`Decrease bodyweight by 0.1 ${unit}`}
          className="console-wheel-step-btn"
        >
          <Minus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div className="flex items-baseline justify-center gap-0.5 text-[40px] font-semibold leading-none tracking-[-0.04em] text-[var(--console-chalk)] tabular-nums">
          <span>{whole}</span>
          <span className="text-[var(--console-steel)]">.</span>
          <span>{decimal}</span>
          <span className="ml-1.5 text-[14px] font-medium tracking-normal text-[var(--console-steel)]">{unit}</span>
        </div>

        <button
          type="button"
          onClick={() => nudge(1)}
          disabled={current >= maxWhole + 0.9}
          aria-label={`Increase bodyweight by 0.1 ${unit}`}
          className="console-wheel-step-btn"
        >
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Dual synchronized scroll wheels */}
      <div className="relative flex items-center gap-3" data-vaul-no-drag>
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 text-center text-[11px] font-medium text-[var(--console-steel)]">Whole</p>
          <ScrollWheel
            open={open}
            values={wholeValues}
            selectedIndex={wholeIndex}
            onSelectIndex={(idx) => setWhole(wholeValues[idx])}
            formatOption={(n) => String(n)}
            ariaLabel="Whole bodyweight"
            onEnter={confirm}
          />
        </div>

        <span className="mt-5 text-[22px] font-semibold text-[var(--console-steel)]" aria-hidden="true">.</span>

        <div className="min-w-0 flex-1">
          <p className="mb-1.5 text-center text-[11px] font-medium text-[var(--console-steel)]">Decimal</p>
          <ScrollWheel
            open={open}
            values={DECIMALS}
            selectedIndex={decimal}
            onSelectIndex={(idx) => setDecimal(DECIMALS[idx])}
            formatOption={(n) => String(n)}
            ariaLabel="Decimal bodyweight"
            onEnter={confirm}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-center text-[12px] text-[var(--console-oxide)]">
          {error}
        </p>
      )}
    </ConsoleSheet>
  );
}
