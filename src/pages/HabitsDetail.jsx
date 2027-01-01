import React from 'react';
import { getActiveProgramId } from '@/lib/programData';
import { useSessions } from '@/hooks/useTrainingData';
import { loadCurrentWeek } from '@/lib/storage';
import { getCycleConsistency, getProgramDurationWeeks, getTrainingHeatmap } from '@/lib/trainingLogic';
import ActivityHeatmap from '@/components/progress/ActivityHeatmap';
import { BackButton, DataErrorBanner, DataLoadingCard } from '@/components/DataState';

export default function HabitsDetail() {
  const { data: sessions = [], isLoading, isError, error, refetch } = useSessions();
  const programId = getActiveProgramId();
  const totalWeeks = getProgramDurationWeeks(programId);
  const currentWeek = loadCurrentWeek(programId);
  const c = getCycleConsistency(sessions, currentWeek, programId);
  // Overall consistency & streaks track every completed training day across programs.
  const heatmap = getTrainingHeatmap(sessions, { weeks: 16, programId: null });

  const r = 46;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, Math.min(100, c.percent)) / 100);

  return (
    <div className="cf-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackButton fallback="/progress" label="Progress" />

      <header>
        <h1 className="text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">Activity &amp; habits</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Training cadence, active streaks, and {totalWeeks}-week cycle adherence
        </p>
      </header>

      {isError && (
        <DataErrorBanner error={error} onRetry={refetch} className="mt-5" />
      )}

      {isLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading activity data…" className="mt-5" />
      ) : (
      <>
      {/* Consistency Ring + Streak Summary */}
      <section className="surface mt-5 rounded-3xl p-5">
        <div className="flex items-center gap-5">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
              <circle cx="56" cy="56" r={r} fill="none" stroke="hsl(var(--border))" strokeWidth="9" />
              <circle
                cx="56"
                cy="56"
                r={r}
                fill="none"
                stroke="var(--brand)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={offset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-semibold leading-none tabular-nums">{c.percent}%</span>
              <span className="mt-1 text-[11px] font-medium text-muted-foreground">cycle rate</span>
            </div>
          </div>

          <div className="grid min-w-0 flex-1 grid-cols-2 gap-4">
            <div>
              <p className="text-[1.45rem] font-semibold leading-none tabular-nums">{heatmap.currentStreak}</p>
              <p className="mt-1 text-[11px] font-medium text-muted-foreground">Current streak</p>
            </div>
            <div>
              <p className="text-[1.45rem] font-semibold leading-none tabular-nums">{heatmap.longestStreak}</p>
              <p className="mt-1 text-[11px] font-medium text-muted-foreground">Best streak</p>
            </div>
            <div>
              <p className="text-[1.45rem] font-semibold leading-none tabular-nums">{c.completed}/{c.planned}</p>
              <p className="mt-1 text-[11px] font-medium text-muted-foreground">Cycle workouts</p>
            </div>
            <div>
              <p className="text-[1.45rem] font-semibold leading-none tabular-nums">{heatmap.activeDays}</p>
              <p className="mt-1 text-[11px] font-medium text-muted-foreground">Active days (16w)</p>
            </div>
          </div>
        </div>
      </section>

      {/* 16-week Training Intensity Calendar */}
      <section className="surface mt-3.5 rounded-3xl p-5">
        <div className="mb-3.5 flex items-baseline justify-between gap-2">
          <p className="cf-label">16-week intensity calendar</p>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {heatmap.totalSessions} total {heatmap.totalSessions === 1 ? 'session' : 'sessions'}
          </span>
        </div>
        <ActivityHeatmap heatmap={heatmap} showDayLabels showLegend interactive cellSize="md" />
      </section>

      {/* Weekly Target Breakdown */}
      <h2 className="mt-6 mb-2.5 text-sm font-bold text-muted-foreground">Cycle adherence by week</h2>
      <div className="surface divide-y divide-border/60 rounded-3xl px-4">
        {c.byWeek.map((w) => {
          const pct = w.planned ? Math.min(100, Math.round((w.completed / w.planned) * 100)) : 0;
          const isCurrent = w.week === currentWeek;
          return (
            <div key={w.week} className="flex items-center gap-3 py-3">
              <span
                className="w-8 text-xs font-bold tabular-nums"
                style={{ color: isCurrent ? 'var(--brand)' : 'hsl(var(--muted-foreground))' }}
              >
                W{w.week}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-border/80">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    background: isCurrent ? 'var(--brand)' : 'hsl(var(--foreground) / 0.65)',
                  }}
                />
              </div>
              <span className="w-11 text-right text-xs font-semibold tabular-nums text-muted-foreground">
                {w.completed}/{w.planned}
              </span>
            </div>
          );
        })}
      </div>
      </>
      )}
    </div>
  );
}