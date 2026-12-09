import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getExercise } from '@/lib/programData';
import { getSkillTracksStatus } from '@/lib/skills';
import { haptic } from '@/lib/workoutFeedback';
import ExerciseVisual from '@/components/ExerciseVisual';

// Horizontal showcase of all 6 calisthenics skill tracks with live pose
// silhouettes, active tier readout, and segmented mastery bar.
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
    <section className={`surface w-full rounded-3xl p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="apex-label">Skill tracks</span>
        {openAll && (
          <button
            type="button"
            onClick={openAll}
            className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            All {tracks.length} <ChevronRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="no-scrollbar -mx-1 mt-4 flex gap-2.5 overflow-x-auto px-1 pb-0.5">
        {tracks.map((track) => {
          const current = track.status.current;
          const activeLevel = current >= 0 ? track.levels[current] : track.levels[0];
          const activeEx = activeLevel ? getExercise(activeLevel.exerciseId) : null;
          const visualId = activeEx?.visualId || track.visualId;
          const bestLabel = current >= 0 ? track.status.details[current]?.bestLabel : null;
          const masteredCount = track.status.achieved.filter(Boolean).length;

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
              className="surface-subtle apex-press flex w-[144px] shrink-0 flex-col justify-between rounded-2xl p-3 text-left transition-colors hover:bg-foreground/[0.04]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-border/70 bg-background/70 p-1">
                    <ExerciseVisual visualId={visualId} category={track.category} className="h-full w-full" />
                  </div>
                  <span className="text-[10.5px] font-bold tabular-nums text-muted-foreground">
                    {masteredCount}/{track.levels.length}
                  </span>
                </div>

                <p className="mt-2.5 truncate text-[13px] font-bold text-foreground">{track.name}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-muted-foreground tabular-nums">
                  {current >= 0 ? `${activeLevel.label}${bestLabel ? ` · ${bestLabel}` : ''}` : 'Not started'}
                </p>
              </div>

              <div className="mt-3 flex gap-1" aria-hidden="true">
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
