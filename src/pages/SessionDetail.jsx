import React, { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, StickyNote, Dumbbell, Trash2 } from 'lucide-react';
import { categoryColor, getExercise, MODES } from '@/lib/programData';
import { formatSetResult, formatDuration, collectExerciseSetTags } from '@/lib/trainingLogic';
import { useSessions, useDeleteSession } from '@/hooks/useTrainingData';
import ExerciseVisual from '@/components/ExerciseVisual';
import ConfirmSheet from '@/components/ConfirmSheet';
import { toast } from '@/components/ui/use-toast';

export default function SessionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const { mutateAsync: deleteSession, isPending: deleting } = useDeleteSession();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const session = sessions.find((s) => s.id === id);

  const goBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate('/history');
    }
  };

  if (!session) {
    return (
      <div className="apex-page pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
        <button
          type="button"
          onClick={goBack}
          className="apex-press mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft size={18} /> Back
        </button>
        <div className="surface mt-4 rounded-2xl p-6 text-center">
          <p className="text-base font-bold">Session not found</p>
          <p className="mt-1 text-sm text-muted-foreground">This workout log may have been deleted or cleared.</p>
          <Link
            to="/history"
            className="apex-press mt-4 inline-flex h-11 items-center rounded-xl bg-[var(--brand)] px-4 text-xs font-bold text-[var(--brand-fg)]"
          >
            Open History
          </Link>
        </div>
      </div>
    );
  }

  const accent = categoryColor(session.workoutCategory);
  const secs = session.durationSec != null ? session.durationSec : (session.finishedAt && session.startedAt ? Math.round((session.finishedAt - session.startedAt) / 1000) : null);
  const dur = secs != null ? formatDuration(secs) : null;
  const note = session.note?.trim();

  const handleDelete = async () => {
    try {
      await deleteSession(session.id);
      setConfirmDeleteOpen(false);
      toast({ title: 'Session deleted', description: `${session.workoutName} was removed from your history.` });
      navigate('/history', { replace: true });
    } catch (error) {
      toast({ title: 'Could not delete session', description: error.message || 'Please try again.', variant: 'destructive' });
    }
  };

  return (
    <div className="apex-page animate-stagger pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goBack}
          className="apex-press inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft size={18} /> Back
        </button>
        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(true)}
          aria-label="Delete session"
          title="Delete session"
          className="apex-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-destructive"
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>

      <header className="flex items-start gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl" style={{ background: `color-mix(in srgb, ${accent} 16%, transparent)` }}>
          <Dumbbell size={25} style={{ color: accent }} />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-xs font-semibold tabular-nums" style={{ color: accent }}>
            {formatDate(session.date)} · Week {session.week}
          </p>
          <h1 className="mt-1 text-[1.5rem] font-extrabold leading-tight tracking-[-0.025em]">{session.workoutName}</h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {session.timeBudgetMin ? `${session.timeBudgetMin} min planned` : (MODES[session.mode]?.label || 'Full')}{dur ? ` · ${dur}` : ''}
          </p>
        </div>
      </header>

      {/* workout note */}
      {note && (
        <div className="surface mt-5 rounded-2xl p-4">
          <p className="apex-label mb-1.5 inline-flex items-center gap-1.5">
            <StickyNote size={12} /> Session note
          </p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{note}</p>
        </div>
      )}

      {/* exercises */}
      <p className="apex-label mt-6 mb-2.5 px-0.5">Exercises</p>
      <div className="space-y-2">
        {(session.exercises || []).map((e, index) => {
          const results = (e.sets || []).filter((s) => s.completed && !s.skipped);
          const exNote = e.note?.trim();
          const tags = collectExerciseSetTags(results);
          const exDef = getExercise(e.exerciseId);
          const content = (
            <>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/60 p-1">
                  <ExerciseVisual visualId={e.visualId} category={e.category} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold">{e.name}</p>
                    {e.progression && (
                      <span className="shrink-0 text-[11px] font-medium text-muted-foreground">· {e.progression}</span>
                    )}
                  </div>
                  <p className="tnum mt-0.5 text-xs text-muted-foreground">
                    {results.length ? results.map((s) => formatSetResult(s, e.type, { hideProgression: !!e.progression })).join(' · ') : 'No completed sets'}
                  </p>
                  {tags.length > 0 && (
                    <p className="mt-1 text-[11px] font-semibold">
                      {tags.map((tag, ti) => (
                        <span
                          key={tag.id}
                          style={{ color: tag.kind === 'tendon' ? 'var(--grade-caution)' : 'hsl(var(--muted-foreground))' }}
                        >
                          {ti > 0 ? ' · ' : ''}{tag.label}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                {exDef && <ChevronRight size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />}
              </div>
              {exNote && (
                <p className="mt-2.5 inline-flex items-start gap-1.5 border-t border-border/70 pt-2 text-xs text-muted-foreground">
                  <StickyNote size={11} className="mt-0.5 shrink-0" />
                  <span className="whitespace-pre-wrap">{exNote}</span>
                </p>
              )}
            </>
          );
          return exDef ? (
            <Link
              key={`${e.exerciseId}-${index}`}
              to={`/progress/exercise/${exDef.id}`}
              className="surface apex-press block rounded-2xl p-3.5"
            >
              {content}
            </Link>
          ) : (
            <div key={`${e.exerciseId}-${index}`} className="surface rounded-2xl p-3.5">
              {content}
            </div>
          );
        })}
      </div>

      <ConfirmSheet
        open={confirmDeleteOpen}
        title={`Delete ${session.workoutName}?`}
        description="This logged session will be permanently removed from your history and progress metrics."
        confirmLabel="Delete session"
        destructive
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}