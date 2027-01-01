import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { getExercise, normalizeExerciseId } from '@/lib/programData';
import { analyzeExerciseEpistemicProgress } from '@/engine/progressAnalytics';

// Focused Coaching Tile: surfaces at most 2 concise, plain-English next steps
// so the user knows immediately what is helpful without reading a wall of text.
export default function EpistemicInsightsCard({
  sessions = [],
  bodyweightEntries = [],
  onSelectExercise,
  className = '',
}) {
  const exerciseInsights = useMemo(() => {
    const ordered = (Array.isArray(sessions) ? sessions : [])
      .slice()
      .sort((a, b) => new Date(b?.date || 0).getTime() - new Date(a?.date || 0).getTime());
    const recentIds = [];
    const seen = new Set();
    for (const s of ordered) {
      for (const ex of s.exercises || []) {
        const cid = normalizeExerciseId(ex.exerciseId);
        if (!cid || seen.has(cid)) continue;
        const done = (ex.sets || []).some((st) => st?.completed && !st?.skipped);
        if (!done) continue;
        seen.add(cid);
        recentIds.push(cid);
        if (recentIds.length >= 2) break;
      }
      if (recentIds.length >= 2) break;
    }

    return recentIds.map((exerciseId) => ({
      exercise: getExercise(exerciseId),
      analysis: analyzeExerciseEpistemicProgress({
        exerciseId,
        sessions,
        bodyweightEntries,
      }),
    }));
  }, [bodyweightEntries, sessions]);

  return (
    <section aria-label="Next focus" className={`surface flex w-full flex-col justify-between rounded-3xl p-6 ${className}`}>
      <span className="cf-label">Next focus</span>

      {exerciseInsights.length === 0 ? (
        <div className="mt-4 flex flex-1 items-center">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Log 3 sessions of a movement to see clear next-step cues here.
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-1 flex-col justify-center divide-y divide-border/60">
          {exerciseInsights.map(({ exercise, analysis }) => {
            const name = exercise?.name || analysis.exerciseId;
            const insufficient = analysis.trend.status === 'insufficient_data';
            return (
              <button
                key={analysis.exerciseId}
                type="button"
                onClick={() => onSelectExercise?.(analysis.exerciseId)}
                className="group flex w-full items-center justify-between gap-3 py-3.5 text-left first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-foreground">{name}</p>
                  <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                    {insufficient ? analysis.trend.label : analysis.recommendation.text}
                  </p>
                </div>
                <ChevronRight
                  size={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
