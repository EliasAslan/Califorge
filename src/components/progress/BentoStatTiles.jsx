import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  countPersonalRecords,
  getBodyweightSeries,
  getTrainingHeatmap,
} from '@/lib/trainingLogic';

// Minimal KPI tile: 1 label, 1 big number, 1 optional short hint.
// All detailed charts, calendars, and lists live inside the tile's bottom sheet.
function CompactTile({ label, onClick, className = '', children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`surface cf-press flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-4 sm:p-5 text-left ${className}`}
    >
      <div className="flex w-full items-center justify-between gap-1.5">
        <span className="cf-label truncate">{label}</span>
        <ChevronRight size={15} strokeWidth={1.5} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="mt-4">{children}</div>
    </button>
  );
}

// 1. Streak KPI tile (opens ActivitySheet)
export function StreakTile({ sessions, onClick, className = '' }) {
  const heatmap = useMemo(
    () => getTrainingHeatmap(sessions, { weeks: 14, programId: null }),
    [sessions],
  );

  return (
    <CompactTile label="Streak" onClick={onClick} className={className}>
      <p className="text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
        {heatmap.currentStreak}
        <span className="ml-1 text-[13px] font-medium tracking-normal text-muted-foreground">d</span>
      </p>
      <p className="mt-1.5 truncate text-[12px] text-muted-foreground tabular-nums">
        {heatmap.activeDays} active days
      </p>
    </CompactTile>
  );
}

// 2. Personal Records KPI tile (opens RecordsSheet)
export function RecordsTile({ sessions, onClick, className = '' }) {
  const count = useMemo(() => countPersonalRecords(sessions), [sessions]);

  return (
    <CompactTile label="Records" onClick={onClick} className={className}>
      <p className="text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
        {count}
      </p>
      <p className="mt-1.5 truncate text-[12px] text-muted-foreground">
        {count === 1 ? 'Personal best' : 'Personal bests'}
      </p>
    </CompactTile>
  );
}

// 3. Bodyweight KPI tile (opens BodyweightSheet)
export function BodyweightTile({ entries = [], unit = 'kg', onClick, className = '' }) {
  const { latest, delta } = useMemo(
    () => getBodyweightSeries(entries, { unit, range: '90d', windowSize: 5 }),
    [entries, unit],
  );

  return (
    <CompactTile label="Weight" onClick={onClick} className={className}>
      {latest ? (
        <>
          <p className="text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
            {latest.value.toFixed(1)}
            <span className="ml-1 text-[13px] font-medium tracking-normal text-muted-foreground">{unit}</span>
          </p>
          <p className="mt-1.5 truncate text-[12px] text-muted-foreground tabular-nums">
            {delta == null ? 'Logged' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit}`}
          </p>
        </>
      ) : (
        <>
          <p className="text-[1.75rem] font-semibold leading-none tracking-[-0.03em] text-foreground">—</p>
          <p className="mt-1.5 truncate text-[12px] text-muted-foreground">Tap to log</p>
        </>
      )}
    </CompactTile>
  );
}
