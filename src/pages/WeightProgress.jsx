import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { loadSettings, saveSettings } from '@/lib/storage';
import {
  useBodyweightEntries, useCreateBodyweightEntry, useDeleteBodyweightEntry,
} from '@/hooks/useTrainingData';
import { getBodyweightSeries } from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';
import BodyweightAreaChart from '@/components/progress/BodyweightAreaChart';
import WeightWheelSheet from '@/components/workout/WeightWheelSheet';
import ConfirmSheet from '@/components/ConfirmSheet';
import { BackButton, DataErrorBanner, DataLoadingCard } from '@/components/DataState';
import { toast } from '@/components/ui/use-toast';

const toDisplay = (kg, unit) => (unit === 'lb' ? kg * 2.2046226218 : kg);
const toKg = (value, unit) => (unit === 'lb' ? value / 2.2046226218 : value);

const RANGES = [
  { id: '30d', label: '30d' },
  { id: '90d', label: '90d' },
  { id: 'all', label: 'All' },
];

export default function WeightProgress() {
  const [, setSettingsTick] = useState(0);
  const { data: entries = [], isLoading, isError, error, refetch } = useBodyweightEntries();
  const { mutateAsync: createEntry } = useCreateBodyweightEntry();
  const { mutateAsync: deleteEntry, isPending: deleting } = useDeleteBodyweightEntry();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [range, setRange] = useState('90d');
  const [pendingDelete, setPendingDelete] = useState(null);

  useEffect(() => {
    const onSettings = () => setSettingsTick((t) => t + 1);
    window.addEventListener('califorge:settings-changed', onSettings);
    return () => window.removeEventListener('califorge:settings-changed', onSettings);
  }, []);

  const unit = loadSettings().units || 'kg';
  const allSeries = useMemo(() => getBodyweightSeries(entries, { unit, range: 'all', windowSize: 5 }), [entries, unit]);
  const ranged = useMemo(() => getBodyweightSeries(entries, { unit, range, windowSize: 5 }), [entries, unit, range]);
  const storedBw = Number(loadSettings().bodyweight);
  const currentValue = allSeries.latest
    ? allSeries.latest.value
    : (Number.isFinite(storedBw) && storedBw > 0 ? storedBw : null);

  const save = async (value) => {
    await createEntry({
      weightKg: toKg(value, unit),
      date: new Date().toISOString(),
      source: 'manual',
    });
    saveSettings({ ...loadSettings(), bodyweight: Number(value.toFixed(1)) });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteEntry(pendingDelete.id);
      toast({ title: 'Weigh-in deleted' });
      setPendingDelete(null);
    } catch (err) {
      toast({
        title: 'Could not delete weigh-in',
        description: err?.message || 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const historyRows = [...entries]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 24);

  return (
    <div className="cf-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackButton fallback="/progress" label="Progress" />

      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-[-0.03em]">Bodyweight</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Stored locally on this device · smoothed 5-entry trend.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="cf-press inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-foreground px-3.5 text-xs font-bold text-background"
        >
          <Plus size={15} /> Log weight
        </button>
      </header>

      {isError && (
        <DataErrorBanner error={error} onRetry={refetch} className="mt-5" />
      )}

      {isLoading && entries.length === 0 ? (
        <DataLoadingCard label="Loading bodyweight entries…" className="mt-5" />
      ) : (
        <>
          {/* Hero Latest Reading + Range Bounds */}
          <section className="surface mt-5 rounded-3xl p-5">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="cf-label">Latest weigh-in</p>
                <p className="mt-2 text-[2.4rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
                  {allSeries.latest ? allSeries.latest.value.toFixed(1) : '—'}
                  <span className="ml-1.5 text-base font-semibold text-muted-foreground">{unit}</span>
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  {allSeries.latest
                    ? `${new Date(allSeries.latest.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}${allSeries.delta != null ? ` · ${allSeries.delta > 0 ? '+' : ''}${allSeries.delta.toFixed(1)} ${unit} vs prev` : ''}`
                    : 'No entries logged yet'}
                </p>
              </div>
            </div>

            {ranged.points.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
                <div>
                  <p className="text-[15px] font-extrabold tabular-nums">{ranged.min?.toFixed(1)} {unit}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Low ({range})</p>
                </div>
                <div>
                  <p className="text-[15px] font-extrabold tabular-nums">{ranged.mean?.toFixed(1)} {unit}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Average</p>
                </div>
                <div>
                  <p className="text-[15px] font-extrabold tabular-nums">{ranged.max?.toFixed(1)} {unit}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">High ({range})</p>
                </div>
              </div>
            )}
          </section>

          {/* Area + Moving Average Trend Chart */}
          <section className="surface mt-3.5 rounded-3xl p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="cf-label">Trend curve</p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {ranged.points.length} {ranged.points.length === 1 ? 'entry' : 'entries'} · solid line = 5-log average
                </p>
              </div>

              <div
                className="inline-flex items-center rounded-xl border border-border/80 bg-background/60 p-0.5"
                role="tablist"
                aria-label="Bodyweight timeframe"
              >
                {RANGES.map((r) => {
                  const active = range === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => { haptic('selection'); setRange(r.id); }}
                      className={`min-h-[30px] rounded-[9px] px-2.5 text-[11.5px] font-bold transition-colors ${
                        active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {ranged.points.length > 1 ? (
              <div className="mt-4">
                <BodyweightAreaChart points={ranged.points} unit={unit} />
              </div>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-border/80 px-4 py-7 text-center text-xs text-muted-foreground">
                Log at least two days in this window to draw your smoothed trend curve.
              </p>
            )}
          </section>

          {/* Weigh-in History */}
          <h2 className="mt-6 mb-2.5 text-sm font-bold text-muted-foreground">Weigh-in history</h2>
          {historyRows.length > 0 ? (
            <div className="surface divide-y divide-border/60 rounded-3xl px-4">
              {historyRows.map((entry, idx) => {
                const val = toDisplay(entry.weightKg, unit);
                const prev = historyRows[idx + 1] ? toDisplay(historyRows[idx + 1].weightKg, unit) : null;
                const diff = prev != null ? val - prev : null;
                const dateLabel = new Date(entry.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
                return (
                  <div key={entry.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-xs font-medium text-muted-foreground">{dateLabel}</span>
                    <div className="flex items-center gap-2 tabular-nums">
                      {diff != null && Math.abs(diff) >= 0.05 && (
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          {diff > 0 ? '+' : ''}{diff.toFixed(1)}
                        </span>
                      )}
                      <span className="text-sm font-extrabold text-foreground">
                        {val.toFixed(1)} {unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ id: entry.id, label: `${val.toFixed(1)} ${unit}`, dateLabel })}
                        aria-label={`Delete weigh-in from ${dateLabel}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="surface rounded-2xl p-6 text-center text-xs text-muted-foreground">
              Your weigh-ins will appear here once logged.
            </div>
          )}
        </>
      )}

      <WeightWheelSheet open={sheetOpen} onOpenChange={setSheetOpen} value={currentValue} unit={unit} onCommit={save} />
      <ConfirmSheet
        open={Boolean(pendingDelete)}
        title="Delete weigh-in?"
        description={pendingDelete ? `Remove ${pendingDelete.label} from ${pendingDelete.dateLabel}? This cannot be undone.` : ''}
        confirmLabel="Delete entry"
        destructive
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
