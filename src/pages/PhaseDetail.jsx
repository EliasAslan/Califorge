import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { getWeeks, getActiveProgramId } from '@/lib/programData';
import { useSessions } from '@/hooks/useTrainingData';
import { loadCurrentWeek } from '@/lib/storage';
import {
  getCycleWeeks, getPhaseForWeek, getWeekSessions, formatDuration, getCurrentCycleSessions, getProgramDurationWeeks,
} from '@/lib/trainingLogic';
import TrainingLoadChart from '@/components/progress/TrainingLoadChart';
import { BackButton, DataErrorBanner, DataLoadingCard } from '@/components/DataState';

export default function PhaseDetail() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: sessions = [], isLoading, isError, error, refetch } = useSessions();
  const programId = getActiveProgramId();
  const totalWeeks = getProgramDurationWeeks(programId);
  const currentWeek = loadCurrentWeek(programId);
  const programSessions = getCurrentCycleSessions(sessions, programId);
  const weeks = getCycleWeeks(sessions, currentWeek, programId);
  const phase = getPhaseForWeek(currentWeek, programId);
  const weekParam = Number(searchParams.get('week'));
  const initialWeek = Number.isFinite(weekParam) && weekParam >= 1 && weekParam <= totalWeeks ? weekParam : currentWeek;
  const [open, setOpen] = useState(initialWeek);

  useEffect(() => {
    if (Number.isFinite(weekParam) && weekParam >= 1 && weekParam <= totalWeeks) {
      setOpen(weekParam);
    }
  }, [weekParam, totalWeeks]);

  return (
    <div className="cf-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackButton fallback="/progress" label="Progress" />

      <header>
        <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-[-0.03em]">Cycle load</h1>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {phase.label} · Week {currentWeek} of {totalWeeks}
        </p>
      </header>

      {isError && (
        <DataErrorBanner error={error} onRetry={refetch} className="mt-5" />
      )}

      {isLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading cycle load…" className="mt-5" />
      ) : (
      <>
      <div className="mt-5">
        <TrainingLoadChart
          sessions={sessions}
          currentWeek={currentWeek}
          programId={programId}
          selectedWeek={open > 0 ? open : currentWeek}
          onWeekClick={(week) => setOpen(open === week ? -1 : week)}
          showPhaseBands
        />
      </div>

      <div className="mt-4 space-y-2.5">
        {weeks.map((w) => {
          const meta = getWeeks(programId).find((x) => x.week === w.week);
          const isOpen = open === w.week;
          const ws = getWeekSessions(programSessions, w.week);
          return (
            <div
              key={w.week}
              className="surface overflow-hidden rounded-2xl"
              style={w.isCurrent ? { borderColor: 'color-mix(in srgb, var(--brand) 55%, hsl(var(--border)))' } : undefined}
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : w.week)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold tabular-nums"
                    style={
                      w.isCurrent
                        ? { background: 'var(--brand)', color: 'var(--accent-ink)' }
                        : { background: 'hsl(var(--secondary))', color: 'hsl(var(--muted-foreground))' }
                    }
                  >
                    W{w.week}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold capitalize text-foreground">
                      {meta?.phase || `Week ${w.week}`}
                      {w.isCurrent && (
                        <span className="ml-1.5 text-[11px] font-semibold normal-case" style={{ color: 'var(--brand)' }}>
                          · Current
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {w.workouts} {w.workouts === 1 ? 'workout' : 'workouts'} · {w.sets} sets · {formatDuration(w.durationSec) || '0m'}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  size={17}
                  className={`shrink-0 text-muted-foreground transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isOpen && (
                <div className="border-t border-border/70 px-4 pb-3.5 pt-2.5">
                  {ws.length === 0 ? (
                    <p className="py-2 text-xs text-muted-foreground">No sessions logged for Week {w.week} yet.</p>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {ws.map((s) => {
                        const sets = (s.exercises || []).reduce(
                          (n, e) => n + (e?.sets || []).filter((x) => x?.completed && !x?.skipped).length,
                          0,
                        );
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => navigate(`/history/${s.id}`)}
                            className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left transition-opacity hover:opacity-80"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-foreground">{s.workoutName}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                {new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                {' · '}{sets} sets · {formatDuration(s.durationSec) || '0m'}
                              </p>
                            </div>
                            <ChevronRight size={15} className="shrink-0 text-muted-foreground" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      </>
      )}
    </div>
  );
}