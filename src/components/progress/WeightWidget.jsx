import React from 'react';
import { ChevronRight, Scale } from 'lucide-react';

const displayWeight = (kg, unit) => unit === 'lb' ? kg * 2.2046226218 : kg;

export default function WeightWidget({ entries = [], unit = 'kg', onClick, className = '' }) {
  const sorted = [...entries].sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
  const latest = sorted[sorted.length - 1];
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  const currentValue = latest ? displayWeight(latest.weightKg, unit) : null;
  const change = latest && previous ? displayWeight(latest.weightKg - previous.weightKg, unit) : null;
  const points = sorted.slice(-7).map((entry) => displayWeight(entry.weightKg, unit));
  const min = points.length ? Math.min(...points) : 0;
  const max = points.length ? Math.max(...points) : 1;
  const range = Math.max(0.5, max - min);
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 50 : 5 + (index / (points.length - 1)) * 90;
    const y = 35 - ((point - min) / range) * 26;
    return `${x},${y}`;
  }).join(' ');

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full min-w-0 flex-col justify-between gap-4 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-foreground/25 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
          <Scale size={14} /> Bodyweight
        </span>
        <ChevronRight size={15} className="text-muted-foreground" />
      </div>
      {latest ? (
        <div className="flex items-end justify-between gap-3 w-full">
          <div className="min-w-0">
            <p className="text-3xl font-bold leading-none tracking-tight tnum">
              {currentValue.toFixed(1)} <span className="text-sm font-semibold text-muted-foreground">{unit}</span>
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {change == null ? 'First entry' : `${change > 0 ? '+' : ''}${change.toFixed(1)} ${unit} vs last`}
            </p>
          </div>
          {points.length > 1 && (
            <svg viewBox="0 0 100 40" className="h-8 w-16 shrink-0 overflow-visible" aria-label="Recent bodyweight trend">
              <polyline points={coords} fill="none" stroke="var(--brand)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      ) : (
        <div>
          <p className="text-base font-semibold">Log bodyweight</p>
          <p className="mt-1 text-xs text-muted-foreground">Track trend over time</p>
        </div>
      )}
    </button>
  );
}
