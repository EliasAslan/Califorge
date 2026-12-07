import React from 'react';
import { getSkillTracksStatus } from '@/lib/skills';
import Widget from '@/components/progress/Widget';

// Each skill track as one row: name, current level, and a step meter.
export default function SkillsWidget({ sessions, onClick, className }) {
  const tracks = getSkillTracksStatus(sessions);

  return (
    <Widget label="Skills" onClick={onClick} className={className}>
      <ul className="mt-auto space-y-3 pt-3">
        {tracks.slice(0, 3).map((track) => {
          const current = track.status.current;
          return (
            <li key={track.id} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[13px] font-semibold">{track.name}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {current >= 0 ? track.levels[current].label : 'Not started'}
                </span>
              </div>
              <div className="mt-1.5 flex gap-1" aria-hidden="true">
                {track.levels.map((level, index) => (
                  <span
                    key={level.label}
                    className="h-1 flex-1 rounded-full"
                    style={{ background: index <= current ? 'hsl(var(--foreground) / 0.7)' : 'hsl(var(--border))' }}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </Widget>
  );
}
