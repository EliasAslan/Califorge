import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import { useSessions } from '@/hooks/useTrainingData';
import { getAllPersonalRecords } from '@/lib/trainingLogic';
import ExerciseVisual from '@/components/ExerciseVisual';

const TYPE_LABEL = {
  weighted: 'Max weight',
  hold: 'Longest hold',
  reps_hold: 'Best hold + reps',
  reps: 'Max reps',
  skill: 'Best hold',
  prehab: 'Best',
};

export default function PersonalRecords() {
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const records = getAllPersonalRecords(sessions);

  return (
    <div className="apex-page animate-stagger px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <button
        type="button"
        onClick={() => navigate('/progress')}
        className="apex-press mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft size={18} /> Progress
      </button>

      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.8rem] font-extrabold leading-tight tracking-[-0.03em]">Personal Records</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {records.length} record{records.length === 1 ? '' : 's'} across all tracked exercises.
          </p>
        </div>
        <Link
          to="/progress/skills"
          className="liquid-glass-subtle apex-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-foreground"
        >
          <Trophy size={13} className="text-[var(--grade-strong)]" /> Leaderboards
        </Link>
      </div>

      {records.length === 0 ? (
        <div className="liquid-glass mt-5 rounded-3xl p-6 text-center">
          <p className="text-sm font-semibold text-foreground">No records logged yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Complete a workout to start setting PRs across your progressions.
          </p>
          <Link
            to="/"
            className="apex-press mt-4 inline-flex h-10 items-center justify-center rounded-full bg-[var(--pastel-butter)] px-5 text-xs font-bold text-[#1E1A2E]"
          >
            Go to Today
          </Link>
        </div>
      ) : (
        <div className="mt-5 space-y-2.5">
          {records.map((pr) => (
            <Link
              key={pr.exerciseId}
              to={`/exercise/${pr.exerciseId}`}
              className="liquid-glass apex-press flex items-center gap-3 rounded-2xl p-3.5"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-background/60">
                <ExerciseVisual visualId={pr.visualId} category={pr.category} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold text-foreground">{pr.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {TYPE_LABEL[pr.type] || 'Best'} · {new Date(pr.record.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </p>
              </div>
              <span className="grade-pill shrink-0 bg-[var(--pastel-butter)]/15 text-[var(--pastel-butter)] tabular-nums">
                {pr.record.label}
              </span>
              <ChevronRight size={15} className="shrink-0 text-muted-foreground/70" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
