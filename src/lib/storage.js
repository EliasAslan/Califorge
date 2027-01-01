// Local preferences and the active workout live in localStorage.
// Completed sessions and custom workouts are stored separately in IndexedDB.
const PREFIX = 'cali.v1.';

const get = (key, fallback) => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

let lastStorageErrorAt = 0;

const notifyStorageError = (key, error) => {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastStorageErrorAt < 10_000) return;
  lastStorageErrorAt = now;
  window.dispatchEvent(new CustomEvent('califorge:storage-error', {
    detail: {
      key,
      message: error?.message || 'Browser storage is full or unavailable.',
    },
  }));
};

const set = (key, value) => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (error) {
    notifyStorageError(key, error);
    return false;
  }
};

const remove = (key) => {
  try { localStorage.removeItem(PREFIX + key); } catch { /* noop */ }
};

// ── Active (in-progress) session — kept locally for reliable recovery ──
// A session is considered "stale" (abandoned) if no set has been logged for
// STALE_MS while the timer is running. On load we cap the accumulated active
// time to the last real activity and freeze the timer, so backgrounded or
// forgotten sessions can't rack up hundreds of hours of phantom duration.
export const STALE_MS = 3 * 60 * 60 * 1000; // 3 hours

// A gap this long without a logged set or a heartbeat from the workout screen
// means the app was closed: that time is not training time.
export const AWAY_MS = 15 * 60 * 1000;

// Active training time so far. Shared by the workout screen, the dock strip
// and Home so every clock shows the same number.
export const getSessionElapsedMs = (session, now = Date.now()) => {
  if (!session) return 0;
  const banked = session.activeMs || 0;
  if (!session.resumeAt || session.paused) return banked;
  const lastSign = Math.max(
    Number(session.lastActivityAt) || 0,
    Number(session.lastSeenAt) || 0,
    Number(session.resumeAt) || 0,
  );
  const end = now - lastSign > AWAY_MS ? lastSign : now;
  return banked + Math.max(0, end - session.resumeAt);
};

// Freeze both the workout clock and any active rest countdown in place.
export const pauseSessionTimers = (session, now = Date.now()) => {
  if (!session) return session;
  if (session.resumeAt && !session.paused) {
    session.activeMs = getSessionElapsedMs(session, now);
  }
  const activeExercise = session.exercises?.[session.cursor?.exerciseIndex ?? 0];
  if (activeExercise?.timingStartedAt) {
    activeExercise.durationMs = (activeExercise.durationMs || 0)
      + Math.max(0, now - activeExercise.timingStartedAt);
    activeExercise.timingStartedAt = null;
  }
  if (session.phase === 'rest' && session.restEndsAt) {
    session.pausedRestSec = Math.max(0, Math.ceil((session.restEndsAt - now) / 1000));
    session.restEndsAt = null;
  }
  session.resumeAt = null;
  session.paused = true;
  return session;
};

// Resume the workout clock and rebuild any frozen rest countdown from its saved seconds.
export const resumeSessionTimers = (session, now = Date.now()) => {
  if (!session) return session;
  session.paused = false;
  session.resumeAt = now;
  session.lastActivityAt = now;
  if (session.phase === 'rest' && Number.isFinite(session.pausedRestSec)) {
    session.restEndsAt = now + Math.max(0, session.pausedRestSec) * 1000;
    session.pausedRestSec = null;
  }
  return session;
};

export const loadActiveSession = () => {
  const s = get('activeSession', null);
  if (!s) return s;
  const now = Date.now();
  if (s.resumeAt && !s.paused && s.lastActivityAt && (now - s.lastActivityAt) > STALE_MS) {
    pauseSessionTimers(s, s.lastActivityAt);
    set('activeSession', s);
  }
  return s;
};
// The bottom dock listens for this so an in-progress strip never goes stale
// after a session is started, paused, resumed or discarded.
const notifySessionChanged = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:session-changed'));
};

export const saveActiveSession = (session) => {
  set('activeSession', session);
  notifySessionChanged();
};
export const clearActiveSession = () => {
  remove('activeSession');
  notifySessionChanged();
};

// ── Current week (tracked per active training program) ───────────────────────
// Stored as a map { [programId]: week } so switching phases preserves each
// program's progress. Falls back to the legacy single 'currentWeek' value for
// the skill program on first load.
const loadProgramWeeks = () => get('programWeeks', {});
const saveProgramWeeks = (m) => set('programWeeks', m);
export const loadAllProgramWeeks = () => loadProgramWeeks();

