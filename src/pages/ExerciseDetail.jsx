import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, TrendingUp, Heart } from 'lucide-react';
import {
  getExercise, getProgressionGroupExercises, getCategorizedAlternatives, categoryColor, normalizeExerciseId,
} from '@/lib/programData';
import {
  formatTarget, getPersonalRecord, getProgressionStatus, sessionsForExercise,
  formatSetResult, getExerciseTrend, estimateSetSeconds, collectExerciseSetTags, getRepRecommendation,
  getWeightUnit, kgToDisplayWeight,
} from '@/lib/trainingLogic';
import { getStructuredCoachCue } from '@/lib/coachCues';
import { getEnjoymentFor, setEnjoymentFor } from '@/lib/storage';
import { useSessions, useBodyweightEntries } from '@/hooks/useTrainingData';
import { analyzeExerciseEpistemicProgress } from '@/engine/progressAnalytics';
import ExerciseVisual, { hasPoseMotion } from '@/components/ExerciseVisual';
import ProgressSparkline from '@/components/ProgressSparkline';

const STATUS_GRADE = {
  earned: { label: 'Ready to advance', colorVar: '--grade-elite' },
  on_track: { label: 'On track', colorVar: '--grade-solid' },
  building: { label: 'Building', colorVar: '--grade-building' },
  new: { label: 'New', colorVar: '--grade-novice' },
};

