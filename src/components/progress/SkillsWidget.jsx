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
      className={`h-[224px] min-h-[224px] min-w-0 overflow-hidden rounded-2xl liquid-glass apex-press p-3 sm:p-4 cursor-pointer flex flex-col ${className || ''}`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/35 via-white/15 to-transparent" />
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] text-muted-foreground font-medium">Skill tree</p>
        <ChevronRight size={18} className="text-muted-foreground" />
      </div>
      <div className="flex-1 grid grid-cols-1 gap-1.5">
        {tracks.slice(0, 2).map((t) => {
          const cur = t.status.current >= 0 ? t.levels[t.status.current].label : 'Not started';
          return (
            <div key={t.id} className="flex items-center gap-2 p-2 rounded-xl liquid-glass-subtle">
              <span className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/10 border border-white/10 shrink-0">
                <ExerciseVisual visualId={t.visualId} category={t.category} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold truncate">{t.name}</p>
                <p className="text-[10px] text-muted-foreground truncate">{cur}</p>
                <div className="flex gap-1 mt-1">
                  {t.levels.map((_, i) => (
                    <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i <= t.status.current ? 'var(--pastel-mint)' : 'hsl(var(--border))' }} />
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