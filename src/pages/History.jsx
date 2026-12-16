import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, StickyNote, Dumbbell, CalendarDays, Home as HomeIcon } from 'lucide-react';
import { categoryColor } from '@/lib/programData';
import { formatDuration } from '@/lib/trainingLogic';
import { useSessions } from '@/hooks/useTrainingData';
import { DataErrorBanner, DataLoadingCard } from '@/components/DataState';

export default function History() {
  const navigate = useNavigate();
  const { data: sessions = [], isLoading, isError, error, refetch } = useSessions();
  const [tab, setTab] = useState('workouts');
  const [showIncomplete, setShowIncomplete] = useState(false);

  const completedSets = (s) => (s.exercises || []).reduce((n, e) => n + (e.sets || []).filter((x) => x.completed && !x.skipped).length, 0);
  const sorted = [...sessions]
    .filter((s) => showIncomplete || completedSets(s) > 0)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const commentSessions = [...sessions].sort((a, b) => new Date(b.date) - new Date(a.date));
  const incompleteCount = sessions.filter((s) => completedSets(s) === 0).length;

  // group workouts by month
  const groups = [];
  sorted.forEach((s) => {
    const d = new Date(s.date);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const label = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, label, items: [] }; groups.push(g); }
    g.items.push(s);
  });

  // collect every note (workout-level + per-exercise) as comment entries
  const comments = [];
  commentSessions.forEach((s) => {
    if (s.note?.trim()) {
      comments.push({ id: `${s.id}-w`, sessionId: s.id, date: s.date, workoutName: s.workoutName, workoutCategory: s.workoutCategory, text: s.note.trim(), exerciseName: null });
    }
    (s.exercises || []).forEach((e, idx) => {
      if (e.note?.trim()) {
        comments.push({ id: `${s.id}-${e.exerciseId}-${idx}`, sessionId: s.id, date: s.date, workoutName: s.workoutName, workoutCategory: s.workoutCategory, text: e.note.trim(), exerciseName: e.name });
      }
    });
  });

  return (
    <div className="apex-page pt-[max(1.5rem,env(safe-area-inset-top))] pb-8 animate-stagger">
      <header className="pb-4">
        <h1 className="text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">History</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Your logged sessions and workout notes</p>
      </header>

      {/* tabs */}
      <div className="surface flex gap-1.5 p-1.5 rounded-2xl mb-5">
        <TabBtn active={tab === 'workouts'} onClick={() => setTab('workouts')} icon={Dumbbell} label="Workouts" count={sorted.length} />
        <TabBtn active={tab === 'comments'} onClick={() => setTab('comments')} icon={StickyNote} label="Comments" count={comments.length} />
      </div>

      {isError && (
        <DataErrorBanner error={error} onRetry={refetch} className="mb-4" />
      )}

      {isLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading workout history…" />
      ) : tab === 'workouts' ? (
        <div className="space-y-6 animate-stagger">
          {incompleteCount > 0 && (
            <button
              type="button"
              onClick={() => setShowIncomplete((v) => !v)}
              className="surface-subtle apex-press flex min-h-[44px] w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs"
            >
              <span className="text-muted-foreground">
                {showIncomplete ? 'Showing' : 'Hiding'} {incompleteCount} incomplete {incompleteCount === 1 ? 'session' : 'sessions'}
              </span>
              <span className="shrink-0 text-xs font-semibold text-foreground">
                {showIncomplete ? 'Hide' : 'Show'}
              </span>
            </button>
          )}
          {sorted.length === 0 ? (
            <Empty
              icon={Dumbbell}
              title={incompleteCount > 0 ? 'No completed workouts yet' : 'No workouts logged yet'}
              text={incompleteCount > 0
                ? 'Tap Show above to inspect or remove incomplete sessions, or start a new session.'
                : 'Complete a workout to start building your training log.'}
              primaryTo="/"
              primaryLabel="Go to Today"
              secondaryTo="/plan"
              secondaryLabel="View Plan"
            />
          ) : (
            groups.map((g) => (
              <div key={g.key}>
                <p className="mb-2.5 px-0.5 text-xs font-semibold text-muted-foreground">{g.label}</p>
                <div className="space-y-2 animate-stagger">
                  {g.items.map((s) => (
                    <SessionRow key={s.id} session={s} onOpen={() => navigate(`/history/${s.id}`)} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        comments.length === 0 ? (
          <Empty
            icon={StickyNote}
            title="No notes yet"
            text="Add notes during a workout or on the summary screen to see them here."
            primaryTo="/"
            primaryLabel="Go to Today"
            secondaryTo="/plan"
            secondaryLabel="View Plan"
          />
        ) : (
          <div className="space-y-2 animate-stagger">
            {comments.map((c) => (
              <CommentRow key={c.id} comment={c} onOpen={() => navigate(`/history/${c.sessionId}`)} />
            ))}
          </div>
        )
      )}
    </div>
  );
}

function TabBtn({ active, onClick, icon: Icon, label, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`apex-press flex-1 h-10 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
        active
          ? 'bg-[var(--brand)] text-[var(--accent-ink)]'
          : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      <Icon size={16} strokeWidth={1.5} /> {label} <span className={`text-xs tnum ${active ? 'opacity-80' : 'opacity-65'}`}>{count}</span>
    </button>
  );
}

function Empty({ icon: Icon, title, text, primaryTo, primaryLabel, secondaryTo, secondaryLabel }) {
  return (
    <div className="surface rounded-2xl p-6 text-center animate-fade-in-up">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
        <Icon size={18} strokeWidth={1.5} />
      </div>
      <p className="text-base font-semibold">{title}</p>
      <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground">{text}</p>
      <div className="mt-5 flex items-center justify-center gap-3">
        <Link
          to={primaryTo}
          className="apex-press inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
        >
          <HomeIcon size={16} strokeWidth={1.5} /> {primaryLabel}
        </Link>
        <Link
          to={secondaryTo}
          className="surface-subtle apex-press inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-medium text-foreground"
        >
          <CalendarDays size={16} strokeWidth={1.5} /> {secondaryLabel}
        </Link>
      </div>
    </div>
  );
}

function SessionRow({ session, onOpen }) {
  const accent = categoryColor(session.workoutCategory);
  const sets = (session.exercises || []).reduce((n, e) => n + (e.sets || []).filter((x) => x.completed && !x.skipped).length, 0);
  const secs = session.durationSec != null ? session.durationSec : (session.finishedAt && session.startedAt ? Math.round((session.finishedAt - session.startedAt) / 1000) : null);
  const dur = secs != null ? formatDuration(secs) : null;
  const note = session.note?.trim();

  return (
    <button
      type="button"
      onClick={onOpen}
      className="surface apex-press w-full flex items-center gap-3.5 p-3.5 rounded-2xl text-left"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
        <Dumbbell size={16} strokeWidth={1.5} />
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} aria-hidden="true" />
          <p className="truncate text-sm font-medium">{session.workoutName}</p>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
          {formatDate(session.date)} · {sets} sets{dur ? ` · ${dur}` : ''}{session.timeBudgetMin ? ` · ${session.timeBudgetMin} min planned` : (session.mode && session.mode !== 'full' ? ` · ${cap(session.mode)}` : '')}
        </p>
        {note && (
          <div className="flex items-center gap-1.5 mt-1 min-w-0">
            <StickyNote size={12} strokeWidth={1.5} className="shrink-0 text-muted-foreground" />
            <span className="text-xs text-muted-foreground truncate">{note}</span>
          </div>
        )}
      </div>
      <ChevronRight size={16} strokeWidth={1.5} className="text-muted-foreground shrink-0" />
    </button>
  );
}

function CommentRow({ comment, onOpen }) {
  const accent = categoryColor(comment.workoutCategory);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="surface apex-press w-full flex items-start gap-3.5 p-3.5 rounded-2xl text-left"
    >
      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
        <StickyNote size={16} strokeWidth={1.5} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground/90 line-clamp-3">{comment.text}</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} aria-hidden="true" />
          <span className="truncate">{comment.exerciseName ? `${comment.exerciseName} · ` : ''}{comment.workoutName} · {formatDate(comment.date)}</span>
        </p>
      </div>
      <ChevronRight size={16} strokeWidth={1.5} className="text-muted-foreground shrink-0 mt-1.5" />
    </button>
  );
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}