export default function ExerciseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: sessions = [] } = useSessions();
  const { data: bodyweightEntries = [] } = useBodyweightEntries();
  const [phaseMode, setPhaseMode] = useState('auto');

  const routePrefix = pathname.startsWith('/build/')
    ? '/build/exercise'
    : pathname.startsWith('/progress/')
      ? '/progress/exercise'
      : '/exercise';
  const fallbackBackPath = pathname.startsWith('/build/') ? '/build' : '/progress';
  const goBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackBackPath);
    }
  };

  useEffect(() => {
    setPhaseMode('auto');
  }, [id]);

  const ex = getExercise(id);
  if (!ex) {
    return (
      <div className="cf-page px-5 pt-10">
        <button type="button" onClick={goBack} className="text-sm font-semibold text-muted-foreground hover:text-foreground">← Back</button>
        <p className="mt-6 text-muted-foreground">Exercise not found.</p>
      </div>
    );
  }

  const accent = categoryColor(ex.category);
  const weightUnit = getWeightUnit();
  const pr = getPersonalRecord(ex.id, sessions);
  const prog = getProgressionStatus(ex.id, sessions);
  const grade = STATUS_GRADE[prog.status] || STATUS_GRADE.new;
  const history = sessionsForExercise(ex.id, sessions).reverse();
  const rawTrend = getExerciseTrend(ex.id, sessions);
  const trend = ex.type === 'weighted'
    ? rawTrend.map((pt) => ({ ...pt, value: kgToDisplayWeight(pt.value, weightUnit) }))
    : rawTrend;
  const trendUnit = ex.type === 'weighted' ? ` ${weightUnit}` : (ex.type === 'hold' || ex.type === 'reps_hold') ? 's' : ' reps';
  const siblings = getProgressionGroupExercises(ex.progressionGroup);
  const categorizedAlts = getCategorizedAlternatives(ex.id);
  const estSetSec = estimateSetSeconds(ex);
  const coachCue = getStructuredCoachCue(ex);
  const coachSteps = coachCue.steps || coachCue.setup || [];
  const coachRec = getRepRecommendation(ex.id, sessions);
  const epistemic = analyzeExerciseEpistemicProgress({
    exerciseId: ex.id,
    sessions,
    bodyweightEntries,
  });

  return (
    <div className="cf-page animate-stagger pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <button
        type="button"
        onClick={goBack}
        className="cf-press mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft size={18} /> Back
      </button>

      <div className="flex items-start gap-4">
        <div className="surface-subtle flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl p-1.5">
          <ExerciseVisual visualId={ex.visualId} category={ex.category} phaseMode={phaseMode} className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-xs font-medium capitalize" style={{ color: accent }}>{ex.category}</p>
          <h1 className="mt-0.5 text-xl font-semibold leading-tight tracking-[-0.02em]">{ex.name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{ex.variation}</p>
          {hasPoseMotion(ex.visualId) && (
            <div className="cf-segment mt-2.5" role="group" aria-label="Movement phase">
              {[
                { id: 'auto', label: 'Play' },
                { id: 'start', label: 'Start' },
                { id: 'peak', label: 'Peak' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={phaseMode === opt.id}
                  onClick={() => setPhaseMode(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Progression siblings switcher */}
      {siblings.length >= 2 && (
        <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1">
          {siblings.map((sib) => {
            const active = sib.id === ex.id;
            return (
              <Link
                key={sib.id}
                to={`${routePrefix}/${sib.id}`}
                replace
                className={`cf-press inline-flex min-h-[38px] shrink-0 items-center rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--brand)] text-[var(--brand-fg)]'
                    : 'surface-subtle text-muted-foreground hover:text-foreground'
                }`}
              >
                {sib.name}
              </Link>
            );
          })}
        </div>
      )}

      {/* Target + PR */}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="surface rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Target</p>
          <p className="tnum mt-1 text-lg font-semibold">{formatTarget(ex)}</p>
          {estSetSec > 0 && (
            <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">~{estSetSec}s / set</p>
          )}
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Personal record</p>
          <p className="tnum mt-1 text-lg font-semibold" style={{ color: pr ? 'var(--brand)' : 'hsl(var(--muted-foreground))' }}>
            {pr ? pr.label : '—'}
          </p>
          {pr?.date && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">{formatDate(pr.date)}</p>
          )}
        </div>
      </div>

      {/* Progression status */}
      <div className="surface mt-3 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp size={15} style={{ color: `var(${grade.colorVar})` }} />
            <p className="text-sm font-bold">Progression</p>
          </div>
          <span
            className="text-xs font-semibold"
            style={{ color: `var(${grade.colorVar})` }}
          >
            {grade.label}
          </span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{prog.message}</p>
        {ex.progression && <p className="mt-2 text-xs text-muted-foreground/80">Path: {ex.progression}</p>}
      </div>

      {/* Epistemic insight (Observed -> Hypothesis -> Recommendation) */}
      <div className="surface mt-3 rounded-2xl p-4" aria-label="Exercise insight">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Training insight</p>
          <span className="rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground/90">
            {epistemic.trend.label}
          </span>
        </div>
        <dl className="mt-3 space-y-2.5 text-xs leading-relaxed">
          <div className="flex flex-col gap-0.5">
            <dt className="font-medium text-muted-foreground">Observed (35 days)</dt>
            <dd className="tabular-nums text-foreground">
              {epistemic.observed.sessionCount} comparable {epistemic.observed.sessionCount === 1 ? 'session' : 'sessions'}
              {epistemic.observed.medianGapDays != null ? ` · median ${epistemic.observed.medianGapDays}d gap` : ''}
              {epistemic.observed.recentTendonTags.length > 0 ? ` · tags: ${epistemic.observed.recentTendonTags.join(', ')}` : ''}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="font-medium text-muted-foreground">
              {epistemic.trend.status === 'insufficient_data' ? 'Baseline status' : 'Assessment'}
            </dt>
            <dd className="text-foreground/90">{epistemic.hypothesis.summary}</dd>
          </div>
          {(epistemic.trend.status !== 'insufficient_data' || epistemic.observed.recentTendonTags.length > 0) && (
            <div className="rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5">
              <dt className="font-medium text-muted-foreground">Recommendation</dt>
              <dd className="mt-0.5 font-medium text-foreground">{epistemic.recommendation.text}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Progress over time */}
      {trend.length >= 2 && (
        <div className="surface mt-3 rounded-2xl p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">Progress over time</p>
            <p className="tnum text-xs font-bold text-foreground">
              {trend[0].value}{trendUnit} → {trend[trend.length - 1].value}{trendUnit}
            </p>
          </div>
          <ProgressSparkline data={trend} accent={accent} />
          <div className="tnum mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{formatDate(trend[0].date)}</span>
            <span>{formatDate(trend[trend.length - 1].date)}</span>
          </div>
        </div>
      )}

      {/* Enjoyment rating */}
      <EnjoymentRating key={ex.id} exId={ex.id} />

      {/* Form & cues */}
      <div className="surface mt-3 space-y-3.5 rounded-2xl p-4 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-bold text-foreground">Form &amp; cues</p>
          {coachRec?.headline && (
            <span className="text-xs font-semibold" style={{ color: coachRec.grade ? `var(--grade-${coachRec.grade})` : undefined }}>
              {coachRec.headline}
            </span>
          )}
        </div>
        {coachRec?.text && (
          <p className="text-[13px] leading-relaxed text-foreground/90">{coachRec.text}</p>
        )}
        {coachSteps.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">How to do it</p>
            <ol className="space-y-1.5">
              {coachSteps.map((line, idx) => (
                <li key={idx} className="flex items-baseline gap-2.5 text-[13px] leading-relaxed text-foreground/90">
                  <span className="w-4 shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                    {idx + 1}.
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {coachCue.mistakes?.length > 0 && (
          <div className="border-t border-border/60 pt-3">
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Avoid</p>
            <ul className="space-y-1.5">
              {coachCue.mistakes.map((line, idx) => (
                <li key={idx} className="flex items-baseline gap-2.5 text-xs leading-relaxed text-muted-foreground">
                  <span className="w-4 shrink-0 text-center opacity-60" aria-hidden="true">–</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {coachCue.tempo && (
          <div className="border-t border-border/60 pt-3">
            <p className="mb-1 text-xs font-semibold text-muted-foreground">Tempo &amp; breathing</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{coachCue.tempo}</p>
          </div>
        )}
        <div className="mt-1 grid grid-cols-2 gap-y-2 border-t border-border/60 pt-2.5">
          <p className="text-xs text-muted-foreground">Muscles</p>
          <p className="text-right text-xs font-medium">{(ex.muscles || []).join(', ')}</p>
          <p className="text-xs text-muted-foreground">Equipment</p>
          <p className="text-right text-xs font-medium">{(ex.equipment || []).join(', ')}</p>
          <p className="text-xs text-muted-foreground">Difficulty</p>
          <p className="text-right text-xs font-medium">{ex.difficulty}</p>
        </div>
      </div>

      {/* Same-difficulty alternatives */}
      {categorizedAlts.sameDifficulty.length > 0 && (
        <div className="surface mt-3 rounded-2xl p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-xs font-bold text-muted-foreground">Same-difficulty alternatives</p>
            <span className="text-[11px] font-medium text-muted-foreground">{ex.difficulty}</span>
          </div>
          <div className="space-y-1.5">
            {categorizedAlts.sameDifficulty.slice(0, 4).map(({ exercise: alt, equipmentHint }) => (
              <Link
                key={alt.id}
                to={`${routePrefix}/${alt.id}`}
                replace
                className="surface-subtle cf-press flex min-h-[48px] items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:border-foreground/20"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-foreground">{alt.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{equipmentHint}</p>
                </div>
                <ChevronRight size={14} className="shrink-0 text-muted-foreground/75" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* History */}
      <p className="mt-6 mb-2 text-xs font-bold text-muted-foreground">History</p>
      {history.length === 0 ? (
        <p className="surface-subtle rounded-2xl p-4 text-sm text-muted-foreground">No sessions logged yet.</p>
      ) : (
        <div className="space-y-2">
          {history.map((s) => {
            const entry = (s.exercises || []).find((e) => normalizeExerciseId(e.exerciseId) === ex.id);
            const sets = entry ? (entry.sets || []).filter((x) => x.completed && !x.skipped) : [];
            const tags = collectExerciseSetTags(sets);
            return (
              <Link
                key={s.id}
                to={`/history/${s.id}`}
                className="surface-subtle cf-press block rounded-2xl p-3.5 transition-colors hover:border-foreground/20"
              >
                <div className="flex items-center gap-3">
                  <p className="w-16 shrink-0 text-xs text-muted-foreground">{formatDate(s.date)}</p>
                  <p className="tnum flex-1 text-sm font-semibold">{sets.map((x) => formatSetResult(x, ex.type, { hideProgression: !!entry?.progression })).join(' · ') || '—'}</p>
                  {entry?.progression && (
                    <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{entry.progression}</span>
                  )}
                  <span className="text-[11px] text-muted-foreground tabular-nums">Wk {s.week}</span>
                  <ChevronRight size={14} className="shrink-0 text-muted-foreground/75" aria-hidden="true" />
                </div>
                {tags.length > 0 && (
                  <p className="mt-1.5 pl-[76px] text-[11px] font-semibold">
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
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function EnjoymentRating({ exId }) {
  const [val, setVal] = useState(() => getEnjoymentFor(exId));
  useEffect(() => {
    setVal(getEnjoymentFor(exId));
  }, [exId]);
  const tap = (v) => {
    const next = v === val ? null : v;
    setEnjoymentFor(exId, next);
    setVal(next);
  };
  return (
    <div className="surface mt-3 rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-muted-foreground">Enjoyment</p>
        <p className="text-xs font-semibold text-muted-foreground tabular-nums">{val ? `${val}/5` : 'Tap to rate'}</p>
      </div>
      <div className="-ml-2 mt-1 flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => tap(n)}
            aria-label={`Rate enjoyment ${n} out of 5`}
            aria-pressed={n === val}
            className="cf-press flex h-11 w-11 items-center justify-center rounded-xl"
          >
            <Heart
              size={20}
              strokeWidth={1.5}
              style={{ color: n <= (val || 0) ? 'var(--data-alt)' : 'hsl(var(--border))' }}
              fill={n <= (val || 0) ? 'var(--data-alt)' : 'none'}
            />
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Used to prioritize exercises when time is short</p>
    </div>
  );
}
