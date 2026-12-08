import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, Check, Lock, Trophy, ChevronRight } from 'lucide-react';
import { useSessions } from '@/hooks/useTrainingData';
import { SKILL_TRACKS, getSkillTracksStatus, getSkillLeaderboard } from '@/lib/skills';
import { haptic } from '@/lib/workoutFeedback';
import ExerciseVisual from '@/components/ExerciseVisual';

export default function SkillTree() {
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const [activeTrackId, setActiveTrackId] = useState('front_lever');
  const tracks = getSkillTracksStatus(sessions);
  const { track: activeTrack, rows } = getSkillLeaderboard(activeTrackId, sessions);

  return (
    <div className="apex-page animate-stagger px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <button
        type="button"
        onClick={() => navigate('/progress')}
        className="apex-press mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft size={18} /> Progress
      </button>

      <header>
        <h1 className="text-[1.8rem] font-extrabold leading-tight tracking-[-0.03em]">Skills & Leaderboards</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every progression is tracked as its own exercise with personal benchmarks and grades.
        </p>
      </header>

      {/* Track Selector Pills */}
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Skill tracks">
        {SKILL_TRACKS.map((t) => {
          const selected = t.id === activeTrackId;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => { haptic('selection'); setActiveTrackId(t.id); }}
              className={`apex-press shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition-colors ${
                selected
                  ? 'bg-[var(--pastel-butter)] text-[#1E1A2E]'
                  : 'liquid-glass-subtle text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.name}
            </button>
          );
        })}
      </div>

      {/* Progression Leaderboard Card */}
      <section aria-label={`${activeTrack.name} leaderboard`} className="liquid-glass mt-4 rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-background/55">
              <ExerciseVisual visualId={activeTrack.visualId} category={activeTrack.category} />
            </span>
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
                <Trophy size={12} className="text-[var(--grade-strong)]" />
                Progression leaderboard
              </p>
              <h2 className="text-lg font-extrabold tracking-tight">{activeTrack.name}</h2>
            </div>
          </div>
          <span className="rounded-full bg-secondary/80 px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
            {rows.filter((r) => r.achieved).length}/{rows.length} logged
          </span>
        </div>

        <ol className="mt-4 space-y-2.5">
          {rows.map((row) => {
            const gradeColor = `var(${row.grade.colorVar})`;
            return (
              <li key={row.exerciseId}>
                <Link
                  to={`/exercise/${row.exerciseId}`}
                  className="liquid-glass-subtle apex-press block rounded-2xl p-3.5 transition-colors hover:border-white/20"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold tabular-nums"
                        style={
                          row.achieved
                            ? { background: gradeColor, color: '#1E1A2E' }
                            : { background: 'hsl(var(--secondary))', color: 'hsl(var(--muted-foreground))' }
                        }
                      >
                        {row.tier}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-foreground">{row.exerciseName}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Target {row.benchmarkLabel} · {row.sessionCount > 0 ? `${row.sessionCount} session${row.sessionCount === 1 ? '' : 's'}` : row.difficulty}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="text-right">
                        <p className="text-[15px] font-extrabold tabular-nums text-foreground">{row.bestLabel}</p>
                        <span
                          className="grade-pill mt-0.5"
                          style={{
                            background: `color-mix(in srgb, ${gradeColor} 18%, transparent)`,
                            color: gradeColor,
                          }}
                        >
                          {row.grade.label}
                        </span>
                      </div>
                      <ChevronRight size={15} className="text-muted-foreground/70" />
                    </div>
                  </div>

                  {/* Mastery bar */}
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-background/50">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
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

      {/* All Skill Trees Overview */}
      <h2 className="mt-7 text-sm font-bold text-muted-foreground">All skill tracks</h2>
      <div className="mt-3 space-y-3.5">
        {tracks.map((t) => {
          const cur = t.status.current;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { haptic('selection'); setActiveTrackId(t.id); }}
              className={`liquid-glass apex-press block w-full rounded-3xl p-4 text-left transition-colors ${
                t.id === activeTrackId ? 'border-[var(--pastel-butter)]/40' : ''
              }`}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-background/60">
                    <ExerciseVisual visualId={t.visualId} category={t.category} />
                  </span>
                  <div>
                    <p className="text-[15px] font-bold">{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {cur >= 0 ? `Current: ${t.levels[cur].label} (${t.status.details[cur].bestLabel})` : 'Not started'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-muted-foreground">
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
                      <div className="flex shrink-0 flex-col items-center gap-1.5" style={{ width: 62 }}>
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-full transition-transform"
                          style={
                            achieved
                              ? { background: gradeColor, color: '#1E1A2E' }
                              : isCurrent
                                ? { border: '2px solid var(--brand)', color: 'var(--brand)', background: 'color-mix(in srgb, var(--brand) 14%, transparent)' }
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
    </div>
  );
}
