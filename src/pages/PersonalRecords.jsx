import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Trophy } from 'lucide-react';
import { CATEGORIES } from '@/lib/programData';
import { useSessions } from '@/hooks/useTrainingData';
import { getAllPersonalRecords } from '@/lib/trainingLogic';
import { haptic } from '@/lib/workoutFeedback';
import ExerciseVisual from '@/components/ExerciseVisual';
import { BackButton, DataErrorBanner, DataLoadingCard } from '@/components/DataState';

const TYPE_LABEL = {
  weighted: 'Max load',
  hold: 'Longest hold',
  reps_hold: 'Best hold + reps',
  reps: 'Max reps',
  skill: 'Best hold',
  prehab: 'Best',
};

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'core', label: 'Core' },
  { id: 'skill', label: 'Skill' },
];

export default function PersonalRecords() {
  const { data: sessions = [], isLoading, isError, error, refetch } = useSessions();
  const [filter, setFilter] = useState('all');
  const records = getAllPersonalRecords(sessions);
  const filtered = filter === 'all'
    ? records
    : records.filter((pr) => pr.category === filter);
  const featured = records[0] || null;

  return (
    <div className="apex-page animate-stagger pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackButton fallback="/progress" label="Progress" />

      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-[-0.03em]">Personal records</h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {records.length} {records.length === 1 ? 'record' : 'records'} across tracked movements.
          </p>
        </div>
        <Link
          to="/progress/skills"
          className="surface apex-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-foreground"
        >
          <Trophy size={13} style={{ color: 'var(--brand)' }} aria-hidden="true" />
          Skill tracks
        </Link>
      </header>

      {isError && (
        <DataErrorBanner error={error} onRetry={refetch} className="mt-5" />
      )}

      {isLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading personal records…" className="mt-5" />
      ) : records.length === 0 ? (
        <section className="surface mt-5 rounded-3xl p-6 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-border/70 bg-background/60 p-2 opacity-70">
            <ExerciseVisual visualId="pullup" category="pull" animate={false} className="h-full w-full" />
          </div>
          <p className="mt-4 text-sm font-bold text-foreground">No records logged yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Finish a workout to start tracking best reps, holds, and added loads.
          </p>
          <Link
            to="/"
            className="apex-press mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-foreground px-5 text-xs font-bold text-background"
          >
            Go to Today
          </Link>
        </section>
      ) : (
        <>
          {/* Featured Latest PR Spotlight */}
          {featured && (
            <Link
              to={`/progress/exercise/${featured.exerciseId}`}
              className="surface apex-press mt-5 flex items-center gap-4 rounded-3xl p-5"
            >
              <div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl border border-border/70 bg-background/60 p-2">
                <ExerciseVisual visualId={featured.visualId} category={featured.category} className="h-full w-full" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="apex-label">Latest record</p>
                <p className="mt-1 truncate text-lg font-extrabold tracking-tight text-foreground">{featured.name}</p>
                <p className="mt-1 text-[1.45rem] font-extrabold leading-none tabular-nums" style={{ color: 'var(--brand)' }}>
                  {featured.record.label}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {TYPE_LABEL[featured.type] || 'Best'} · {new Date(featured.record.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </p>
              </div>
              <ChevronRight size={17} className="shrink-0 text-muted-foreground" />
            </Link>
          )}

          {/* Category filter tabs */}
          <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filter records by category">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => { haptic('selection'); setFilter(tab.id); }}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-foreground text-background'
                      : 'surface text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <p className="surface mt-3 rounded-2xl p-5 text-center text-xs text-muted-foreground">
              No {filter} records logged yet.
            </p>
          ) : (
            <div className="surface mt-3 divide-y divide-border/60 rounded-3xl px-4">
              {filtered.map((pr) => (
                <Link
                  key={pr.exerciseId}
                  to={`/progress/exercise/${pr.exerciseId}`}
                  className="apex-press flex min-h-[64px] items-center gap-3 py-3"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-border/70 bg-background/60 p-1">
                    <ExerciseVisual visualId={pr.visualId} category={pr.category} className="h-full w-full" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-bold text-foreground">{pr.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {CATEGORIES[pr.category]?.label || pr.category}
                      {' · '}{TYPE_LABEL[pr.type] || 'Best'}
                      {' · '}{new Date(pr.record.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                  <span className="shrink-0 text-[14.5px] font-extrabold tabular-nums text-foreground">
                    {pr.record.label}
                  </span>
                  <ChevronRight size={15} className="shrink-0 text-muted-foreground" />
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
