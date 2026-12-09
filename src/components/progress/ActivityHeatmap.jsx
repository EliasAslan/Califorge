import React from 'react';

const INTENSITY_STYLES = [
  'hsl(var(--border) / 0.65)',
  'color-mix(in srgb, var(--brand) 32%, hsl(var(--border)))',
  'color-mix(in srgb, var(--brand) 64%, hsl(var(--border)))',
  'var(--brand)',
];

const DAY_LABELS = ['M', '', 'W', '', 'F', '', ''];

// Multi-week Monday-aligned training intensity heatmap grid.
export default function ActivityHeatmap({
  heatmap,
  showDayLabels = false,
  showLegend = false,
  cellSize = 'sm',
  className = '',
}) {
  const weeks = heatmap?.weeks || [];
  const gapClass = cellSize === 'md' ? 'gap-1.5' : 'gap-1';
  const radiusClass = cellSize === 'md' ? 'rounded-[4px]' : 'rounded-[3px]';

  return (
    <div className={className}>
      <div className="flex items-stretch gap-2">
        {showDayLabels && (
          <div className={`grid grid-rows-7 ${gapClass} py-[1px] text-[9.5px] font-semibold text-muted-foreground`} aria-hidden="true">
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
          role="img"
          aria-label={`${heatmap?.activeDays || 0} active training days over the last ${weeks.length} weeks`}
        >
          {weeks.map((col, wi) => (
            <div key={wi} className={`grid grid-rows-7 ${gapClass}`}>
              {col.map((cell) => {
                const bg = cell.isFuture
                  ? 'transparent'
                  : INTENSITY_STYLES[cell.intensity] || INTENSITY_STYLES[0];
                const title = cell.isFuture
                  ? ''
                  : `${cell.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${cell.sets} ${cell.sets === 1 ? 'set' : 'sets'}`;
                return (
                  <span
                    key={cell.dateKey}
                    title={title}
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

      {showLegend && (
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] font-medium text-muted-foreground">
          <span>Rest</span>
          {INTENSITY_STYLES.map((color, i) => (
            <span
              key={i}
              className="h-2.5 w-2.5 rounded-[3px]"
              style={{ background: color }}
              aria-hidden="true"
            />
          ))}
          <span>Peak</span>
        </div>
      )}
    </div>
  );
}
