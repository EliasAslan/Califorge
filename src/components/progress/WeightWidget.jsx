import React from 'react';
import { getBodyweightSeries } from '@/lib/trainingLogic';
import BodyweightAreaChart from '@/components/progress/BodyweightAreaChart';
import Widget, { WidgetStat } from '@/components/progress/Widget';

// Compact Bodyweight trend tile paired cleanly alongside Personal Records.
export default function WeightWidget({ entries = [], unit = 'kg', onClick, className = '' }) {
  const series = getBodyweightSeries(entries, { unit, range: '90d', windowSize: 5 });
  const { points, latest, delta } = series;

  return (
    <Widget label="Bodyweight" onClick={onClick} className={`min-h-[178px] p-4 ${className}`}>
      {latest ? (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2.5">
          <WidgetStat
            value={latest.value.toFixed(1)}
            unit={unit}
            sub={
              delta == null
                ? 'First weigh-in'
                : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit} vs prev`
            }
          />
          {points.length > 1 ? (
            <BodyweightAreaChart points={points} unit={unit} compact className="mt-auto h-[54px]" />
          ) : (
            <p className="mt-auto text-[11px] leading-snug text-muted-foreground">Log another day for trend</p>
          )}
        </div>
      ) : (
        <div className="mt-auto pt-4">
          <WidgetStat value="—" sub="Tap to log weigh-in" />
        </div>
      )}
    </Widget>
  );
}
