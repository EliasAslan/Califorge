import React from 'react';
import { countPersonalRecords, getAllPersonalRecords } from '@/lib/trainingLogic';
import ExerciseVisual from '@/components/ExerciseVisual';
import Widget from '@/components/progress/Widget';

// Compact PR spotlight designed to pair cleanly alongside Bodyweight.
export default function PRsWidget({ sessions, onClick, className = '' }) {
  const count = countPersonalRecords(sessions);
  const all = getAllPersonalRecords(sessions);
  const featured = all[0] || null;

  return (
    <Widget label="Records" onClick={onClick} className={`min-h-[178px] p-4 ${className}`}>
      {featured ? (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[1.95rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-foreground">
                {count}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                personal {count === 1 ? 'best' : 'bests'}
              </p>
            </div>
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-border/70 bg-background/60 p-1">
              <ExerciseVisual visualId={featured.visualId} category={featured.category} className="h-full w-full" />
            </div>
          </div>

          <div className="border-t border-border/70 pt-2.5">
            <p className="truncate text-[12px] font-bold text-foreground">{featured.name}</p>
            <p className="mt-0.5 text-[13px] font-extrabold tabular-nums" style={{ color: 'var(--brand)' }}>
              {featured.record.label}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-auto flex flex-1 flex-col justify-between pt-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-border/70 bg-background/60 p-1 opacity-60">
            <ExerciseVisual visualId="pullup" category="pull" animate={false} className="h-full w-full" />
          </div>
          <div className="mt-3">
            <p className="text-[1.75rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums">0</p>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">Finish a session to set a PR</p>
          </div>
        </div>
      )}
    </Widget>
  );
}
