import React from 'react';
import { getCurrentCycleSessions } from '@/lib/trainingLogic';
import Widget, { WidgetStat } from '@/components/progress/Widget';

// Current streak of consecutive trained days inside the active cycle.
export default function AttendanceWidget({ sessions, programId, className }) {
  const cycleSessions = getCurrentCycleSessions(sessions, programId);
  const trainedDays = new Set();
  cycleSessions.forEach((session) => {
    const day = new Date(session.startedAt || session.date || session.finishedAt || 0);
    if (Number.isFinite(day.getTime())) trainedDays.add(day.toDateString());
  });

  let streak = 0;
  const cursor = new Date();
  if (!trainedDays.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  while (trainedDays.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return (
    <Widget label="Streak" className={className}>
      <div className="mt-auto">
        <WidgetStat value={streak} unit={streak === 1 ? 'day' : 'days'} sub={`${cycleSessions.length} ${cycleSessions.length === 1 ? 'workout' : 'workouts'} this cycle`} />
      </div>
    </Widget>
  );
}
