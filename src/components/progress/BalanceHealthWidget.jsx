import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getBalanceInsights, getMuscleZoneLoad } from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';
import MuscleBodyMap, { getHeatColor } from '@/components/progress/MuscleBodyMap';

const STATUS_META = {
  balanced: { label: 'Balanced', colorVar: '--grade-solid' },
  watch: { label: 'Watch balance', colorVar: '--grade-strong' },
  caution: { label: 'Needs balance', colorVar: '--grade-caution' },
  baseline: { label: 'Building baseline', colorVar: '--grade-novice' },
};

// Calm anatomical muscle map tile: just the figure + one clear verdict.
// Tap any muscle to inspect its 14-day sets inline, or open Breakdown for full detail.
export default function BalanceHealthWidget({ sessions, onOpenDetail, onClick, className = '' }) {
  const openDetail = onOpenDetail || onClick;
  const [selectedMuscle, setSelectedMuscle] = useState(null);
  const insights = getBalanceInsights(sessions);
  const zoneData = getMuscleZoneLoad(sessions, { windowDays: 14 });
  const meta = STATUS_META[insights.status] || STATUS_META.baseline;
  const primaryAlert = insights.alerts[0] || null;

  const toggleMuscle = (muscleId) => {
    haptic('selection');
    setSelectedMuscle((prev) => (prev === muscleId ? null : muscleId));
  };

  const activeMuscle = selectedMuscle ? zoneData.muscles?.[selectedMuscle] : null;

  return (
    <section className={`surface flex w-full flex-col justify-between rounded-3xl p-6 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="cf-label">Muscle map</span>
        {openDetail && (
          <button
            type="button"
            onClick={openDetail}
            className="inline-flex items-center gap-0.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Details <ChevronRight size={15} strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-[176px_minmax(0,1fr)]">
        <div className="mx-auto w-[176px] sm:mx-0 sm:w-full">
          <MuscleBodyMap
            muscles={zoneData.muscles}
            intensity={zoneData.intensity}
            tendonFlags={zoneData.tendonFlags}
            selectedMuscle={selectedMuscle}
            onSelectMuscle={toggleMuscle}
            showLegend={false}
            compact
          />
        </div>

        <div className="min-w-0">
          {activeMuscle ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: getHeatColor(activeMuscle.heat) }}
                    aria-hidden="true"
                  />
                  {activeMuscle.label}
                </p>
                <button
                  type="button"
                  onClick={() => toggleMuscle(activeMuscle.id)}
                  className="text-[12px] text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              </div>
              <p className="mt-2 text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                {activeMuscle.effectiveSets}
                <span className="ml-1.5 text-[13px] font-medium tracking-normal text-muted-foreground">
                  {activeMuscle.effectiveSets === 1 ? 'set' : 'sets'} · 14d
                </span>
              </p>
              <p className="mt-2 truncate text-[12px] text-muted-foreground">
                {activeMuscle.exercises.length > 0
                  ? activeMuscle.exercises.slice(0, 2).map((e) => e.name).join(', ')
                  : 'Rested recently'}
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: `var(${meta.colorVar})` }}
                  aria-hidden="true"
                />
                <p className="text-[1.125rem] font-semibold tracking-[-0.02em] text-foreground">
                  {meta.label}
                </p>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                {primaryAlert?.tip || primaryAlert?.title || (
                  insights.status === 'baseline'
                    ? 'Tap any muscle to inspect its 14-day workload.'
                    : 'Push and pull volume are well balanced. Tap any muscle to inspect.'
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
