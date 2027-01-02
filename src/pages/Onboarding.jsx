import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUp, Check, PenLine, Plus, Undo2 } from 'lucide-react';
import {
  mapSetupToCanonicalGoals,
  normalizeAthleteProfile,
  sanitizeSetupContext,
} from '@/domain/athleteProfile';
import { buildAcknowledgedReleaseState } from '@/domain/releases';
import { adaptProgramForAthlete } from '@/engine/programAdapter';
import { getAthleteProfile, getMeta, putAthleteProfile, putMeta } from '@/lib/localDatabase';
import { getExercise } from '@/lib/programData';
import { activateProgram, saveProgramDraft } from '@/lib/programEnrollment';
import {
  dismissEquipmentNudge,
  loadSettings,
  saveSettings,
  saveTimeBudget,
  saveTrainingDays,
  saveWeekdayBudget,
} from '@/lib/storage';
import { useSessions } from '@/hooks/useTrainingData';
import useScrollEdges from '@/hooks/useScrollEdges';
import { triggerFeedback } from '@/lib/workoutFeedback';
import { toast } from '@/components/ui/use-toast';

// ── Canonical option catalogs mapped 1:1 to athleteProfile & programAdapter ──

const EQUIPMENT_PRESETS = {
  bodyweight: { label: 'Floor & wall only', items: ['Wall'], location: 'home' },
  bar: { label: 'Pull-up bar', items: ['Pull-up bar', 'Wall'], location: 'home' },
  bar_rings: { label: 'Bar & rings', items: ['Pull-up bar', 'Rings', 'Parallettes', 'Wall'], location: 'home' },
  full_kit: {
    label: 'Full kit',
    items: [
      'Pull-up bar',
      'Rings',
      'Parallettes',
      'Resistance bands',
      'Dumbbells',
      'Weight belt',
      'Bench / stable chair',
      'Wall',
    ],
    location: 'gym',
  },
};

const WEEKDAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const WEEKDAY_OPTIONS = [
  { value: 'mon', label: 'Mon', short: 'M', full: 'Monday' },
  { value: 'tue', label: 'Tue', short: 'T', full: 'Tuesday' },
  { value: 'wed', label: 'Wed', short: 'W', full: 'Wednesday' },
  { value: 'thu', label: 'Thu', short: 'T', full: 'Thursday' },
  { value: 'fri', label: 'Fri', short: 'F', full: 'Friday' },
  { value: 'sat', label: 'Sat', short: 'S', full: 'Saturday' },
  { value: 'sun', label: 'Sun', short: 'S', full: 'Sunday' },
];

const WEEKDAY_PRESETS = [
  { id: '3d', label: '3× M·W·F', days: ['mon', 'wed', 'fri'] },
  { id: '4d', label: '4× Upper/Lower', days: ['mon', 'tue', 'thu', 'sat'] },
  { id: '5d', label: '5× Push/Pull/Legs', days: ['mon', 'tue', 'thu', 'fri', 'sat'] },
];

function resolveTrainingDays(answers) {
  const raw = Array.isArray(answers?.availableDays) ? answers.availableDays : [];
  const ordered = WEEKDAY_ORDER.filter((d) => raw.includes(d));
  if (ordered.length > 0) return ordered;
  const fallback = DAYS_CONFIG[answers?.daysPerWeek] || DAYS_CONFIG[3];
  return fallback.days;
}

function resolveDaysConfig(answers) {
  const count = resolveTrainingDays(answers).length;
  const clamped = Math.max(1, Math.min(7, count));
  return DAYS_CONFIG[clamped] || DAYS_CONFIG[3];
}

function mapScheduleToDays(schedule, chosenDays) {
  if (!Array.isArray(schedule) || !chosenDays?.length) return schedule;
  const workoutIds = schedule.map((slot) => slot.workoutId).filter(Boolean);
  if (!workoutIds.length) return schedule;
  const chosenSet = new Set(chosenDays);
  let cursor = 0;
  return schedule.map((slot) => {
    const key = String(slot.short || slot.day || '').toLowerCase().slice(0, 3);
    if (chosenSet.has(key)) {
      const assignedId = workoutIds[cursor % workoutIds.length];
      cursor += 1;
      return { ...slot, workoutId: assignedId, rest: false };
    }
    return { ...slot, workoutId: null, rest: true };
  });
}

const DAYS_CONFIG = {
  1: {
    label: '1 day / wk',
    splitName: 'Full Body',
    days: ['sat'],
    daysLabel: 'Sat',
    splitWhy: 'one focused full-body session covers every major movement pattern with maximum recovery',
  },
  2: {
    label: '2 days / wk',
    splitName: 'Full Body A / B',
    days: ['mon', 'thu'],
    daysLabel: 'Mon, Thu',
    splitWhy: 'two full-body days make the most sense so every workout counts and you recover well in between',
  },
  3: {
    label: '3 days / wk',
    splitName: 'Full Body',
    days: ['mon', 'wed', 'fri'],
    daysLabel: 'Mon, Wed, Fri',
    splitWhy: 'three full-body days give you a great rhythm with a rest day between every session',
  },
  4: {
    label: '4 days / wk',
    splitName: 'Upper / Lower',
    days: ['mon', 'tue', 'thu', 'sat'],
    daysLabel: 'Mon, Tue, Thu, Sat',
    splitWhy: 'an Upper / Lower split works best here so you can train hard without feeling worn down',
  },
  5: {
    label: '5 days / wk',
    splitName: 'Push / Pull / Legs',
    days: ['mon', 'tue', 'thu', 'fri', 'sat'],
    daysLabel: 'Mon, Tue, Thu, Fri, Sat',
    splitWhy: 'a Push / Pull / Legs split keeps each session focused while giving muscles time to bounce back',
  },
  6: {
    label: '6 days / wk',
    splitName: 'Push / Pull / Legs ×2',
    days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
    daysLabel: 'Mon–Sat',
    splitWhy: 'a 6-day Push / Pull / Legs rotation hits every muscle group twice a week with a full Sunday off',
  },
  7: {
    label: '7 days / wk',
    splitName: 'PPL + Skill & Mobility',
    days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    daysLabel: 'Every day',
    splitWhy: 'six Push / Pull / Legs sessions plus a dedicated mid-week skill & mobility day keeps recovery intact',
  },
};

const GOAL_LABELS = {
  skills: 'Calisthenics skills',
  hypertrophy: 'Build muscle',
  strength: 'Build strength',
  fat_loss: 'Lose fat & lean out',
  general_fitness: 'Move better',
};

const PROGRAM_NAMES = {
  skills: 'Skill Focus Block',
  hypertrophy: 'Hypertrophy Block',
  strength: 'Strength Block',
  fat_loss: 'Lean & Conditioned Block',
  general_fitness: 'Balanced Calisthenics Block',
};

const SKILL_DETAIL_MAP = {
  handstand: { label: 'Handstand', skillFocus: ['handstand'] },
  front_lever: { label: 'Front lever', skillFocus: ['front_lever'] },
  planche: { label: 'Planche', skillFocus: ['planche'] },
  muscle_up: { label: 'Muscle-up', skillFocus: ['muscle_up'] },
  l_sit: { label: 'L-sit', skillFocus: ['l_sit'] },
  mix: { label: 'A mix of skills', skillFocus: ['handstand', 'l_sit'] },
};

