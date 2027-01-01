import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getCycleWeeks, formatDuration } from '@/lib/trainingLogic';
import { getWeeks } from '@/lib/programData';
import { haptic } from '@/lib/workoutFeedback';

const SHORT_PHASE_LABELS = {
  accumulation: 'Build',
  deload: 'Deload',
  intensification: 'Intensify',
  consolidation: 'Hold',
  comparison: 'Compare',
  test: 'Test',
};

// Unified training load chart switching cleanly between working Sets
// and Time trained, with a dashed cycle-average reference line and tappable weeks.
export default function TrainingLoadChart({
  sessions,
  currentWeek,
  programId,
  onWeekClick,
  onOpenDetail = null,
  selectedWeek = null,
  showPhaseBands = false,
  className = '',
}) {
  const [metric, setMetric] = useState('sets');
  const cycleWeeks = getCycleWeeks(sessions, currentWeek, programId);
  const weekDefs = getWeeks(programId);

  const items = cycleWeeks.map((w) => {
    const def = weekDefs.find((d) => d.week === w.week);
    const minutes = Math.round((w.durationSec || 0) / 60);
    return {
      week: w.week,
      phase: def?.phase || '',
      isCurrent: w.week === currentWeek,
      sets: w.sets || 0,
      durationSec: w.durationSec || 0,
      minutes,
      value: metric === 'sets' ? (w.sets || 0) : minutes,
    };
  });

  const activeItem = items.find((i) => i.week === (selectedWeek ?? currentWeek)) || items[0];
  const prevItem = items.find((i) => i.week === (activeItem?.week || 1) - 1) || null;
  const deltaPct = prevItem && prevItem.value > 0 && activeItem
    ? Math.round(((activeItem.value - prevItem.value) / prevItem.value) * 100)
    : null;

  const totalCycleSets = items.reduce((s, i) => s + i.sets, 0);
  const totalCycleSec = items.reduce((s, i) => s + i.durationSec, 0);
  const loggedWeeks = items.filter((i) => i.value > 0);
  const avgValue = loggedWeeks.length
    ? loggedWeeks.reduce((s, i) => s + i.value, 0) / loggedWeeks.length
    : 0;
  const maxVal = Math.max(metric === 'sets' ? 12 : 30, ...items.map((i) => i.value));
  const avgPct = avgValue > 0 ? Math.min(92, Math.max(10, (avgValue / maxVal) * 100)) : null;

  const headline = metric === 'sets'
    ? String(activeItem?.sets || 0)
    : (formatDuration(activeItem?.durationSec || 0) || '0m');
  const unitLabel = metric === 'sets' ? 'sets' : '';
  const cycleSummary = metric === 'sets'
    ? `${totalCycleSets} sets in cycle`
    : `${formatDuration(totalCycleSec) || '0m'} in cycle`;

  return (
    <section className={`surface flex w-full flex-col rounded-3xl p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="cf-label">{items.length}-week training load</p>
        {onOpenDetail && (
          <button
            type="button"
            onClick={onOpenDetail}
            className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            Cycle log <ChevronRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-2.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[2rem] font-semibold leading-none tracking-[-0.03em] tabular-nums">
              {headline}
            </span>
            {unitLabel && (
              <span className="text-[13px] font-medium text-muted-foreground">{unitLabel}</span>
            )}
          </div>
          <p className="mt-1.5 text-[12px] text-muted-foreground tabular-nums">
            Week {activeItem?.week || currentWeek}
            {deltaPct != null ? ` · ${deltaPct > 0 ? '+' : ''}${deltaPct}% vs W${prevItem.week}` : ''}
            {' · '}
            {cycleSummary}
          </p>
        </div>

        {/* Interactive segmented metric switch */}
        <div
          className="inline-flex shrink-0 items-center rounded-xl border border-border/80 bg-background/60 p-0.5"
          role="tablist"
          aria-label="Training load metric"
        >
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
                  haptic('selection');
                  setMetric(tab.id);
                }}
                className={`min-h-[32px] whitespace-nowrap rounded-lg px-3 text-[12px] font-medium transition-colors ${
                  on
                    ? 'border border-[var(--border-strong)] bg-card text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bar chart viewport with calm empty state when cycle has no sets yet */}
      {totalCycleSets === 0 && totalCycleSec === 0 ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border/80 bg-secondary/20 px-4 py-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Finish your first workout to populate weekly {metric === 'sets' ? 'sets' : 'time'} across this {items.length}-week block.
          </p>
          <div className="flex shrink-0 items-end gap-1" aria-hidden="true">
            {items.map((item) => (
              <span
                key={item.week}
                className="h-2 w-2 rounded-full"
                style={{
                  background: item.isCurrent ? 'var(--brand)' : 'hsl(var(--border))',
                  opacity: item.isCurrent ? 0.9 : 0.7,
                }}
              />
            ))}
          </div>
        </div>
      ) : (
      <div className="relative mt-5 h-[136px] w-full pt-4">
        <div className="pointer-events-none absolute inset-x-0 bottom-[24px] top-4 flex flex-col justify-between" aria-hidden="true">
          <span className="block border-t border-dashed border-border/50" />
          <span className="block border-t border-dashed border-border/35" />
          <span className="block border-t border-border/70" />
        </div>

        {avgPct != null && (
          <div
            className="pointer-events-none absolute inset-x-0 flex items-center"
            style={{ bottom: `calc(24px + (100% - 40px) * ${avgPct / 100})` }}
            aria-hidden="true"
          >
            <span className="block flex-1 border-t border-dashed" style={{ borderColor: 'color-mix(in srgb, var(--brand) 48%, transparent)' }} />
            <span className="ml-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              avg {metric === 'sets' ? Math.round(avgValue) : `${Math.round(avgValue)}m`}
            </span>
          </div>
        )}

        <div className="relative flex h-full items-end gap-2.5">
          {items.map((item) => {
            const heightPct = item.value > 0 ? Math.max(12, Math.round((item.value / maxVal) * 100)) : 0;
            const isSelected = selectedWeek != null ? item.week === selectedWeek : item.isCurrent;
            const labelVal = item.value > 0
              ? (metric === 'sets' ? String(item.sets) : `${item.minutes}m`)
              : '';
            const Tag = onWeekClick ? 'button' : 'div';
            return (
              <Tag
                key={item.week}
                type={onWeekClick ? 'button' : undefined}
                onClick={onWeekClick ? () => { haptic('selection'); onWeekClick(item.week); } : undefined}
                aria-label={`Week ${item.week}: ${labelVal || 'nothing logged'}`}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="flex w-full flex-1 flex-col items-center justify-end gap-1">
                  <span
                    className={`text-[11px] font-medium tabular-nums leading-none transition-colors ${
                      isSelected ? 'text-foreground' : 'text-muted-foreground'
                    }`}
                  >
                    {labelVal}
                  </span>
                  <span
                    className="w-full max-w-[24px] rounded-t-md rounded-b-[4px] transition-colors duration-200"
                    style={{
                      height: item.value > 0 ? `${heightPct}%` : '4px',
                      background: isSelected
                        ? 'var(--brand)'
                        : item.value > 0
                          ? 'hsl(var(--foreground) / 0.24)'
                          : 'hsl(var(--border))',
                    }}
                  />
                </span>
                <span
                  className={`text-[11px] font-medium tabular-nums leading-none ${
                    isSelected ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  W{item.week}
                </span>
              </Tag>
            );
          })}
        </div>
      </div>
      )}

      {showPhaseBands && items.length > 0 && (
        <div
          className="mt-2.5 grid gap-x-2 pt-1 text-center"
          style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
        >
          {/* Consecutive weeks of the same phase share one band with concise labels. */}
          {items.reduce((groups, item) => {
            const last = groups[groups.length - 1];
            if (last && last.phase === item.phase) last.span += 1;
            else groups.push({ phase: item.phase, week: item.week, span: 1 });
            return groups;
          }, []).map((group) => {
            const displayLabel = group.span <= 2
              ? (SHORT_PHASE_LABELS[group.phase] || group.phase || '')
              : (group.phase || '');
            return (
              <span
                key={group.week}
                style={{ gridColumn: `span ${group.span} / span ${group.span}` }}
                className={`min-w-0 border-t border-border pt-1.5 text-[11px] font-medium capitalize text-muted-foreground ${
                  group.span === 1 ? 'overflow-visible whitespace-nowrap' : 'truncate'
                }`}
                title={group.phase}
              >
                {displayLabel}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}