export const loadCurrentWeek = (programId, maxWeeks = 52) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  const upper = Math.max(1, Number(maxWeeks) || 52);
  const weeks = loadProgramWeeks();
  if (weeks[pid] != null) return Math.min(upper, Math.max(1, Number(weeks[pid]) || 1));
  if (pid === 'skill') return Math.min(upper, Math.max(1, Number(get('currentWeek', 1)) || 1));
  return 1;
};
export const saveCurrentWeek = (w, programId, maxWeeks = 52) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  const upper = Math.max(1, Number(maxWeeks) || 52);
  const weeks = loadProgramWeeks();
  weeks[pid] = Math.min(upper, Math.max(1, Number(w) || 1));
  saveProgramWeeks(weeks);
};


// Keep historical cycles separate even though their week numbers repeat.
// This prevents old Week 1 sessions from advancing a newly restarted cycle.
const loadCycleStarts = () => get('programCycleStarts', {});
export const loadProgramCycleStarts = () => loadCycleStarts();
export const saveProgramCycleStarts = (starts) => set('programCycleStarts', starts || {});
export const loadCycleStartAt = (programId) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  return loadCycleStarts()[pid] || null;
};
export const startNewCycle = (programId) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  saveCurrentWeek(1, pid);
  const starts = loadCycleStarts();
  starts[pid] = new Date().toISOString();
  set('programCycleStarts', starts);
};

// ── Session time budget (weekday defaults on Plan + midnight-resetting today override on Home) ─
export const TIME_PRESETS = [15, 30, 45, 60];
export const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const clampTimeBudget = (minutes) => Math.max(10, Math.min(120, Math.round(Number(minutes)) || 30));
export const loadTimeBudget = () => clampTimeBudget(get('timeBudget', 30));
export const saveTimeBudget = (minutes) => set('timeBudget', clampTimeBudget(minutes));

export const loadWeekdayBudgets = () => {
  const stored = get('weekdayBudgets', {});
  return stored && typeof stored === 'object' ? stored : {};
};
export const saveWeekdayBudget = (weekdayKey, minutes) => {
  const key = String(weekdayKey || '').toLowerCase().slice(0, 3);
  if (!WEEKDAY_KEYS.includes(key)) return false;
  const all = loadWeekdayBudgets();
  all[key] = clampTimeBudget(minutes);
  const ok = set('weekdayBudgets', all);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
  return ok;
};
export const getWeekdayBudget = (date = new Date()) => {
  const key = WEEKDAY_KEYS[new Date(date).getDay()];
  const stored = loadWeekdayBudgets()[key];
  return stored != null ? clampTimeBudget(stored) : loadTimeBudget();
};

// ── Per-program custom training days (which weekdays the athlete has time) ───
const MONDAY_FIRST_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const loadAllTrainingDays = () => {
  const stored = get('trainingDaysByProgram', {});
  return stored && typeof stored === 'object' ? stored : {};
};

export const loadTrainingDays = (programId) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  const raw = loadAllTrainingDays()[pid];
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const cleaned = MONDAY_FIRST_KEYS.filter((k) => raw.includes(k));
  return cleaned.length > 0 ? cleaned : null;
};

export const saveTrainingDays = (programId, days) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  const cleaned = MONDAY_FIRST_KEYS.filter((k) => (Array.isArray(days) ? days : []).includes(k));
  const all = loadAllTrainingDays();
  if (cleaned.length === 0) {
    delete all[pid];
  } else {
    all[pid] = cleaned;
  }
  const ok = set('trainingDaysByProgram', all);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
  return ok;
};

export const clearTrainingDays = (programId) => {
  const pid = programId || get('settings', {}).activeProgram || 'skill';
  const all = loadAllTrainingDays();
  if (pid in all) {
    delete all[pid];
    set('trainingDaysByProgram', all);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
  }
};

