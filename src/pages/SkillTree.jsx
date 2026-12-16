import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Lock, ChevronRight } from 'lucide-react';
import { getExercise } from '@/lib/programData';
import { useSessions } from '@/hooks/useTrainingData';
import { SKILL_TRACKS, getSkillTracksStatus, getSkillLeaderboard } from '@/lib/skills';
import { haptic } from '@/lib/workoutFeedback';
import ExerciseVisual from '@/components/ExerciseVisual';
import { BackButton, DataErrorBanner, DataLoadingCard } from '@/components/DataState';

export default function SkillTree() {
  const { data: sessions = [], isLoading, isError, error, refetch } = useSessions();
  const [activeTrackId, setActiveTrackId] = useState('front_lever');
  const tracks = getSkillTracksStatus(sessions);
  const { track: activeTrack, rows } = getSkillLeaderboard(activeTrackId, sessions);
  const loggedCount = rows.filter((r) => r.achieved).length;

  return (
    <div className="apex-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackButton fallback="/progress" label="Progress" />

      <header>
        <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-[-0.03em]">Skill tracks</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live progression tiers, personal bests, and benchmark mastery across every skill tree.
        </p>
      </header>

      {isError && (
        <DataErrorBanner error={error} onRetry={refetch} className="mt-5" />
      )}

      {isLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading skill tracks…" className="mt-5" />
      ) : (
      <>

      {/* Segmented track selector */}
      <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Skill tracks">
        {SKILL_TRACKS.map((t) => {
          const selected = t.id === activeTrackId;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => { haptic('selection'); setActiveTrackId(t.id); }}
              className={`apex-press min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-bold transition-colors ${
                selected
                  ? 'bg-foreground text-background'
                  : 'surface text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.name}
            </button>
          );
        })}
      </div>

      {/* Active Track Leaderboard */}
      <section aria-label={`${activeTrack.name} progression tiers`} className="surface mt-4 rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-4">
          <div className="flex items-center gap-3">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-border/70 bg-background/60 p-1.5">
              <ExerciseVisual visualId={activeTrack.visualId} category={activeTrack.category} className="h-full w-full" />
            </span>
            <div>
              <p className="apex-label">Progression ladder</p>
              <h2 className="mt-0.5 text-lg font-extrabold tracking-tight">{activeTrack.name}</h2>
            </div>
          </div>
          <span className="text-xs font-bold tabular-nums text-muted-foreground">
            {loggedCount}/{rows.length} mastered
          </span>
        </div>

        <ol className="mt-3 divide-y divide-border/60">
          {rows.map((row) => {
            const gradeColor = `var(${row.grade.colorVar})`;
            const exDef = getExercise(row.exerciseId);
            const visualId = exDef?.visualId || activeTrack.visualId;
            return (
              <li key={row.exerciseId}>
                <Link
                  to={`/progress/exercise/${row.exerciseId}`}
                  className="apex-press block py-3.5 transition-opacity hover:opacity-85"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-border/70 bg-background/60 p-1">
                        <ExerciseVisual visualId={visualId} category={activeTrack.category} className="h-full w-full" />
                        <span
                          className="absolute -left-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-md text-[10px] font-extrabold tabular-nums"
                          style={
                            row.achieved
                              ? { background: gradeColor, color: 'var(--accent-ink)' }
                              : { background: 'hsl(var(--secondary))', color: 'hsl(var(--muted-foreground))' }
                          }
                        >
                          {row.tier}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-bold text-foreground">{row.exerciseName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          Target {row.benchmarkLabel} · {row.sessionCount > 0 ? `${row.sessionCount} ${row.sessionCount === 1 ? 'session' : 'sessions'}` : row.difficulty}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="text-[15px] font-extrabold tabular-nums text-foreground">{row.bestLabel}</p>
                        <p className="mt-0.5 text-[11px] font-bold" style={{ color: gradeColor }}>
                          {row.grade.label}
                        </p>
                      </div>
                      <ChevronRight size={15} className="text-muted-foreground" />
                    </div>
                  </div>

                  {/* Mastery bar */}
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-border/80">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${row.pct}%`,
                        background: gradeColor,
                      }}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {/* All Skill Tracks Overview */}
      <h2 className="mt-7 mb-3 text-sm font-bold text-muted-foreground">All skill tracks</h2>
      <div className="space-y-3">
        {tracks.map((t) => {
          const cur = t.status.current;
          const activeLevel = cur >= 0 ? t.levels[cur] : t.levels[0];
          const activeEx = activeLevel ? getExercise(activeLevel.exerciseId) : null;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { haptic('selection'); setActiveTrackId(t.id); }}
              className="surface apex-press block w-full rounded-3xl p-4 text-left transition-colors"
              style={
                t.id === activeTrackId
                  ? { borderColor: 'color-mix(in srgb, var(--brand) 60%, hsl(var(--border)))' }
                  : undefined
              }
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-border/70 bg-background/60 p-1">
                    <ExerciseVisual visualId={activeEx?.visualId || t.visualId} category={t.category} className="h-full w-full" />
                  </span>
                  <div>
                    <p className="text-[15px] font-bold text-foreground">{t.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {cur >= 0 ? `${t.levels[cur].label} · ${t.status.details[cur].bestLabel}` : 'Not started'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold tabular-nums text-muted-foreground">
                  {t.status.achieved.filter(Boolean).length}/{t.levels.length}
                </span>
              </div>

              <div className="flex items-start gap-1">
                {t.levels.map((lvl, i) => {
                  const achieved = t.status.achieved[i];
                  const isCurrent = i === cur;
                  const gradeColor = `var(${t.status.details[i].grade.colorVar})`;
                  return (
                    <React.Fragment key={lvl.exerciseId}>
                      {i > 0 && (
                        <div
                          className="mt-4 h-0.5 flex-1 rounded-full"
                          style={{ background: i <= cur ? gradeColor : 'hsl(var(--border))' }}
                        />
                      )}
                      <div className="flex shrink-0 flex-col items-center gap-1.5" style={{ width: 60 }}>
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-full"
                          style={
                            achieved
                              ? { background: gradeColor, color: 'var(--accent-ink)' }
                              : isCurrent
                                ? { border: '2px solid var(--brand)', color: 'var(--brand)' }
                                : { border: '1.5px solid hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }
                          }
                        >
                          {achieved ? <Check size={14} strokeWidth={3} /> : isCurrent ? <span className="text-xs font-bold">{i + 1}</span> : <Lock size={11} />}
                        </div>
                        <span
                          className="text-center text-[10px] font-semibold leading-tight"
                          style={{ color: isCurrent || achieved ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground))' }}
                        >
                          {lvl.label}
                        </span>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
      </>
      )}
    </div>
  );
}
