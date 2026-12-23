import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Moon, Sun } from 'lucide-react';
import {
  JOINT_RESTRICTION_OPTIONS,
  mapSetupToCanonicalGoals,
  normalizeAthleteProfile,
  normalizeTrainingPace,
  parseValidBodyweightKg,
  sanitizeSetupContext,
} from '@/domain/athleteProfile';
import { buildBuiltinProgramTemplates } from '@/domain/programs';
import { buildAcknowledgedReleaseState } from '@/domain/releases';
import { adaptProgramForAthlete } from '@/engine/programAdapter';
import { getAthleteProfile, getMeta, putAthleteProfile, putMeta } from '@/lib/localDatabase';
import { getExercise } from '@/lib/programData';
import { applyAppearance } from '@/lib/appearance';
import { activateProgram, saveProgramDraft } from '@/lib/programEnrollment';
import {
  TIME_PRESETS,
  clearOnboardingDraft,
  loadOnboardingDraft,
  loadSettings,
  loadTimeBudget,
  saveOnboardingDraft,
  saveSettings,
  saveTimeBudget,
  saveWeekdayBudget,
} from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { toast } from '@/components/ui/use-toast';
import ExerciseVisual from '@/components/ExerciseVisual';
import AnatomyMap, { ANATOMY_REGIONS } from '@/components/onboarding/AnatomyMap';

// ── Domain-mapped onboarding options ──────────────────────────────────────────

const GOALS = [
  {
    id: 'skills',
    label: 'Learn skills',
    desc: 'Handstands, levers, muscle-ups, and clean control.',
    visualId: 'hs_freestanding',
    category: 'skill',
    directionMode: 'skills',
  },
  {
    id: 'hypertrophy',
    label: 'Build muscle',
    desc: 'Progressive bodyweight hypertrophy and steady volume.',
    visualId: 'ringdip',
    category: 'push',
    directionMode: 'muscles',
  },
  {
    id: 'strength',
    label: 'Get stronger',
    desc: 'High-tension progressions and weighted basics.',
    visualId: 'pullup',
    category: 'pull',
    directionMode: 'skills',
  },
  {
    id: 'fat_loss',
    label: 'Lean & athletic',
    desc: 'Balanced physique, conditioning, and steady output.',
    visualId: 'lsit_full',
    category: 'core',
    directionMode: 'muscles',
  },
  {
    id: 'general_fitness',
    label: 'General fitness',
    desc: 'Consistent full-body movement, strength, and pain-free mobility.',
    visualId: 'pushup',
    category: 'push',
    directionMode: 'skip',
  },
];

const SKILL_CARDS = [
  { id: 'handstand', label: 'Handstand', visualId: 'hs_freestanding', category: 'skill', sub: 'Balance & overhead line' },
  { id: 'front_lever', label: 'Front Lever', visualId: 'fl_tuck', category: 'pull', sub: 'Straight-arm pulling' },
  { id: 'planche', label: 'Planche', visualId: 'pl_tuck', category: 'push', sub: 'Straight-arm pushing' },
  { id: 'l_sit', label: 'L-Sit', visualId: 'lsit_full', category: 'core', sub: 'Core & compression' },
  { id: 'muscle_up', label: 'Muscle-Up', visualId: 'muscleup', category: 'pull', sub: 'Explosive transition' },
  { id: 'back_lever', label: 'Back Lever', visualId: 'bl_tuck', category: 'pull', sub: 'Shoulder extension' },
];

