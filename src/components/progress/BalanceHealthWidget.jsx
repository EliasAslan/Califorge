import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Activity, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '@/lib/programData';
import { getBalanceInsights, getMuscleZoneLoad } from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';
import MuscleBodyMap, { getHeatColor } from '@/components/progress/MuscleBodyMap';

const STATUS_META = {
  balanced: { label: 'Balanced', colorVar: '--grade-solid', Icon: CheckCircle2 },
  watch: { label: 'Watch', colorVar: '--grade-strong', Icon: Activity },
  caution: { label: 'Needs balance', colorVar: '--grade-caution', Icon: AlertCircle },
  baseline: { label: 'Building baseline', colorVar: '--grade-novice', Icon: Activity },
};

const GROUPS = ['push', 'pull', 'legs', 'core'];

// Interactive 15-Muscle Anatomical Heatmap + 14-day Push:Pull Balance card.
// Tap any individual muscle on the body map or a movement group below to inspect load.
export default function BalanceHealthWidget({ sessions, onOpenDetail, onClick, className = '' }) {
  const openDetail = onOpenDetail || onClick;
  const [selectedMuscle, setSelectedMuscle] = useState(null);
  const [selectedZone, setSelectedZone] = useState(null);
  const insights = getBalanceInsights(sessions);
  const zoneData = getMuscleZoneLoad(sessions, { windowDays: 14 });
  const meta = STATUS_META[insights.status] || STATUS_META.baseline;
  const StatusIcon = meta.Icon;

  const totalZoneSets = GROUPS.reduce((sum, g) => sum + (zoneData.byCat[g] || 0), 0);
  const ratioText = insights.pushSets + insights.pullSets === 0
    ? '—'
    : insights.ratio == null
      ? `${insights.pushSets}:0`
      : `${insights.ratio.toFixed(1)} : 1`;

  const clampedRatio = insights.ratio == null ? 2 : Math.max(0, Math.min(2, insights.ratio));
  const gaugePct = (clampedRatio / 2) * 100;
  const visibleAlerts = insights.alerts.slice(0, 2);

  const toggleMuscle = (muscleId) => {
    haptic('selection');
    setSelectedZone(null);
    setSelectedMuscle((prev) => (prev === muscleId ? null : muscleId));
  };

  const toggleZone = (zone) => {
    haptic('selection');
    setSelectedMuscle(null);
    setSelectedZone((prev) => (prev === zone ? null : zone));
  };

  const activeMuscle = selectedMuscle ? zoneData.muscles?.[selectedMuscle] : null;
  const selectedSets = selectedZone ? zoneData.byCat[selectedZone] || 0 : null;
  const selectedShare = selectedZone && totalZoneSets > 0
    ? Math.round((selectedSets / totalZoneSets) * 100)
    : 0;

  return (
    <section className={`surface w-full rounded-3xl p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="apex-label">Muscle heatmap · 14d</span>
        <div className="flex items-center gap-3">
          <span
            className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold"
            style={{ color: `var(${meta.colorVar})` }}
          >
            <StatusIcon size={12} aria-hidden="true" />
            {meta.label}
          </span>
          {openDetail && (
            <button
              type="button"
              onClick={openDetail}
              className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              Details <ChevronRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:grid-cols-[192px_minmax(0,1fr)]">
        {/* Interactive front & back sculpted anatomical heatmap */}
        <div className="mx-auto w-[196px] sm:mx-0 sm:w-full">
          <MuscleBodyMap
            muscles={zoneData.muscles}
            intensity={zoneData.intensity}
            tendonFlags={zoneData.tendonFlags}
            selectedMuscle={selectedMuscle}
            onSelectMuscle={toggleMuscle}
            selectedZone={selectedZone}
            showLegend
            compact
          />
        </div>

        {/* Dynamic readout (tapped muscle / tapped group / overall ratio) */}
        <div className="min-w-0 flex-1">
          {activeMuscle ? (
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted-foreground">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ background: getHeatColor(activeMuscle.heat) }}
                    aria-hidden="true"
                  />
                  <span>{activeMuscle.label}</span>
                  <span>·</span>
                  <span>{activeMuscle.tierLabel}</span>
                </p>
                <button
                  type="button"
                  onClick={() => toggleMuscle(activeMuscle.id)}
                  className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              </div>
              <p className="mt-1 text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                {activeMuscle.effectiveSets}
                <span className="ml-1.5 text-[13px] font-medium tracking-normal text-muted-foreground">
                  {activeMuscle.effectiveSets === 1 ? 'effective set' : 'effective sets'}
                </span>
              </p>
              {activeMuscle.exercises.length > 0 ? (
                <p className="mt-1.5 truncate text-[11.5px] text-muted-foreground">
                  Top: {activeMuscle.exercises.slice(0, 2).map((e) => `${e.name} (${e.sets})`).join(', ')}
                </p>
              ) : (
                <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                  Rested over the last 14 days.
                </p>
              )}
            </div>
          ) : selectedZone ? (
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <span
                    className="h-2 w-2 rounded-sm"
                    style={{ background: CATEGORIES[selectedZone].color }}
                    aria-hidden="true"
                  />
                  {CATEGORIES[selectedZone].label} · 14 days
                </p>
                <p className="mt-1 text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                  {selectedSets}
                  <span className="ml-1.5 text-[13px] font-medium tracking-normal text-muted-foreground">
                    {selectedSets === 1 ? 'set' : 'sets'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleZone(selectedZone)}
                className="text-[11px] font-semibold text-muted-foreground hover:text-foreground tabular-nums"
              >
                {selectedShare}% share · Clear
              </button>
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">Push/pull ratio</p>
                <p className="mt-1 text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                  {ratioText}
                </p>
              </div>
              <p className="text-[11px] font-medium text-muted-foreground tabular-nums">Ideal 0.8–1.2</p>
            </div>
          )}

          {/* Ratio gauge */}
          <div className="relative mt-3 h-2 rounded-full bg-border/80">
            <div
              className="absolute inset-y-0 rounded-full"
              style={{
                left: '40%',
                width: '20%',
                background: 'color-mix(in srgb, var(--grade-solid) 38%, transparent)',
              }}
              aria-hidden="true"
            />
            {insights.pushSets + insights.pullSets > 0 && (
              <span
                className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
                style={{ left: `${Math.max(4, Math.min(96, gaugePct))}%` }}
                aria-hidden="true"
              />
            )}
          </div>

          {/* Interactive 4-group set breakdown */}
          <div className="mt-4 grid grid-cols-4 gap-1.5 border-t border-border/70 pt-3">
            {GROUPS.map((g) => {
              const active = selectedZone === g;
              const dimmed = (selectedZone && !active) || Boolean(selectedMuscle);
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleZone(g)}
                  className="rounded-xl px-1.5 py-1 text-left transition-[background-color,opacity] hover:bg-foreground/[0.04]"
                  style={{ opacity: dimmed ? 0.48 : 1 }}
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <span
                      className="h-2 w-2 shrink-0 rounded-sm"
                      style={{ background: CATEGORIES[g].color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{CATEGORIES[g].label}</span>
                  </p>
                  <p className="mt-1 text-[15px] font-semibold leading-none tabular-nums text-foreground">
                    {zoneData.byCat[g]}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Balance notes */}
          <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
            {visibleAlerts.length > 0 ? (
              visibleAlerts.map((alert) => (
                <div key={alert.id} className="min-w-0">
                  <p className="text-[12px] font-semibold leading-snug text-foreground">
                    {alert.title}
                  </p>
                  {alert.tip && (
                    <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
                      {alert.tip}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-[12px] leading-snug text-muted-foreground">
                {insights.status === 'baseline'
                  ? 'Tap any muscle on the figure to inspect its 14-day load.'
                  : 'Push/pull balance is on target. Tap any muscle to inspect sets.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
