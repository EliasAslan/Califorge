import React from 'react';
import { CalendarCheck } from 'lucide-react';
import { getCurrentCycleSessions, getCycleConsistency } from '@/lib/trainingLogic';

export default function AttendanceWidget({ sessions, programId, currentWeek = 1, className }) {
  const cycleSessions = getCurrentCycleSessions(sessions, programId);
  const completedSessions = cycleSessions.filter((session) =>
    session.exercises?.some((exercise) => exercise.sets?.some((set) => set.completed && !set.skipped))
  );
  const consistency = getCycleConsistency(sessions, currentWeek, programId);
  const adherencePct = consistency?.percent ?? 0;

  return (
    <div className={`rounded-lg border border-border bg-card p-4 flex flex-col justify-between gap-4 ${className || ''}`}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Cycle Adherence</p>
        <CalendarCheck size={15} className="text-muted-foreground" />
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-3xl font-bold tnum leading-none">{adherencePct}%</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {completedSessions.length} {completedSessions.length === 1 ? 'workout' : 'workouts'} logged
          </p>
        </div>
        {consistency?.planned > 0 && (
          <div className="text-right">
            <p className="text-sm font-semibold tnum text-foreground">
              {consistency.completed}/{consistency.planned}
            </p>
            <p className="text-[11px] text-muted-foreground">planned</p>
          </div>
        )}
      </div>
    </div>
  );
}
