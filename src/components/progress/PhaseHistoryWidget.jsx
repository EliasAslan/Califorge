import React from 'react';
import { getCycleWeeks } from '@/lib/trainingLogic';
import Widget, { WidgetStat, WeekBars } from '@/components/progress/Widget';

export default function PhaseHistoryWidget({ sessions, currentWeek, programId, onWeekClick, className }) {
  const weeks = getCycleWeeks(sessions, currentWeek, programId);
  const current = weeks.find((week) => week.isCurrent) || weeks.find((week) => week.week === currentWeek);
  const total = weeks.reduce((sum, week) => sum + week.sets, 0);

  return (
    <Widget label="Volume" className={className}>
      <div className="mt-3">
        <WidgetStat value={current?.sets || 0} unit="sets" sub={`this week · ${total} across the cycle`} />
      </div>
      <WeekBars
        values={weeks.map((week) => ({ week: week.week, value: week.sets }))}
        currentWeek={currentWeek}
        onWeekClick={onWeekClick}
        format={(value) => (value ? `${value} sets` : '')}
      />
    </Widget>
  );
}