const MUSCLE_DETAIL_MAP = {
  push_arms: { label: 'Chest, shoulders & arms', muscleGroups: ['upper_push'], specificMuscles: ['chest', 'front_delts', 'triceps'] },
  back_pull: { label: 'Back & pulling', muscleGroups: ['upper_pull'], specificMuscles: ['lats', 'upper_back', 'biceps'] },
  core_abs: { label: 'Core & abs', muscleGroups: ['core'], specificMuscles: ['abs', 'obliques'] },
  legs_glutes: { label: 'Legs & glutes', muscleGroups: ['lower_body'], specificMuscles: ['quads', 'glutes', 'hamstrings'] },
  full_body: { label: 'Balanced full body', muscleGroups: ['upper_push', 'upper_pull', 'core', 'lower_body'], specificMuscles: [] },
};

const INJURY_LABELS = {
  none: 'All clear',
  wrist: 'Wrists',
  shoulder: 'Shoulders',
  elbow: 'Elbows',
  knee: 'Knees',
  lower_back: 'Lower back',
};

const PHASE_DOT_COLOR = {
  accumulation: 'var(--brand)',
  intensification: 'var(--brand)',
  consolidation: 'var(--brand)',
  deload: 'var(--phase-deload)',
  test: 'var(--phase-test)',
  comparison: 'var(--phase-test)',
};

const PHASE_SHORT_LABEL = {
  accumulation: 'Build',
  intensification: 'Intensify',
  consolidation: 'Hold',
  deload: 'Deload',
  test: 'Test',
  comparison: 'Test',
};

function buildQuestionSequence(answers, context = {}) {
  const {
    isEditMode = false,
    isUpgradeMode = false,
    isExistingUser = false,
    athleteName = null,
    sessionCount = 0,
  } = typeof context === 'boolean' ? { isEditMode: context } : (context || {});
  const goal = answers.goal || null;
  const cleanName = athleteName && athleteName !== 'Athlete' ? athleteName.trim() : null;
  const firstPrompt = (() => {
    if (isEditMode) {
      return cleanName
        ? `Hey ${cleanName}! Want to tweak your plan? What are you mainly training for right now?`
        : 'Hey! Want to tweak your plan? What are you mainly training for right now?';
    }
    if (isUpgradeMode || isExistingUser) {
      if (sessionCount > 0) {
        return cleanName
          ? `Welcome back, ${cleanName}! I can see your ${sessionCount} logged ${sessionCount === 1 ? 'workout' : 'workouts'}—all your history stays untouched. Let's build a personalized 8-week plan around how you train. What's your main focus right now?`
          : `Welcome back! I can see your ${sessionCount} logged ${sessionCount === 1 ? 'workout' : 'workouts'}—all your history stays untouched. Let's build a personalized 8-week plan around how you train. What's your main focus right now?`;
      }
      return cleanName
        ? `Welcome back, ${cleanName}! Your existing data stays right where it is. Let's personalize an 8-week plan for you—what's your main focus right now?`
        : "Welcome back! Your existing data stays right where it is. Let's personalize an 8-week plan for you—what's your main focus right now?";
    }
    return "Hey! Let's put your first 8-week program together. What are you mainly training for right now?";
  })();

  const list = [
    {
      id: 'goal',
      multi: false,
      prompt: firstPrompt,
      options: [
        { value: 'skills', label: 'Calisthenics skills', reaction: "Nice, skills are the fun part. I'll put them right at the start while you're fresh." },
        { value: 'hypertrophy', label: 'Build muscle', reaction: "Love that. We'll keep the reps clean and build solid weekly volume." },
        { value: 'strength', label: 'Build strength', reaction: 'Good call. Tough basics, clean form, and steady progress every week.' },
        { value: 'fat_loss', label: 'Lose fat & lean out', reaction: "Got it. We'll keep the workouts moving so you burn energy without losing strength." },
        { value: 'general_fitness', label: 'Move better', reaction: 'Honestly the best goal. A good mix so you feel strong and move well.' },
      ],
    },
  ];

  // Dynamic multi-select follow-up tailored to the chosen goal
  if (goal === 'skills') {
    list.push({
      id: 'focusDetail',
      multi: true,
      maxSelect: 2,
      exclusiveValues: ['mix'],
      prompt: 'Cool—which skills do you want to work on? Pick one or two.',
      options: [
        { value: 'handstand', label: 'Handstand' },
        { value: 'front_lever', label: 'Front lever' },
        { value: 'planche', label: 'Planche' },
        { value: 'muscle_up', label: 'Muscle-up' },
        { value: 'l_sit', label: 'L-sit' },
        { value: 'mix', label: 'A mix of skills' },
      ],
      buildReaction: (vals) => {
        if (vals.includes('mix')) return "Nice—we'll pair handstand balance with L-sit core work for a strong skill base.";
        const names = vals.map((v) => SKILL_DETAIL_MAP[v]?.label || v).join(' & ');
        return `Awesome—I'll build ${names.toLowerCase()} right into your sessions while you're fresh.`;
      },
    });
  } else if (goal === 'hypertrophy' || goal === 'strength' || goal === 'fat_loss') {
    list.push({
      id: 'focusDetail',
      multi: true,
      maxSelect: 3,
      exclusiveValues: ['full_body'],
      prompt: goal === 'fat_loss'
        ? 'Any areas you want extra focus on while leaning out? Pick as many as you like.'
        : 'Which areas do you want to focus on most? Pick one or more.',
      options: [
        { value: 'push_arms', label: 'Chest, shoulders & arms' },
        { value: 'back_pull', label: 'Back & pulling' },
        { value: 'core_abs', label: 'Core & abs' },
        { value: 'legs_glutes', label: 'Legs & glutes' },
        { value: 'full_body', label: 'Balanced full body' },
      ],
      buildReaction: (vals) => {
        if (vals.includes('full_body')) return "Clean and balanced—we'll hit everything evenly across the week.";
        const names = vals.map((v) => MUSCLE_DETAIL_MAP[v]?.label || v).join(' + ');
        return `Got it—I'll give ${names.toLowerCase()} extra priority in your workouts.`;
      },
    });
  }

  list.push(
    {
      id: 'experience',
      multi: false,
      prompt: 'How long have you been doing bodyweight stuff?',
      options: [
        { value: 'Beginner', label: 'Beginner', reaction: "Awesome, everyone starts here. We'll stick to the basics so you build a real base." },
        { value: 'Intermediate', label: 'Intermediate', reaction: "Nice, you've already got a solid base. We'll push things a bit and add a lighter week halfway through." },
        { value: 'Advanced', label: 'Advanced', reaction: "Respect. I'll give you tougher variations and make sure your joints don't get cooked." },
      ],
    },
    {
      id: 'equipment',
      multi: false,
      prompt: 'What gear do you have around?',
      options: [
        { value: 'bodyweight', label: 'Floor & wall only', reaction: "Easy, floor and a wall is plenty. You don't need fancy gear to get strong." },
        { value: 'bar', label: 'Pull-up bar', reaction: "A pull-up bar changes everything. We'll build around that and floor work." },
        { value: 'bar_rings', label: 'Bar & rings', reaction: "Bar and rings is the dream setup. We're gonna make good use of those." },
        { value: 'full_kit', label: 'Full kit', reaction: "Oh nice, you're set. We can mix bodyweight work with weighted stuff too." },
      ],
    },
    {
      id: 'availableDays',
      multi: true,
      layout: 'weekdays',
      maxSelect: 7,
      prompt: 'Which days of the week do you have time to train? Pick the days that work—the rest stay free.',
      options: WEEKDAY_OPTIONS,
      buildReaction: (vals) => {
        const count = vals.length;
        if (count === 1) return "One focused day a week—we'll make it a complete full-body session.";
        if (count === 2) return 'Two days is plenty if we make them count. Full body both days, loads of recovery.';
        if (count === 3) return 'Three days is the sweet spot. Full body, rest days in between, super easy to stick to.';
        if (count === 4) return 'Four days is great—we can split upper and lower so nothing feels beat up.';
        if (count === 5) return 'Five days, love the commitment. Push, pull, legs will fit nicely here.';
        return `${count} days a week—we'll balance intensity carefully so you recover well between sessions.`;
      },
    },
    {
      id: 'sessionMinutes',
      multi: false,
      prompt: 'How long do you want each workout to be?',
      options: [
        { value: 20, label: '20 min', reaction: 'Short and sweet. Just the moves that matter, no fluff.' },
        { value: 30, label: '30 min', reaction: "30 minutes is super doable. Warm up, hit the main work, and you're done." },
        { value: 45, label: '45 min', reaction: '45 minutes is a great window. Enough time for the main stuff plus extra work.' },
        { value: 60, label: '60 min', reaction: 'A full hour gives us room to do it properly—skills, strength, and joint prep.' },
      ],
    },
    {
      id: 'injuries',
      multi: true,
      maxSelect: 5,
      exclusiveValues: ['none'],
      prompt: 'Does that sound good? Before I write it out, any cranky joints or injuries I should work around? (Pick all that apply)',
      options: [
        { value: 'none', label: 'Looks good, no injuries' },
        { value: 'wrist', label: 'Wrists' },
        { value: 'shoulder', label: 'Shoulders' },
        { value: 'elbow', label: 'Elbows' },
        { value: 'knee', label: 'Knees' },
        { value: 'lower_back', label: 'Lower back' },
      ],
      buildReaction: (vals) => {
        if (!vals.length || vals.includes('none')) return 'Awesome, let me write up your first 8-week program now.';
        const names = vals.map((v) => (INJURY_LABELS[v] || v).toLowerCase()).join(' & ');
        return `Good thing you told me—I'll protect your ${names} and write up your program now.`;
      },
    },
  );

  return list;
}

