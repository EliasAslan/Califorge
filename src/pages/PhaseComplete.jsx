import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { Trophy, Clock, Dumbbell, Flame, TrendingUp, ArrowRight, PenLine } from 'lucide-react';
import { getActiveProgram, accentColor } from '@/lib/programData';
import {
  getCurrentCycleSessions, getCycleConsistency, getProgramImprovements, formatDuration, getProgramDurationWeeks,
} from '@/lib/trainingLogic';
import { startNewCycle, loadSettings, saveSettings } from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import ExerciseVisual from '@/components/ExerciseVisual';

export default function PhaseComplete() {
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const [reflection, setReflection] = useState('');
  const program = getActiveProgram();
  const totalWeeks = getProgramDurationWeeks(program.id);
  const accent = accentColor();

  // confetti celebration on mount
  useEffect(() => {
    const systemReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const reduce = loadSettings().reduceMotion || systemReduced;
    if (reduce) return undefined;
    const fire = (x, y) =>
      confetti({ particleCount: 72, spread: 68, origin: { x, y }, colors: [accent, '#ffffff', '#94a3b8'], disableForReducedMotion: true });
    fire(0.25, 0.6);
    const t1 = window.setTimeout(() => fire(0.75, 0.6), 180);
    const t2 = window.setTimeout(() => fire(0.5, 0.5), 360);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [accent]);

  const programSessions = useMemo(
    () => getCurrentCycleSessions(sessions, program.id).sort((a, b) => new Date(a.date) - new Date(b.date)),
    [sessions, program.id],
  );

  const stats = useMemo(() => {
    const workouts = programSessions.length;
    const totalSets = programSessions.reduce(
      (n, s) => n + (s.exercises || []).reduce((m, e) => m + (e.sets || []).filter((x) => x.completed && !x.skipped).length, 0),
      0,
    );
    const durationSec = programSessions.reduce((n, s) => n + (s.durationSec || 0), 0);
    const consistency = getCycleConsistency(programSessions, totalWeeks, program.id);
    return { workouts, totalSets, durationSec, consistency };
  }, [programSessions, program.id, totalWeeks]);

  const improvements = useMemo(
    () => getProgramImprovements(sessions, program.id),
    [sessions, program.id],
  );

  // prefill reflection if previously saved for this phase
  useEffect(() => {
    const reviews = loadSettings().phaseReviews || {};
    setReflection(reviews[program.id] || '');
  }, [program.id]);

  const saveReflection = (text) => {
    const s = loadSettings();
    const reviews = { ...(s.phaseReviews || {}) };
    if (text.trim()) reviews[program.id] = text.trim();
    else delete reviews[program.id];
    saveSettings({ ...s, phaseReviews: reviews });
  };

  const startNextCycle = () => {
    saveReflection(reflection);
    startNewCycle(program.id);
    navigate('/');
  };

  const switchPhase = () => {
    saveReflection(reflection);
    startNewCycle(program.id);
    navigate('/profile');
  };

  return (
    <div className="cf-page flex min-h-screen flex-col pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="mt-4 text-center">
        <div className="surface mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl animate-scale-in">
          <Trophy size={30} strokeWidth={2.2} className="text-foreground" />
        </div>
        <p className="cf-label">{program.name} cycle</p>
        <h1 className="mt-1 text-[1.95rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-balance">
          Cycle complete
        </h1>
        <p className="mx-auto mt-2 max-w-[30ch] text-sm leading-relaxed text-muted-foreground">
          Your {totalWeeks}-week training block is done. Here is what you built.
        </p>
      </div>

      {/* stats */}
      <div className="mt-6 grid grid-cols-3 gap-2.5">
        <Stat icon={Dumbbell} label="Workouts" value={stats.workouts} accent={accent} />
        <Stat icon={Clock} label="Total time" value={formatDuration(stats.durationSec) || '0s'} accent={accent} />
        <Stat icon={Flame} label="Consistency" value={`${stats.consistency.percent}%`} accent={accent} />
      </div>

      {/* consistency detail */}
      <div className="surface mt-3 rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Cycle consistency</span>
          <span className="tnum font-semibold">{stats.consistency.completed}/{stats.consistency.planned} planned sessions</span>
        </div>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-border">
          <div className="h-full rounded-full" style={{ width: `${stats.consistency.percent}%`, background: 'var(--brand)' }} />
        </div>
      </div>

      {/* notable improvements */}
      <section className="mt-6">
        <p className="cf-label mb-2.5 px-0.5">Notable improvements</p>
        {improvements.length === 0 ? (
          <p className="surface rounded-2xl p-4 text-sm text-muted-foreground">
            Not enough data to compare yet. Keep recording your sessions to build a clearer picture.
          </p>
        ) : (
          <div className="space-y-2">
            {improvements.map((imp) => (
              <div key={imp.exerciseId} className="surface flex items-center gap-3 rounded-2xl p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/60 p-0.5">
                  <ExerciseVisual visualId={imp.visualId} category={imp.category} animate={false} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{imp.name}</p>
                  <p className="tnum mt-0.5 text-xs text-muted-foreground">
                    {imp.from}{imp.unit} → {imp.to}{imp.unit}
                  </p>
                </div>
                <span
                  className="tnum inline-flex shrink-0 items-center gap-1 text-xs font-bold"
                  style={{ color: 'var(--grade-solid)' }}
                >
                  <TrendingUp size={13} aria-hidden="true" /> +{imp.delta}{imp.unit}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* reflection */}
      <section className="mt-6">
        <label htmlFor="phase-reflection" className="cf-label mb-2 inline-flex items-center gap-1.5 px-0.5">
          <PenLine size={12} aria-hidden="true" /> Reflection
        </label>
        <textarea
          id="phase-reflection"
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="What worked, what to change next cycle…"
          rows={3}
          className="surface w-full resize-none rounded-2xl p-3.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus:border-foreground/30 focus:outline-none"
        />
      </section>

      <div className="mt-auto pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
        <button
          type="button"
          onClick={startNextCycle}
          className="cf-press flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold"
          style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
        >
          Start next cycle <ArrowRight size={17} />
        </button>
        <button
          type="button"
          onClick={switchPhase}
          className="surface-subtle cf-press mt-2.5 h-11 w-full rounded-xl text-sm font-semibold text-foreground"
        >
          Switch program
        </button>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, accent }) {
  return (
    <div className="surface rounded-2xl p-3.5 text-center">
      <Icon size={15} className="mx-auto text-muted-foreground" style={accent ? { color: accent } : undefined} />
      <p className="tnum mt-1.5 text-xl font-extrabold tracking-tight">{value}</p>
      <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">{label}</p>
    </div>
  );
}