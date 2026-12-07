import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { getSchedule, getActiveProgram, getWorkout, categoryColor } from '@/lib/programData';
import { getPhaseForWeek, getWeekMeta, isDeloadWeek, isTestWeek, buildSession, planWorkoutForTimeBudget } from '@/lib/trainingLogic';
import { loadCurrentWeek, saveCurrentWeek, startNewCycle, loadActiveSession, saveActiveSession, getEnjoyment, loadSettings } from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import { Dumbbell, Moon } from 'lucide-react';

const DOW_TO_SCHED = [6, 0, 1, 2, 3, 4, 5];

export default function Plan() {
  const navigate = useNavigate();
  const [week, setWeek] = useState(1);
  const [active, setActive] = useState(null);
  const [availableMinutes, setAvailableMinutes] = useState(30);
  const { data: sessions = [] } = useSessions();
  useEffect(() => {
    setWeek(loadCurrentWeek());
    setActive(loadActiveSession());
  }, []);

  const startWorkout = (workoutId) => {
    if (active) { navigate('/workout'); return; }
    const workout = getWorkout(workoutId);
    const programId = getActiveProgram().id;
    const context = { sessions, enjoyment: getEnjoyment(), equipment: loadSettings().equipment, programId };
    const plan = planWorkoutForTimeBudget(workout, week, availableMinutes, context);
    if (!plan.exercisePlan.length) return;
    const session = buildSession(workoutId, week, plan.mode, {
      ...context,
      exercisePlan: plan.exercisePlan,
      timeBudgetMin: availableMinutes,
    });
    if (!session) return;
    saveActiveSession(session);
    triggerFeedback('workoutStart');
    navigate('/workout');
  };

  const selectWeek = (w) => {
    if (w === 1 && week !== 1) startNewCycle();
    else saveCurrentWeek(w);
    setWeek(w);
  };
  const phase = getPhaseForWeek(week);
  const weekMeta = getWeekMeta(week);
  const todayIdx = DOW_TO_SCHED[new Date().getDay()];

  return (
    <div className="apex-page px-5 pt-[max(1.35rem,env(safe-area-inset-top))] pb-8 animate-stagger">
      <header className="pb-5">
        <h1 className="text-[1.75rem] font-bold leading-[1.12] tracking-[-0.025em]">{getActiveProgram().name}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Your eight-week structure, at a glance.</p>
      </header>

      <section aria-label="Choose training week" className="mb-4">
        <div className="mb-2.5 flex items-center justify-between px-0.5">
          <p className="text-xs font-medium text-muted-foreground">Training cycle</p>
          <p className="text-xs font-medium tabular-nums text-muted-foreground">Week {week} of 8</p>
        </div>
        <div className="grid grid-cols-8 gap-1.5">
          {Array.from({ length: 8 }, (_, i) => i + 1).map((w) => {
            const selected = w === week;
            const wm = getWeekMeta(w);
            const pastel = phasePastel(wm.phase);
            return (
              <button
                key={w}
                type="button"
                onClick={() => selectWeek(w)}
                aria-pressed={selected}
                aria-label={`Week ${w}: ${wm.phase}`}
                className={`apex-press relative flex h-[54px] flex-col items-center justify-center rounded-xl transition-all ${
                  selected
                    ? 'text-[var(--pastel-ink)] shadow-sm'
                    : 'liquid-glass-subtle text-muted-foreground hover:text-foreground'
                }`}
                style={selected ? { background: pastel } : undefined}
              >
                <span className={`text-[10px] font-semibold ${selected ? 'text-[var(--pastel-ink)]/75' : 'text-muted-foreground'}`}>W</span>
                <span className="mt-0.5 text-base font-bold leading-none tabular-nums">{w}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="liquid-glass rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Current phase</p>
            <h2 className="mt-0.5 text-xl font-bold tracking-tight">Week {week}</h2>
          </div>
          <span className="liquid-glass-subtle inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-foreground">
            <span className="h-2 w-2 rounded-full" style={{ background: phasePastel(phase.key) }} />
            {phase.label}
          </span>
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{weekMeta.note}</p>
        {(isDeloadWeek(week) || isTestWeek(week)) && (
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <span
              className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--pastel-ink)]"
              style={{ background: phasePastel(phase.key) }}
            >
              {isDeloadWeek(week) ? 'Lighter week · Reduce sets and focus on recovery.' : 'Test week · Check key skills and strength movements.'}
            </span>
          </div>
        )}
        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${i < week ? '' : 'bg-foreground/10'}`}
              style={i < week ? { background: phasePastel(phase.key) } : undefined}
            />
          ))}
        </div>
      </section>

      <section className="liquid-glass mt-4 rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Session length</p>
            <p className="mt-0.5 text-sm font-semibold">How much time have you got?</p>
          </div>
          <span className="rounded-full bg-[var(--pastel-mint)] px-2.5 py-1 text-xs font-bold tabular-nums text-[var(--pastel-ink)]">
            {availableMinutes} min
          </span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[15, 25, 40, 60].map((minutes) => {
            const selected = availableMinutes === minutes;
            return (
              <button
                key={minutes}
                type="button"
                onClick={() => setAvailableMinutes(minutes)}
                aria-pressed={selected}
                className={`apex-press h-10 rounded-xl text-xs font-semibold transition-all ${
                  selected
                    ? 'bg-[var(--pastel-butter)] text-[var(--pastel-ink)] shadow-sm'
                    : 'liquid-glass-subtle text-muted-foreground hover:text-foreground'
                }`}
              >
                {minutes} min
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">The workout adjusts exercise selection and volume to fit.</p>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-end justify-between px-0.5">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Your schedule</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Weekly structure</p>
          </div>
          <p className="text-xs text-muted-foreground">Tap a session to start</p>
        </div>
        <div className="space-y-2 animate-stagger">
          {getSchedule().map((d, i) => {
            const isToday = i === todayIdx;
            const workout = d.workoutId ? getWorkout(d.workoutId) : null;
            const accent = categoryColor(workout ? workout.category : 'skill');
            const isActiveWorkout = active && workout && active.workoutId === workout.id;
            const status = isActiveWorkout ? 'Resume' : isToday ? 'Today' : null;
            return workout ? (
              <button
                key={d.day}
                type="button"
                onClick={() => startWorkout(d.workoutId)}
                className={`liquid-glass apex-press group flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ${
                  isToday ? 'ring-1 ring-[var(--pastel-butter)]/50' : ''
                }`}
              >
                <span className={`w-9 shrink-0 text-center text-xs font-semibold ${isToday ? 'text-foreground' : 'text-muted-foreground'}`}>{d.short}</span>
                <span className="h-8 w-px shrink-0 bg-foreground/10" />
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: `${accent}20`, color: accent }}
                >
                  <Dumbbell size={17} strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{workout.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">{workout.subtitle}</span>
                </span>
                {status && (
                  <span
                    className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--pastel-ink)]"
                    style={{ background: isActiveWorkout ? 'var(--pastel-pink)' : 'var(--pastel-butter)' }}
                  >
                    {status}
                  </span>
                )}
              </button>
            ) : (
              <div
                key={d.day}
                className={`liquid-glass-subtle flex items-center gap-3 rounded-2xl p-3.5 ${
                  isToday ? 'ring-1 ring-[var(--pastel-mint)]/45' : 'opacity-85'
                }`}
              >
                <span className={`w-9 shrink-0 text-center text-xs font-semibold ${isToday ? 'text-foreground' : 'text-muted-foreground'}`}>{d.short}</span>
                <span className="h-8 w-px shrink-0 bg-foreground/10" />
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-muted-foreground">
                  <Moon size={16} strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-muted-foreground">Rest day</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground/75">Recovery is part of the program</span>
                </span>
                {isToday && (
                  <span className="shrink-0 rounded-full bg-[var(--pastel-mint)] px-2.5 py-1 text-[11px] font-semibold text-[var(--pastel-ink)]">
                    Today
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <p className="mt-6 border-t border-foreground/10 pt-3.5 text-xs leading-relaxed text-muted-foreground">This is your structure, not a checklist to catch up on. Follow the next session when you're ready.</p>
    </div>
  );
}

function phasePastel(key) {
  if (key === 'deload') return 'var(--pastel-mint)';
  if (key === 'test' || key === 'comparison') return 'var(--pastel-pink)';
  return 'var(--pastel-butter)';
}