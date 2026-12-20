import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { getExercise, normalizeExerciseId } from '@/lib/programData';
import {
  analyzeBodyweightTrend,
  analyzeExerciseEpistemicProgress,
} from '@/engine/progressAnalytics';

const STATUS_BADGE = {
  insufficient_data: { label: 'Baseline', tone: 'text-muted-foreground bg-secondary/70 border-border' },
  progressing: { label: 'Improving', tone: 'text-[var(--success)] bg-[var(--success)]/10 border-[var(--success)]/25' },
  relative_strength_progress: { label: 'Relative strength', tone: 'text-[var(--success)] bg-[var(--success)]/10 border-[var(--success)]/25' },
  tendon_signal: { label: 'Tendon hold', tone: 'text-foreground bg-secondary border-border' },
  low_frequency: { label: 'Low frequency', tone: 'text-muted-foreground bg-secondary/70 border-border' },
  submaximal_effort: { label: 'Effort headroom', tone: 'text-muted-foreground bg-secondary/70 border-border' },
  possible_stall: { label: 'Flat output', tone: 'text-foreground bg-secondary border-border' },
};

// Hevy-inspired scannable epistemic insights card for Progress.jsx.
// Strictly separates observed facts from hypotheses and respects minimum-data gates.
export default function EpistemicInsightsCard({
  sessions = [],
  bodyweightEntries = [],
  onSelectExercise,
}) {
  const bwTrend = useMemo(
    () => analyzeBodyweightTrend(bodyweightEntries),
    [bodyweightEntries],
  );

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
        if (recentIds.length >= 3) break;
      }
      if (recentIds.length >= 3) break;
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
    <section aria-label="Training insights" className="space-y-3">
      <h2 className="cf-label px-0.5">Training insights</h2>

      <div className="surface divide-y divide-border/70 rounded-2xl overflow-hidden">
        {/* Bodyweight baseline / trend */}
        <div className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Bodyweight trend</p>
            <span className="text-xs font-semibold tabular-nums text-foreground">{bwTrend.label}</span>
          </div>
          {bwTrend.status === 'insufficient_data' && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              4 weigh-ins across 14 days needed before bodyweight adjusts progression reads.
            </p>
          )}
        </div>

        {/* Top recent exercises */}
        {exerciseInsights.length === 0 ? (
          <div className="px-4 py-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Log 3 comparable sessions of an exercise to unlock evidence-gated trend insights.
            </p>
          </div>
        ) : (
          exerciseInsights.map(({ exercise, analysis }) => {
            const name = exercise?.name || analysis.exerciseId;
            const insufficient = analysis.trend.status === 'insufficient_data';
            const badge = STATUS_BADGE[analysis.hypothesis.code] || STATUS_BADGE.insufficient_data;
            return (
              <button
                key={analysis.exerciseId}
                type="button"
                onClick={() => onSelectExercise?.(analysis.exerciseId)}
                className="flex min-h-[60px] w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-secondary/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${badge.tone}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium tabular-nums text-foreground/85">
                    {analysis.trend.label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {analysis.hypothesis.summary}
                  </p>
                  {!insufficient && (
                    <p className="mt-1.5 text-xs font-medium text-foreground">
                      Next: {analysis.recommendation.text}
                    </p>
                  )}
                </div>
                <ChevronRight size={16} strokeWidth={1.5} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
