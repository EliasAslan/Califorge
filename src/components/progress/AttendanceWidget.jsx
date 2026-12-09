import React from 'react';
import { getTrainingHeatmap } from '@/lib/trainingLogic';
import ActivityHeatmap from '@/components/progress/ActivityHeatmap';
import Widget from '@/components/progress/Widget';

// Full-width 14-week training intensity heatmap with streak and intensity legend.
export default function AttendanceWidget({ sessions, programId, onClick, className = '' }) {
  const heatmap = getTrainingHeatmap(sessions, { weeks: 14, programId });

  return (
    <Widget label="Activity · 14 weeks" onClick={onClick} className={`p-5 ${className}`}>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[2rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
            {heatmap.currentStreak}
          </span>
          <span className="text-[12.5px] font-semibold text-muted-foreground">
            day streak
          </span>
        </div>
        <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
          {heatmap.activeDays} active {heatmap.activeDays === 1 ? 'day' : 'days'}
        </span>
      </div>

      <ActivityHeatmap heatmap={heatmap} showDayLabels showLegend className="mt-4" />
    </Widget>
  );
}
