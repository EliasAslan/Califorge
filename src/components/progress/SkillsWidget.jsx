import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getExercise } from '@/lib/programData';
import { getSkillTracksStatus } from '@/lib/skills';
import { haptic } from '@/lib/workoutFeedback';
import ExerciseVisual from '@/components/ExerciseVisual';

// Clean, scannable Skill Tracks bento tile: pose + name + progress bar.
// Counter badges and truncated subtitles are removed so every track reads at a glance.
export default function SkillsWidget({
  sessions,
  onOpenAll,
  onSelectExercise,
  onClick,
  className = '',
}) {
  const openAll = onOpenAll || onClick;
  const tracks = getSkillTracksStatus(sessions);

  return (
    <section className={`surface flex w-full flex-col justify-between rounded-3xl p-6 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="cf-label">Skill tracks</span>
        {openAll && (
          <button
            type="button"
            onClick={openAll}
            className="inline-flex items-center gap-0.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            All {tracks.length} <ChevronRight size={15} strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tracks.map((track) => {
          const current = track.status.current;
          const activeLevel = current >= 0 ? track.levels[current] : track.levels[0];
          const activeEx = activeLevel ? getExercise(activeLevel.exerciseId) : null;
          const visualId = activeEx?.visualId || track.visualId;

          const handleCardClick = () => {
            haptic('selection');
            if (onSelectExercise && activeLevel?.exerciseId) {
              onSelectExercise(activeLevel.exerciseId);
            } else if (openAll) {
              openAll();
            }
          };

          return (
            <button
              key={track.id}
              type="button"
              onClick={handleCardClick}
              className="surface-subtle cf-press flex flex-col justify-between rounded-2xl p-3.5 text-left transition-colors hover:bg-foreground/[0.04]"
            >
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-background/70 p-1">
                <ExerciseVisual visualId={visualId} category={track.category} className="h-full w-full" />
              </div>

              <p className="mt-3 truncate text-[13px] font-medium text-foreground">{track.name}</p>

              <div className="mt-2.5 flex gap-1" aria-hidden="true">
                {track.levels.map((level, index) => (
                  <span
                    key={level.exerciseId || level.label}
                    className="h-1 flex-1 rounded-full"
                    style={{
                      background: index <= current
                        ? 'var(--brand)'
                        : 'hsl(var(--border))',
                    }}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
