import React from 'react';
import { CATEGORIES, getExercise, getWeeks } from '@/lib/programData';
import { getCurrentCycleSessions } from '@/lib/trainingLogic';
import Widget from '@/components/progress/Widget';

// Hypertrophy-specific: this week's working sets split by muscle group.
// Replaces the skill tile on the Progress dashboard for the hypertrophy program.
const GROUPS = ['push', 'pull', 'legs', 'core'];

export default function MuscleBalanceWidget({ sessions, currentWeek, programId, onClick, className }) {
  const weekNumbers = new Set(getWeeks(programId).map((w) => w.week));
  const byCat = { push: 0, pull: 0, legs: 0, core: 0 };
  getCurrentCycleSessions(sessions, programId)
    .filter((s) => s.week === currentWeek && weekNumbers.has(s.week))
    .forEach((s) => {
      s.exercises.forEach((e) => {
        const cat = e.category || getExercise(e.exerciseId)?.category;
        if (!cat || !(cat in byCat)) return;
        byCat[cat] += e.sets.filter((x) => x.completed && !x.skipped).length;
      });
    });
  const max = Math.max(1, ...GROUPS.map((g) => byCat[g]));

  return (
    <Widget label="Muscle volume" onClick={onClick} className={className}>
      <ul className="mt-auto space-y-2.5 pt-3">
        {GROUPS.map((g) => (
          <li key={g} className="grid grid-cols-[48px_minmax(0,1fr)_24px] items-center gap-2">
            <span className="text-[12px] font-semibold">{CATEGORIES[g].label}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-border">
              <span className="block h-full rounded-full" style={{ width: `${(byCat[g] / max) * 100}%`, background: 'hsl(var(--foreground) / 0.7)' }} />
            </span>
            <span className="text-right text-[11px] tabular-nums text-muted-foreground">{byCat[g]}</span>
          </li>
        ))}
      </ul>
    </Widget>
  );
}