// Uses Califorge's canonical equipment strings so exerciseAdaptations.js & programAdapter.js filter accurately.
const GEAR_PRESETS = [
  { id: 'bodyweight', label: 'Bodyweight', sub: 'Floor & wall', items: ['Wall'] },
  { id: 'home_bar', label: 'Bar & rings', sub: 'Classic calisthenics', items: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'] },
  {
    id: 'full_kit',
    label: 'Full setup',
    sub: 'Bars & weights',
    items: ['Pull-up bar', 'Rings', 'Parallettes', 'Resistance bands', 'Dumbbells', 'Weight belt', 'Bench / stable chair', 'Wall'],
  },
];

const ALL_EQUIPMENT = [
  'Pull-up bar',
  'Rings',
  'Parallettes',
  'Resistance bands',
  'Dumbbells',
  'Weight belt',
  'Bench / stable chair',
  'Wall',
  'Door / doorframe',
  'Towel',
  'Backpack',
  'Step / box',
];

const EXPERIENCE_TIERS = [
  { id: 'new', domain: 'Beginner', label: 'New', desc: 'Starting out with structured bodyweight training.' },
  { id: 'beginner', domain: 'Beginner', label: 'Beginner', desc: 'Under 6 months of consistent training.' },
  { id: 'intermediate', domain: 'Intermediate', label: 'Intermediate', desc: '6 months–2 years · solid fundamentals.' },
  { id: 'experienced', domain: 'Advanced', label: 'Experienced', desc: '2+ years · ready for harder leverage & skills.' },
];

const REP_BANDS = ['Learning', '1–5', '6–12', '13–20', '20+', 'Unsure'];
const HOLD_BANDS = ['Not yet', '< 15s', '15–30s', '30s+', 'Unsure'];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// Maps Mon..Sun indices to storage.js WEEKDAY_KEYS ('mon'..'sun')
const DAY_TO_WEEKDAY_KEY = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const RHYTHM_PRESETS = [
  { label: '3 days', mask: [1, 0, 1, 0, 1, 0, 0] },
  { label: '4 days', mask: [1, 1, 0, 1, 1, 0, 0] },
  { label: '5 days', mask: [1, 1, 1, 0, 1, 1, 0] },
];

const PACE_LEVELS = [
  { id: 'Sustainable', rir: 'RIR 2–3', desc: 'Steady progress with generous recovery.' },
  { id: 'Balanced', rir: 'RIR 1–2', desc: 'Crisp working sets and reliable progression.' },
  { id: 'Challenging', rir: 'RIR 0–1', desc: 'High-effort sessions for faster adaptation.' },
];

const JOINT_RULES = {
  wrist: 'Filters high-extension wrist moves and favors neutral grips.',
  elbow: 'Limits straight-arm tendon stress and favors controlled tempos.',
  shoulder: 'Prioritizes scapular stability and avoids harsh overhead strain.',
  lower_back: 'Avoids heavy spinal-shear drills and favors hollow bracing.',
  knee: 'Filters deep unilateral knee-stress progressions.',
};

function ExerciseThumb({ visualId, category = 'push', size = 'sm' }) {
  const dims = size === 'md' ? 'h-11 w-11 rounded-[12px]' : 'h-9 w-9 rounded-[10px]';
  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center overflow-hidden border border-border bg-secondary p-1`}
      aria-hidden="true"
    >
      <ExerciseVisual visualId={visualId} category={category} animate={false} className="h-full w-full" />
    </div>
  );
}

function mapMuscleLevelsToGroups(focusLevels = {}, isFullBody = false) {
  if (isFullBody) return [];
  const groups = new Set();
  Object.entries(focusLevels).forEach(([regionId, lvl]) => {
    if (lvl > 0) {
      const region = ANATOMY_REGIONS.find((r) => r.id === regionId);
      if (region) groups.add(region.group);
    }
  });
  return [...groups];
}

function buildInitialDraft(existingProfile, settings, storedDraft, isEditMode) {
  if (!isEditMode && storedDraft && typeof storedDraft === 'object' && storedDraft.v === 3) {
    return {
      ...storedDraft,
      resumed: Boolean(storedDraft.route && storedDraft.route !== 'entry'),
    };
  }

  const sc = existingProfile?.setupContext;
  const expId = sc?.experience === 'Advanced'
    ? 'experienced'
    : sc?.experience === 'Intermediate'
      ? 'intermediate'
      : 'beginner';
  const defaultMins = TIME_PRESETS.includes(sc?.preferredMinutesPerSession)
    ? sc.preferredMinutesPerSession
    : (TIME_PRESETS.includes(loadTimeBudget()) ? loadTimeBudget() : 30);

  // Restore explicit trainingDays + per-day minutes if saved, else derive clean preset mask
  let initialSchedule;
  if (Array.isArray(sc?.trainingDays) && sc.trainingDays.length >= 2) {
    initialSchedule = DAY_TO_WEEKDAY_KEY.map((dayKey) => {
      if (!sc.trainingDays.includes(dayKey)) return 0;
      return sc.weekdayMinutes?.[dayKey] || defaultMins;
    });
  } else {
    const daysCount = sc?.preferredDaysPerWeek || 3;
    const presetMask = daysCount >= 5
      ? [1, 1, 1, 0, 1, 1, 0]
      : daysCount === 4
        ? [1, 1, 0, 1, 1, 0, 0]
        : [1, 0, 1, 0, 1, 0, 0];
    initialSchedule = presetMask.map((on) => (on ? defaultMins : 0));
  }

  const skillMap = {};
  (sc?.skillFocus || []).forEach((id) => {
    skillMap[id] = sc?.skillStates?.[id] === 'active' ? 'active' : 'learn';
  });

  const focusLevels = {};
  (sc?.specificMuscles || []).forEach((id) => {
    if (ANATOMY_REGIONS.some((r) => r.id === id)) {
      focusLevels[id] = sc?.muscleFocusLevels?.[id] === 2 ? 2 : 1;
    }
  });

  const displayName = settings?.athleteName && settings.athleteName !== 'Athlete'
    ? settings.athleteName
    : existingProfile?.displayName && existingProfile.displayName !== 'Athlete'
      ? existingProfile.displayName
      : '';

  const paceLabel = sc?.trainingPace === 'sustainable'
    ? 'Sustainable'
    : sc?.trainingPace === 'challenging'
      ? 'Challenging'
      : 'Balanced';

  const savedBenchmarks = sc?.benchmarks || {};
  const existingBwDisplay = settings?.bodyweight != null && settings.bodyweight !== ''
    ? String(settings.bodyweight)
    : existingProfile?.bodyweightKg != null
      ? String(settings?.units === 'lb'
          ? Number((existingProfile.bodyweightKg * 2.2046226218).toFixed(1))
          : existingProfile.bodyweightKg)
      : '';

  return {
    v: 3,
    route: isEditMode ? 'personalize' : 'entry',
    stepIdx: 0,
    presetStep: 0,
    goal: GOALS.some((g) => g.id === sc?.primaryIntent) ? sc.primaryIntent : 'skills',
    secondaryGoal: sc?.secondaryIntent || null,
    skills: Object.keys(skillMap).length ? skillMap : {},
    focusLevels,
    isFullBody: false,
    gearPreset: 'home_bar',
    equipment: Array.isArray(settings?.equipment) && settings.equipment.length > 0
      ? settings.equipment
      : ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'],
    experienceId: expId,
    // Unknown benchmarks default to 'Unsure' so unconfirmed defaults are never fabricated as athlete facts.
    benchmarks: {
      pushups: savedBenchmarks.pushups || 'Unsure',
      pullups: savedBenchmarks.pullups || 'Unsure',
      rows: savedBenchmarks.rows || 'Unsure',
      dips: savedBenchmarks.dips || 'Unsure',
      squats: savedBenchmarks.squats || 'Unsure',
      wall_handstand: savedBenchmarks.wall_handstand || 'Unsure',
    },
    schedule: initialSchedule,
    defaultDuration: defaultMins,
    pace: paceLabel,
    hasLimitation: (existingProfile?.restrictions?.avoidJoints || []).length > 0,
    avoidJoints: existingProfile?.restrictions?.avoidJoints || [],
    displayName,
    units: settings?.units === 'lb' ? 'lb' : 'kg',
    bodyweight: isEditMode ? existingBwDisplay : '',
    selectedBuiltinId: settings?.activeProgram && ['skill', 'ppl', 'upper_lower'].includes(settings.activeProgram)
      ? settings.activeProgram
      : 'skill',
    resumed: false,
  };
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = searchParams.get('mode') === 'edit';
  const returnTo = searchParams.get('returnTo') || '/profile';

  const { data: sessions = [] } = useSessions();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState(() => loadSettings().theme || 'dark');
  const [showPersonalDetails, setShowPersonalDetails] = useState(false);
  const [selectedBlueprintDayIdx, setSelectedBlueprintDayIdx] = useState(null);
  const [draft, setDraft] = useState(() => buildInitialDraft(null, loadSettings(), loadOnboardingDraft(), isEditMode));

  const builtinPrograms = useMemo(() => Object.values(buildBuiltinProgramTemplates()), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const storedProfile = await getAthleteProfile('default');
        if (cancelled) return;
        const settings = loadSettings();
        setTheme(settings.theme || 'dark');
        setDraft(buildInitialDraft(storedProfile, settings, loadOnboardingDraft(), isEditMode));
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isEditMode]);

  useEffect(() => {
    if (!ready || isEditMode) return;
    const { resumed: _ignored, ...persistable } = draft;
    saveOnboardingDraft(persistable);
  }, [draft, isEditMode, ready]);

  const patch = useCallback((updates) => {
    setDraft((prev) => ({ ...prev, ...updates, resumed: false }));
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    const current = loadSettings();
    const nextSettings = { ...current, theme: nextTheme };
    saveSettings(nextSettings);
    applyAppearance(nextSettings);
  };

  const goalObj = useMemo(() => GOALS.find((g) => g.id === draft.goal) || GOALS[0], [draft.goal]);

  const adaptiveSteps = useMemo(() => {
    const list = [{ id: 'goal', label: 'Goal', optional: false }];
    if (goalObj.directionMode !== 'skip') {
      list.push({
        id: 'direction',
        label: goalObj.directionMode === 'skills' ? 'Skills' : 'Focus',
        optional: false,
      });
    }
    list.push(
      { id: 'gear', label: 'Gear', optional: false },
      { id: 'baseline', label: 'Baseline', optional: false },
      { id: 'rhythm', label: 'Rhythm', optional: false },
      { id: 'joints', label: 'Joint care', optional: true },
    );
    return list;
  }, [goalObj.directionMode]);

  const safeStepIdx = Math.min(draft.stepIdx, Math.max(0, adaptiveSteps.length - 1));
  const currentStep = adaptiveSteps[safeStepIdx];

  const weeklyStats = useMemo(() => {
    const activeDays = draft.schedule.filter((m) => m > 0).length;
    const totalMins = draft.schedule.reduce((sum, m) => sum + m, 0);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return {
      activeDays,
      totalMins,
      formatted: hrs > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${mins}m`,
    };
  }, [draft.schedule]);

  const experienceTier = useMemo(
    () => EXPERIENCE_TIERS.find((e) => e.id === draft.experienceId) || EXPERIENCE_TIERS[1],
    [draft.experienceId],
  );

  const adaptiveBenchmarks = useMemo(() => {
    const isNew = draft.experienceId === 'new';
    const list = [
      { key: 'pushups', label: 'Push-ups', visualId: 'pushup', category: 'push', bands: REP_BANDS },
      isNew
        ? { key: 'rows', label: 'Bodyweight Rows', visualId: 'ringrow', category: 'pull', bands: REP_BANDS }
        : { key: 'pullups', label: 'Pull-ups', visualId: 'pullup', category: 'pull', bands: REP_BANDS },
    ];
    if (draft.goal === 'hypertrophy' || draft.goal === 'strength') {
      list.push({ key: 'dips', label: 'Dips', visualId: 'ringdip', category: 'push', bands: REP_BANDS });
    } else {
      list.push({ key: 'squats', label: 'Squats', visualId: 'squat', category: 'legs', bands: REP_BANDS });
    }
    if (draft.goal === 'skills') {
      list.push({ key: 'wall_handstand', label: 'Wall Handstand Hold', visualId: 'hs_wall_back', category: 'skill', bands: HOLD_BANDS });
    }
    return list;
  }, [draft.experienceId, draft.goal]);

  // Build canonical AthleteProfile preview from current draft (single source of truth)
  const buildDraftProfile = useCallback((existingProfile = null) => {
    const skillIds = Object.keys(draft.skills || {});
    const muscleGroups = mapMuscleLevelsToGroups(draft.focusLevels, draft.isFullBody);
    const specificMuscles = draft.isFullBody
      ? []
      : Object.entries(draft.focusLevels || {}).filter(([, lvl]) => lvl > 0).map(([id]) => id);
    const muscleFocusLevels = draft.isFullBody
      ? {}
      : Object.fromEntries(
          Object.entries(draft.focusLevels || {})
            .filter(([, lvl]) => lvl === 1 || lvl === 2)
            .map(([id, lvl]) => [id, lvl]),
        );

    const canonicalGoals = mapSetupToCanonicalGoals({
      primaryIntent: draft.goal,
      secondaryIntent: draft.secondaryGoal,
      muscleGroups,
      skillFocus: skillIds,
    });

    // Preserve unknown bodyweight as null — never fabricate 70 kg.
    const enteredWeightKg = parseValidBodyweightKg(draft.bodyweight, draft.units);
    const bodyweightKg = enteredWeightKg ?? existingProfile?.bodyweightKg ?? null;
    const bodyweightSource = enteredWeightKg != null
      ? 'confirmed'
      : (bodyweightKg != null ? (existingProfile?.bodyweightSource || 'confirmed') : 'unknown');

    const confirmedBenchmarks = Object.fromEntries(
      Object.entries(draft.benchmarks || {}).filter(([, v]) => v && v !== 'Unsure'),
    );
    const benchmarkTags = Object.entries(confirmedBenchmarks).map(([k, v]) => `${k}:${v}`);

    const trainingDays = [];
    const weekdayMinutes = {};
    (draft.schedule || []).forEach((mins, idx) => {
      if (mins > 0) {
        const dayKey = DAY_TO_WEEKDAY_KEY[idx];
        trainingDays.push(dayKey);
        weekdayMinutes[dayKey] = mins;
      }
    });

    const setupContext = sanitizeSetupContext({
      primaryIntent: draft.goal,
      secondaryIntent: draft.secondaryGoal,
      muscleGroups,
      specificMuscles,
      muscleFocusLevels,
      skillFocus: skillIds,
      skillStates: draft.skills || {},
      experience: experienceTier.domain,
      experienceConfirmed: true,
      consistency: draft.experienceId === 'new' ? 'starting' : draft.experienceId === 'beginner' ? 'casual' : 'consistent',
      benchmarks: confirmedBenchmarks,
      currentBenchmarks: benchmarkTags,
      trainingPace: normalizeTrainingPace(draft.pace) || 'balanced',
      trainingDays,
      weekdayMinutes,
      preferredDaysPerWeek: Math.max(2, Math.min(5, weeklyStats.activeDays || 3)),
      preferredMinutesPerSession: draft.defaultDuration || 30,
      preferredMinutesConfirmed: true,
      trainingLocation: draft.gearPreset === 'full_kit' ? 'gym' : 'home',
    });

    return normalizeAthleteProfile({
      ...(existingProfile || {}),
      displayName: draft.displayName.trim() || existingProfile?.displayName || 'Athlete',
      units: draft.units,
      bodyweightKg,
      bodyweightSource,
      equipment: draft.equipment,
      goals: canonicalGoals,
      restrictions: {
        avoidJoints: draft.hasLimitation ? draft.avoidJoints : [],
        avoidExerciseIds: existingProfile?.restrictions?.avoidExerciseIds || [],
      },
      setupContext,
      updatedAt: new Date().toISOString(),
    });
  }, [draft, experienceTier.domain, weeklyStats.activeDays]);

  // Real Week 1 Blueprint powered by Califorge's actual programAdapter.js or built-in templates!
  const blueprintResult = useMemo(() => {
    if (draft.route !== 'blueprint') return null;

    if (draft.blueprintSource === 'preset') {
      const template = builtinPrograms.find((p) => p.id === draft.selectedBuiltinId) || builtinPrograms[0];
      return {
        source: 'preset',
        program: template,
        versionRecord: null,
        rationale: [
          template.blurb || `${template.durationWeeks}-week built-in Califorge template.`,
          `${draft.equipment.length > 0 ? `${draft.equipment.length} equipment items` : 'Bodyweight only'} configured for automatic exercise swaps.`,
        ],
        warnings: [],
      };
    }

    const previewProfile = buildDraftProfile(null);
    const adapted = adaptProgramForAthlete({
      athleteProfile: previewProfile,
      sessions,
      programId: `prog_adapted_preview_${weeklyStats.activeDays}d`,
    });
    return {
      source: 'personalized',
      ...adapted,
    };
  }, [buildDraftProfile, builtinPrograms, draft.blueprintSource, draft.equipment.length, draft.route, draft.selectedBuiltinId, sessions, weeklyStats.activeDays]);

  // ── Navigation handlers ────────────────────────────────────────────────────

  const goEntry = () => {
    triggerFeedback('selection');
    if (isEditMode) {
      navigate(returnTo);
      return;
    }
    patch({ route: 'entry', stepIdx: 0, presetStep: 0 });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSkipToExplore = async () => {
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const prevRelease = await getMeta('release_state');
      await putMeta(buildAcknowledgedReleaseState({
        previous: prevRelease,
        cohort: prevRelease?.userCohort || 'new',
        action: 'skipped',
        nowIso,
      }));
      clearOnboardingDraft();
      navigate('/', { replace: true });
    } catch (error) {
      toast({ title: 'Could not open Home', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenExternalAi = async () => {
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const prevRelease = await getMeta('release_state');
      if (!prevRelease || prevRelease.onboardingStatus === 'pending') {
        await putMeta(buildAcknowledgedReleaseState({
          previous: prevRelease,
          cohort: prevRelease?.userCohort || 'new',
          action: 'completed',
          nowIso,
        }));
      }
      clearOnboardingDraft();
      navigate('/programs/create?mode=external-ai&from=onboarding', { replace: true });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfileOnly = async () => {
    setSaving(true);
    try {
      const existing = normalizeAthleteProfile(await getAthleteProfile('default'));
      const updated = buildDraftProfile(existing);
      await putAthleteProfile(updated);

      const currentSettings = loadSettings();
      const parsedWeight = Number(draft.bodyweight);
      const validWeight = Number.isFinite(parsedWeight) && parsedWeight > 20 && parsedWeight < 350;
      saveSettings({
        ...currentSettings,
        athleteName: updated.displayName,
        units: updated.units,
        bodyweight: validWeight ? parsedWeight : currentSettings.bodyweight,
        equipment: updated.equipment,
      });
      saveTimeBudget(draft.defaultDuration || 30);
      draft.schedule.forEach((mins, i) => {
        if (mins > 0) saveWeekdayBudget(DAY_TO_WEEKDAY_KEY[i], mins);
      });

      triggerFeedback('confirm');
      toast({ title: 'Athlete profile saved', description: 'Your goals, equipment, and schedule are updated.' });
      navigate(returnTo, { replace: true });
    } catch (error) {
      toast({ title: 'Could not save profile', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndFinish = async () => {
    if (!blueprintResult) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const existing = normalizeAthleteProfile(await getAthleteProfile('default'));
      const updatedProfile = buildDraftProfile(existing);
      await putAthleteProfile(updatedProfile);

      const currentSettings = loadSettings();
      const parsedWeight = Number(draft.bodyweight);
      const validWeight = Number.isFinite(parsedWeight) && parsedWeight > 20 && parsedWeight < 350;
      saveSettings({
        ...currentSettings,
        athleteName: updatedProfile.displayName,
        units: updatedProfile.units,
        bodyweight: validWeight ? parsedWeight : currentSettings.bodyweight,
        equipment: updatedProfile.equipment,
      });
      saveTimeBudget(draft.defaultDuration || 30);
      draft.schedule.forEach((mins, i) => {
        if (mins > 0) saveWeekdayBudget(DAY_TO_WEEKDAY_KEY[i], mins);
      });

      if (blueprintResult.source === 'personalized') {
        const finalId = `prog_adapted_${Date.now()}`;
        const finalPlan = adaptProgramForAthlete({
          athleteProfile: updatedProfile,
          sessions,
          programId: finalId,
          nowIso,
        });
        await saveProgramDraft({ program: finalPlan.program, versionRecord: finalPlan.versionRecord });
        await activateProgram({ targetProgram: finalPlan.program });
      } else {
        await activateProgram({ targetProgram: blueprintResult.program });
      }

      const prevRelease = await getMeta('release_state');
      await putMeta(buildAcknowledgedReleaseState({
        previous: prevRelease,
        cohort: prevRelease?.userCohort || 'new',
        action: 'completed',
        nowIso,
      }));
      clearOnboardingDraft();

      triggerFeedback('confirm');
      toast({
        title: 'Setup complete',
        description: `${blueprintResult.program.name} is active on Today and Plan.`,
      });
      navigate('/', { replace: true });
    } catch (error) {
      toast({ title: 'Could not save setup', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleNext = () => {
    triggerFeedback('selection');
    if (draft.route === 'personalize') {
      if (safeStepIdx < adaptiveSteps.length - 1) {
        patch({ stepIdx: safeStepIdx + 1 });
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else if (isEditMode) {
        handleSaveProfileOnly();
      } else {
        setSelectedBlueprintDayIdx(null);
        patch({ route: 'blueprint', blueprintSource: 'personalized' });
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      return;
    }
    if (draft.route === 'preset') {
      if (draft.presetStep === 0) {
        patch({ presetStep: 1 });
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        setSelectedBlueprintDayIdx(null);
        patch({ route: 'blueprint', blueprintSource: 'preset' });
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
  };

  const handleBack = () => {
    triggerFeedback('selection');
    if (draft.route === 'personalize') {
      if (safeStepIdx > 0) {
        patch({ stepIdx: safeStepIdx - 1 });
      } else {
        goEntry();
      }
      return;
    }
    if (draft.route === 'preset') {
      if (draft.presetStep > 0) patch({ presetStep: 0 });
      else goEntry();
      return;
    }
    if (draft.route === 'blueprint') {
      if (draft.blueprintSource === 'preset') {
        patch({ route: 'preset', presetStep: 1 });
      } else {
        patch({ route: 'personalize', stepIdx: adaptiveSteps.length - 1 });
      }
      return;
    }
    goEntry();
  };

  // ── Direct Selection Helpers ──────────────────────────────────────────────

  const toggleSkill = (id) => {
    triggerFeedback('selection');
    const copy = { ...(draft.skills || {}) };
    if (copy[id]) delete copy[id];
    else copy[id] = 'learn';
    patch({ skills: copy });
  };

  const setSkillMode = (id, mode) => {
    triggerFeedback('selection');
    patch({ skills: { ...(draft.skills || {}), [id]: mode } });
  };

  const toggleMuscleRegion = (id) => {
    triggerFeedback('selection');
    const cur = draft.isFullBody ? 0 : draft.focusLevels?.[id] || 0;
    const next = (cur + 1) % 3;
    const copy = { ...(draft.focusLevels || {}) };
    if (next === 0) delete copy[id];
    else copy[id] = next;
    patch({ isFullBody: false, focusLevels: copy });
  };

  const toggleEquipmentItem = (item) => {
    triggerFeedback('selection');
    const current = draft.equipment || [];
    const next = current.includes(item) ? current.filter((e) => e !== item) : [...current, item];
    patch({ equipment: next });
  };

  const toggleDayActive = (dayIdx) => {
    triggerFeedback('selection');
    const arr = [...draft.schedule];
    arr[dayIdx] = arr[dayIdx] > 0 ? 0 : (draft.defaultDuration || 30);
    patch({ schedule: arr });
  };

  const stepDayDuration = (dayIdx, e) => {
    e.stopPropagation();
    triggerFeedback('selection');
    const arr = [...draft.schedule];
    const cur = arr[dayIdx] || draft.defaultDuration || 30;
    const idx = TIME_PRESETS.indexOf(cur);
    arr[dayIdx] = TIME_PRESETS[(idx + 1) % TIME_PRESETS.length];
    patch({ schedule: arr });
  };

  const applyDefaultDuration = (mins) => {
    triggerFeedback('selection');
    patch({
      defaultDuration: mins,
      schedule: draft.schedule.map((d) => (d > 0 ? mins : 0)),
    });
  };

  const applyRhythmPreset = (mask) => {
    triggerFeedback('selection');
    const mins = draft.defaultDuration || 30;
    patch({ schedule: mask.map((on) => (on ? mins : 0)) });
  };

  const toggleJoint = (id) => {
    triggerFeedback('selection');
    const current = draft.avoidJoints || [];
    const next = current.includes(id) ? current.filter((j) => j !== id) : [...current, id];
    patch({ avoidJoints: next });
  };

  // ── Shared Equipment Checklist (Things-3 hairline style) ──────────────────

  const renderEquipmentChecklist = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 rounded-[14px] bg-secondary p-1">
        {GEAR_PRESETS.map((gp) => {
          const active = draft.gearPreset === gp.id;
          return (
            <button
              key={gp.id}
              type="button"
              onClick={() => {
                triggerFeedback('selection');
                patch({ gearPreset: gp.id, equipment: [...gp.items] });
              }}
              className={`cf-press rounded-[10px] px-2 py-2.5 text-center transition-colors ${
                active
                  ? 'border border-[var(--border-strong)] bg-card text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <div className="text-[13px] font-semibold leading-tight">{gp.label}</div>
              <div className="mt-0.5 hidden text-[11px] text-muted-foreground sm:block">{gp.sub}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 divide-border border-y border-border sm:grid-cols-2 sm:divide-x">
        {[ALL_EQUIPMENT.slice(0, 6), ALL_EQUIPMENT.slice(6)].map((col, cIdx) => (
          <div key={cIdx} className="divide-y divide-border">
            {col.map((item) => {
              const checked = (draft.equipment || []).includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleEquipmentItem(item)}
                  className="cf-press flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition-colors hover:bg-card"
                >
                  <span className={`text-[14px] ${checked ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
                    {item}
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                      checked ? 'border-transparent' : 'border-[var(--border-strong)] bg-transparent'
                    }`}
                    style={checked ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                  >
                    {checked && <Check size={11} strokeWidth={2.8} aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );

  // ── Shared 7-Day Schedule Section ─────────────────────────────────────────

  const renderScheduleSection = () => (
    <div className="space-y-5 rounded-[18px] border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {RHYTHM_PRESETS.map((rp) => {
            const active = rp.mask.every((on, i) => (on ? draft.schedule[i] > 0 : draft.schedule[i] === 0));
            return (
              <button
                key={rp.label}
                type="button"
                aria-pressed={active}
                onClick={() => applyRhythmPreset(rp.mask)}
                className="cf-chip text-[12.5px]"
              >
                {rp.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 rounded-full bg-secondary p-0.5">
          {TIME_PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => applyDefaultDuration(mins)}
              className={`cf-press rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors ${
                draft.defaultDuration === mins
                  ? 'border border-[var(--border-strong)] bg-card text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {mins}&apos;
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {DAYS.map((day, idx) => {
          const mins = draft.schedule[idx];
          const isRest = mins === 0;
          return (
            <div
              key={day}
              role="button"
              tabIndex={0}
              onClick={() => toggleDayActive(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleDayActive(idx);
                }
              }}
              aria-label={`${day}: ${isRest ? 'Rest' : `${mins} minutes`}. Toggle training day.`}
              className={`cf-press flex min-h-[96px] cursor-pointer flex-col items-center justify-between rounded-[14px] px-1 py-2.5 transition-colors ${
                isRest
                  ? 'border border-transparent bg-secondary text-muted-foreground'
                  : 'border-[1.5px] border-[var(--brand)] bg-[var(--surface-selected)] text-foreground'
              }`}
            >
              <span className="text-[11px] font-medium">{day}</span>

              <div className="my-1 flex h-7 w-1.5 items-end overflow-hidden rounded-full bg-background">
                <div
                  className="w-full rounded-full transition-transform duration-200"
                  style={{
                    height: isRest ? '14%' : `${Math.min(100, (mins / 60) * 100)}%`,
                    backgroundColor: isRest ? 'var(--border-strong)' : 'var(--brand)',
                  }}
                />
              </div>

              {isRest ? (
                <span className="text-[11px] text-muted-foreground">Rest</span>
              ) : (
                <button
                  type="button"
                  onClick={(e) => stepDayDuration(idx, e)}
                  title="Tap to adjust this day's duration"
                  className="rounded-[6px] border border-transparent bg-card px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground hover:border-[var(--border-strong)]"
                >
                  {mins}&apos;
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[12px] text-muted-foreground tabular-nums">
        <span>Tap a day to toggle · tap its time to adjust</span>
        <strong className="font-semibold text-foreground">
          {weeklyStats.activeDays}d · {weeklyStats.formatted}
        </strong>
      </div>
    </div>
  );

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-5">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-[var(--brand)]" aria-label="Loading setup" />
      </div>
    );
  }

  const progressSegments =
    draft.route === 'personalize'
      ? { total: adaptiveSteps.length, current: safeStepIdx + 1 }
      : draft.route === 'preset'
        ? { total: 2, current: draft.presetStep + 1 }
        : null;

  const showFooter = draft.route === 'personalize' || draft.route === 'preset';
  const isOptionalStep = draft.route === 'personalize' && currentStep?.optional;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[600px] items-center justify-between gap-4 px-5">
          <button
            type="button"
            onClick={goEntry}
            className="shrink-0 text-[15px] font-semibold tracking-[-0.02em] text-foreground"
          >
            Califorge
          </button>

          {progressSegments ? (
            <div
              className="flex max-w-[200px] flex-1 items-center gap-1.5"
              role="progressbar"
              aria-valuenow={progressSegments.current}
              aria-valuemin={1}
              aria-valuemax={progressSegments.total}
            >
              {Array.from({ length: progressSegments.total }, (_, i) => {
                const filled = i < progressSegments.current;
                return (
                  <div key={i} className="h-[2.5px] flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full w-full origin-left rounded-full transition-transform duration-200"
                      style={{
                        background: 'var(--brand)',
                        transform: `scaleX(${filled ? 1 : 0})`,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1" />
          )}

          <div className="flex shrink-0 items-center gap-2">
            {progressSegments && (
              <span className="mr-1 text-[12px] text-muted-foreground tabular-nums">
                0{progressSegments.current} / 0{progressSegments.total}
              </span>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="cf-press grid h-8 w-8 place-items-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground"
            >
              {theme === 'light' ? <Moon size={14} strokeWidth={1.8} /> : <Sun size={14} strokeWidth={1.8} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[580px] flex-1 flex-col justify-center px-5 py-7 sm:py-10">
        {draft.resumed && (
          <p className="mb-4 text-xs text-muted-foreground">
            Picked up right where you left off.
          </p>
        )}

        <div key={`${draft.route}-${safeStepIdx}-${draft.presetStep}`} className="cf-step-enter">
          {/* ── ENTRY SCREEN: 2×2 Editorial Grid ─────────────────────────── */}
          {draft.route === 'entry' && (
            <div className="space-y-7">
              <div className="space-y-2">
                <span className="text-[12px] font-medium text-muted-foreground">Califorge</span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  How would you like to begin?
                </h1>
                <p className="text-[14px] leading-relaxed text-muted-foreground">
                  No calisthenics background needed. Switch or adjust your setup anytime.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback('selection');
                    patch({ route: 'personalize', stepIdx: 0 });
                  }}
                  className="cf-select-card flex min-h-[164px] flex-col justify-between p-5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <ExerciseThumb visualId="hs_freestanding" category="skill" />
                      <ExerciseThumb visualId="fl_tuck" category="pull" />
                    </div>
                    <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--brand)' }}>
                      ~1 min
                    </span>
                  </div>
                  <div className="mt-5 space-y-1">
                    <div className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                      Personalize with Califorge
                    </div>
                    <p className="text-[13px] leading-relaxed text-muted-foreground">
                      Short adaptive setup for a tailored Week 1 plan.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback('selection');
                    patch({ route: 'preset', presetStep: 0 });
                  }}
                  className="cf-select-card flex min-h-[164px] flex-col justify-between p-5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-2.5" aria-hidden="true">
                      {[1, 1, 0, 1, 1, 0, 0].map((on, i) => (
                        <span
                          key={i}
                          className={`w-1.5 rounded-full ${on ? 'h-4' : 'h-1.5 bg-[var(--border-strong)]'}`}
                          style={on ? { background: 'var(--brand)' } : undefined}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {builtinPrograms.length} templates
                    </span>
                  </div>
                  <div className="mt-5 space-y-1">
                    <div className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                      Choose a preset
                    </div>
                    <p className="text-[13px] leading-relaxed text-muted-foreground">
                      Start from a built-in calisthenics split and tweak days or gear.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleOpenExternalAi}
                  className="cf-select-card flex min-h-[164px] flex-col justify-between p-5 text-left disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 flex-col justify-center gap-1 rounded-[10px] border border-border bg-secondary px-2" aria-hidden="true">
                      <span className="h-[2px] w-4 rounded-full" style={{ background: 'var(--brand)' }} />
                      <span className="h-[2px] w-full rounded-full bg-[var(--border-strong)]" />
                      <span className="h-[2px] w-3 rounded-full bg-[var(--border-strong)]" />
                    </div>
                    <span className="text-[11px] text-muted-foreground">JSON import</span>
                  </div>
                  <div className="mt-5 space-y-1">
                    <div className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                      Build with external AI
                    </div>
                    <p className="text-[13px] leading-relaxed text-muted-foreground">
                      Copy a coaching prompt for ChatGPT, Claude, or Gemini and import JSON.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSkipToExplore}
                  className="cf-select-card flex min-h-[164px] flex-col justify-between p-5 text-left disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ExerciseThumb visualId="pushup" category="push" />
                    <span className="text-[11px] text-muted-foreground">No setup</span>
                  </div>
                  <div className="mt-5 space-y-1">
                    <div className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                      Just explore
                    </div>
                    <p className="text-[13px] leading-relaxed text-muted-foreground">
                      Open Today right away with a built-in program — private and offline.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* ── PRESET FLOW (2 steps, using real built-in programs) ─────── */}
          {draft.route === 'preset' && draft.presetStep === 0 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground">Preset · 1 of 2</span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  Choose a template.
                </h1>
                <p className="text-[14px] text-muted-foreground">
                  Adjust your schedule and equipment on the next step.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {builtinPrograms.map((prog) => {
                  const selected = draft.selectedBuiltinId === prog.id;
                  const trainedDays = (prog.schedule || []).filter((d) => d.workoutId).length;
                  const firstWorkout = Object.values(prog.workouts || {})[0];
                  const previewEx = firstWorkout?.exercises?.[0] ? getExercise(firstWorkout.exercises[0]) : null;
                  return (
                    <button
                      key={prog.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        triggerFeedback('selection');
                        patch({ selectedBuiltinId: prog.id });
                      }}
                      className="cf-select-card flex flex-col justify-between gap-4 p-4 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <ExerciseThumb visualId={previewEx?.visualId || 'pushup'} category={previewEx?.category || 'push'} />
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected ? 'border-transparent' : 'border-[var(--border-strong)]'
                          }`}
                          style={selected ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                        >
                          {selected && <Check size={9} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      </div>
                      <div>
                        <div className="text-[15.5px] font-semibold text-foreground">{prog.name}</div>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{prog.blurb}</p>
                      </div>
                      <div className="flex items-center justify-between border-t border-border pt-2.5 text-[11.5px] text-muted-foreground tabular-nums">
                        <span>{trainedDays} days/week</span>
                        <span>{prog.durationWeeks} weeks</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {draft.route === 'preset' && draft.presetStep === 1 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground">Preset · 2 of 2</span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  Tweak your setup.
                </h1>
              </div>
              {renderScheduleSection()}
              {renderEquipmentChecklist()}
            </div>
          )}

          {/* ── PERSONALIZE FLOW (Adaptive 5–6 steps) ────────────────────── */}
          {draft.route === 'personalize' && currentStep?.id === 'goal' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                  0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Goal
                </span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  What are you training for?
                </h1>
                <p className="text-[14px] text-muted-foreground">
                  Shapes your progressions and which questions follow.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {GOALS.map((g, idx) => {
                  const selected = draft.goal === g.id;
                  const spanFull = idx === GOALS.length - 1;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        triggerFeedback('selection');
                        patch({
                          goal: g.id,
                          secondaryGoal: draft.secondaryGoal === g.id ? null : draft.secondaryGoal,
                        });
                      }}
                      className={`cf-select-card p-4 text-left ${
                        spanFull ? 'flex items-center gap-4 sm:col-span-2' : 'flex flex-col justify-between gap-3.5'
                      }`}
                    >
                      <div className={`flex items-start justify-between gap-2 ${spanFull ? 'shrink-0' : 'w-full'}`}>
                        <ExerciseThumb visualId={g.visualId} category={g.category} />
                        {!spanFull && (
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              selected ? 'border-transparent' : 'border-[var(--border-strong)]'
                            }`}
                            style={selected ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                          >
                            {selected && <Check size={9} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold text-foreground">{g.label}</div>
                        <div className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{g.desc}</div>
                      </div>

                      {spanFull && (
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected ? 'border-transparent' : 'border-[var(--border-strong)]'
                          }`}
                          style={selected ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                        >
                          {selected && <Check size={9} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Optional secondary goal pills */}
              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-[12px] font-medium text-muted-foreground">
                  Secondary goal <span className="opacity-70">(optional)</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {GOALS.filter((g) => g.id !== draft.goal).map((g) => {
                    const active = draft.secondaryGoal === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerFeedback('selection');
                          patch({ secondaryGoal: active ? null : g.id });
                        }}
                        className="cf-chip text-[12.5px]"
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {draft.route === 'personalize' && currentStep?.id === 'direction' && (
            goalObj.directionMode === 'skills' ? (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                    0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Skills
                  </span>
                  <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                    Which skills do you want to build?
                  </h1>
                  <p className="text-[14px] text-muted-foreground">
                    Select any skills to prioritize across your weekly sessions.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {SKILL_CARDS.map((sk) => {
                    const mode = draft.skills?.[sk.id];
                    const selected = Boolean(mode);
                    return (
                      <div
                        key={sk.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        onClick={() => toggleSkill(sk.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSkill(sk.id);
                          }
                        }}
                        className={`cf-select-card flex min-h-[136px] cursor-pointer flex-col justify-between p-3.5 text-left ${
                          selected ? 'is-selected' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <ExerciseThumb visualId={sk.visualId} category={sk.category} />
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              selected ? 'border-transparent' : 'border-[var(--border-strong)]'
                            }`}
                            style={selected ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                          >
                            {selected && <Check size={9} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </div>

                        <div className="mt-3">
                          <div className="text-[14px] font-semibold text-foreground">{sk.label}</div>
                          {selected ? (
                            <div
                              className="mt-2 grid grid-cols-2 gap-1 rounded-[8px] bg-secondary p-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {['learn', 'practicing'].map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setSkillMode(sk.id, m)}
                                  className={`rounded-[6px] py-1 text-[11px] font-medium transition-colors ${
                                    mode === m
                                      ? 'border border-[var(--border-strong)] bg-card text-foreground'
                                      : 'text-muted-foreground hover:text-foreground'
                                  }`}
                                >
                                  {m === 'learn' ? 'Learn' : 'Active'}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-0.5 text-[12px] text-muted-foreground">{sk.sub}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                    0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Muscle focus
                  </span>
                  <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                    Where should volume focus?
                  </h1>
                  <p className="text-[14px] text-muted-foreground">
                    Highlight regions to prioritize, or keep balanced full-body work.
                  </p>
                </div>

                <AnatomyMap
                  focusLevels={draft.focusLevels}
                  isFullBody={draft.isFullBody}
                  onToggleRegion={toggleMuscleRegion}
                  onToggleFullBody={() => {
                    triggerFeedback('selection');
                    patch({ isFullBody: !draft.isFullBody, focusLevels: !draft.isFullBody ? {} : draft.focusLevels });
                  }}
                  onClear={() => patch({ focusLevels: {}, isFullBody: false })}
                />
              </div>
            )
          )}

          {draft.route === 'personalize' && currentStep?.id === 'gear' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                  0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Gear
                </span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  What gear do you have?
                </h1>
                <p className="text-[14px] text-muted-foreground">
                  Pick a starter setup and check or uncheck any item.
                </p>
              </div>
              {renderEquipmentChecklist()}
            </div>
          )}

          {draft.route === 'personalize' && currentStep?.id === 'baseline' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                  0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Baseline
                </span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  Your current baseline.
                </h1>
                <p className="text-[14px] text-muted-foreground">
                  Pick your comfortable max range — select &ldquo;Unsure&rdquo; anytime.
                </p>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5 rounded-[12px] bg-secondary p-1 sm:grid-cols-4">
                  {EXPERIENCE_TIERS.map((lvl) => {
                    const active = draft.experienceId === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => {
                          triggerFeedback('selection');
                          patch({ experienceId: lvl.id });
                        }}
                        className={`cf-press rounded-[9px] px-2 py-2 text-[13px] font-medium transition-colors ${
                          active
                            ? 'border border-[var(--border-strong)] bg-card text-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    );
                  })}
                </div>
                <p className="px-0.5 text-[12.5px] text-muted-foreground">{experienceTier.desc}</p>
              </div>

              <div className="divide-y divide-border border-y border-border">
                {adaptiveBenchmarks.map((bm) => {
                  const currentVal = draft.benchmarks?.[bm.key] || 'Unsure';
                  return (
                    <div key={bm.key} className="space-y-2.5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <ExerciseThumb visualId={bm.visualId} category={bm.category} />
                        <span className="text-[14.5px] font-medium text-foreground">{bm.label}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {bm.bands.map((band) => {
                          const active = currentVal === band;
                          return (
                            <button
                              key={band}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                triggerFeedback('selection');
                                patch({ benchmarks: { ...(draft.benchmarks || {}), [bm.key]: band } });
                              }}
                              className="cf-chip text-[12.5px] tabular-nums"
                            >
                              {band}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional personal details disclosure (keeps name/bodyweight accessible without extra step) */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowPersonalDetails((v) => !v)}
                  className="text-[12.5px] font-medium text-muted-foreground hover:text-foreground"
                >
                  {showPersonalDetails ? '− Hide name & bodyweight' : '+ Add name or bodyweight (optional)'}
                </button>
                <div className={`cf-accordion ${showPersonalDetails ? 'is-open' : ''}`}>
                  <div className="cf-accordion-inner">
                    <div className="mt-3 grid grid-cols-1 gap-3 rounded-[14px] border border-border bg-card p-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="onb-name" className="text-xs font-medium text-muted-foreground">Display name</label>
                        <input
                          id="onb-name"
                          type="text"
                          value={draft.displayName}
                          onChange={(e) => patch({ displayName: e.target.value })}
                          placeholder="Optional"
                          className="mt-1.5 h-10 w-full rounded-[10px] border border-border bg-secondary px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-[var(--brand)] focus:outline-none"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="onb-weight" className="text-xs font-medium text-muted-foreground">Bodyweight</label>
                          <div className="flex gap-1 text-[11px]">
                            {['kg', 'lb'].map((u) => (
                              <button
                                key={u}
                                type="button"
                                onClick={() => patch({ units: u })}
                                className={`rounded px-1.5 py-0.5 font-medium ${draft.units === u ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
                              >
                                {u}
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          id="onb-weight"
                          type="number"
                          inputMode="decimal"
                          value={draft.bodyweight}
                          onChange={(e) => patch({ bodyweight: e.target.value })}
                          placeholder={draft.units === 'lb' ? 'e.g. 155' : 'e.g. 70'}
                          className="mt-1.5 h-10 w-full rounded-[10px] border border-border bg-secondary px-3 text-sm tabular-nums text-foreground placeholder:text-muted-foreground/60 focus:border-[var(--brand)] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {draft.route === 'personalize' && currentStep?.id === 'rhythm' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                  0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Rhythm
                </span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  Shape your week.
                </h1>
              </div>

              {renderScheduleSection()}

              <div className="flex flex-col justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                <div>
                  <div className="text-[14px] font-semibold text-foreground">
                    Training pace{' '}
                    <span className="ml-1 text-[12px] font-normal text-muted-foreground tabular-nums">
                      {(PACE_LEVELS.find((p) => p.id === draft.pace) || PACE_LEVELS[1]).rir}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-muted-foreground">
                    {(PACE_LEVELS.find((p) => p.id === draft.pace) || PACE_LEVELS[1]).desc}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-5">
                  {PACE_LEVELS.map((p) => {
                    const active = draft.pace === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          triggerFeedback('selection');
                          patch({ pace: p.id });
                        }}
                        className="cf-press flex flex-col items-center gap-1.5 py-1"
                      >
                        <span className={`text-[13.5px] transition-colors ${active ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                          {p.id}
                        </span>
                        <span
                          className="h-[2px] w-5 rounded-full transition-colors"
                          style={{ background: active ? 'var(--brand)' : 'transparent' }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {draft.route === 'personalize' && currentStep?.id === 'joints' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-muted-foreground tabular-nums">
                  0{safeStepIdx + 1} / 0{adaptiveSteps.length} · Joint care · Optional
                </span>
                <h1 className="text-[clamp(26px,4.8vw,32px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                  Any sensitive joints?
                </h1>
                <p className="text-[14px] text-muted-foreground">
                  Flag sensitive areas so high-stress movements are filtered automatically from Day 1.
                </p>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 rounded-[12px] bg-secondary p-1">
                  <button
                    type="button"
                    onClick={() => {
                      triggerFeedback('selection');
                      patch({ hasLimitation: false, avoidJoints: [] });
                    }}
                    className={`cf-press rounded-[9px] px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                      !draft.hasLimitation
                        ? 'border border-[var(--border-strong)] bg-card text-foreground'
                        : 'text-muted-foreground'
                    }`}
                  >
                    No limitations
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerFeedback('selection');
                      patch({ hasLimitation: true });
                    }}
                    className={`cf-press rounded-[9px] px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                      draft.hasLimitation
                        ? 'border border-destructive bg-card text-destructive'
                        : 'text-muted-foreground'
                    }`}
                  >
                    Yes, protect a joint
                  </button>
                </div>

                <div className={`cf-accordion ${draft.hasLimitation ? 'is-open' : ''}`}>
                  <div className="cf-accordion-inner space-y-4 pt-1">
                    <div className="flex flex-wrap gap-2">
                      {JOINT_RESTRICTION_OPTIONS.map((j) => {
                        const active = (draft.avoidJoints || []).includes(j.id);
                        return (
                          <button
                            key={j.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleJoint(j.id)}
                            className={`cf-press rounded-full border px-3.5 py-1.5 text-[13px] transition-colors ${
                              active
                                ? 'border-destructive bg-[var(--surface-selected)] font-semibold text-destructive'
                                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {j.label}
                          </button>
                        );
                      })}
                    </div>

                    {draft.avoidJoints?.length > 0 && (
                      <p className="text-[12.5px] leading-relaxed text-destructive">
                        {JOINT_RULES[draft.avoidJoints[draft.avoidJoints.length - 1]]}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── FINAL PAYOFF: INTERACTIVE MULTI-DAY WEEK 1 BLUEPRINT ──────── */}
          {draft.route === 'blueprint' && blueprintResult && (() => {
            const sched = blueprintResult.program.schedule || [];
            const firstActiveIdx = sched.findIndex((d) => Boolean(d.workoutId));
            const activeDayIdx =
              selectedBlueprintDayIdx !== null && sched[selectedBlueprintDayIdx]?.workoutId
                ? selectedBlueprintDayIdx
                : (firstActiveIdx >= 0 ? firstActiveIdx : 0);
            const inspectedSlot = sched[activeDayIdx];
            const inspectedWorkout = inspectedSlot?.workoutId
              ? blueprintResult.program.workouts?.[inspectedSlot.workoutId]
              : null;

            return (
              <div className="space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[12px] font-medium text-muted-foreground">
                      {blueprintResult.source === 'preset' ? 'Built-in template' : 'Your Week 1 Blueprint'}
                    </span>
                    <h1 className="text-[clamp(24px,4.6vw,30px)] font-bold leading-[1.14] tracking-[-0.03em] text-foreground">
                      {blueprintResult.program.name}
                    </h1>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                    {blueprintResult.program.durationWeeks} weeks
                  </span>
                </div>

                {/* Clickable 7-Day Strip */}
                <div className="grid grid-cols-7 gap-1.5">
                  {sched.map((slot, idx) => {
                    const isRest = !slot.workoutId;
                    const slotWorkout = slot.workoutId ? blueprintResult.program.workouts?.[slot.workoutId] : null;
                    const slotMins = slotWorkout?.estimatedMinutes || draft.schedule?.[idx] || draft.defaultDuration || 30;
                    const inspecting = idx === activeDayIdx && !isRest;
                    return (
                      <button
                        key={slot.day}
                        type="button"
                        disabled={isRest}
                        onClick={() => {
                          triggerFeedback('selection');
                          setSelectedBlueprintDayIdx(idx);
                        }}
                        className={`rounded-[12px] border px-1 py-2.5 text-center transition-colors ${
                          isRest
                            ? 'cursor-default border-border bg-card text-muted-foreground/60'
                            : inspecting
                              ? 'cf-press border-[1.5px] border-[var(--brand)] bg-[var(--surface-selected)] text-foreground'
                              : 'cf-press border-[var(--border-strong)] bg-card text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <div className="text-[10.5px] font-medium opacity-80">{slot.short?.slice(0, 3) || slot.day.slice(0, 3)}</div>
                        <div className="mt-1 text-[12px] font-semibold tabular-nums">
                          {isRest ? 'Rest' : `${slotMins}'`}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Day Real Workout Card */}
                {inspectedWorkout && (
                  <div className="space-y-4 rounded-[18px] border border-border bg-card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[12px] text-muted-foreground tabular-nums">
                          {inspectedSlot.day} · ~{inspectedWorkout.estimatedMinutes || draft.defaultDuration || 30} min · {inspectedWorkout.exercises.length} exercises
                        </span>
                        <h2 className="mt-0.5 text-[20px] font-bold tracking-[-0.02em] text-foreground">
                          {inspectedWorkout.name}
                        </h2>
                      </div>
                      <ExerciseThumb
                        visualId={getExercise(inspectedWorkout.exercises[0])?.visualId || 'pushup'}
                        category={inspectedWorkout.category || 'push'}
                        size="md"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {blueprintResult.program.phases.map((p) => (
                        <span
                          key={p.id}
                          className="rounded-full bg-secondary px-2.5 py-1 text-[12px] text-muted-foreground tabular-nums"
                        >
                          {p.name} W{p.startWeek}{p.endWeek > p.startWeek ? `–${p.endWeek}` : ''}
                        </span>
                      ))}
                    </div>

                    <div className="divide-y divide-border border-t border-border">
                      {inspectedWorkout.exercises.map((exId) => {
                        const ex = getExercise(exId);
                        const setsCount = inspectedWorkout.prescriptions?.[exId]?.sets || ex?.sets || 3;
                        const rx = ex?.targetReps
                          ? `${setsCount} × ${ex.targetReps[0]}–${ex.targetReps[1] ?? ex.targetReps[0]}`
                          : ex?.targetSec
                            ? `${setsCount} × ${ex.targetSec[0]}–${ex.targetSec[1] ?? ex.targetSec[0]}s`
                            : `${setsCount} ${setsCount === 1 ? 'set' : 'sets'}`;
                        return (
                          <div key={exId} className="flex items-center justify-between gap-3 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <ExerciseThumb visualId={ex?.visualId || 'pushup'} category={ex?.category || 'push'} />
                              <span className="truncate text-[14px] font-medium text-foreground">
                                {ex?.name || exId}
                              </span>
                            </div>
                            <span className="shrink-0 text-[12.5px] text-muted-foreground tabular-nums">{rx}</span>
                          </div>
                        );
                      })}
                    </div>

                    {blueprintResult.warnings?.length > 0 && (
                      <p className="border-t border-border pt-3 text-[12px] leading-relaxed text-destructive">
                        {blueprintResult.warnings[0]}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveAndFinish}
                      className="cf-press flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-semibold transition-opacity hover:opacity-92 disabled:opacity-45"
                      style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                    >
                      <span>{saving ? 'Saving plan…' : 'Save & start training'}</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-center gap-4 text-[13px] text-muted-foreground">
                  <button type="button" onClick={handleBack} className="py-1 hover:text-foreground">
                    Tweak answers
                  </button>
                  <span className="text-[var(--border-strong)]">·</span>
                  <button type="button" onClick={goEntry} className="py-1 hover:text-foreground">
                    Switch entry path
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </main>

      {/* Sticky Bottom Navigation Bar */}
      {showFooter && (
        <footer className="sticky bottom-0 z-20 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm">
          <div className="mx-auto flex h-[72px] max-w-[580px] items-center justify-between gap-4 px-5">
            <button
              type="button"
              onClick={handleBack}
              className="cf-press inline-flex items-center gap-1.5 py-2 pr-3 text-[14px] font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-4">
              {isOptionalStep && !isEditMode && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-1 py-2 text-[13.5px] font-medium text-muted-foreground hover:text-foreground"
                >
                  Skip
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={handleNext}
                className="cf-press rounded-full px-6 py-2.5 text-[14px] font-semibold tracking-[-0.01em] transition-opacity hover:opacity-92 disabled:opacity-45"
                style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                {draft.route === 'preset' && draft.presetStep === 1
                  ? 'Preview Week 1'
                  : draft.route === 'personalize' && safeStepIdx === adaptiveSteps.length - 1
                    ? (isEditMode ? (saving ? 'Saving…' : 'Save changes') : 'Build Week 1')
                    : 'Continue'}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