export const loadTodayTimeOverride = (now = new Date()) => {
  const saved = get('todayTimeOverride', null);
  if (!saved || typeof saved !== 'object') return null;
  if (saved.date !== localDayKey(now)) {
    remove('todayTimeOverride');
    return null;
  }
  return clampTimeBudget(saved.minutes);
};
export const saveTodayTimeOverride = (minutes, now = new Date()) => {
  const clamped = clampTimeBudget(minutes);
  return set('todayTimeOverride', { date: localDayKey(now), minutes: clamped });
};
export const clearTodayTimeOverride = () => remove('todayTimeOverride');
export const loadEffectiveTimeBudget = (now = new Date()) => {
  const override = loadTodayTimeOverride(now);
  return override != null ? override : getWeekdayBudget(now);
};

// ── Temporary daily warm-up checklist ────────────────────────────────────────
// Checklist state survives route changes, reloads and tab switching, but is
// scoped to the local calendar day and cleared when a workout is completed.
const localDayKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
};

export const loadWarmupProgress = (routineKey) => {
  if (!routineKey) return [];
  const all = get('warmupProgress', {});
  const saved = all?.[routineKey];
  if (!saved || saved.date !== localDayKey()) {
    if (saved) {
      delete all[routineKey];
      if (Object.keys(all).length) set('warmupProgress', all);
      else remove('warmupProgress');
    }
    return [];
  }
  return Array.isArray(saved.completed)
    ? [...new Set(saved.completed.filter((key) => typeof key === 'string' && key.trim()))]
    : [];
};

export const saveWarmupProgress = (routineKey, completed) => {
  if (!routineKey) return;
  const all = get('warmupProgress', {});
  all[routineKey] = {
    date: localDayKey(),
    completed: [...new Set((Array.isArray(completed) ? completed : [])
      .filter((key) => typeof key === 'string' && key.trim()))],
  };
  set('warmupProgress', all);
};

export const clearWarmupProgress = () => remove('warmupProgress');

// ── Settings ──────────────────────────────────────────────────────────────────
export const DEFAULT_SETTINGS = {
  units: 'kg',
  bodyweight: null,
  equipment: ['Parallettes', 'Rings', 'Pull-up bar', 'Door / doorframe', 'Towel', 'Resistance bands', 'Dumbbells', 'Backpack'],
  notifications: false,
  reminderTime: '08:00', // daily planned-session reminder, 24h "HH:MM"
  reduceMotion: false,
  interfaceSound: true,
  interfaceHaptics: true,
  restSound: true,
  restCountdownSound: 'basic', // 'basic' (built-in beeps) | 'race' (race-start MP3)
  restVibration: true,
  athleteName: 'Athlete',
  theme: 'dark',
  accent: 'stone',
  activeProgram: 'skill',
  workoutVisualMode: 'badge',
  enjoyment: {}, // { [exerciseId]: 1–5 }
  coachRest: {}, // { [exerciseId]: seconds } rest the coach learned per exercise
  lastBackupAt: null,
};

// Local day key ("2026-11-08") of the last session reminder that fired, so
// the daily reminder is sent at most once per calendar day.
export const loadLastReminderDay = () => get('lastReminderDay', null);
export const saveLastReminderDay = (dayKey) => set('lastReminderDay', dayKey);

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...get('settings', {}) });
export const saveSettings = (settings) => {
  set('settings', settings);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
};

// Last-used workout presentation; separate from session data.
// "minimal" was retired — existing users fall back to the Focus console.
export const loadWorkoutLayout = () => {
  const layout = get('workoutLayout', 'focus');
  return ['focus', 'list'].includes(layout) ? layout : 'focus';
};
export const saveWorkoutLayout = (layout) => {
  if (['focus', 'list'].includes(layout)) set('workoutLayout', layout);
};

