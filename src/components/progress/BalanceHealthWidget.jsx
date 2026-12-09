import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Activity, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '@/lib/programData';
import { getBalanceInsights, getMuscleZoneLoad } from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';
import MuscleBodyMap from '@/components/progress/MuscleBodyMap';

const STATUS_META = {
  balanced: { label: 'Balanced', colorVar: '--grade-solid', Icon: CheckCircle2 },
  watch: { label: 'Watch', colorVar: '--grade-strong', Icon: Activity },
  caution: { label: 'Needs balance', colorVar: '--grade-caution', Icon: AlertCircle },
  baseline: { label: 'Building baseline', colorVar: '--grade-novice', Icon: Activity },
};

const GROUPS = ['push', 'pull', 'legs', 'core'];

// Interactive Muscle Load Body Map + 14-day Push:Pull Balance card.
// Tap any muscle zone on the silhouette or group readout to inspect its share.
export default function BalanceHealthWidget({ sessions, onOpenDetail, onClick, className = '' }) {
  const openDetail = onOpenDetail || onClick;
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
  const topAlert = insights.alerts[0] || null;

  const toggleZone = (zone) => {
    haptic('selection');
    setSelectedZone((prev) => (prev === zone ? null : zone));
  };

  const selectedSets = selectedZone ? zoneData.byCat[selectedZone] || 0 : null;
  const selectedShare = selectedZone && totalZoneSets > 0
    ? Math.round((selectedSets / totalZoneSets) * 100)
    : 0;

  return (
    <section className={`surface w-full rounded-3xl p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="apex-label">Muscle load · 14d</span>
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

      <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:grid-cols-[176px_minmax(0,1fr)]">
        {/* Interactive front & back anatomical body map */}
        <div className="mx-auto w-[172px] sm:mx-0 sm:w-full">
          <MuscleBodyMap
            intensity={zoneData.intensity}
            tendonFlags={zoneData.tendonFlags}
            selectedZone={selectedZone}
            onSelectZone={toggleZone}
            compact
          />
        </div>

        {/* Balance ratio gauge + interactive 4-zone readout */}
        <div className="min-w-0 flex-1">
          {selectedZone ? (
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
                <p className="mt-1 text-[1.85rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-foreground">
                  {selectedSets}
                  <span className="ml-1.5 text-[13px] font-semibold tracking-normal text-muted-foreground">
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
                <p className="text-[11px] font-medium text-muted-foreground">Push : Pull ratio</p>
                <p className="mt-1 text-[1.85rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-foreground">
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
              const dimmed = selectedZone && !active;
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleZone(g)}
                  className="rounded-xl px-1.5 py-1 text-left transition-all hover:bg-foreground/[0.04]"
                  style={{ opacity: dimmed ? 0.42 : 1 }}
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <span
                      className="h-2 w-2 shrink-0 rounded-sm"
                      style={{ background: CATEGORIES[g].color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{CATEGORIES[g].label}</span>
                  </p>
                  <p className="mt-1 text-[15px] font-extrabold leading-none tabular-nums text-foreground">
                    {zoneData.byCat[g]}
                  </p>
                </button>
              );
            })}
          </div>

          <p className="mt-2.5 text-[12px] leading-snug text-muted-foreground">
            {topAlert
              ? topAlert.title
              : insights.status === 'baseline'
                ? 'Tap any zone to inspect load, or log sessions to unlock push/pull alerts.'
                : 'Push/pull balance and joint prep are right on target.'}
          </p>
        </div>
      </div>
    </section>
  );
}
