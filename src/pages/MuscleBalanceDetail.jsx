import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle2, Activity } from 'lucide-react';
import { CATEGORIES, getExercise, getWeeks, getActiveProgramId } from '@/lib/programData';
import {
  getCurrentCycleSessions, getPhaseForWeek, getBalanceInsights, getMuscleZoneLoad,
} from '@/lib/trainingLogic';
import { loadCurrentWeek } from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import MuscleBodyMap from '@/components/progress/MuscleBodyMap';
import { haptic } from '@/lib/workoutFeedback';

const GROUPS = ['push', 'pull', 'legs', 'core'];

const STATUS_META = {
  balanced: { label: 'Balanced', colorVar: '--grade-solid', Icon: CheckCircle2 },
  watch: { label: 'Watch', colorVar: '--grade-strong', Icon: Activity },
  caution: { label: 'Needs balance', colorVar: '--grade-caution', Icon: AlertCircle },
  baseline: { label: 'Building baseline', colorVar: '--grade-novice', Icon: Activity },
};

export default function MuscleBalanceDetail() {
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const [selectedZone, setSelectedZone] = useState(null);
  const programId = getActiveProgramId();
  const currentWeek = loadCurrentWeek(programId);
  const weeks = getWeeks(programId);
  const programSessions = getCurrentCycleSessions(sessions, programId);
  const insights = getBalanceInsights(sessions);
  const zoneData = getMuscleZoneLoad(sessions, { windowDays: 14 });
  const statusMeta = STATUS_META[insights.status] || STATUS_META.baseline;
  const StatusIcon = statusMeta.Icon;

  const clampedRatio = insights.ratio == null ? 2 : Math.max(0, Math.min(2, insights.ratio));
  const gaugePct = (clampedRatio / 2) * 100;

  const totals = weeks.map((w) => {
    const ws = programSessions.filter((s) => s.week === w.week);
    const byCat = { push: 0, pull: 0, legs: 0, core: 0 };
    const byEx = [];
    const exMap = new Map();
    ws.forEach((s) => {
      s.exercises.forEach((e) => {
        const def = getExercise(e.exerciseId);
        const cat = e.category || def?.category;
        const sets = e.sets.filter((x) => x.completed && !x.skipped).length;
        if (!sets) return;
        if (cat && cat in byCat) byCat[cat] += sets;
        const key = def?.id || e.exerciseId;
        const name = e.name || def?.name || e.exerciseId;
        const prev = exMap.get(key) || { id: key, name, cat, sets: 0 };
        exMap.set(key, { ...prev, sets: prev.sets + sets });
      });
    });
    exMap.forEach((v) => byEx.push(v));
    byEx.sort((a, b) => b.sets - a.sets);
    const total = GROUPS.reduce((n, k) => n + byCat[k], 0);
    return { week: w.week, phase: w.phase, isCurrent: w.week === currentWeek, byCat, total, byEx };
  });

  const cycleByCat = GROUPS.reduce((acc, g) => {
    acc[g] = totals.reduce((n, t) => n + t.byCat[g], 0);
    return acc;
  }, {});
  const cycleTotal = GROUPS.reduce((n, g) => n + cycleByCat[g], 0);

  const handleSelectZone = (zone) => {
    haptic('selection');
    setSelectedZone(zone);
  };

  return (
    <div className="apex-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={() => navigate('/progress')}
        className="apex-press mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft size={18} /> Progress
      </button>

      <header>
        <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-[-0.03em]">Balance &amp; Volume</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tap any muscle zone on the body map to inspect its 14-day load and cycle volume.
        </p>
      </header>

      {/* Hero Body Map + 14-Day Ratio */}
      <section className="surface mt-5 rounded-3xl p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="apex-label">14-day muscle load &amp; ratio</p>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold"
            style={{ color: `var(${statusMeta.colorVar})` }}
          >
            <StatusIcon size={13} aria-hidden="true" />
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 items-center gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <MuscleBodyMap
              intensity={zoneData.intensity}
              tendonFlags={zoneData.tendonFlags}
              selectedZone={selectedZone}
              onSelectZone={handleSelectZone}
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Push : Pull ratio</p>
                <p className="mt-1 text-[2.2rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
                  {insights.pushSets + insights.pullSets > 0
                    ? (insights.ratio == null ? `${insights.pushSets}:0` : `${insights.ratio.toFixed(2)} : 1`)
                    : '—'}
                </p>
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">Ideal 0.8 – 1.2 : 1</p>
            </div>

            <div className="relative mt-3.5 h-2.5 rounded-full bg-border/80">
              <div
                className="absolute inset-y-0 rounded-full"
                style={{
                  left: '40%',
                  width: '20%',
                  background: 'color-mix(in srgb, var(--grade-solid) 36%, transparent)',
                }}
                aria-hidden="true"
              />
              {insights.pushSets + insights.pullSets > 0 && (
                <span
                  className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
                  style={{ left: `${Math.max(4, Math.min(96, gaugePct))}%` }}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="mt-1.5 flex justify-between text-[10.5px] font-medium text-muted-foreground">
              <span>Pull-heavy</span>
              <span>Balanced</span>
              <span>Push-heavy</span>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2 border-t border-border/70 pt-4 text-center">
              <div>
                <p className="text-base font-extrabold tabular-nums">{insights.pushSets}</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">Push</p>
              </div>
              <div>
                <p className="text-base font-extrabold tabular-nums">{insights.pullSets}</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">Pull</p>
              </div>
              <div>
                <p className="text-base font-extrabold tabular-nums">{insights.rearDeltSets}</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">Rear delt</p>
              </div>
              <div>
                <p className="text-base font-extrabold tabular-nums">{insights.prehabSessions}</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">Prehab d</p>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive zone filter bar */}
        <div
          className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-4"
          role="tablist"
          aria-label="Filter muscle zone"
        >
          {[
            { id: null, label: 'All zones' },
            ...GROUPS.map((g) => ({ id: g, label: CATEGORIES[g].label, color: CATEGORIES[g].color })),
          ].map((tab) => {
            const active = selectedZone === tab.id;
            return (
              <button
                key={tab.id || 'all'}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectZone(tab.id)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-foreground text-background'
                    : 'bg-background/60 text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.color && (
                  <span
                    className="h-2 w-2 rounded-sm"
                    style={{ background: tab.color }}
                    aria-hidden="true"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Alerts */}
      {insights.alerts.length > 0 ? (
        <div className="mt-3.5 space-y-2.5">
          {insights.alerts.map((alert) => {
            const targetEx = alert.targetExerciseId ? getExercise(alert.targetExerciseId) : null;
            const tint = alert.severity === 'caution' ? 'var(--grade-caution)' : 'var(--grade-strong)';
            return (
              <div key={alert.id} className="surface rounded-2xl p-4">
                <div className="flex items-start gap-2.5">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" style={{ color: tint }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-foreground">{alert.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{alert.detail}</p>
                    {targetEx && (
                      <Link
                        to={`/progress/exercise/${targetEx.id}`}
                        className="mt-2.5 inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-foreground hover:opacity-80"
                      >
                        Suggested: {targetEx.name} <ChevronRight size={13} />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="surface mt-3.5 flex items-center gap-2.5 rounded-2xl p-4">
          <CheckCircle2 size={16} className="shrink-0" style={{ color: 'var(--grade-solid)' }} />
          <p className="text-xs leading-relaxed text-muted-foreground">
            {insights.status === 'baseline'
              ? 'Complete a couple sessions to track rolling balance, rear-delt volume, and joint prep.'
              : 'No imbalances or tendon flags over the last 14 days.'}
          </p>
        </div>
      )}

      {/* Logged Tendon Signals */}
      {insights.tendonSignals.length > 0 && (
        <section className="surface mt-3.5 rounded-2xl p-4">
          <p className="apex-label mb-2.5">Logged tendon signals · 14d</p>
          <div className="divide-y divide-border/60">
            {insights.tendonSignals.map((sig) => (
              <div key={sig.id} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-xs font-bold" style={{ color: 'var(--grade-caution)' }}>{sig.label}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{sig.exercises.join(', ')}</p>
                </div>
                <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">{sig.count}×</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cycle Totals */}
      <section className="surface mt-4 rounded-3xl p-5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="apex-label">Cycle totals</p>
          <p className="text-xs font-medium text-muted-foreground tabular-nums">{cycleTotal} total sets</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {GROUPS.map((g) => {
            const v = cycleByCat[g];
            const pct = cycleTotal ? Math.round((v / cycleTotal) * 100) : 0;
            const dimmed = selectedZone && selectedZone !== g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => handleSelectZone(selectedZone === g ? null : g)}
                className="text-left transition-opacity"
                style={{ opacity: dimmed ? 0.38 : 1 }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: CATEGORIES[g].color }} />
                  <span className="text-xs font-semibold text-foreground">{CATEGORIES[g].label}</span>
                </div>
                <p className="mt-1.5 text-2xl font-extrabold leading-none tabular-nums">{v}</p>
                <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">{pct}% of volume</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: CATEGORIES[g].color }} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Weekly Breakdown */}
      <h2 className="mt-6 mb-2.5 text-sm font-bold text-muted-foreground">
        Weekly breakdown{selectedZone ? ` · ${CATEGORIES[selectedZone].label}` : ''}
      </h2>
      <div className="space-y-2.5">
        {totals.map((t) => {
          const phase = getPhaseForWeek(t.week, programId);
          const visibleEx = selectedZone
            ? t.byEx.filter((ex) => ex.cat === selectedZone)
            : t.byEx;
          const displayTotal = selectedZone ? t.byCat[selectedZone] : t.total;

          return (
            <div
              key={t.week}
              className="surface rounded-2xl p-4"
              style={t.isCurrent ? { borderColor: 'color-mix(in srgb, var(--brand) 55%, hsl(var(--border)))' } : undefined}
            >
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <p className="text-sm font-bold text-foreground">
                  Week {t.week}
                  {t.isCurrent && (
                    <span className="ml-1.5 text-[11px] font-semibold" style={{ color: 'var(--brand)' }}>
                      · Now
                    </span>
                  )}
                </p>
                <span className="text-xs text-muted-foreground">{phase.label}</span>
              </div>

              {/* Stacked category bar */}
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex h-3.5 flex-1 overflow-hidden rounded-full bg-border/60">
                  {GROUPS.map((g) => {
                    const v = t.byCat[g];
                    if (!v) return null;
                    const w = t.total ? (v / t.total) * 100 : 0;
                    const dimmed = selectedZone && selectedZone !== g;
                    return (
                      <div
                        key={g}
                        style={{
                          width: `${w}%`,
                          background: CATEGORIES[g].color,
                          opacity: dimmed ? 0.2 : 1,
                        }}
                      />
                    );
                  })}
                </div>
                <span className="w-12 shrink-0 text-right text-xs font-extrabold tabular-nums text-foreground">
                  {displayTotal} sets
                </span>
              </div>

              {/* Unboxed category summary line */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
                {GROUPS.map((g) => (
                  <span
                    key={g}
                    className="inline-flex items-center gap-1.5 tabular-nums"
                    style={{ opacity: selectedZone && selectedZone !== g ? 0.35 : 1 }}
                  >
                    <span className="h-2 w-2 rounded-sm" style={{ background: CATEGORIES[g].color }} />
                    <span>{CATEGORIES[g].label}</span>
                    <strong className="font-bold text-foreground">{t.byCat[g]}</strong>
                  </span>
                ))}
              </div>

              {visibleEx.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-border/60 pt-3">
                  {visibleEx.map((ex) => (
                    <Link
                      key={ex.id}
                      to={`/progress/exercise/${ex.id}`}
                      className="flex items-center justify-between gap-2 text-xs hover:opacity-80"
                    >
                      <span className="truncate text-muted-foreground">{ex.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">{ex.sets} sets</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}