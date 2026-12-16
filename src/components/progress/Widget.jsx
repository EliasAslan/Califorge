import React from 'react';
import { ChevronRight } from 'lucide-react';

// Shared shell for every Progress tile: one small label top-left, a quiet
// chevron when the tile opens a detail view, content below. Tiles in a row
// stretch to the same height through the parent grid.
export default function Widget({ label, meta, onClick, className = '', children }) {
  const interactive = typeof onClick === 'function';
  const Tag = interactive ? 'button' : 'section';
  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={`surface flex h-full min-h-[168px] w-full min-w-0 flex-col overflow-hidden rounded-3xl p-4 text-left ${interactive ? 'apex-press' : ''} ${className}`}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="apex-label truncate">{label}</span>
        {meta ?? (interactive && <ChevronRight size={16} strokeWidth={1.5} className="shrink-0 text-muted-foreground" aria-hidden="true" />)}
      </div>
      {children}
    </Tag>
  );
}

// The headline number of a tile, with an optional unit and one line of context.
export function WidgetStat({ value, unit, sub, size = 'lg' }) {
  return (
    <div className="min-w-0">
      <p className={`font-semibold leading-none tracking-[-0.03em] tabular-nums ${size === 'lg' ? 'text-[2rem]' : 'text-[1.45rem]'}`}>
        {value}
        {unit && <span className="ml-1 text-[13px] font-medium tracking-normal text-muted-foreground">{unit}</span>}
      </p>
      {sub && <p className="mt-1.5 truncate text-[12px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

// Eight thin weekly bars: neutral history, accent for the current week.
export function WeekBars({ values, currentWeek, onWeekClick, format = (value) => value }) {
  const max = Math.max(1, ...values.map((item) => item.value));
  return (
    <div className="mt-auto flex h-[84px] items-end gap-2 pt-3">
      {values.map((item) => {
        const isCurrent = item.week === currentWeek;
        const height = item.value ? Math.max(8, Math.round((item.value / max) * 100)) : 0;
        const Tag = onWeekClick ? 'button' : 'div';
        return (
          <Tag
            key={item.week}
            type={onWeekClick ? 'button' : undefined}
            onClick={onWeekClick ? () => onWeekClick(item.week) : undefined}
            aria-label={onWeekClick ? `Week ${item.week}: ${format(item.value) || 'nothing logged'}` : undefined}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
          >
            <span className="relative flex w-full flex-1 items-end justify-center">
              <span
                className="w-full max-w-[10px] rounded-full"
                style={{
                  height: item.value ? `${height}%` : '3px',
                  background: isCurrent ? 'var(--brand)' : item.value ? 'hsl(var(--foreground) / 0.22)' : 'hsl(var(--border))',
                }}
              />
            </span>
            <span className={`text-[11px] font-medium tabular-nums ${isCurrent ? 'text-foreground' : 'text-muted-foreground'}`}>{item.week}</span>
          </Tag>
        );
      })}
    </div>
  );
}
