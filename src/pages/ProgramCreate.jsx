import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  FolderOpen,
  Layers,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { adaptProgramForAthlete, resolveGenerationConfig } from '@/engine/programAdapter';
import {
  AI_PROMPT_TEMPLATES,
  buildAiContextPacket,
  buildExternalAiPrompt,
} from '@/ai/contextBuilder';
import { validateAiProgramImport } from '@/ai/importValidator';
import { buildBuiltinProgramTemplates } from '@/domain/programs';
import {
  GOAL_INTENT_OPTIONS,
  GOAL_OPTIONS,
  TRAINING_PACE_OPTIONS,
  mergeAthleteProfileWithSettings,
  normalizeAthleteProfile,
} from '@/domain/athleteProfile';
import { getAthleteProfile } from '@/lib/localDatabase';
import { getExercise, getProgramById } from '@/lib/programData';
import { loadCurrentWeek, loadSettings } from '@/lib/storage';
import { activateProgram, saveProgramDraft } from '@/lib/programEnrollment';
import { useBodyweightEntries, useSessions } from '@/hooks/useTrainingData';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { toast } from '@/components/ui/use-toast';

const DAYS_OPTIONS = [2, 3, 4, 5];
const WEEKS_OPTIONS = [4, 6, 8, 12];
const MINUTES_OPTIONS = [20, 30, 45, 60];
const EXP_OPTIONS = ['Beginner', 'Intermediate', 'Advanced'];

const AI_STEPS = [
  { id: 1, label: 'Prompt' },
  { id: 2, label: 'Use AI' },
  { id: 3, label: 'Import' },
  { id: 4, label: 'Review' },
  { id: 5, label: 'Confirm' },
];

const GOAL_LABEL_BY_ID = Object.fromEntries(GOAL_OPTIONS.map((g) => [g.id, g.label]));

function formatRationaleLine(line) {
  return String(line || '').replace(/\b([a-z]+_[a-z_]+)\b/g, (match) => GOAL_LABEL_BY_ID[match] || match.replace(/_/g, ' '));
}

function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

const PHASE_TINTS = {
  accumulation: 'var(--pastel-mint)',
  consolidation: 'var(--pastel-sky)',
  deload: 'var(--pastel-butter)',
  intensification: 'var(--pastel-lavender)',
  test: 'var(--pastel-pink)',
  comparison: 'var(--pastel-pink)',
};

