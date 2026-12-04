import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getSkillTracksStatus } from '@/lib/skills';
import ExerciseVisual from '@/components/ExerciseVisual';

export default function SkillsWidget({ sessions, onClick, className }) {
  const tracks = getSkillTracksStatus(sessions);

  return (
    <div
      onClick={onClick}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick?.(); } }}
      role="button"
      tabIndex={0}
      className={`rounded-lg border border-border bg-card p-4 cursor-pointer transition-colors hover:border-foreground/25 flex flex-col gap-3 ${className || ''}`}
    >
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Skill Tree</p>
        <ChevronRight size={15} className="text-muted-foreground" />
      </div>
      <div className="grid grid-cols-1 gap-2">
        {tracks.slice(0, 2).map((t) => {
          const cur = t.status.current >= 0 ? t.levels[t.status.current].label : 'Not started';
          return (
            <div key={t.id} className="flex items-center gap-2.5 p-2 rounded-md border border-border/60 bg-background/40">
              <span className="w-8 h-8 rounded-md flex items-center justify-center bg-secondary shrink-0">
                <ExerciseVisual visualId={t.visualId} category={t.category} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{t.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{cur}</p>
                <div className="flex gap-1 mt-1.5">
                  {t.levels.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1 flex-1 rounded-sm ${i <= t.status.current ? 'bg-[var(--brand)]' : 'bg-border'}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