function buildSecondProgramGoalQuestion(primaryGoal) {
  return {
    id: 'program2Goal',
    multi: false,
    prompt: 'What do you want your second 8-week program (Phase 2) to focus on?',
    options: [
      { value: 'hypertrophy', label: 'Build muscle', reaction: "Great follow-up—I'll write up a Hypertrophy program to follow your first block." },
      { value: 'strength', label: 'Build strength', reaction: "Nice—I'll write up a Strength program so you can push heavier next." },
      { value: 'skills', label: 'Calisthenics skills', reaction: "Fun next step—I'll write up a Skill Focus program for Phase 2." },
      { value: 'fat_loss', label: 'Lose fat & lean out', reaction: "Got it—I'll write up a leaner conditioning program for Phase 2." },
      { value: 'general_fitness', label: 'Move better', reaction: "Clean choice—I'll write up a balanced movement program for Phase 2." },
    ].filter((opt) => opt.value !== primaryGoal),
  };
}

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false;
  if (loadSettings().reduceMotion) return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

function buildBlueprintExplanation(answers) {
  const daysMeta = resolveDaysConfig(answers);
  const chosenDays = resolveTrainingDays(answers);
  const daysText = chosenDays
    .map((key) => WEEKDAY_OPTIONS.find((w) => w.value === key)?.label || key)
    .join(', ');
  const eqMeta = EQUIPMENT_PRESETS[answers.equipment] || EQUIPMENT_PRESETS.bar_rings;
  const details = Array.isArray(answers.focusDetail) ? answers.focusDetail : [];
  const detailLabels = details
    .map((id) => (answers.goal === 'skills' ? SKILL_DETAIL_MAP[id]?.label : MUSCLE_DETAIL_MAP[id]?.label))
    .filter(Boolean);
  const focusClause = detailLabels.length > 0 && !details.includes('full_body') && !details.includes('mix')
    ? ` with extra focus on ${detailLabels.join(' & ').toLowerCase()}`
    : '';
  const hasDeload = answers.experience !== 'Beginner';
  const deloadLine = hasDeload
    ? "I'll also put a lighter deload week in Week 4 so you recover and finish strong."
    : "We'll ramp up gradually over the 8 weeks so everything feels natural.";

  return `Alright, here's what I'm thinking: ${daysMeta.splitWhy}, scheduled on ${daysText}. I'll fit everything to your ${eqMeta.label.toLowerCase()} and ~${answers.sessionMinutes} min sessions${focusClause}. ${deloadLine}`;
}

function buildProfileFromAnswers(answers, existingProfile = null, goalOverride = null) {
  const goal = goalOverride || answers.goal || 'skills';
  const experience = answers.experience || 'Intermediate';
  const eqPreset = EQUIPMENT_PRESETS[answers.equipment] || EQUIPMENT_PRESETS.bar_rings;
  const chosenDays = resolveTrainingDays(answers);
  const daysNum = Math.max(2, Math.min(5, chosenDays.length));
  const sessionMinutes = Number(answers.sessionMinutes) || 30;
  const weekdayMinutes = Object.fromEntries(chosenDays.map((d) => [d, sessionMinutes]));

  const details = !goalOverride && Array.isArray(answers.focusDetail) ? answers.focusDetail : [];
  const skillFocus = goal === 'skills'
    ? (details.length > 0
        ? [...new Set(details.flatMap((id) => SKILL_DETAIL_MAP[id]?.skillFocus || []))]
        : ['handstand', 'l_sit'])
    : [];

  const muscleGroups = goal !== 'skills' && goal !== 'general_fitness'
    ? (details.length > 0
        ? [...new Set(details.flatMap((id) => MUSCLE_DETAIL_MAP[id]?.muscleGroups || []))]
        : ['upper_push', 'upper_pull', 'core', 'lower_body'])
    : [];
  const specificMuscles = goal !== 'skills' && goal !== 'general_fitness'
    ? [...new Set(details.flatMap((id) => MUSCLE_DETAIL_MAP[id]?.specificMuscles || []))]
    : [];
  const muscleFocusLevels = Object.fromEntries(specificMuscles.map((id) => [id, 2]));

  const canonicalGoals = mapSetupToCanonicalGoals({
    primaryIntent: goal,
    secondaryIntent: null,
    muscleGroups,
    skillFocus,
  });

  const setupContext = sanitizeSetupContext({
    primaryIntent: goal,
    secondaryIntent: null,
    muscleGroups,
    specificMuscles,
    muscleFocusLevels,
    skillFocus,
    skillStates: Object.fromEntries(skillFocus.map((id) => [id, 'learn'])),
    experience,
    experienceConfirmed: true,
    consistency: experience === 'Beginner' ? 'starting' : 'consistent',
    benchmarks: existingProfile?.setupContext?.benchmarks || {},
    currentBenchmarks: existingProfile?.setupContext?.currentBenchmarks || [],
    trainingPace: 'balanced',
    trainingDays: chosenDays,
    weekdayMinutes,
    preferredDaysPerWeek: daysNum,
    preferredMinutesPerSession: sessionMinutes,
    preferredMinutesConfirmed: true,
    trainingLocation: eqPreset.location,
  });

  const rawInjuries = Array.isArray(answers.injuries) ? answers.injuries : [];
  const avoidJoints = rawInjuries.filter((id) => id && id !== 'none');

  return normalizeAthleteProfile({
    ...(existingProfile || {}),
    equipment: eqPreset.items,
    goals: canonicalGoals,
    restrictions: {
      avoidJoints,
      avoidExerciseIds: existingProfile?.restrictions?.avoidExerciseIds || [],
    },
    setupContext,
    updatedAt: new Date().toISOString(),
  });
}