export default function ProgramCreate() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') || 'choose'; // 'choose' | 'personalized' | 'external-ai'
  const fromOnboarding = searchParams.get('from') === 'onboarding';

  const [mode, setModeState] = useState(
    ['choose', 'personalized', 'external-ai'].includes(initialMode) ? initialMode : 'choose',
  );
  const [athleteProfile, setAthleteProfile] = useState(null);
  const [settings, setSettings] = useState(() => loadSettings());
  const [busy, setBusy] = useState(false);

  // Personalized plan state (initialized from saved athlete profile via shared resolver)
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  const [durationWeeks, setDurationWeeks] = useState(6);
  const [experience, setExperience] = useState('Intermediate');
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const [trainingPace, setTrainingPace] = useState('balanced');
  const [customName, setCustomName] = useState('');
  const [generatedPreview, setGeneratedPreview] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [expandedWorkoutId, setExpandedWorkoutId] = useState(null);

  // External AI guided 5-step state
  const [aiStep, setAiStep] = useState(1);
  const [templateId, setTemplateId] = useState('design_program');
  const [includeDisplayName, setIncludeDisplayName] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [showSchemaHint, setShowSchemaHint] = useState(false);
  const [savedResult, setSavedResult] = useState(null); // { program, activated }
  const fileInputRef = useRef(null);

  const { data: sessions = [] } = useSessions();
  const { data: bodyweightEntries = [] } = useBodyweightEntries();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await getAthleteProfile('default');
        if (cancelled) return;
        const normalized = normalizeAthleteProfile(stored);
        setAthleteProfile(normalized);
        const cfg = resolveGenerationConfig(normalized);
        setDaysPerWeek(cfg.daysPerWeek);
        setDurationWeeks(cfg.durationWeeks);
        setExperience(cfg.experience);
        setSessionMinutes(cfg.sessionMinutes);
        setTrainingPace(cfg.trainingPace);
      } catch { /* non-fatal */ }
    })();
    const sync = () => setSettings(loadSettings());
    window.addEventListener('califorge:settings-changed', sync);
    return () => {
      cancelled = true;
      window.removeEventListener('califorge:settings-changed', sync);
    };
  }, []);

  const setMode = (nextMode) => {
    triggerFeedback('selection');
    setModeState(nextMode);
    setSavedResult(null);
    const params = new URLSearchParams(searchParams);
    if (nextMode === 'choose') params.delete('mode');
    else params.set('mode', nextMode);
    setSearchParams(params, { replace: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const mergedProfile = useMemo(
    () => mergeAthleteProfileWithSettings(athleteProfile, settings, bodyweightEntries),
    [athleteProfile, bodyweightEntries, settings],
  );

  const activeProgram = useMemo(() => {
    const pid = settings?.activeProgram || 'skill';
    const registered = getProgramById(pid);
    if (registered) return registered;
    const templates = buildBuiltinProgramTemplates();
    return templates[pid] || templates.skill;
  }, [settings?.activeProgram]);

  const contextPacket = useMemo(
    () => buildAiContextPacket({
      athleteProfile: mergedProfile,
      activeProgram,
      currentWeek: loadCurrentWeek(activeProgram.id),
      sessions,
      bodyweightEntries,
      options: { includeDisplayName, includeNotes },
    }),
    [activeProgram, bodyweightEntries, includeDisplayName, includeNotes, mergedProfile, sessions],
  );

  const promptText = useMemo(
    () => buildExternalAiPrompt({ templateId, contextPacket }),
    [templateId, contextPacket],
  );

  const packetKb = useMemo(
    () => (new Blob([JSON.stringify(contextPacket)]).size / 1024).toFixed(1),
    [contextPacket],
  );

  const validation = useMemo(() => {
    if (!pastedJson.trim()) return null;
    return validateAiProgramImport(pastedJson, {
      equipment: mergedProfile.equipment,
      avoidExerciseIds: athleteProfile?.restrictions?.avoidExerciseIds || [],
    });
  }, [athleteProfile?.restrictions?.avoidExerciseIds, mergedProfile.equipment, pastedJson]);

  const profileSummaryLine = useMemo(() => {
    const sc = athleteProfile?.setupContext;
    const intentLabel = GOAL_INTENT_OPTIONS.find((g) => g.id === sc?.primaryIntent)?.label;
    const goalLabels = (athleteProfile?.goals?.primary || [])
      .map((id) => GOAL_OPTIONS.find((g) => g.id === id)?.label || id);
    const goalPart = intentLabel || goalLabels.join(', ') || 'Balanced calisthenics';
    const eqCount = mergedProfile.equipment?.length || 0;
    return `${goalPart} · ${eqCount > 0 ? `${eqCount} equipment items` : 'Floor only'}`;
  }, [athleteProfile, mergedProfile.equipment]);

  const handleGeneratePersonalized = () => {
    triggerFeedback('selection');
    setGenerating(true);
    window.setTimeout(() => {
      const result = adaptProgramForAthlete({
        athleteProfile: mergedProfile,
        daysPerWeek,
        durationWeeks,
        experience,
        sessionMinutes,
        trainingPace,
        sessions,
        programId: `prog_adapted_${daysPerWeek}d_${durationWeeks}w`,
      });
      setGeneratedPreview(result);
      const firstWorkoutId = Object.keys(result.program.workouts || {})[0] || null;
      setExpandedWorkoutId(firstWorkoutId);
      setGenerating(false);
    }, 180);
  };

  // Re-generate seamlessly when controls change after initial generation
  useEffect(() => {
    if (!generatedPreview || mode !== 'personalized') return;
    const result = adaptProgramForAthlete({
      athleteProfile: mergedProfile,
      daysPerWeek,
      durationWeeks,
      experience,
      sessionMinutes,
      trainingPace,
      sessions,
      programId: `prog_adapted_${daysPerWeek}d_${durationWeeks}w`,
    });
    setGeneratedPreview(result);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daysPerWeek, durationWeeks, experience, sessionMinutes, trainingPace, mergedProfile]);

  const handleSavePersonalized = async ({ activate }) => {
    setBusy(true);
    try {
      const finalId = `prog_adapted_${Date.now()}`;
      const generated = adaptProgramForAthlete({
        athleteProfile: mergedProfile,
        daysPerWeek,
        durationWeeks,
        experience,
        sessionMinutes,
        trainingPace,
        sessions,
        programId: finalId,
      });
      const trimmed = customName.trim();
      if (trimmed) {
        generated.program.name = trimmed;
        generated.versionRecord.snapshot.name = trimmed;
      }
      await saveProgramDraft({ program: generated.program, versionRecord: generated.versionRecord });
      if (activate) {
        await activateProgram({ targetProgram: generated.program });
      }
      triggerFeedback('confirm');
      toast({
        title: activate ? 'Program saved and active' : 'Program saved as draft',
        description: activate
          ? `${generated.program.name} is ready on Today and Plan.`
          : `${generated.program.name} was saved to Programs without changing your active plan.`,
      });
      navigate(activate ? '/' : '/plan', { replace: true });
    } catch (error) {
      toast({ title: 'Could not save program', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(promptText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      triggerFeedback('confirm');
      toast({ title: 'Prompt copied', description: 'Paste it into ChatGPT, Claude, Gemini, or your preferred AI tool.' });
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      toast({ title: 'Copy blocked', description: 'Expand the prompt preview below and copy it manually.', variant: 'destructive' });
      setShowPromptPreview(true);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setPastedJson(text);
      setAiStep(4);
    } catch {
      toast({ title: 'Could not read file', description: 'Make sure you selected a valid .json text file.', variant: 'destructive' });
    } finally {
      event.target.value = '';
    }
  };

  const handleSaveImported = async ({ activate }) => {
    if (!validation?.valid || !validation.program) return;
    setBusy(true);
    try {
      await saveProgramDraft({ program: validation.program, versionRecord: validation.versionRecord });
      if (activate) {
        await activateProgram({ targetProgram: validation.program });
      }
      triggerFeedback('confirm');
      setSavedResult({ program: validation.program, activated: activate });
      toast({
        title: activate ? 'Imported plan is active' : 'Imported draft saved',
        description: `${validation.program.name} (${validation.program.durationWeeks} weeks) saved locally.`,
      });
    } catch (error) {
      toast({ title: 'Could not save imported plan', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const handleBackNav = () => {
    if (mode !== 'choose') {
      if (mode === 'external-ai' && aiStep > 1 && !savedResult) {
        setAiStep((s) => Math.max(1, s - 1));
        return;
      }
      setMode('choose');
      return;
    }
    navigate(fromOnboarding ? '/' : '/plan');
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[660px] flex-col">
      {/* Top navigation bar */}
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/92 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackNav}
            className="cf-press inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{mode === 'choose' ? (fromOnboarding ? 'Home' : 'Plan') : 'Back'}</span>
          </button>

          <span className="text-xs font-medium text-muted-foreground">
            {mode === 'choose'
              ? 'Create a program'
              : mode === 'personalized'
                ? 'Personalized in Califorge'
                : `External AI · Step ${aiStep} of 5`}
          </span>

          <button
            type="button"
            onClick={() => navigate(`/onboarding?mode=edit&returnTo=${encodeURIComponent(`/programs/create${mode !== 'choose' ? `?mode=${mode}` : ''}`)}`)}
            className="cf-press inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
            <span>Profile</span>
          </button>
        </div>

        {mode === 'external-ai' && !savedResult && (
          <nav aria-label="External AI steps" className="mt-3 grid grid-cols-5 gap-1.5">
            {AI_STEPS.map((s) => {
              const active = aiStep === s.id;
              const done = aiStep > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setAiStep(s.id)}
                  className={`flex flex-col items-start gap-1 rounded-lg px-2 py-1.5 text-left transition-colors ${
                    active ? 'bg-secondary/80 text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span
                    className="block h-1 w-full rounded-full"
                    style={{
                      background: active || done ? 'var(--brand)' : 'hsl(var(--border))',
                      opacity: done ? 0.6 : 1,
                    }}
                  />
                  <span className="truncate text-[11px] font-medium">{s.id}. {s.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </header>

      <div key={`${mode}-${aiStep}-${savedResult ? 'saved' : 'live'}`} className="cf-step-enter flex-1 px-5 py-6">
        {/* ── MODE 1: CHOICE SCREEN ───────────────────────────────────────── */}
        {mode === 'choose' && (
          <div className="space-y-6">
            <div>
              {fromOnboarding && (
                <span className="cf-pastel-pill" style={{ '--pill-tint': 'var(--pastel-mint)' }}>
                  Profile saved
                </span>
              )}
              <h1 className="mt-3 text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground text-balance">
                How would you like to create your plan?
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Both options use your profile ({profileSummaryLine}) and let you review every workout before saving.
              </p>
            </div>

            {!athleteProfile?.setupContext && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Want better exercise matches? Add your goals, experience, and equipment first.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/onboarding?mode=edit&returnTo=/programs/create')}
                  className="cf-press shrink-0 rounded-xl border border-border bg-secondary/50 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  Complete profile
                </button>
              </div>
            )}

            <div className="space-y-3.5">
              {/* Option A: Deterministic Califorge Generator */}
              <button
                type="button"
                onClick={() => setMode('personalized')}
                className="cf-select-card group flex w-full flex-col gap-3 p-5 text-left"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
                    style={{ background: 'color-mix(in srgb, var(--pastel-mint) 26%, hsl(var(--secondary)))' }}
                  >
                    <SlidersHorizontal size={20} strokeWidth={1.75} className="text-foreground" aria-hidden="true" />
                  </span>
                  <span className="cf-pastel-pill" style={{ '--pill-tint': 'var(--pastel-mint)' }}>
                    Recommended for beginners
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-semibold tracking-[-0.02em] text-foreground">
                    Create a personalized plan in Califorge
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Califorge builds a balanced calisthenics schedule directly on your device using your goals, experience, equipment, and joint preferences.
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs font-semibold text-foreground">
                  <span>Instant · Offline · Full preview before saving</span>
                  <ArrowRight size={16} strokeWidth={1.75} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
              </button>

              {/* Option B: External AI Guided Workflow */}
              <button
                type="button"
                onClick={() => {
                  setAiStep(1);
                  setMode('external-ai');
                }}
                className="cf-select-card group flex w-full flex-col gap-3 p-5 text-left"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
                    style={{ background: 'color-mix(in srgb, var(--pastel-lavender) 28%, hsl(var(--secondary)))' }}
                  >
                    <Sparkles size={20} strokeWidth={1.75} className="text-foreground" aria-hidden="true" />
                  </span>
                  <span className="cf-pastel-pill" style={{ '--pill-tint': 'var(--pastel-lavender)' }}>
                    Bring your own AI
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-semibold tracking-[-0.02em] text-foreground">
                    Create a plan with an external AI
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Copy a ready-made prompt built from your profile, paste it into ChatGPT, Claude, or Gemini, then import and validate the returned JSON plan here.
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs font-semibold text-foreground">
                  <span>5 guided steps · Privacy-redacted · Validated import</span>
                  <ArrowRight size={16} strokeWidth={1.75} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
              </button>
            </div>

            <div className="flex flex-col items-center gap-2 pt-2 text-center">
              <button
                type="button"
                onClick={() => navigate('/plan')}
                className="cf-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
              >
                <Layers size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Or browse built-in programs on Plan</span>
              </button>
            </div>
          </div>
        )}

        {/* ── MODE 2: PERSONALIZED PLAN (programAdapter.js) ──────────────── */}
        {mode === 'personalized' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-[1.65rem] font-semibold leading-[1.14] tracking-[-0.025em] text-foreground">
                Personalize your plan
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Built deterministically from your profile ({profileSummaryLine}). Adjust the structure below, then inspect every phase and workout before saving.
              </p>
            </div>

            {/* Configuration card */}
            <section className="space-y-4 rounded-[22px] border border-border bg-card p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Training days per week</p>
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {DAYS_OPTIONS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={daysPerWeek === d}
                        onClick={() => { triggerFeedback('selection'); setDaysPerWeek(d); }}
                        className={`cf-select-card flex h-10 items-center justify-center rounded-xl text-xs font-semibold tabular-nums ${
                          daysPerWeek === d ? 'is-selected text-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Program length</p>
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {WEEKS_OPTIONS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        aria-pressed={durationWeeks === w}
                        onClick={() => { triggerFeedback('selection'); setDurationWeeks(w); }}
                        className={`cf-select-card flex h-10 items-center justify-center rounded-xl text-xs font-semibold tabular-nums ${
                          durationWeeks === w ? 'is-selected text-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        {w}w
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Session duration</p>
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {MINUTES_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={sessionMinutes === m}
                        onClick={() => { triggerFeedback('selection'); setSessionMinutes(m); }}
                        className={`cf-select-card flex h-10 items-center justify-center rounded-xl text-xs font-semibold tabular-nums ${
                          sessionMinutes === m ? 'is-selected text-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Training pace</p>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {TRAINING_PACE_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={trainingPace === p.id}
                        onClick={() => { triggerFeedback('selection'); setTrainingPace(p.id); }}
                        className={`cf-select-card flex h-10 items-center justify-center rounded-xl text-xs font-semibold ${
                          trainingPace === p.id ? 'is-selected text-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-muted-foreground">Experience level</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {EXP_OPTIONS.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      aria-pressed={experience === tier}
                      onClick={() => { triggerFeedback('selection'); setExperience(tier); }}
                      className={`cf-select-card flex h-10 items-center justify-center rounded-xl text-xs font-semibold ${
                        experience === tier ? 'is-selected text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="create-plan-name" className="text-xs font-semibold text-muted-foreground">
                  Plan name (optional)
                </label>
                <input
                  id="create-plan-name"
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={generatedPreview?.program?.name || 'Personalized Focus Block'}
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {!generatedPreview && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGeneratePersonalized}
                  className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition-opacity hover:opacity-95 disabled:opacity-50"
                  style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                >
                  <SlidersHorizontal size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{generating ? 'Building your plan…' : 'Generate personalized plan'}</span>
                </button>
              )}
            </section>

            {/* Generated preview */}
            {generatedPreview && (
              <section className="cf-step-enter space-y-5">
                <div className="rounded-[22px] border border-border bg-card p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-lg font-semibold tracking-[-0.02em] text-foreground">
                      {customName.trim() || generatedPreview.program.name}
                    </h2>
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {generatedPreview.program.durationWeeks} weeks · {Object.keys(generatedPreview.program.workouts).length} workouts/week
                    </span>
                  </div>

                  {/* Phase pills */}
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {generatedPreview.program.phases.map((p) => (
                      <span
                        key={p.id}
                        className="cf-pastel-pill tabular-nums"
                        style={{ '--pill-tint': PHASE_TINTS[p.templateKey] || 'var(--pastel-mint)' }}
                      >
                        {p.name} · W{p.startWeek}{p.endWeek > p.startWeek ? `–${p.endWeek}` : ''}
                      </span>
                    ))}
                  </div>

                  {/* Rationale */}
                  <div className="mt-4 space-y-1.5 border-t border-border/70 pt-3.5">
                    <p className="text-xs font-semibold text-foreground">Why this plan fits your setup</p>
                    <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                      {generatedPreview.rationale.map((line) => (
                        <li key={line}>• {formatRationaleLine(line)}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Guardrail warnings */}
                  {generatedPreview.warnings.length > 0 && (
                    <div className="mt-4 rounded-xl border border-border bg-secondary/40 p-3.5 text-xs">
                      <p className="flex items-center gap-1.5 font-semibold text-foreground">
                        <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
                        <span>Recovery note</span>
                      </p>
                      <ul className="mt-1 space-y-1 text-muted-foreground">
                        {generatedPreview.warnings.map((w) => <li key={w}>{w}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Weekly schedule & exercises */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-sm font-semibold text-foreground">Weekly schedule</p>
                    <span className="text-xs text-muted-foreground">Tap a day to inspect exercises</span>
                  </div>

                  {generatedPreview.program.schedule.map((slot) => {
                    if (!slot.workoutId) {
                      return (
                        <div key={slot.day} className="flex items-center justify-between rounded-2xl border border-border/60 bg-card/50 px-4 py-3 text-xs text-muted-foreground">
                          <span className="font-medium">{slot.day}</span>
                          <span>Rest & recovery</span>
                        </div>
                      );
                    }
                    const workout = generatedPreview.program.workouts[slot.workoutId];
                    const isOpen = expandedWorkoutId === slot.workoutId;
                    return (
                      <div key={slot.day} className="overflow-hidden rounded-2xl border border-border bg-card">
                        <button
                          type="button"
                          onClick={() => setExpandedWorkoutId(isOpen ? null : slot.workoutId)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-muted-foreground">{slot.day}</p>
                            <p className="mt-0.5 text-sm font-semibold text-foreground">{workout.name}</p>
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {workout.estimatedMinutes ? `~${workout.estimatedMinutes}m · ` : ''}{workout.exercises.length} exercises
                          </span>
                          {isOpen ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
                        </button>

                        {isOpen && (
                          <ul className="divide-y divide-border/60 border-t border-border/70 bg-secondary/20 px-4 py-1">
                            {workout.exercises.map((exId) => {
                              const ex = getExercise(exId);
                              return (
                                <li key={exId} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                                  <span className="font-medium text-foreground">{ex?.name || exId}</span>
                                  <span className="shrink-0 tabular-nums text-muted-foreground">
                                    {ex?.sets || 3} × {ex?.reps || ex?.hold || '8–12'}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Confirm actions */}
                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSavePersonalized({ activate: true })}
                    className="cf-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-45"
                    style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    <Check size={17} strokeWidth={2.2} aria-hidden="true" />
                    <span>{busy ? 'Saving plan…' : 'Save and start this plan'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSavePersonalized({ activate: false })}
                    className="cf-press inline-flex h-11 w-full items-center justify-center rounded-2xl border border-border bg-card px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground disabled:opacity-45"
                  >
                    Save as draft (keep current plan active)
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* ── MODE 3: EXTERNAL AI 5-STEP WORKFLOW ────────────────────────── */}
        {mode === 'external-ai' && (
          <div className="space-y-6">
            {savedResult ? (
              <div className="rounded-[24px] border border-border bg-card p-6 text-center">
                <span
                  className="mx-auto grid h-12 w-12 place-items-center rounded-2xl"
                  style={{ background: 'color-mix(in srgb, var(--pastel-mint) 28%, hsl(var(--secondary)))' }}
                >
                  <CheckCircle2 size={24} strokeWidth={1.75} className="text-foreground" aria-hidden="true" />
                </span>
                <h1 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-foreground">
                  {savedResult.program.name} is saved
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {savedResult.activated
                    ? 'Your imported plan is now active and ready on Today and Plan.'
                    : 'Saved as a versioned draft (v1). You can activate it anytime from Plan → Programs.'}
                </p>
                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => navigate('/', { replace: true })}
                    className="cf-press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
                    style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    <span>Go to Today</span>
                    <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/plan', { replace: true })}
                    className="cf-press inline-flex h-12 flex-1 items-center justify-center rounded-2xl border border-border bg-secondary/40 px-4 text-sm font-medium text-foreground"
                  >
                    Open Plan
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Step 1: Generate prompt */}
                {aiStep === 1 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-[1.65rem] font-semibold leading-[1.14] tracking-[-0.025em] text-foreground">
                        Step 1: Copy your personalized prompt
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Califorge packages your goals, equipment, and restrictions into a clean prompt so any external AI can return a compatible plan.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-muted-foreground">What should the prompt ask for?</p>
                      {AI_PROMPT_TEMPLATES.map((tpl) => {
                        const selected = templateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => { triggerFeedback('selection'); setTemplateId(tpl.id); }}
                            className="cf-select-card flex w-full items-start justify-between gap-3 p-4 text-left"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-foreground">{tpl.label}</span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{tpl.description}</span>
                            </span>
                            <span
                              className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border ${
                                selected ? 'border-transparent' : 'border-border bg-secondary/40'
                              }`}
                              style={selected ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                            >
                              {selected && <Check size={13} strokeWidth={2.5} aria-hidden="true" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2.5 rounded-2xl border border-border bg-card p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">Privacy controls</span>
                        <span className="tabular-nums text-muted-foreground">{packetKb} KB context</span>
                      </div>
                      <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span>Include display name</span>
                        <input
                          type="checkbox"
                          checked={includeDisplayName}
                          onChange={(e) => setIncludeDisplayName(e.target.checked)}
                        />
                      </label>
                      <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span>Include workout notes</span>
                        <input
                          type="checkbox"
                          checked={includeNotes}
                          onChange={(e) => setIncludeNotes(e.target.checked)}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPromptPreview((v) => !v)}
                        className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showPromptPreview ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        <span>{showPromptPreview ? 'Hide prompt preview' : 'Inspect generated prompt'}</span>
                      </button>
                      {showPromptPreview && (
                        <pre className="max-h-48 overflow-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                          {promptText}
                        </pre>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={handleCopyPrompt}
                        className="cf-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold"
                        style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        {copied ? <Check size={17} strokeWidth={2.2} aria-hidden="true" /> : <Copy size={17} strokeWidth={1.9} aria-hidden="true" />}
                        <span>{copied ? 'Prompt copied' : 'Copy prompt and context'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiStep(2)}
                        className="cf-press inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-secondary/50"
                      >
                        <span>Next: Use your AI tool</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiStep(3)}
                        className="w-full py-1.5 text-center text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        Already have program JSON? Jump to Step 3
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2: Use external AI */}
                {aiStep === 2 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-[1.65rem] font-semibold leading-[1.14] tracking-[-0.025em] text-foreground">
                        Step 2: Paste into your AI tool
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Califorge stays offline and does not connect directly to an AI service. Open any AI assistant you already use — such as ChatGPT, Claude, or Gemini — and paste your copied prompt there.
                      </p>
                    </div>

                    <ol className="space-y-3 rounded-[22px] border border-border bg-card p-5 text-sm">
                      <li className="flex items-start gap-3">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums text-foreground">1</span>
                        <p className="text-muted-foreground">Open ChatGPT, Claude, Gemini, or another assistant in a browser tab or app.</p>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums text-foreground">2</span>
                        <p className="text-muted-foreground">Paste the prompt you copied and send it. The prompt already asks for valid Califorge JSON using only exercises that match your equipment.</p>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums text-foreground">3</span>
                        <p className="text-muted-foreground">Copy the JSON response (markdown code blocks are fine — Califorge strips them automatically).</p>
                      </li>
                    </ol>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setAiStep(3)}
                        className="cf-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold"
                        style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        <span>I have my JSON response</span>
                        <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyPrompt}
                        className="cf-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-medium text-muted-foreground hover:text-foreground"
                      >
                        <Copy size={15} aria-hidden="true" />
                        <span>{copied ? 'Copied again' : 'Copy prompt again'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 3: Import JSON */}
                {aiStep === 3 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-[1.65rem] font-semibold leading-[1.14] tracking-[-0.025em] text-foreground">
                        Step 3: Paste or upload your plan
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Paste the JSON your AI returned, or choose a <code className="text-foreground">.json</code> file from your device. Nothing is saved until you review and confirm in the next step.
                      </p>
                    </div>

                    <div className="space-y-3 rounded-[22px] border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="guided-ai-json" className="text-xs font-semibold text-foreground">
                          Program JSON
                        </label>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="cf-press inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/50 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
                        >
                          <Upload size={13} strokeWidth={1.75} aria-hidden="true" />
                          <span>Upload .json</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".json,application/json,text/plain"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </div>

                      <textarea
                        id="guided-ai-json"
                        rows={8}
                        value={pastedJson}
                        onChange={(e) => setPastedJson(e.target.value)}
                        placeholder='{ "name": "6-Week Pull & Core Focus", "durationWeeks": 6, "phases": [...], "schedule": [...], "workouts": {...} }'
                        className="w-full rounded-xl border border-border bg-background p-3.5 font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/55 focus:outline-none focus:ring-2 focus:ring-ring"
                      />

                      <button
                        type="button"
                        onClick={() => setShowSchemaHint((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showSchemaHint ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        <span>What format is expected?</span>
                      </button>

                      {showSchemaHint && (
                        <p className="rounded-xl border border-border/70 bg-secondary/30 p-3 text-xs leading-relaxed text-muted-foreground">
                          Expected fields: <code className="text-foreground">name</code>, <code className="text-foreground">durationWeeks</code> (1–24), <code className="text-foreground">phases</code>, <code className="text-foreground">schedule</code>, and <code className="text-foreground">workouts</code> with exercise IDs from Califorge’s catalog. Markdown ```json fences are stripped automatically.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!pastedJson.trim()}
                      onClick={() => setAiStep(4)}
                      className="cf-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold disabled:opacity-40"
                      style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                    >
                      <span>Validate and review plan</span>
                      <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Step 4: Review & Diff Preview */}
                {aiStep === 4 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-[1.65rem] font-semibold leading-[1.14] tracking-[-0.025em] text-foreground">
                        Step 4: Review validation & preview
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Califorge checks exercise IDs, equipment fit, phase structure, and recovery volume before saving.
                      </p>
                    </div>

                    {!validation && (
                      <div className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
                        No JSON pasted yet. Go back to Step 3 to paste or upload a plan.
                      </div>
                    )}

                    {validation && !validation.valid && (
                      <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                        <p className="font-semibold">This plan cannot be imported yet</p>
                        <p className="mt-1 text-xs opacity-90">
                          Fix these issues in your JSON (or ask your AI to correct them) and paste again:
                        </p>
                        <ul className="mt-2.5 list-disc space-y-1 pl-5 text-xs">
                          {validation.errors.map((err) => <li key={err}>{err}</li>)}
                        </ul>
                        <button
                          type="button"
                          onClick={() => setAiStep(3)}
                          className="cf-press mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl border border-destructive/40 bg-card px-3.5 text-xs font-semibold text-foreground"
                        >
                          <ArrowLeft size={14} aria-hidden="true" />
                          <span>Edit pasted JSON</span>
                        </button>
                      </div>
                    )}

                    {validation?.valid && validation.diff && (
                      <>
                        <div className="rounded-[22px] border border-border bg-card p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="cf-pastel-pill" style={{ '--pill-tint': 'var(--pastel-mint)' }}>
                                Valid Califorge program
                              </span>
                              <h2 className="mt-2.5 flex items-center gap-2 text-lg font-semibold text-foreground">
                                <FileCode2 size={18} strokeWidth={1.75} aria-hidden="true" />
                                <span>{validation.diff.name}</span>
                              </h2>
                            </div>
                          </div>

                          <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                            {pluralize(validation.diff.durationWeeks, 'week')} · {pluralize(validation.diff.phaseCount, 'phase')} · {pluralize(validation.diff.workoutCount, 'workout')} · {pluralize(validation.diff.exerciseCount, 'exercise')}
                          </p>

                          {validation.diff.aliasesResolved.length > 0 && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              Automatically matched {validation.diff.aliasesResolved.length} exercise {validation.diff.aliasesResolved.length === 1 ? 'name' : 'names'} to Califorge’s current catalog.
                            </p>
                          )}

                          <div className="mt-4 space-y-2 border-t border-border/70 pt-3.5">
                            {Object.values(validation.program.workouts || {}).map((w) => (
                              <div key={w.id} className="rounded-xl border border-border/70 bg-secondary/25 px-3.5 py-2.5">
                                <p className="text-xs font-semibold text-foreground">{w.name}</p>
                                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                  {w.exercises.map((id) => getExercise(id)?.name || id).join(' · ')}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {validation.warnings.length > 0 && (
                          <div className="rounded-2xl border border-border bg-card p-4 text-xs">
                            <p className="flex items-center gap-1.5 font-semibold text-foreground">
                              <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
                              <span>Heads-up ({validation.warnings.length})</span>
                            </p>
                            <p className="mt-1 text-muted-foreground">
                              You can still save this plan, or adjust it first:
                            </p>
                            <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
                              {validation.warnings.map((w) => <li key={w}>{w}</li>)}
                            </ul>
                          </div>
                        )}

                        <div className="flex flex-col gap-2.5 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => setAiStep(3)}
                            className="cf-press inline-flex h-12 items-center justify-center rounded-2xl border border-border bg-card px-4 text-sm font-medium text-muted-foreground hover:text-foreground sm:w-36"
                          >
                            Edit JSON
                          </button>
                          <button
                            type="button"
                            onClick={() => setAiStep(5)}
                            className="cf-press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold"
                            style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                          >
                            <span>Continue to confirm</span>
                            <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Step 5: Confirm & save */}
                {aiStep === 5 && validation?.valid && validation.program && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-[1.65rem] font-semibold leading-[1.14] tracking-[-0.025em] text-foreground">
                        Step 5: Save your imported plan
                      </h1>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Saved with version history (v1). Your existing workouts and previous programs stay completely safe.
                      </p>
                    </div>

                    <div className="rounded-[22px] border border-border bg-card p-5">
                      <p className="text-base font-semibold text-foreground">{validation.program.name}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {validation.program.blurb || 'Imported external AI program'}
                      </p>
                      <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                        {pluralize(validation.diff.durationWeeks, 'week')} · {pluralize(validation.diff.phaseCount, 'phase')} · {pluralize(validation.diff.workoutCount, 'workout')}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveImported({ activate: true })}
                        className="cf-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold disabled:opacity-45"
                        style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        <Check size={17} strokeWidth={2.2} aria-hidden="true" />
                        <span>{busy ? 'Saving…' : 'Save and start this plan'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveImported({ activate: false })}
                        className="cf-press inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-4 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-45"
                      >
                        <FolderOpen size={15} strokeWidth={1.75} aria-hidden="true" />
                        <span>Save as draft (keep current plan active)</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
