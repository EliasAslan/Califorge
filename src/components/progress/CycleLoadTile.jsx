import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  formatDuration,
  getCycleWeeks,
  getProgramDurationWeeks,
} from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';

// Calm Hero Bento Tile: one big figure, one toggle, and 8 clean bars.
// Gridlines, average overlays, per-bar numbers, and phase bands are intentionally
// omitted to keep the visual load effortless; tap any week to inspect in a sheet.
export default function CycleLoadTile({
  sessions,
  currentWeek,
  programId,
  phase,
  onSelectWeek,
  className = '',
}) {
  const [metric, setMetric] = useState('sets');
  const totalWeeks = getProgramDurationWeeks(programId);
  const cycleWeeks = useMemo(
    () => getCycleWeeks(sessions, currentWeek, programId),
    [sessions, currentWeek, programId],
  );

  const items = useMemo(
    () =>
      cycleWeeks.map((w) => {
        const minutes = Math.round((w.durationSec || 0) / 60);
        return {
          week: w.week,
          isCurrent: w.week === currentWeek,
          sets: w.sets || 0,
          durationSec: w.durationSec || 0,
          minutes,
          value: metric === 'sets' ? (w.sets || 0) : minutes,
        };
      }),
    [cycleWeeks, currentWeek, metric],
  );

  const activeItem = items.find((i) => i.week === currentWeek) || items[0];
  const prevItem = items.find((i) => i.week === (activeItem?.week || 1) - 1) || null;
  const deltaPct =
    prevItem && prevItem.value > 0 && activeItem
      ? Math.round(((activeItem.value - prevItem.value) / prevItem.value) * 100)
      : null;

  const totalCycleSets = items.reduce((sum, i) => sum + i.sets, 0);
  const totalCycleSec = items.reduce((sum, i) => sum + i.durationSec, 0);
  const maxVal = Math.max(metric === 'sets' ? 12 : 30, ...items.map((i) => i.value));

  const headline =
    metric === 'sets'
      ? String(activeItem?.sets || 0)
      : formatDuration(activeItem?.durationSec || 0) || '0m';

  return (
    <section className={`surface flex w-full flex-col justify-between rounded-3xl p-6 ${className}`}>
      {/* Quiet header + Sets/Time pill */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            haptic('selection');
            onSelectWeek?.(currentWeek);
          }}
          className="group inline-flex min-w-0 items-center gap-1 text-left"
        >
          <span className="cf-label truncate">
            Week {currentWeek} of {totalWeeks} · {phase.label}
          </span>
          <ChevronRight
            size={15}
            strokeWidth={1.5}
            className="shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
            aria-hidden="true"
          />
        </button>

        <div
          className="relative grid shrink-0 grid-cols-2 rounded-xl bg-secondary/70 p-0.5"
          role="tablist"
          aria-label="Training load metric"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-[10px] bg-card transition-transform duration-200"
            style={{
              transform: metric === 'time' ? 'translateX(100%)' : 'translateX(0%)',
              transitionTimingFunction: 'var(--ease-editorial)',
            }}
          />
          {[
            { id: 'sets', label: 'Sets' },
            { id: 'time', label: 'Time' },
          ].map((tab) => {
            const on = metric === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  if (metric !== tab.id) {
                    haptic('selection');
                    setMetric(tab.id);
                  }
                }}
                className={`relative z-10 min-h-[28px] min-w-[52px] px-2.5 text-[12px] font-medium transition-colors ${
                  on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Single clear headline figure */}
      <div className="mt-5">
        <div className="flex items-baseline gap-2">
          <span className="text-[2.5rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
            {headline}
          </span>
          {metric === 'sets' && (
            <span className="text-[14px] font-medium text-muted-foreground">sets this week</span>
          )}
        </div>
        {deltaPct != null && (
          <p className="mt-1.5 text-[12px] text-muted-foreground tabular-nums">
            {deltaPct > 0 ? '+' : ''}{deltaPct}% vs Week {prevItem.week}
          </p>
        )}
      </div>

      {/* Clean, uncluttered 8-week bar chart */}
      {totalCycleSets === 0 && totalCycleSec === 0 ? (
        <div className="mt-7 rounded-2xl bg-secondary/35 px-4 py-4">
          <p className="text-[13px] text-muted-foreground">
            Finish your first workout to see weekly {metric === 'sets' ? 'sets' : 'time'} here.
          </p>
        </div>
      ) : (
        <div className="mt-7 flex h-[116px] items-end gap-2.5">
          {items.map((item) => {
            const ratio = item.value > 0 ? Math.max(0.14, item.value / maxVal) : 0.05;
            const labelVal =
              item.value > 0
                ? metric === 'sets'
                  ? `${item.sets} sets`
                  : `${item.minutes} min`
                : 'nothing logged';
            return (
              <button
                key={item.week}
                type="button"
                onClick={() => {
                  haptic('selection');
                  onSelectWeek?.(item.week);
                }}
                aria-label={`Week ${item.week}: ${labelVal}`}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 rounded-lg focus-visible:outline focus-visible:outline-2"
              >
                <span className="relative flex w-full flex-1 items-end justify-center">
                  <span
                    className="h-full w-full max-w-[28px] origin-bottom rounded-lg transition-transform duration-300"
                    style={{
                      transform: `scaleY(${ratio})`,
                      transitionTimingFunction: 'var(--ease-editorial)',
                      background: item.isCurrent
                        ? 'var(--brand)'
                        : item.value > 0
                          ? 'hsl(var(--foreground) / 0.18)'
                          : 'hsl(var(--border) / 0.8)',
                    }}
                  />
                </span>
                <span
                  className={`text-[11px] font-medium leading-none tabular-nums transition-colors ${
                    item.isCurrent
                      ? 'text-foreground'
                      : 'text-muted-foreground group-hover:text-foreground'
                  }`}
                >
                  W{item.week}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