function createNamedProgram(profile, goalId, sessions, programId, nowIso, chosenDays = null) {
  const adapted = adaptProgramForAthlete({
    athleteProfile: profile,
    durationWeeks: 8,
    sessions,
    programId,
    nowIso,
  });
  const name = PROGRAM_NAMES[goalId] || adapted.program.name;
  const schedule = chosenDays?.length
    ? mapScheduleToDays(adapted.program.schedule, chosenDays)
    : adapted.program.schedule;
  const program = { ...adapted.program, name, schedule };
  return {
    ...adapted,
    program,
    versionRecord: adapted.versionRecord
      ? { ...adapted.versionRecord, snapshot: program }
      : adapted.versionRecord,
  };
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const modeParam = searchParams.get('mode');
  const isEditMode = modeParam === 'edit';
  const isUpgradeMode = modeParam === 'upgrade';
  const returnTo = searchParams.get('returnTo') || (isEditMode ? '/profile' : '/');
  const { data: sessions = [], isLoading: sessionsLoading } = useSessions();
  const athleteName = useMemo(() => {
    const name = loadSettings().athleteName;
    return name && name !== 'Athlete' ? name.trim() : null;
  }, []);
  const isExistingUser = isUpgradeMode || isEditMode || sessions.length > 0 || Boolean(athleteName);
  const questionContext = useMemo(
    () => ({
      isEditMode,
      isUpgradeMode,
      isExistingUser,
      athleteName,
      sessionCount: sessions.length,
    }),
    [isEditMode, isUpgradeMode, isExistingUser, athleteName, sessions.length],
  );

  const [messages, setMessages] = useState([]);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [choicesVisible, setChoicesVisible] = useState(false);
  const [pendingOptions, setPendingOptions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [stepHistory, setStepHistory] = useState([]);
  // phaseStage:
  // 'q1'       -> answering Program 1 questions
  // 'build1'   -> drafting Program 1 (buildStep 1..4)
  // 'reveal1'  -> Program 1 presented; user can Start Week 1 OR Build Program 2
  // 'q2'       -> picking Program 2 goal
  // 'build2'   -> drafting Program 2 (buildStep 1..4)
  // 'reveal2'  -> both Program 1 & Program 2 ready
  const [phaseStage, setPhaseStage] = useState('q1');
  const [buildStep, setBuildStep] = useState(0);
  const [program2Goal, setProgram2Goal] = useState(null);
  const [saving, setSaving] = useState(false);

  const timersRef = useRef([]);
  const scrollContainerRef = useRef(null);
  const chatTopFadeRef = useRef(null);
  const chatBottomFadeRef = useRef(null);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn, delayMs) => {
    const ms = prefersReducedMotion() ? 0 : delayMs;
    if (ms === 0) {
      fn();
      return;
    }
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  useScrollEdges(
    scrollContainerRef,
    chatTopFadeRef,
    chatBottomFadeRef,
    [messages.length, isTyping, choicesVisible, phaseStage, buildStep],
  );

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  const startedRef = useRef(false);

  const startConversation = useCallback((ctx) => {
    clearTimers();
    const initialSeq = buildQuestionSequence({}, ctx);
    setMessages([]);
    setQuestionIdx(0);
    setPendingOptions([]);
    setAnswers({});
    setStepHistory([]);
    setPhaseStage('q1');
    setBuildStep(0);
    setProgram2Goal(null);
    setChoicesVisible(false);

    if (prefersReducedMotion()) {
      setIsTyping(false);
      setMessages([{ id: 'q-0', sender: 'coach', text: initialSeq[0].prompt }]);
      setChoicesVisible(true);
      return;
    }

    setIsTyping(true);
    schedule(() => {
      setIsTyping(false);
      setMessages([{ id: 'q-0', sender: 'coach', text: initialSeq[0].prompt }]);
      schedule(() => setChoicesVisible(true), 140);
    }, 320);
  }, [clearTimers, schedule]);

  useEffect(() => {
    if (sessionsLoading || startedRef.current) return undefined;
    startedRef.current = true;
    startConversation(questionContext);
    return clearTimers;
  }, [sessionsLoading, startConversation, questionContext, clearTimers]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => scrollToBottom());
    const settle = window.setTimeout(() => scrollToBottom(), 100);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
    };
  }, [messages, isTyping, choicesVisible, phaseStage, buildStep, scrollToBottom]);

  const questionSequence = useMemo(
    () => buildQuestionSequence(answers, questionContext),
    [answers, questionContext],
  );
  const program2Question = useMemo(
    () => buildSecondProgramGoalQuestion(answers.goal),
    [answers.goal],
  );
  const activeQuestion = phaseStage === 'q2'
    ? program2Question
    : phaseStage === 'q1'
      ? (questionSequence[questionIdx] || null)
      : null;

  const isBuilding = phaseStage === 'build1' || phaseStage === 'build2';
  const showProgram1 = phaseStage === 'reveal1' || phaseStage === 'q2' || phaseStage === 'build2' || phaseStage === 'reveal2';
  const showProgram2 = phaseStage === 'reveal2';

  const program1Plan = useMemo(() => {
    if (!showProgram1 && phaseStage !== 'build1') return null;
    const chosenDays = resolveTrainingDays(answers);
    const profile = buildProfileFromAnswers(answers, null);
    return createNamedProgram(profile, answers.goal, sessions, `prog_p1_preview_${chosenDays.length}d`, undefined, chosenDays);
  }, [answers, phaseStage, sessions, showProgram1]);

  const program2Plan = useMemo(() => {
    if (!program2Goal || (!showProgram2 && phaseStage !== 'build2')) return null;
    const chosenDays = resolveTrainingDays(answers);
    const profile = buildProfileFromAnswers(answers, null, program2Goal);
    return createNamedProgram(profile, program2Goal, sessions, `prog_p2_preview_${chosenDays.length}d`, undefined, chosenDays);
  }, [answers, phaseStage, program2Goal, sessions, showProgram2]);

  const handleToggleOption = (option) => {
    triggerFeedback('selection');
    if (!activeQuestion?.multi) {
      setPendingOptions([option]);
      return;
    }
    const exclusives = activeQuestion.exclusiveValues || [];
    const maxSelect = activeQuestion.maxSelect || 5;
    const isWeekdays = activeQuestion.layout === 'weekdays';
    setPendingOptions((prev) => {
      const exists = prev.some((item) => item.value === option.value);
      let next;
      if (exists) {
        next = prev.filter((item) => item.value !== option.value);
      } else if (exclusives.includes(option.value)) {
        next = [option];
      } else {
        const withoutExclusives = prev.filter((item) => !exclusives.includes(item.value));
        next = withoutExclusives.length >= maxSelect
          ? [...withoutExclusives.slice(1), option]
          : [...withoutExclusives, option];
      }
      if (isWeekdays) {
        next.sort((a, b) => WEEKDAY_ORDER.indexOf(a.value) - WEEKDAY_ORDER.indexOf(b.value));
      }
      return next;
    });
  };

  const handleUndoStep = () => {
    if (stepHistory.length === 0 || isBuilding) return;
    triggerFeedback('selection');
    clearTimers();
    const prev = stepHistory[stepHistory.length - 1];
    setStepHistory((stack) => stack.slice(0, -1));
    setMessages(prev.messages);
    setAnswers(prev.answers);
    setQuestionIdx(prev.questionIdx);
    setPhaseStage(prev.phaseStage);
    setProgram2Goal(prev.program2Goal);
    setPendingOptions([]);
    setIsTyping(false);
    setBuildStep(0);
    setChoicesVisible(true);
  };

  const runPencilBuild = (targetBuildStage, targetRevealStage, readyMessage) => {
    if (prefersReducedMotion()) {
      setIsTyping(false);
      setMessages((prev) => [...prev, { id: `ready-${Date.now()}`, sender: 'coach', text: readyMessage }]);
      setPhaseStage(targetRevealStage);
      return;
    }
    setIsTyping(false);
    schedule(() => {
      setPhaseStage(targetBuildStage);
      setBuildStep(1);
      schedule(() => {
        setBuildStep(2);
        schedule(() => {
          setBuildStep(3);
          schedule(() => {
            setBuildStep(4);
            schedule(() => {
              setMessages((prev) => [...prev, { id: `ready-${Date.now()}`, sender: 'coach', text: readyMessage }]);
              setPhaseStage(targetRevealStage);
            }, 780);
          }, 800);
        }, 780);
      }, 780);
    }, 240);
  };

  const handleSend = () => {
    if (!pendingOptions.length || !activeQuestion || isTyping) return;
    triggerFeedback('confirm');

    setStepHistory((stack) => [
      ...stack,
      { messages, answers, questionIdx, phaseStage, program2Goal },
    ]);

    const userText = pendingOptions.map((o) => o.label).join(', ');
    const chosenValues = pendingOptions.map((o) => o.value);
    const reactionText = activeQuestion.multi && activeQuestion.buildReaction
      ? activeQuestion.buildReaction(chosenValues)
      : (pendingOptions[0]?.reaction || 'Got it.');

    setPendingOptions([]);
    setChoicesVisible(false);
    setMessages((prev) => [
      ...prev,
      { id: `u-${activeQuestion.id}-${Date.now()}`, sender: 'user', text: userText },
    ]);

    // Branch for Program 2 goal selection
    if (phaseStage === 'q2') {
      const nextP2Goal = chosenValues[0];
      setProgram2Goal(nextP2Goal);
      setIsTyping(true);
      schedule(() => {
        setIsTyping(false);
        setMessages((prev) => [
          ...prev,
          { id: `r-p2-${Date.now()}`, sender: 'coach', text: reactionText },
        ]);
        runPencilBuild('build2', 'reveal2', "Done! Both 8-week programs are ready—Phase 1 is set active and Phase 2 is saved in your library:");
      }, 340);
      return;
    }

    // Standard Program 1 question progression
    const storedVal = activeQuestion.multi ? chosenValues : chosenValues[0];
    const nextAnswers = { ...answers, [activeQuestion.id]: storedVal };
    const nextSequence = buildQuestionSequence(nextAnswers, isEditMode);
    const nextIdx = questionIdx + 1;
    const isLast = nextIdx >= nextSequence.length;

    setAnswers(nextAnswers);
    setIsTyping(true);
    schedule(() => {
      setIsTyping(false);
      setMessages((prev) => [
        ...prev,
        { id: `r-${activeQuestion.id}-${Date.now()}`, sender: 'coach', text: reactionText },
      ]);

      schedule(() => {
        setIsTyping(true);

        if (!isLast) {
          const nextQ = nextSequence[nextIdx];
          if (nextQ.id === 'injuries') {
            const rationaleText = buildBlueprintExplanation(nextAnswers);
            schedule(() => {
              setIsTyping(false);
              setMessages((prev) => [
                ...prev,
                { id: `coach-why-${Date.now()}`, sender: 'coach', text: rationaleText },
              ]);
              schedule(() => {
                setIsTyping(true);
                schedule(() => {
                  setIsTyping(false);
                  setQuestionIdx(nextIdx);
                  setMessages((prev) => [
                    ...prev,
                    { id: `q-${nextQ.id}-${Date.now()}`, sender: 'coach', text: nextQ.prompt },
                  ]);
                  schedule(() => setChoicesVisible(true), 140);
                }, 520);
              }, 240);
            }, 480);
          } else {
            schedule(() => {
              setIsTyping(false);
              setQuestionIdx(nextIdx);
              setMessages((prev) => [
                ...prev,
                { id: `q-${nextQ.id}-${Date.now()}`, sender: 'coach', text: nextQ.prompt },
              ]);
              schedule(() => setChoicesVisible(true), 120);
            }, 460);
          }
        } else {
          runPencilBuild('build1', 'reveal1', "Here's your first 8-week program:");
        }
      }, 220);
    }, 340);
  };

  // User opts to prepare a second 8-week program (Phase 2) right after seeing Program 1
  const handlePrepareProgram2 = () => {
    triggerFeedback('selection');
    setStepHistory((stack) => [
      ...stack,
      { messages, answers, questionIdx, phaseStage, program2Goal },
    ]);
    setPhaseStage('q2');
    setChoicesVisible(false);
    setPendingOptions([]);
    setMessages((prev) => [
      ...prev,
      { id: `u-prep-p2-${Date.now()}`, sender: 'user', text: 'Let’s prepare Phase 2 too' },
    ]);
    setIsTyping(true);
    schedule(() => {
      setIsTyping(false);
      setMessages((prev) => [
        ...prev,
        { id: `q-p2-${Date.now()}`, sender: 'coach', text: program2Question.prompt },
      ]);
      schedule(() => setChoicesVisible(true), 120);
    }, 420);
  };

  const handleFinishAndStart = async () => {
    if (!program1Plan || saving) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const existingProfile = normalizeAthleteProfile(await getAthleteProfile('default'));
      const updatedProfile = buildProfileFromAnswers(answers, existingProfile);
      await putAthleteProfile(updatedProfile);

      const currentSettings = loadSettings();
      saveSettings({
        ...currentSettings,
        equipment: updatedProfile.equipment,
      });

      const sessionMins = Number(answers.sessionMinutes) || 30;
      const chosenDays = resolveTrainingDays(answers);
      saveTimeBudget(sessionMins);
      chosenDays.forEach((dayKey) => saveWeekdayBudget(dayKey, sessionMins));

      // 1) Save & activate Program 1 (Phase 1)
      const p1Id = `prog_adapted_${Date.now()}`;
      const finalP1 = createNamedProgram(updatedProfile, answers.goal, sessions, p1Id, nowIso, chosenDays);
      await saveProgramDraft({ program: finalP1.program, versionRecord: finalP1.versionRecord });
      saveTrainingDays(finalP1.program.id, chosenDays);
      await activateProgram({ targetProgram: finalP1.program });

      // 2) If user also built Program 2 (Phase 2), save it as a separate ready program in library
      if (program2Goal && showProgram2) {
        const p2Profile = buildProfileFromAnswers(answers, updatedProfile, program2Goal);
        const p2Id = `prog_adapted_p2_${Date.now() + 1}`;
        const finalP2 = createNamedProgram(p2Profile, program2Goal, sessions, p2Id, nowIso, chosenDays);
        await saveProgramDraft({ program: finalP2.program, versionRecord: finalP2.versionRecord });
        saveTrainingDays(finalP2.program.id, chosenDays);
      }

      const prevRelease = await getMeta('release_state');
      await putMeta(buildAcknowledgedReleaseState({
        previous: prevRelease,
        cohort: prevRelease?.userCohort || (isExistingUser ? 'existing' : 'new'),
        action: 'completed',
        nowIso,
      }));
      dismissEquipmentNudge();

      triggerFeedback('confirm');
      toast({
        title: program2Goal && showProgram2 ? 'Both programs saved' : 'Week 1 is ready',
        description: program2Goal && showProgram2
          ? `${finalP1.program.name} is active now, and ${PROGRAM_NAMES[program2Goal] || 'Phase 2'} is saved in Plan → Programs.`
          : `${finalP1.program.name} is active on Home.`,
      });
      navigate(isEditMode ? returnTo : '/', { replace: true });
    } catch (error) {
      toast({
        title: 'Could not save plan',
        description: error?.message || 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (isEditMode) {
      navigate(returnTo, { replace: true });
      return;
    }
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
      dismissEquipmentNudge();
      navigate('/', { replace: true });
    } catch {
      navigate('/', { replace: true });
    } finally {
      setSaving(false);
    }
  };

  const completedCount = Object.keys(answers).length;
  const totalSteps = questionSequence.length;
  const showComposer = (phaseStage === 'q1' || phaseStage === 'q2') && !isBuilding;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-background text-foreground">
      {/* Locked onboarding header (never scrolls) */}
      <header className="mx-auto w-full max-w-[580px] shrink-0 bg-background px-5 pb-3.5 pt-[max(1.125rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {isEditMode && (
              <button
                type="button"
                onClick={handleSkip}
                aria-label="Back"
                className="cf-press inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft size={18} strokeWidth={2} />
              </button>
            )}
            <span className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
              {isEditMode ? 'Edit setup' : 'CaliForge'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {stepHistory.length > 0 && !isBuilding && (
              <button
                type="button"
                onClick={handleUndoStep}
                aria-label="Go back one step"
                title="Undo last answer"
                className="cf-press inline-flex h-10 w-10 items-center justify-center rounded-full bg-transparent text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
              >
                <Undo2 size={17} strokeWidth={1.9} aria-hidden="true" />
              </button>
            )}
            {!isEditMode && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSkip}
                className="cf-press inline-flex h-10 items-center rounded-full px-3 text-[13.5px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
              >
                Skip
              </button>
            )}
          </div>
        </div>

        {/* Adaptive segmented onboarding progress bar */}
        <div
          aria-label={`Step ${Math.min(completedCount + 1, totalSteps)} of ${totalSteps}`}
          className="mt-3.5 grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}
        >
          {questionSequence.map((q, i) => {
            const done = phaseStage !== 'q1' || i < completedCount;
            const current = phaseStage === 'q1' && i === completedCount;
            return (
              <span
                key={q.id}
                className={`h-1 overflow-hidden rounded-full transition-colors duration-300 ${
                  current ? 'bg-foreground/20' : 'bg-secondary/80'
                }`}
              >
                <span
                  className="block h-full w-full origin-left rounded-full transition-transform duration-500"
                  style={{
                    background: 'var(--brand)',
                    transform: `scaleX(${done ? 1 : 0})`,
                    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </span>
            );
          })}
        </div>
      </header>

      {/* ONLY the messages container scrolls */}
      <div
        className="relative mx-auto min-h-0 w-full max-w-[580px] flex-1"
        style={{ '--scroll-fade-bg': 'hsl(var(--background))' }}
      >
        <div ref={chatTopFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-top z-20" />
        <div
          ref={scrollContainerRef}
          className="no-scrollbar h-full overflow-y-auto overscroll-contain px-5 pb-8 pt-5"
        >
          <div className="space-y-2">
            {messages.map((msg, idx) => {
              const prev = messages[idx - 1];
              const next = messages[idx + 1];
              const isLastCoachBeforeTyping = msg.sender === 'coach' && isTyping && idx === messages.length - 1;
              const sameAsPrev = prev?.sender === msg.sender;
              const sameAsNext = next?.sender === msg.sender && !isLastCoachBeforeTyping;
              const showTail = !sameAsNext && !isLastCoachBeforeTyping;
              const showAvatar = msg.sender === 'coach' && showTail;
              const showSenderLabel = msg.sender === 'coach' && !sameAsPrev;

              return (
                <div key={msg.id} className={sameAsPrev ? 'pt-0.5' : idx === 0 ? '' : 'pt-4'}>
                  <SpeechBubble
                    sender={msg.sender}
                    text={msg.text}
                    showTail={showTail}
                    showAvatar={showAvatar}
                    showSenderLabel={showSenderLabel}
                  />
                </div>
              );
            })}

            {isTyping && (
              <div className={messages[messages.length - 1]?.sender === 'coach' ? 'pt-0.5' : 'pt-4'}>
                <TypingBubble />
              </div>
            )}

            {/* Program 1 building loader */}
            {phaseStage === 'build1' && (
              <div className="pt-4">
                <PlanBuildingCard stage={buildStep} answers={answers} title="Drafting your 8-week program" />
              </div>
            )}

            {/* Program 1 presentation card */}
            {showProgram1 && program1Plan && (
              <div className="pt-4">
                <ProgramPreviewCard
                  badge="Program 1 · Active"
                  plan={program1Plan}
                  answers={answers}
                  goalId={answers.goal}
                />
              </div>
            )}

            {/* After Program 1 is shown: ask to start training or prepare Program 2 */}
            {phaseStage === 'reveal1' && program1Plan && (
              <div className="cf-chat-enter space-y-3 pt-4">
                <SpeechBubble
                  sender="coach"
                  text="Your first 8-week program is ready! Want to jump right in and make Phase 2 when you finish this one, or prepare your second 8-week program together now?"
                  showTail
                  showAvatar
                  showSenderLabel={false}
                />
                <div className="pl-10 space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleFinishAndStart}
                    disabled={saving}
                    className="cf-press inline-flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-50"
                    style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    <span>{saving ? 'Starting Week 1…' : isEditMode ? 'Save & start Week 1' : 'Start Week 1'}</span>
                    {!saving && <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    onClick={handlePrepareProgram2}
                    disabled={saving}
                    className="cf-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-secondary/70 text-[15px] font-semibold text-foreground/90 transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
                  >
                    <Plus size={17} strokeWidth={2} aria-hidden="true" />
                    <span>Prepare Phase 2 program now</span>
                  </button>
                </div>
              </div>
            )}

            {/* Inline draft reply options (supports single, multi-select, and Mon–Sun weekday schedule card) */}
            {showComposer && choicesVisible && activeQuestion && (
              activeQuestion.layout === 'weekdays' ? (
                <div
                  role="group"
                  aria-label={activeQuestion.prompt}
                  className="cf-chat-enter pt-4"
                >
                  <div className="surface rounded-3xl p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {WEEKDAY_PRESETS.map((preset) => {
                        const selectedKeys = pendingOptions.map((item) => item.value);
                        const matches = selectedKeys.length === preset.days.length
                          && preset.days.every((d) => selectedKeys.includes(d));
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={matches}
                            onClick={() => {
                              triggerFeedback('selection');
                              const next = preset.days
                                .map((dayKey) => activeQuestion.options.find((opt) => opt.value === dayKey))
                                .filter(Boolean);
                              setPendingOptions(next);
                            }}
                            className="cf-press rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors"
                            style={{
                              background: matches ? 'var(--chat-user-bg)' : 'var(--chat-draft-bg)',
                              color: matches ? 'var(--chat-user-fg)' : 'var(--chat-draft-fg)',
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3.5 grid grid-cols-7 gap-1.5 sm:gap-2">
                      {activeQuestion.options.map((option) => {
                        const selected = pendingOptions.some((item) => item.value === option.value);
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="checkbox"
                            aria-checked={selected}
                            aria-label={option.full}
                            onClick={() => handleToggleOption(option)}
                            className="cf-press flex h-[58px] flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-semibold transition-colors"
                            style={{
                              background: selected ? 'var(--chat-user-bg)' : 'var(--chat-draft-bg)',
                              color: selected ? 'var(--chat-user-fg)' : 'var(--chat-draft-fg)',
                            }}
                          >
                            <span className="leading-none">{option.label}</span>
                            <span
                              aria-hidden="true"
                              className="flex h-4 w-4 items-center justify-center rounded-full"
                              style={{
                                background: selected ? 'rgba(0,0,0,0.14)' : 'transparent',
                              }}
                            >
                              {selected ? (
                                <Check size={10} strokeWidth={3} />
                              ) : (
                                <span className="h-1 w-2.5 rounded-full bg-current opacity-20" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-2 text-[12px] text-muted-foreground tabular-nums">
                      {pendingOptions.length > 0 ? (
                        <>
                          <span className="font-medium text-foreground/90">
                            {DAYS_CONFIG[pendingOptions.length]?.splitName || 'Custom split'}
                          </span>
                          <span>
                            {pendingOptions.length} {pendingOptions.length === 1 ? 'day' : 'days'} · {7 - pendingOptions.length} rest
                          </span>
                        </>
                      ) : (
                        <span className="w-full text-center">
                          Pick a preset above or tap any days you want to train
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  role={activeQuestion.multi ? 'group' : 'radiogroup'}
                  aria-label={activeQuestion.prompt}
                  className="flex flex-col items-end gap-2.5 pt-4"
                >
                  {activeQuestion.options.map((option, idx) => (
                    <DraftOptionBubble
                      key={String(option.value)}
                      option={option}
                      index={idx}
                      multi={Boolean(activeQuestion.multi)}
                      selected={pendingOptions.some((item) => item.value === option.value)}
                      onSelect={() => handleToggleOption(option)}
                    />
                  ))}
                </div>
              )
            )}

            {/* Program 2 building loader */}
            {phaseStage === 'build2' && (
              <div className="pt-4">
                <PlanBuildingCard
                  stage={buildStep}
                  answers={answers}
                  goalOverride={program2Goal}
                  title="Drafting your Phase 2 program"
                />
              </div>
            )}

            {/* Program 2 presentation card + final CTA */}
            {showProgram2 && program2Plan && (
              <div className="space-y-3 pt-4">
                <ProgramPreviewCard
                  badge="Program 2 · Saved for next"
                  plan={program2Plan}
                  answers={answers}
                  goalId={program2Goal}
                />
                <div className="pl-10 pt-1">
                  <button
                    type="button"
                    onClick={handleFinishAndStart}
                    disabled={saving}
                    className="cf-press inline-flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-50"
                    style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    <span>{saving ? 'Saving programs…' : 'Save both & start Week 1'}</span>
                    {!saving && <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="h-4" aria-hidden="true" />
        </div>
        <div ref={chatBottomFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-bottom z-20" />
      </div>

      {/* Locked, generous thumb-friendly composer bar (never scrolls) */}
      {showComposer && (
        <div className="mx-auto w-full max-w-[580px] shrink-0 bg-background px-5 pb-[max(1.125rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex min-h-[62px] items-center gap-3 rounded-full bg-card py-1.5 pl-6 pr-2">
            <span
              className={`min-w-0 flex-1 truncate text-[16px] leading-none ${
                pendingOptions.length > 0 ? 'font-medium text-foreground' : 'text-muted-foreground/60'
              }`}
            >
              {pendingOptions.length > 0
                ? pendingOptions.map((o) => o.label).join(', ')
                : isTyping
                  ? 'Thinking…'
                  : activeQuestion?.multi
                    ? 'Select one or more'
                    : 'Select a reply'}
            </span>
            <button
              type="button"
              onClick={handleSend}
              disabled={pendingOptions.length === 0 || isTyping}
              aria-label="Send reply"
              className={`cf-press inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-[opacity,background-color,color,transform] duration-150 ${
                pendingOptions.length > 0 && !isTyping
                  ? 'opacity-100'
                  : 'cursor-not-allowed bg-secondary text-muted-foreground/40'
              }`}
              style={
                pendingOptions.length > 0 && !isTyping
                  ? { background: 'var(--chat-user-bg)', color: 'var(--chat-user-fg)' }
                  : undefined
              }
            >
              <ArrowUp size={22} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Speech-bubble primitives ─────────────────────────────────────────────────

function CoachAvatar({ visible }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border border-foreground/10 bg-secondary text-[10.5px] font-bold tracking-tight text-foreground/90 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      CF
    </span>
  );
}

function SpeechBubble({ sender, text, showTail, showAvatar, showSenderLabel }) {
  if (sender === 'user') {
    return (
      <div className="cf-chat-enter flex justify-end">
        <div
          className={`cf-bubble max-w-[82%] px-5 py-3 text-[16px] font-medium leading-[1.45] ${
            showTail ? 'cf-bubble-right' : ''
          }`}
          style={{
            '--bubble-bg': 'var(--chat-user-bg)',
            color: 'var(--chat-user-fg)',
          }}
        >
          <span className="relative z-10">{text}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="cf-chat-enter flex items-end gap-2.5 pl-0.5">
      <CoachAvatar visible={showAvatar} />
      <div className="min-w-0 max-w-[84%]">
        {showSenderLabel && (
          <p className="mb-1 ml-2.5 text-[12px] font-medium text-muted-foreground/75">Coach</p>
        )}
        <div
          className={`cf-bubble px-5 py-3 text-[16px] leading-[1.48] ${
            showTail ? 'cf-bubble-left' : ''
          }`}
          style={{
            '--bubble-bg': 'var(--chat-coach-bg)',
            color: 'var(--chat-coach-fg)',
          }}
        >
          <span className="relative z-10">{text}</span>
        </div>
      </div>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="cf-chat-enter flex items-end gap-2.5 pl-0.5" aria-label="Coach is typing">
      <CoachAvatar visible />
      <div
        className="cf-bubble cf-bubble-left inline-flex h-[46px] items-center gap-1.5 px-4"
        style={{ '--bubble-bg': 'var(--chat-coach-bg)' }}
      >
        <span className="cf-typing-dot relative z-10 h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        <span className="cf-typing-dot relative z-10 h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        <span className="cf-typing-dot relative z-10 h-1.5 w-1.5 rounded-full bg-muted-foreground" />
      </div>
    </div>
  );
}

function DraftOptionBubble({ option, index = 0, multi = false, selected, onSelect }) {
  return (
    <button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      onClick={onSelect}
      className={`cf-bubble cf-chat-enter flex min-h-[54px] max-w-[86%] items-center gap-2.5 px-5 py-3.5 text-left text-[16px] font-medium leading-snug outline-none transition-[background-color,color,border-radius] duration-200 active:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
        selected ? 'cf-bubble-right' : 'hover:opacity-95'
      }`}
      style={{
        animationDelay: `${index * 35}ms`,
        '--bubble-bg': selected ? 'var(--chat-user-bg)' : 'var(--chat-draft-bg)',
        color: selected ? 'var(--chat-user-fg)' : 'var(--chat-draft-fg)',
      }}
    >
      {multi && selected && <Check size={16} strokeWidth={2.6} className="shrink-0" aria-hidden="true" />}
      <span className="relative z-10">{option.label}</span>
    </button>
  );
}

// ── Thoughtful pencil-drafting workout generation card ──────────────────────

function PlanBuildingCard({ stage, answers, goalOverride = null, title = 'Drafting your 8-week program' }) {
  const daysMeta = resolveDaysConfig(answers);
  const eqMeta = EQUIPMENT_PRESETS[answers.equipment] || EQUIPMENT_PRESETS.bar_rings;
  const rawInj = Array.isArray(answers.injuries) ? answers.injuries.filter((i) => i !== 'none') : [];
  const jointLabel = rawInj.length > 0
    ? `${rawInj.map((j) => INJURY_LABELS[j] || j).join(', ')} safe`
    : 'All clear';
  const focusLabel = GOAL_LABELS[goalOverride || answers.goal] || 'Balanced';

  const steps = [
    { id: 1, label: 'Picking moves for your gear', detail: eqMeta.label },
    { id: 2, label: 'Checking joint-friendly variations', detail: jointLabel },
    { id: 3, label: 'Mapping out your weekly split', detail: `${daysMeta.splitName} · ${answers.sessionMinutes}m` },
    { id: 4, label: 'Balancing 8-week volume', detail: focusLabel },
  ];

  const activeStep = steps.find((s) => s.id === stage) || steps[steps.length - 1];

  return (
    <div className="cf-chat-enter pl-10">
      <div className="surface rounded-[22px] p-5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-foreground"
            style={{ color: 'var(--brand)' }}
          >
            <PenLine size={18} strokeWidth={2} className="cf-pencil-write" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-semibold text-foreground">{title}</p>
            <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
              {activeStep.label}…
            </p>
          </div>
          <span className="shrink-0 text-[12px] font-semibold tabular-nums text-muted-foreground">
            {Math.min(stage, 4)} / 4
          </span>
        </div>

        <div className="cf-progress-track mt-3.5">
          <div
            className="cf-progress-fill"
            style={{
              transform: `scaleX(${Math.min(1, stage / 4)})`,
              transitionDuration: '520ms',
            }}
          />
        </div>

        <ul className="mt-4 space-y-2.5">
          {steps.map((step) => {
            const done = stage > step.id;
            const active = stage === step.id;
            return (
              <li
                key={step.id}
                className={`flex items-center justify-between gap-3 text-[13px] transition-opacity duration-300 ${
                  done || active ? 'opacity-100' : 'opacity-30'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`grid h-4 w-4 shrink-0 place-items-center rounded-full transition-colors duration-200 ${
                      done ? '' : active ? 'border-[1.5px] border-[var(--brand)]' : 'border border-border'
                    }`}
                    style={done ? { background: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                  >
                    {done && <Check size={10} strokeWidth={3} />}
                  </span>
                  <span className="truncate font-medium text-foreground">{step.label}</span>
                </span>
                <span className="shrink-0 text-[12px] text-muted-foreground">{step.detail}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// ── Reusable 8-week program preview card ─────────────────────────────────────

function ProgramPreviewCard({ badge, plan, answers, goalId }) {
  const { program } = plan;
  const daysMeta = resolveDaysConfig(answers);
  const chosenDays = resolveTrainingDays(answers);
  const eqMeta = EQUIPMENT_PRESETS[answers.equipment] || EQUIPMENT_PRESETS.bar_rings;
  const goalLabel = GOAL_LABELS[goalId] || 'Balanced';
  const rawInj = Array.isArray(answers.injuries) ? answers.injuries.filter((i) => i !== 'none') : [];

  const trainingSlots = useMemo(
    () => (program.schedule || []).filter((slot) => Boolean(slot.workoutId)),
    [program.schedule],
  );
  const [selectedSlotDay, setSelectedSlotDay] = useState(() => trainingSlots[0]?.day || null);

  const activeSlot = trainingSlots.find((s) => s.day === selectedSlotDay) || trainingSlots[0] || null;
  const activeWorkout = activeSlot ? program.workouts?.[activeSlot.workoutId] : null;

  const phaseGroups = useMemo(() => {
    const groups = [];
    (program.weeks || []).forEach((w) => {
      const prev = groups[groups.length - 1];
      if (prev && prev.phase === w.phase) {
        prev.end = w.week;
        prev.span += 1;
      } else {
        groups.push({ phase: w.phase, start: w.week, end: w.week, span: 1 });
      }
    });
    return groups;
  }, [program.weeks]);

  return (
    <div className="cf-chat-enter pl-10">
      <section aria-label={program.name} className="surface overflow-hidden rounded-[24px]">
        <div className="border-b border-border/60 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                {badge} · {goalLabel}
              </p>
              <h2 className="mt-1 text-[1.35rem] font-semibold leading-tight tracking-[-0.025em] text-foreground">
                {program.name}
              </h2>
            </div>
            <span
              className="shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums"
              style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              {chosenDays.length}d · {answers.sessionMinutes}m
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] text-muted-foreground">
            <span className="rounded-full bg-secondary/70 px-3 py-1 font-medium text-foreground/85">
              {daysMeta.splitName}
            </span>
            <span className="rounded-full bg-secondary/70 px-3 py-1 font-medium text-foreground/85">
              {eqMeta.label}
            </span>
            {rawInj.length > 0 && (
              <span className="rounded-full bg-secondary/70 px-3 py-1 font-medium text-foreground/85">
                {rawInj.map((j) => INJURY_LABELS[j] || j).join(', ')} protected
              </span>
            )}
          </div>

          {phaseGroups.length > 0 && (
            <div className="mt-4">
              <div className="flex h-1.5 w-full gap-1 overflow-hidden rounded-full">
                {phaseGroups.map((g) => (
                  <span
                    key={`${g.phase}-${g.start}`}
                    style={{
                      flex: g.span,
                      background: PHASE_DOT_COLOR[g.phase] || 'var(--brand)',
                    }}
                    className="h-full rounded-full"
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] tabular-nums text-muted-foreground">
                {phaseGroups.map((g) => (
                  <span key={`${g.phase}-${g.start}`} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: PHASE_DOT_COLOR[g.phase] || 'var(--brand)' }}
                    />
                    <span>
                      W{g.start}{g.end > g.start ? `–${g.end}` : ''} {PHASE_SHORT_LABEL[g.phase] || g.phase}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {trainingSlots.length > 0 && (
          <div className="p-5">
            <div className="grid grid-cols-7 gap-1.5">
              {(program.schedule || []).map((slot) => {
                const isTrain = Boolean(slot.workoutId);
                const isSelected = activeSlot?.day === slot.day;
                return (
                  <button
                    key={slot.day}
                    type="button"
                    disabled={!isTrain}
                    onClick={() => {
                      if (!isTrain) return;
                      triggerFeedback('selection');
                      setSelectedSlotDay(slot.day);
                    }}
                    className={`cf-press flex h-11 flex-col items-center justify-center rounded-xl text-[12px] font-semibold transition-colors ${
                      isSelected
                        ? ''
                        : isTrain
                          ? 'bg-secondary/70 text-foreground hover:bg-secondary'
                          : 'cursor-default bg-transparent text-muted-foreground/35'
                    }`}
                    style={
                      isSelected
                        ? { background: 'var(--brand)', color: 'var(--brand-fg)' }
                        : undefined
                    }
                  >
                    <span>{slot.short.slice(0, 1)}</span>
                    <span
                      aria-hidden="true"
                      className={`mt-1 h-1 w-1 rounded-full ${
                        isSelected
                          ? 'bg-current opacity-70'
                          : isTrain
                            ? 'bg-foreground/40'
                            : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {activeWorkout && (
              <div className="mt-4 rounded-2xl border border-foreground/[0.06] bg-secondary/35 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[14.5px] font-semibold text-foreground">
                    {activeSlot.day} · {activeWorkout.name}
                  </p>
                  <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                    ~{activeWorkout.estimatedMinutes || answers.sessionMinutes} min
                  </span>
                </div>

                <ul className="mt-3 divide-y divide-border/50">
                  {(activeWorkout.exercises || []).map((exId) => {
                    const ex = getExercise(exId);
                    if (!ex) return null;
                    const sets = activeWorkout.prescriptions?.[exId]?.sets || ex.sets || 3;
                    const target = ex.type === 'hold' && Array.isArray(ex.targetSec)
                      ? `${ex.targetSec[0]}–${ex.targetSec[1]}s`
                      : Array.isArray(ex.targetReps)
                        ? `${ex.targetReps[0]}–${ex.targetReps[1]} reps`
                        : ex.durationMin
                          ? `${ex.durationMin} min`
                          : 'Practice';
                    return (
                      <li key={exId} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-[13.5px]">
                        <span className="truncate font-medium text-foreground/95">{ex.name}</span>
                        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                          {ex.type === 'skill' || ex.type === 'prehab' ? target : `${sets} × ${target}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
