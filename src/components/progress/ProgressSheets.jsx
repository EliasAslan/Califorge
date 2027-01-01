import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { CATEGORIES, getWeeks } from '@/lib/programData';
import {
  formatDuration,
  getAllPersonalRecords,
  getBodyweightSeries,
  getCurrentCycleSessions,
  getCycleConsistency,
  getCycleWeeks,
  getPhaseForWeek,
  getProgramDurationWeeks,
  getTrainingHeatmap,
  getWeekSessions,
} from '@/lib/trainingLogic';
import { loadSettings, saveSettings } from '@/lib/storage';
import { useCreateBodyweightEntry, useDeleteBodyweightEntry } from '@/hooks/useTrainingData';
import { haptic } from '@/lib/workoutFeedback';
import ActivityHeatmap from '@/components/progress/ActivityHeatmap';
import BodyweightAreaChart from '@/components/progress/BodyweightAreaChart';
import ProgressSheet from '@/components/progress/ProgressSheet';
import WeightWheelSheet from '@/components/workout/WeightWheelSheet';
import { toast } from '@/components/ui/use-toast';

const countDoneSets = (session) =>
  (session?.exercises || []).reduce(
    (n, ex) => n + (ex?.sets || []).filter((s) => s?.completed && !s?.skipped).length,
    0,
  );

