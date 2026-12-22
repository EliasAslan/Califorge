import React, { useState } from 'react';

const INTENSITY_STYLES = [
  'hsl(var(--border) / 0.65)',
  'color-mix(in srgb, var(--brand) 34%, hsl(var(--border)))',
  'color-mix(in srgb, var(--brand) 66%, hsl(var(--border)))',
  'var(--brand)',
];

const LEGEND_LABELS = ['Rest', 'Light', 'Moderate', 'Full'];
const DAY_LABELS = ['M', '', 'W', '', 'F', '', ''];

function formatCellSummary(cell) {
  const dateText = cell.date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  if (cell.sets <= 0) {
    return `${dateText} · Rest day (no completed sets)`;
  }
  const mins = cell.durationSec > 0 ? ` · ${Math.max(1, Math.round(cell.durationSec / 60))} min` : '';
  const wk = `${cell.workouts} ${cell.workouts === 1 ? 'workout' : 'workouts'}`;
  const st = `${cell.sets} ${cell.sets === 1 ? 'set' : 'sets'}`;
  return `${dateText} · ${wk} · ${st}${mins}`;
}

// Multi-week Monday-aligned training intensity heatmap grid with optional
// interactive day inspection so touch and keyboard users can read exact counts.
export default function ActivityHeatmap({
  heatmap,
  showDayLabels = false,
  showLegend = false,
  interactive = false,
  cellSize = 'sm',
  className = '',
}) {
  const weeks = heatmap?.weeks || [];
  const gapClass = cellSize === 'md' ? 'gap-1.5' : 'gap-1';
  const radiusClass = cellSize === 'md' ? 'rounded-[4px]' : 'rounded-[3px]';
  const [selectedCell, setSelectedCell] = useState(null);

  return (
    <div className={className}>
      <div className="flex items-stretch gap-2">
        {showDayLabels && (
          <div className={`grid grid-rows-7 ${gapClass} py-[1px] text-[11px] font-medium text-muted-foreground`} aria-hidden="true">
            {DAY_LABELS.map((label, i) => (
              <span key={i} className="flex items-center leading-none">
                {label}
              </span>
            ))}
          </div>
        )}

        <div
          className={`grid flex-1 ${gapClass}`}
          style={{ gridTemplateColumns: `repeat(${Math.max(1, weeks.length)}, minmax(0, 1fr))` }}
          role={interactive ? 'group' : 'img'}
          aria-label={`${heatmap?.activeDays || 0} active training days over the last ${weeks.length} weeks`}
        >
          {weeks.map((col, wi) => (
            <div key={wi} className={`grid grid-rows-7 ${gapClass}`}>
              {col.map((cell) => {
                const bg = cell.isFuture
                  ? 'transparent'
                  : INTENSITY_STYLES[cell.intensity] || INTENSITY_STYLES[0];
                const summary = cell.isFuture ? '' : formatCellSummary(cell);
                const isSelected = interactive && selectedCell?.dateKey === cell.dateKey;

                if (interactive && !cell.isFuture) {
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      title={summary}
                      aria-label={summary}
                      aria-pressed={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCell((prev) => (prev?.dateKey === cell.dateKey ? null : cell));
                      }}
                      className={`aspect-square w-full ${radiusClass} transition-transform duration-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand)]`}
                      style={{
                        background: bg,
                        boxShadow: isSelected
                          ? '0 0 0 1.5px hsl(var(--background)), 0 0 0 3px var(--brand)'
                          : cell.isToday
                            ? 'inset 0 0 0 1.5px hsl(var(--foreground))'
                            : undefined,
                      }}
                    />
                  );
                }

                return (
                  <span
                    key={cell.dateKey}
                    title={summary}
                    className={`aspect-square w-full ${radiusClass}`}
                    style={{
                      background: bg,
                      opacity: cell.isFuture ? 0 : 1,
                      boxShadow: cell.isToday ? 'inset 0 0 0 1.5px hsl(var(--foreground))' : undefined,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {interactive && (
        <p className="mt-3 min-h-[1.25rem] text-xs text-muted-foreground tabular-nums">
          {selectedCell
            ? formatCellSummary(selectedCell)
            : (heatmap?.totalSessions || 0) === 0
              ? 'Complete a workout with at least 1 logged set to light up your calendar.'
              : 'Tap any day to see workouts and sets. Any day with 1+ completed set counts.'}
        </p>
      )}

      {showLegend && (
        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[11px] font-medium text-muted-foreground">
          {INTENSITY_STYLES.map((color, i) => (
            <span key={LEGEND_LABELS[i]} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px]"
                style={{ background: color }}
                aria-hidden="true"
              />
              <span>{LEGEND_LABELS[i]}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
