import React from 'react';
import Widget, { WidgetStat } from '@/components/progress/Widget';

const displayWeight = (kg, unit) => unit === 'lb' ? kg * 2.2046226218 : kg;

export default function WeightWidget({ entries = [], unit = 'kg', onClick, className = '' }) {
  const latest = entries[entries.length - 1];
  const previous = entries.length > 1 ? entries[entries.length - 2] : null;
  const change = latest && previous ? displayWeight(latest.weightKg - previous.weightKg, unit) : null;
  const points = entries.slice(-8).map((entry) => displayWeight(entry.weightKg, unit));
  const min = points.length ? Math.min(...points) : 0;
  const max = points.length ? Math.max(...points) : 1;
  const range = Math.max(0.5, max - min);
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 50 : 2 + (index / (points.length - 1)) * 96;
    const y = 34 - ((point - min) / range) * 28;
    return `${x},${y}`;
  }).join(' ');

  return (
    <Widget label="Bodyweight" onClick={onClick} className={className}>
      {latest ? (
        <>
          {points.length > 1 && (
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="mt-3 h-10 w-full overflow-visible" aria-label="Recent bodyweight trend">
              <polyline points={coords} fill="none" stroke="hsl(var(--foreground) / 0.45)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <div className="mt-auto">
            <WidgetStat
              value={displayWeight(latest.weightKg, unit).toFixed(1)}
              unit={unit}
              sub={change == null ? 'First entry' : `${change > 0 ? '+' : ''}${change.toFixed(1)} ${unit} since last`}
            />
          </div>
        </>
      ) : (
        <div className="mt-auto">
          <WidgetStat value="—" sub="Tap to log your weight" />
        </div>
      )}
    </Widget>
  );
}