// ── 1. Cycle & Week Inspection Sheet ─────────────────────────────────────────
export function CycleWeekSheet({
  open,
  onOpenChange,
  sessions,
  currentWeek,
  programId,
  initialWeek,
  onSelectSession,
}) {
  const totalWeeks = getProgramDurationWeeks(programId);
  const [selectedWeek, setSelectedWeek] = useState(initialWeek || currentWeek);

  useEffect(() => {
    if (open) {
      setSelectedWeek(initialWeek || currentWeek);
    }
  }, [open, initialWeek, currentWeek]);

  const cycleWeeks = useMemo(
    () => getCycleWeeks(sessions, currentWeek, programId),
    [sessions, currentWeek, programId],
  );
  const cycleSessions = useMemo(
    () => getCurrentCycleSessions(sessions, programId),
    [sessions, programId],
  );
  const weekDefs = getWeeks(programId);
  const activeWeekData = cycleWeeks.find((w) => w.week === selectedWeek) || cycleWeeks[0];
  const weekMeta = weekDefs.find((w) => w.week === selectedWeek);
  const phase = getPhaseForWeek(selectedWeek, programId);
  const weekSessions = useMemo(
    () => getWeekSessions(cycleSessions, selectedWeek),
    [cycleSessions, selectedWeek],
  );

  return (
    <ProgressSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Week ${selectedWeek} of ${totalWeeks}`}
      subtitle={`${weekMeta?.phase || phase.label} · ${activeWeekData?.workouts || 0} workouts · ${activeWeekData?.sets || 0} sets`}
    >
      {/* Week switcher strip */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Select cycle week">
        {cycleWeeks.map((w) => {
          const active = w.week === selectedWeek;
          return (
            <button
              key={w.week}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                haptic('selection');
                setSelectedWeek(w.week);
              }}
              className={`cf-press min-h-[36px] shrink-0 rounded-xl px-3 text-[12px] font-medium tabular-nums transition-colors ${
                active
                  ? 'bg-foreground text-background'
                  : 'bg-secondary/70 text-muted-foreground hover:text-foreground'
              }`}
            >
              W{w.week}
            </button>
          );
        })}
      </div>

      {/* Summary trio */}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-secondary/50 p-3.5">
        <div>
          <p className="text-[12px] text-muted-foreground">Workouts</p>
          <p className="mt-1 text-[1.25rem] font-semibold leading-none tabular-nums text-foreground">
            {activeWeekData?.workouts || 0}
          </p>
        </div>
        <div>
          <p className="text-[12px] text-muted-foreground">Working sets</p>
          <p className="mt-1 text-[1.25rem] font-semibold leading-none tabular-nums text-foreground">
            {activeWeekData?.sets || 0}
          </p>
        </div>
        <div>
          <p className="text-[12px] text-muted-foreground">Time</p>
          <p className="mt-1 text-[1.25rem] font-semibold leading-none tabular-nums text-foreground">
            {formatDuration(activeWeekData?.durationSec || 0) || '0m'}
          </p>
        </div>
      </div>

      {/* Logged sessions for this week */}
      <div className="mt-5">
        <p className="cf-label mb-2">Logged sessions</p>
        {weekSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/80 px-4 py-5 text-center">
            <p className="text-[13px] text-muted-foreground">
              No workouts logged for Week {selectedWeek} yet
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60 rounded-2xl bg-secondary/35">
            {weekSessions.map((session) => {
              const sets = countDoneSets(session);
              const dt = new Date(session.date || session.finishedAt || session.startedAt || 0);
              const dateLabel = Number.isFinite(dt.getTime())
                ? dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
                : '';
              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => {
                    haptic('selection');
                    onOpenChange(false);
                    onSelectSession?.(session.id);
                  }}
                  className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-foreground">
                      {session.workoutName || 'Workout'}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground tabular-nums">
                      {dateLabel} · {sets} {sets === 1 ? 'set' : 'sets'}
                      {session.durationSec ? ` · ${formatDuration(session.durationSec)}` : ''}
                    </p>
                  </div>
                  <ChevronRight size={16} strokeWidth={1.5} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </ProgressSheet>
  );
}

// ── 2. Activity & Consistency Sheet ──────────────────────────────────────────
export function ActivitySheet({ open, onOpenChange, sessions, currentWeek, programId }) {
  const consistency = useMemo(
    () => getCycleConsistency(sessions, currentWeek, programId),
    [sessions, currentWeek, programId],
  );
  const heatmap = useMemo(
    () => getTrainingHeatmap(sessions, { weeks: 16, programId: null }),
    [sessions],
  );

  return (
    <ProgressSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Activity & consistency"
      subtitle={`${heatmap.activeDays} active days over the last 16 weeks`}
    >
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary/50 p-3.5">
        <div>
          <p className="text-[12px] text-muted-foreground">Current</p>
          <p className="mt-1 text-[1.25rem] font-semibold leading-none tabular-nums text-foreground">
            {heatmap.currentStreak}d
          </p>
        </div>
        <div>
          <p className="text-[12px] text-muted-foreground">Best streak</p>
          <p className="mt-1 text-[1.25rem] font-semibold leading-none tabular-nums text-foreground">
            {heatmap.longestStreak}d
          </p>
        </div>
        <div>
          <p className="text-[12px] text-muted-foreground">Cycle rate</p>
          <p className="mt-1 text-[1.25rem] font-semibold leading-none tabular-nums text-foreground">
            {consistency.percent}%
          </p>
        </div>
      </div>

      <div className="mt-5">
        <p className="cf-label mb-3">16-week calendar</p>
        <ActivityHeatmap heatmap={heatmap} showDayLabels showLegend interactive cellSize="md" />
      </div>

      {consistency.byWeek.length > 0 && (
        <div className="mt-5">
          <p className="cf-label mb-2">Cycle adherence</p>
          <div className="divide-y divide-border/60 rounded-2xl bg-secondary/35 px-4">
            {consistency.byWeek.map((w) => {
              const pct = w.planned ? Math.min(100, Math.round((w.completed / w.planned) * 100)) : 0;
              const isCurrent = w.week === currentWeek;
              return (
                <div key={w.week} className="flex items-center gap-3 py-2.5">
                  <span
                    className="w-7 text-[12px] font-medium tabular-nums"
                    style={{ color: isCurrent ? 'var(--brand)' : 'hsl(var(--muted-foreground))' }}
                  >
                    W{w.week}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border/80">
                    <div
                      className="h-full origin-left rounded-full transition-transform duration-300"
                      style={{
                        transform: `scaleX(${pct / 100})`,
                        background: isCurrent ? 'var(--brand)' : 'hsl(var(--foreground) / 0.55)',
                      }}
                    />
                  </div>
                  <span className="w-10 text-right text-[12px] font-medium tabular-nums text-muted-foreground">
                    {w.completed}/{w.planned}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ProgressSheet>
  );
}

// ── 3. Personal Records Sheet ────────────────────────────────────────────────
const PR_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'core', label: 'Core' },
  { id: 'skill', label: 'Skill' },
];

export function RecordsSheet({ open, onOpenChange, sessions, onSelectExercise }) {
  const [filter, setFilter] = useState('all');
  const records = useMemo(() => getAllPersonalRecords(sessions), [sessions]);
  const filtered = filter === 'all'
    ? records
    : records.filter((pr) => pr.category === filter);

  return (
    <ProgressSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Personal records"
      subtitle={`${records.length} tracked ${records.length === 1 ? 'movement' : 'movements'}`}
    >
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filter records">
        {PR_FILTERS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                haptic('selection');
                setFilter(tab.id);
              }}
              className={`cf-press min-h-[36px] shrink-0 rounded-xl px-3 text-[12px] font-medium transition-colors ${
                active
                  ? 'bg-foreground text-background'
                  : 'bg-secondary/70 text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-border/80 px-4 py-6 text-center">
          <p className="text-[13px] text-muted-foreground">
            {records.length === 0
              ? 'Complete a workout to record your first personal best'
              : 'No records logged in this category yet'}
          </p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-border/60 rounded-2xl bg-secondary/35">
          {filtered.map((pr) => {
            const cat = CATEGORIES[pr.category];
            const dateText = pr.record?.date
              ? new Date(pr.record.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
              : '';
            return (
              <button
                key={pr.exerciseId}
                type="button"
                onClick={() => {
                  haptic('selection');
                  onOpenChange(false);
                  onSelectExercise?.(pr.exerciseId);
                }}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {cat && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: cat.color }}
                        aria-hidden="true"
                      />
                    )}
                    <p className="truncate text-[14px] font-medium text-foreground">{pr.name}</p>
                  </div>
                  {dateText && (
                    <p className="mt-0.5 pl-4 text-[12px] text-muted-foreground">{dateText}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[14px] font-semibold tabular-nums" style={{ color: 'var(--brand)' }}>
                    {pr.record.label}
                  </span>
                  <ChevronRight size={16} strokeWidth={1.5} className="text-muted-foreground" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </ProgressSheet>
  );
}

// ── 4. Bodyweight Sheet (with inline Wheel Logger) ───────────────────────────
const toKg = (value, unit) => (unit === 'lb' ? value / 2.2046226218 : value);
const toDisplay = (kg, unit) => (unit === 'lb' ? kg * 2.2046226218 : kg);

const BW_RANGES = [
  { id: '30d', label: '30d' },
  { id: '90d', label: '90d' },
  { id: 'all', label: 'All' },
];

export function BodyweightSheet({ open, onOpenChange, entries = [], unit = 'kg' }) {
  const [range, setRange] = useState('90d');
  const [wheelOpen, setWheelOpen] = useState(false);
  const { mutateAsync: createEntry } = useCreateBodyweightEntry();
  const { mutateAsync: deleteEntry, isPending: deleting } = useDeleteBodyweightEntry();

  const allSeries = useMemo(
    () => getBodyweightSeries(entries, { unit, range: 'all', windowSize: 5 }),
    [entries, unit],
  );
  const ranged = useMemo(
    () => getBodyweightSeries(entries, { unit, range, windowSize: 5 }),
    [entries, unit, range],
  );
  const storedBw = Number(loadSettings().bodyweight);
  const currentValue = allSeries.latest
    ? allSeries.latest.value
    : (Number.isFinite(storedBw) && storedBw > 0 ? storedBw : null);

  const historyRows = useMemo(
    () => [...entries].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 15),
    [entries],
  );

  const handleSave = async (value) => {
    await createEntry({
      weightKg: toKg(value, unit),
      date: new Date().toISOString(),
      source: 'manual',
    });
    saveSettings({ ...loadSettings(), bodyweight: Number(value.toFixed(1)) });
    toast({ title: `Logged ${value.toFixed(1)} ${unit}` });
  };

  const handleDelete = async (id) => {
    try {
      await deleteEntry(id);
      toast({ title: 'Weigh-in deleted' });
    } catch (err) {
      toast({
        title: 'Could not delete weigh-in',
        description: err?.message || 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <>
      <ProgressSheet
        open={open}
        onOpenChange={onOpenChange}
        title="Bodyweight"
        subtitle={
          allSeries.latest
            ? `${allSeries.latest.value.toFixed(1)} ${unit}${allSeries.delta != null ? ` · ${allSeries.delta > 0 ? '+' : ''}${allSeries.delta.toFixed(1)} ${unit} vs prev` : ''}`
            : 'No weigh-ins logged yet'
        }
        footer={
          <button
            type="button"
            onClick={() => {
              haptic('selection');
              setWheelOpen(true);
            }}
            className="cf-press inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-foreground px-4 text-[14px] font-semibold text-background"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Log weigh-in
          </button>
        }
      >
        <div className="flex items-center justify-between gap-2">
          <p className="cf-label">Trend</p>
          <div className="inline-flex rounded-xl bg-secondary/70 p-0.5" role="tablist" aria-label="Bodyweight range">
            {BW_RANGES.map((tab) => {
              const active = range === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    haptic('selection');
                    setRange(tab.id);
                  }}
                  className={`min-h-[30px] rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                    active ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 rounded-2xl bg-secondary/35 p-3">
          {ranged.points.length >= 2 ? (
            <BodyweightAreaChart points={ranged.points} unit={unit} className="h-[144px]" />
          ) : (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Log at least 2 weigh-ins to draw your moving average
            </p>
          )}
        </div>

        <div className="mt-5">
          <p className="cf-label mb-2">Recent entries</p>
          {historyRows.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Tap “Log weigh-in” below to add your first entry.</p>
          ) : (
            <div className="divide-y divide-border/60 rounded-2xl bg-secondary/35">
              {historyRows.map((entry) => {
                const display = toDisplay(Number(entry.weightKg) || 0, unit);
                const dateLabel = new Date(entry.date).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });
                return (
                  <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-[14px] font-semibold tabular-nums text-foreground">
                        {display.toFixed(1)} <span className="text-[12px] font-medium text-muted-foreground">{unit}</span>
                      </p>
                      <p className="text-[12px] text-muted-foreground">{dateLabel}</p>
                    </div>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => handleDelete(entry.id)}
                      aria-label={`Delete ${display.toFixed(1)} ${unit} entry`}
                      className="cf-press grid h-9 w-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive disabled:opacity-40"
                    >
                      <Trash2 size={15} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ProgressSheet>

      <WeightWheelSheet
        open={wheelOpen}
        onOpenChange={setWheelOpen}
        value={currentValue}
        unit={unit}
        onCommit={handleSave}
      />
    </>
  );
}
