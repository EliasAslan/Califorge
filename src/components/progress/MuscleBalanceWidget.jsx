import React from 'react';
import { ChevronRight } from 'lucide-react';
import { CATEGORIES, getExercise, getWeeks } from '@/lib/programData';
import { getCurrentCycleSessions } from '@/lib/trainingLogic';

const GROUPS = ['push', 'pull', 'legs', 'core'];

export default function MuscleBalanceWidget({ sessions, currentWeek, programId, onClick, className }) {
  const weeks = getWeeks(programId);
  const programSessions = getCurrentCycleSessions(sessions, programId);
  const totals = weeks.map((w) => {
    const ws = programSessions.filter((s) => s.week === w.week);
    const byCat = { push: 0, pull: 0, legs: 0, core: 0 };
    ws.forEach((s) => {
      s.exercises.forEach((e) => {
        const cat = e.category || (getExercise(e.exerciseId)?.category);
        if (!cat || !(cat in byCat)) return;
        byCat[cat] += e.sets.filter((x) => x.completed && !x.skipped).length;
      });
    });
    const total = GROUPS.reduce((n, k) => n + byCat[k], 0);
    return { week: w.week, isCurrent: w.week === currentWeek, byCat, total };
  });
  const maxTotal = Math.max(1, ...totals.map((t) => t.total));

  return (
    <div
      onClick={onClick}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick?.(); } }}
      role="button"
      tabIndex={0}
      className={`rounded-lg border border-border bg-card p-4 cursor-pointer transition-colors hover:border-foreground/25 flex flex-col gap-3 ${className || ''}`}
    >
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Muscle Volume</p>
        <ChevronRight size={15} className="text-muted-foreground" />
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {GROUPS.map((g) => (
          <span key={g} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="w-2 h-2 rounded-sm" style={{ background: CATEGORIES[g].color }} />
            {CATEGORIES[g].label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-8 gap-1.5 h-24 items-end pt-1">
        {totals.map((t) => (
          <div key={t.week} className="flex flex-col items-center gap-1 h-full justify-end">
            <span className="text-[10px] font-mono font-semibold tnum text-muted-foreground">
              {t.total || ''}
            </span>
            <div className="w-full flex-1 flex flex-col-reverse justify-start rounded-t-sm overflow-hidden">
              {t.total > 0 ? (
                GROUPS.map((g) => {
                  const v = t.byCat[g];
                  if (!v) return null;
                  const h = (v / maxTotal) * 100;
                  return (
                    <div key={g} style={{ height: `${Math.max(4, h)}%`, background: CATEGORIES[g].color }} />
                  );
                })
              ) : (
                <div className="w-full h-1.5 border border-dashed border-border rounded-sm" />
              )}
            </div>
            <span className={`text-[10px] font-mono tnum ${t.isCurrent ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
              W{t.week}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