// Per-exercise logging steps, set explicitly in the wheel sheet.
// Shape: { [exerciseId]: { weight?: number, reps?: number, hold?: number } }
export const loadExerciseIncrements = () => {
  const stored = get('exerciseIncrements', {});
  return stored && typeof stored === 'object' ? stored : {};
};
export const loadExerciseIncrement = (exerciseId, field, fallback) => {
  const value = loadExerciseIncrements()[exerciseId]?.[field];
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
export const saveExerciseIncrement = (exerciseId, field, step) => {
  if (!exerciseId || !field || !Number.isFinite(step) || step <= 0) return;
  const all = loadExerciseIncrements();
  all[exerciseId] = { ...(all[exerciseId] || {}), [field]: step };
  set('exerciseIncrements', all);
};

// ── Enjoyment ratings (1–5 per exercise) ──────────────────────────────────────
export const getEnjoyment = () => loadSettings().enjoyment || {};
export const getEnjoymentFor = (id) => getEnjoyment()[id] ?? null;
export const setEnjoymentFor = (id, value) => {
  const s = loadSettings();
  const enjoyment = { ...(s.enjoyment || {}) };
  if (value == null) delete enjoyment[id];
  else enjoyment[id] = value;
  saveSettings({ ...s, enjoyment });
};

// ── First-time equipment nudge dismissal ─────────────────────────────────────
export const hasDismissedEquipmentNudge = () => Boolean(get('equipmentNudgeDismissed', false));
export const dismissEquipmentNudge = () => set('equipmentNudgeDismissed', true);

// ── Local preference and active-session reset (training records live in IndexedDB) ─
export const clearLocalData = () => {
  remove('activeSession');
  remove('warmupProgress');
  remove('settings');
  remove('workoutLayout');
  remove('currentWeek');
  remove('programWeeks');
  remove('programCycleStarts');
  remove('lastReminderDay');
  remove('equipmentNudgeDismissed');
  remove('onboardingDraft');
  remove('timeBudget');
  remove('weekdayBudgets');
  remove('trainingDaysByProgram');
  remove('todayTimeOverride');
  remove('exerciseIncrements');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
};

// Raw copy of every Califorge localStorage key, used to roll back a restore
// that fails half-way through.
export const snapshotLocalState = () => {
  const snapshot = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) snapshot[key] = localStorage.getItem(key);
    }
  } catch { /* storage unavailable */ }
  return snapshot;
};
export const rollbackLocalState = (snapshot = {}) => {
  try {
    const current = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) current.push(key);
    }
    current.forEach((key) => localStorage.removeItem(key));
    Object.entries(snapshot).forEach(([key, value]) => localStorage.setItem(key, value));
  } catch { /* best effort */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('califorge:settings-changed'));
  notifySessionChanged();
};

// An in-progress workout must at least have exercises and a cursor we can resume from.
export const isValidActiveSession = (session) => Boolean(
  session && typeof session === 'object'
  && Array.isArray(session.exercises) && session.exercises.length > 0
  && session.exercises.every((ex) => ex && typeof ex === 'object' && Array.isArray(ex.sets))
  && (session.cursor == null || (typeof session.cursor === 'object' && Number.isInteger(session.cursor.exerciseIndex ?? 0))),
);

// Restore only known local preference keys from a user-selected backup.
// A workout in progress on this device always wins over one inside the backup.
export const restoreLocalState = (backup = {}, { localActiveSession = null } = {}) => {
  if (backup.settings && typeof backup.settings === 'object') saveSettings({ ...DEFAULT_SETTINGS, ...backup.settings });
  if (backup.programWeeks && typeof backup.programWeeks === 'object') saveProgramWeeks(backup.programWeeks);
  else if (Number.isFinite(Number(backup.currentWeek))) saveCurrentWeek(Number(backup.currentWeek), backup.settings?.activeProgram || 'skill');
  if (backup.programCycleStarts && typeof backup.programCycleStarts === 'object') saveProgramCycleStarts(backup.programCycleStarts);
  if (isValidActiveSession(localActiveSession)) saveActiveSession(localActiveSession);
  else if (isValidActiveSession(backup.activeSession)) saveActiveSession(backup.activeSession);
  else clearActiveSession();
};

// Non-destructive merge: preserves local preferences and active workout while
// filling in missing enjoyment ratings, learned coach rest times, and program weeks.
export const mergeLocalState = (backup = {}) => {
  const current = loadSettings();
  const incomingSettings = backup.settings && typeof backup.settings === 'object' ? backup.settings : {};
  saveSettings({
    ...current,
    enjoyment: { ...(incomingSettings.enjoyment || {}), ...(current.enjoyment || {}) },
    coachRest: { ...(incomingSettings.coachRest || {}), ...(current.coachRest || {}) },
  });
  if (backup.programWeeks && typeof backup.programWeeks === 'object') {
    const currentWeeks = loadProgramWeeks();
    saveProgramWeeks({ ...backup.programWeeks, ...currentWeeks });
  }
  if (backup.programCycleStarts && typeof backup.programCycleStarts === 'object') {
    const currentStarts = loadCycleStarts();
    saveProgramCycleStarts({ ...backup.programCycleStarts, ...currentStarts });
  }
};
