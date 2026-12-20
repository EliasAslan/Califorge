// Independent local data store for Califorge.
// Workout history and saved routines live in IndexedDB; localStorage is a
// compatibility fallback for browsers where IndexedDB is unavailable.

// Legacy storage identifiers from before the Califorge rename. They are never
// shown to users; keeping them preserves existing on-device training history.
const DB_NAME = 'apex-personal-training';
const DB_VERSION = 3;
export const STORES = Object.freeze({
  sessions: 'sessions',
  customWorkouts: 'customWorkouts',
  bodyweightEntries: 'bodyweightEntries',
  appMeta: 'appMeta',
  athleteProfile: 'athleteProfile',
  programs: 'programs',
  programVersions: 'programVersions',
  enrollments: 'enrollments',
  weekInstances: 'weekInstances',
  weeklyReviews: 'weeklyReviews',
});
const STORE_KEY_PATHS = Object.freeze({
  [STORES.programVersions]: 'versionKey',
});
const BACKUP_STORES = Object.freeze([
  STORES.sessions,
  STORES.customWorkouts,
  STORES.bodyweightEntries,
  STORES.athleteProfile,
  STORES.programs,
  STORES.programVersions,
  STORES.enrollments,
  STORES.weekInstances,
  STORES.weeklyReviews,
]);
const FALLBACK_PREFIX = 'apex.local.v1.';

let databasePromise;

function makeId(prefix) {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ? `${prefix}_${uuid}` : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function fallbackRead(storeName) {
  try {
    const raw = globalThis.localStorage?.getItem(FALLBACK_PREFIX + storeName);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fallbackWrite(storeName, rows) {
  try {
    const storage = globalThis.localStorage;
    if (!storage) throw new Error('Browser storage is unavailable.');
    storage.setItem(FALLBACK_PREFIX + storeName, JSON.stringify(rows));
  } catch (error) {
    throw new Error(`Could not save ${storeName}. Browser storage may be full or unavailable.`, { cause: error });
  }
}

function openDatabase() {
  // Use localStorage only when IndexedDB is genuinely unavailable. If IndexedDB
  // exists but cannot be opened, silently switching stores could make existing
  // workout history appear to have vanished or split data across two stores.
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      let blocked = false;
      request.onupgradeneeded = () => {
        const db = request.result;
        const tx = request.transaction;
        const ensureStore = (storeName) => {
          if (!db.objectStoreNames.contains(storeName)) {
            return db.createObjectStore(storeName, { keyPath: STORE_KEY_PATHS[storeName] || 'id' });
          }
          return tx ? tx.objectStore(storeName) : null;
        };
        const ensureIndex = (store, name, keyPath) => {
          if (store && !store.indexNames.contains(name)) {
            store.createIndex(name, keyPath, { unique: false });
          }
        };

        const sessionsStore = ensureStore(STORES.sessions);
        ensureIndex(sessionsStore, 'by_date', 'date');
        ensureIndex(sessionsStore, 'by_programId', 'programId');
        ensureIndex(sessionsStore, 'by_enrollmentId', 'enrollmentId');

        ensureStore(STORES.customWorkouts);

        const bwStore = ensureStore(STORES.bodyweightEntries);
        ensureIndex(bwStore, 'by_date', 'date');

        ensureStore(STORES.appMeta);
        ensureStore(STORES.athleteProfile);

        const programsStore = ensureStore(STORES.programs);
        ensureIndex(programsStore, 'by_origin', 'origin');
        ensureIndex(programsStore, 'by_updatedAt', 'updatedAt');

        const versionsStore = ensureStore(STORES.programVersions);
        ensureIndex(versionsStore, 'by_programId', 'programId');

        const enrollmentsStore = ensureStore(STORES.enrollments);
        ensureIndex(enrollmentsStore, 'by_programId', 'programId');
        ensureIndex(enrollmentsStore, 'by_status', 'status');

        const weeksStore = ensureStore(STORES.weekInstances);
        ensureIndex(weeksStore, 'by_enrollmentId', 'enrollmentId');
        ensureIndex(weeksStore, 'by_status', 'status');

        const reviewsStore = ensureStore(STORES.weeklyReviews);
        ensureIndex(reviewsStore, 'by_enrollmentId', 'enrollmentId');
        ensureIndex(reviewsStore, 'by_status', 'status');
        ensureIndex(reviewsStore, 'by_weekInstanceId', 'weekInstanceId');
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        // Allow a future schema upgrade to proceed after this tab closes the DB.
        db.onversionchange = () => {
          db.close();
          databasePromise = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error || new Error('Could not open local database.'));
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Califorge storage is busy in another tab. Close other Califorge tabs and reload.'));
      };
    }).catch((error) => {
      databasePromise = null;
      throw new Error(`Could not open Califorge local storage: ${error.message || 'unknown IndexedDB error'}`, { cause: error });
    });
  }
  return databasePromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Local database request failed.'));
  });
}

async function readAll(storeName) {
  const db = await openDatabase();
  if (!db) return fallbackRead(storeName);
  const tx = db.transaction(storeName, 'readonly');
  return requestResult(tx.objectStore(storeName).getAll());
}

async function getRecord(storeName, key) {
  const db = await openDatabase();
  const keyPath = STORE_KEY_PATHS[storeName] || 'id';
  if (!db) {
    return fallbackRead(storeName).find((item) => item?.[keyPath] === key) || null;
  }
  const tx = db.transaction(storeName, 'readonly');
  const result = await requestResult(tx.objectStore(storeName).get(key));
  return result ?? null;
}

async function putRecord(storeName, record) {
  const db = await openDatabase();
  const keyPath = STORE_KEY_PATHS[storeName] || 'id';
  if (!db) {
    const rows = fallbackRead(storeName);
    const index = rows.findIndex((item) => item?.[keyPath] === record?.[keyPath]);
    if (index >= 0) rows[index] = record;
    else rows.push(record);
    fallbackWrite(storeName, rows);
    return record;
  }
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(record);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not save record.'));
    tx.onabort = () => reject(tx.error || new Error('Save was cancelled.'));
  });
  return record;
}

async function clearStore(storeName) {
  const db = await openDatabase();
  if (!db) {
    fallbackWrite(storeName, []);
    return;
  }
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).clear();
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not clear local data.'));
    tx.onabort = () => reject(tx.error || new Error('Clear operation was cancelled.'));
  });
}

async function deleteRecord(storeName, id) {
  const db = await openDatabase();
  if (!db) {
    fallbackWrite(storeName, fallbackRead(storeName).filter((item) => item.id !== id));
    return;
  }
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(id);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not delete record.'));
    tx.onabort = () => reject(tx.error || new Error('Delete operation was cancelled.'));
  });
}

async function replaceAllStores({
  sessions = [],
  customWorkouts = [],
  bodyweightEntries = [],
  athleteProfile = null,
  programs = [],
  programVersions = [],
  enrollments = [],
  weekInstances = [],
  weeklyReviews = [],
} = {}, { clearAppMeta = false } = {}) {
  const prepared = {
    [STORES.sessions]: sessions.map((row) => ({
      ...row,
      id: row.id || makeId('session'),
      created_date: row.created_date || row.date || new Date().toISOString(),
    })),
    [STORES.customWorkouts]: customWorkouts.map((row) => ({
      ...row,
      id: row.id || makeId('routine'),
      created_date: row.created_date || new Date().toISOString(),
    })),
    [STORES.bodyweightEntries]: bodyweightEntries.map((row) => ({
      ...row,
      id: row.id || makeId('weight'),
      created_date: row.created_date || row.date || new Date().toISOString(),
    })),
    [STORES.athleteProfile]: athleteProfile ? [{ id: 'default', ...athleteProfile }] : [],
    [STORES.programs]: programs.map((row) => ({ ...row })),
    [STORES.programVersions]: programVersions.map((row) => ({ ...row })),
    [STORES.enrollments]: enrollments.map((row) => ({ ...row })),
    [STORES.weekInstances]: weekInstances.map((row) => ({ ...row })),
    [STORES.weeklyReviews]: weeklyReviews.map((row) => ({ ...row })),
  };
  const targetStores = clearAppMeta ? [...BACKUP_STORES, STORES.appMeta] : BACKUP_STORES;
  if (clearAppMeta) prepared[STORES.appMeta] = [];
  const db = await openDatabase();
  if (!db) {
    // Snapshot fallback keys before writing so a mid-restore failure can roll back.
    const previous = Object.fromEntries(targetStores.map((name) => [name, fallbackRead(name)]));
    try {
      targetStores.forEach((storeName) => fallbackWrite(storeName, prepared[storeName]));
    } catch (error) {
      targetStores.forEach((storeName) => {
        try { fallbackWrite(storeName, previous[storeName]); } catch { /* best effort */ }
      });
      throw error;
    }
    return;
  }
  const tx = db.transaction(targetStores, 'readwrite');
  targetStores.forEach((storeName) => {
    const store = tx.objectStore(storeName);
    store.clear();
    prepared[storeName].forEach((row) => store.put(row));
  });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not restore local data.'));
    tx.onabort = () => reject(tx.error || new Error('Restore operation was cancelled.'));
  });
}

function sortOldestFirst(rows, dateField = 'created_date') {
  return rows.sort((a, b) => {
    const aDate = new Date(a[dateField] || a.date || 0).getTime();
    const bDate = new Date(b[dateField] || b.date || 0).getTime();
    return aDate - bDate;
  });
}

export async function listSessions() {
  return sortOldestFirst(await readAll(STORES.sessions), 'date');
}

export async function createSession(data) {
  const now = new Date().toISOString();
  return putRecord(STORES.sessions, {
    ...data,
    id: data.id || makeId('session'),
    created_date: data.created_date || now,
  });
}

export async function deleteSession(id) {
  return deleteRecord(STORES.sessions, id);
}

export async function deleteAllSessions() {
  return clearStore(STORES.sessions);
}


export async function listBodyweightEntries() {
  return sortOldestFirst(await readAll(STORES.bodyweightEntries), 'date');
}

export async function createBodyweightEntry(data) {
  const weightKg = Number(data?.weightKg);
  if (!Number.isFinite(weightKg) || weightKg <= 0) throw new Error('Enter a valid bodyweight.');
  const date = data.date || new Date().toISOString();
  const localDate = new Date(date);
  if (Number.isNaN(localDate.getTime())) throw new Error('Enter a valid date for this weigh-in.');
  const dayKey = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
  return putRecord(STORES.bodyweightEntries, {
    ...data,
    id: data.id || `weight_${dayKey}`,
    date,
    weightKg: Number(weightKg.toFixed(2)),
    source: data.source || 'manual',
    created_date: data.created_date || new Date().toISOString(),
  });
}

export async function deleteBodyweightEntry(id) {
  return deleteRecord(STORES.bodyweightEntries, id);
}

export async function deleteAllBodyweightEntries() {
  return clearStore(STORES.bodyweightEntries);
}

export async function listCustomWorkouts() {
  return sortOldestFirst(await readAll(STORES.customWorkouts));
}

export async function createCustomWorkout(data) {
  const now = new Date().toISOString();
  return putRecord(STORES.customWorkouts, {
    ...data,
    id: data.id || makeId('routine'),
    created_date: data.created_date || now,
  });
}

export async function deleteCustomWorkout(id) {
  return deleteRecord(STORES.customWorkouts, id);
}

export async function deleteAllCustomWorkouts() {
  return clearStore(STORES.customWorkouts);
}

const isValidOptionalDate = (value) => value == null || value === '' || !Number.isNaN(new Date(value).getTime());

function validateBackupPayload({
  sessions,
  customWorkouts,
  bodyweightEntries,
  athleteProfile,
  programs,
  programVersions,
  enrollments,
  weekInstances,
  weeklyReviews,
} = {}) {
  // Older or partial backups (v1-v4) may omit newer collections; treat them as empty.
  sessions = sessions ?? [];
  customWorkouts = customWorkouts ?? [];
  bodyweightEntries = bodyweightEntries ?? [];
  athleteProfile = athleteProfile ?? null;
  programs = programs ?? [];
  programVersions = programVersions ?? [];
  enrollments = enrollments ?? [];
  weekInstances = weekInstances ?? [];
  weeklyReviews = weeklyReviews ?? [];

  if (!Array.isArray(sessions) || !Array.isArray(customWorkouts)) {
    throw new Error('Backup file has an invalid data structure.');
  }
  if (athleteProfile !== null && (typeof athleteProfile !== 'object' || Array.isArray(athleteProfile))) {
    throw new Error('Backup contains an invalid athlete profile.');
  }
  if (
    !Array.isArray(programs)
    || !Array.isArray(programVersions)
    || !Array.isArray(enrollments)
    || !Array.isArray(weekInstances)
    || !Array.isArray(weeklyReviews)
  ) {
    throw new Error('Backup contains an invalid program or progression collection.');
  }
  // Validate before changing any store so malformed files cannot partially mutate data.
  const isValidSession = (row) => row && typeof row === 'object'
    && Array.isArray(row.exercises)
    && row.exercises.every((ex) => ex && typeof ex === 'object' && (ex.sets == null || Array.isArray(ex.sets)))
    && isValidOptionalDate(row.date)
    && (row.id == null || typeof row.id === 'string' || typeof row.id === 'number');
  if (!sessions.every(isValidSession)) {
    throw new Error('Backup contains an invalid workout session.');
  }
  if (bodyweightEntries.some((row) => row && !isValidOptionalDate(row.date))) {
    throw new Error('Backup contains a weigh-in with an invalid date.');
  }
  if (customWorkouts.some((row) => !row || typeof row !== 'object' || !Array.isArray(row.exercises))) {
    throw new Error('Backup contains an invalid custom workout.');
  }
  if (!Array.isArray(bodyweightEntries) || bodyweightEntries.some((row) => !row || typeof row !== 'object' || !Number.isFinite(Number(row.weightKg)) || Number(row.weightKg) <= 0)) {
    throw new Error('Backup contains an invalid bodyweight entry.');
  }
  if (programs.some((row) => !row || typeof row !== 'object' || typeof row.id !== 'string')) {
    throw new Error('Backup contains an invalid program definition.');
  }
  if (programVersions.some((row) => !row || typeof row !== 'object' || typeof row.versionKey !== 'string')) {
    throw new Error('Backup contains an invalid program version record.');
  }
  if (enrollments.some((row) => !row || typeof row !== 'object' || typeof row.id !== 'string')) {
    throw new Error('Backup contains an invalid enrollment record.');
  }
  if (weekInstances.some((row) => !row || typeof row !== 'object' || typeof row.id !== 'string')) {
    throw new Error('Backup contains an invalid training week record.');
  }
  if (weeklyReviews.some((row) => !row || typeof row !== 'object' || typeof row.id !== 'string')) {
    throw new Error('Backup contains an invalid weekly review record.');
  }
  return {
    sessions,
    customWorkouts,
    bodyweightEntries,
    athleteProfile,
    programs,
    programVersions,
    enrollments,
    weekInstances,
    weeklyReviews,
  };
}

const completedSetCount = (session) =>
  (session?.exercises || []).reduce(
    (sum, ex) => sum + (ex?.sets || []).filter((s) => s?.completed && !s?.skipped).length,
    0,
  );

const sessionSignature = (session) => {
  const time = session?.date ? new Date(session.date).getTime() : NaN;
  const iso = Number.isFinite(time) ? new Date(time).toISOString().slice(0, 16) : '';
  const name = String(session?.workoutId || session?.workoutName || '').trim().toLowerCase();
  return `${iso}|${name}`;
};

const bodyweightDayKey = (entry) => {
  if (entry?.id && String(entry.id).startsWith('weight_')) return String(entry.id);
  const d = new Date(entry?.date || 0);
  if (Number.isNaN(d.getTime())) return String(entry?.id || '');
  return `weight_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const BACKUP_FORMAT_VERSION = 5;

export async function exportAllTrainingData() {
  const [
    sessions,
    customWorkouts,
    bodyweightEntries,
    athleteProfile,
    programs,
    programVersions,
    enrollments,
    weekInstances,
    weeklyReviews,
  ] = await Promise.all([
    listSessions(),
    listCustomWorkouts(),
    listBodyweightEntries(),
    getAthleteProfile('default'),
    listPrograms(),
    listProgramVersions(),
    listEnrollments(),
    listWeekInstances(),
    listWeeklyReviews(),
  ]);
  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    sessions,
    customWorkouts,
    bodyweightEntries,
    athleteProfile,
    programs,
    programVersions,
    enrollments,
    weekInstances,
    weeklyReviews,
  };
}

export async function replaceAllTrainingData(payload = {}) {
  const validated = validateBackupPayload(payload);
  await replaceAllStores(validated);
}

// Deletes every training record in one transaction, so a failure can't leave
// history half-deleted.
export async function clearAllTrainingData() {
  await replaceAllStores({
    sessions: [],
    customWorkouts: [],
    bodyweightEntries: [],
    athleteProfile: null,
    programs: [],
    programVersions: [],
    enrollments: [],
    weekInstances: [],
    weeklyReviews: [],
  }, { clearAppMeta: true });
}

function mergeByKey(existing = [], incoming = [], keyPath = 'id') {
  const merged = [...existing];
  const seen = new Set(merged.map((row) => row?.[keyPath]).filter(Boolean));
  incoming.forEach((row) => {
    const key = row?.[keyPath];
    if (!key || seen.has(key)) return;
    merged.push({ ...row });
    seen.add(key);
  });
  return merged;
}

export async function mergeTrainingData(payload = {}) {
  const {
    sessions,
    customWorkouts,
    bodyweightEntries,
    athleteProfile,
    programs,
    programVersions,
    enrollments,
    weekInstances,
    weeklyReviews,
  } = validateBackupPayload(payload);
  const [
    existingSessions,
    existingWorkouts,
    existingWeighIns,
    existingProfile,
    existingPrograms,
    existingVersions,
    existingEnrollments,
    existingWeeks,
    existingReviews,
  ] = await Promise.all([
    readAll(STORES.sessions),
    readAll(STORES.customWorkouts),
    readAll(STORES.bodyweightEntries),
    getAthleteProfile('default'),
    readAll(STORES.programs),
    readAll(STORES.programVersions),
    readAll(STORES.enrollments),
    readAll(STORES.weekInstances),
    readAll(STORES.weeklyReviews),
  ]);

  // Merge sessions: deduplicate by id or (minute-level date + workout), keeping richer set log.
  const mergedSessions = [...existingSessions];
  const sessionById = new Map(mergedSessions.map((s, idx) => [s.id, idx]));
  const sessionBySig = new Map(mergedSessions.map((s, idx) => [sessionSignature(s), idx]));
  let addedSessions = 0;

  sessions.forEach((incoming) => {
    const idIdx = incoming.id ? sessionById.get(incoming.id) : undefined;
    const sig = sessionSignature(incoming);
    const sigIdx = sig !== '|' ? sessionBySig.get(sig) : undefined;
    const matchIdx = idIdx != null ? idIdx : sigIdx;
    if (matchIdx != null) {
      if (completedSetCount(incoming) > completedSetCount(mergedSessions[matchIdx])) {
        mergedSessions[matchIdx] = {
          ...incoming,
          id: mergedSessions[matchIdx].id || incoming.id || makeId('session'),
          created_date: incoming.created_date || incoming.date || mergedSessions[matchIdx].created_date,
        };
      }
      return;
    }
    const prepared = {
      ...incoming,
      id: incoming.id || makeId('session'),
      created_date: incoming.created_date || incoming.date || new Date().toISOString(),
    };
    const nextIdx = mergedSessions.push(prepared) - 1;
    sessionById.set(prepared.id, nextIdx);
    if (sig !== '|') sessionBySig.set(sig, nextIdx);
    addedSessions += 1;
  });

  // Merge custom workouts: deduplicate by id or normalized name.
  const mergedWorkouts = [...existingWorkouts];
  const workoutIds = new Set(mergedWorkouts.map((w) => w.id));
  const workoutNames = new Set(mergedWorkouts.map((w) => String(w.name || '').trim().toLowerCase()).filter(Boolean));
  let addedWorkouts = 0;

  customWorkouts.forEach((incoming) => {
    const normName = String(incoming.name || '').trim().toLowerCase();
    if ((incoming.id && workoutIds.has(incoming.id)) || (normName && workoutNames.has(normName))) return;
    const prepared = {
      ...incoming,
      id: incoming.id || makeId('routine'),
      created_date: incoming.created_date || new Date().toISOString(),
    };
    mergedWorkouts.push(prepared);
    workoutIds.add(prepared.id);
    if (normName) workoutNames.add(normName);
    addedWorkouts += 1;
  });

  // Merge bodyweight weigh-ins: deduplicate by id or calendar day.
  const mergedWeighIns = [...existingWeighIns];
  const weighInKeys = new Set(mergedWeighIns.map(bodyweightDayKey));
  const weighInIds = new Set(mergedWeighIns.map((w) => w.id));
  let addedWeighIns = 0;

  bodyweightEntries.forEach((incoming) => {
    const dayKey = bodyweightDayKey(incoming);
    if ((incoming.id && weighInIds.has(incoming.id)) || (dayKey && weighInKeys.has(dayKey))) return;
    const prepared = {
      ...incoming,
      id: incoming.id || dayKey || makeId('weight'),
      weightKg: Number(Number(incoming.weightKg).toFixed(2)),
      created_date: incoming.created_date || incoming.date || new Date().toISOString(),
    };
    mergedWeighIns.push(prepared);
    weighInIds.add(prepared.id);
    if (dayKey) weighInKeys.add(dayKey);
    addedWeighIns += 1;
  });

  const hasLocalActiveEnrollment = existingEnrollments.some((e) => e?.status === 'active');
  const mergedEnrollments = mergeByKey(
    existingEnrollments,
    enrollments.map((e) => (hasLocalActiveEnrollment && e?.status === 'active' ? { ...e, status: 'paused', pausedAt: e.pausedAt || new Date().toISOString() } : e)),
    'id',
  );

  await replaceAllStores({
    sessions: mergedSessions,
    customWorkouts: mergedWorkouts,
    bodyweightEntries: mergedWeighIns,
    athleteProfile: existingProfile || athleteProfile,
    programs: mergeByKey(existingPrograms, programs, 'id'),
    programVersions: mergeByKey(existingVersions, programVersions, 'versionKey'),
    enrollments: mergedEnrollments,
    weekInstances: mergeByKey(existingWeeks, weekInstances, 'id'),
    weeklyReviews: mergeByKey(existingReviews, weeklyReviews, 'id'),
  });

  return {
    addedSessions,
    addedWorkouts,
    addedWeighIns,
    totalSessions: mergedSessions.length,
    totalWorkouts: mergedWorkouts.length,
    totalWeighIns: mergedWeighIns.length,
  };
}

// ── v3 Durable Domain Stores (appMeta, athleteProfile, programs, enrollments, weeks, reviews) ──
export async function getMeta(id) {
  return getRecord(STORES.appMeta, id);
}

export async function putMeta(record) {
  return putRecord(STORES.appMeta, record);
}

export async function getAthleteProfile(id = 'default') {
  return getRecord(STORES.athleteProfile, id);
}

export async function putAthleteProfile(profile) {
  return putRecord(STORES.athleteProfile, { id: 'default', ...profile });
}

export async function listPrograms() {
  return readAll(STORES.programs);
}

export async function getProgramRecord(id) {
  return getRecord(STORES.programs, id);
}

export async function putProgram(program) {
  return putRecord(STORES.programs, program);
}

export async function listProgramVersions() {
  return readAll(STORES.programVersions);
}

export async function getProgramVersion(versionKey) {
  return getRecord(STORES.programVersions, versionKey);
}

export async function putProgramVersion(versionRecord) {
  return putRecord(STORES.programVersions, versionRecord);
}

export async function listEnrollments() {
  return readAll(STORES.enrollments);
}

export async function getEnrollment(id) {
  return getRecord(STORES.enrollments, id);
}

export async function getActiveEnrollment(programId = null) {
  const all = await listEnrollments();
  return all.find((e) => e.status === 'active' && (!programId || e.programId === programId)) || null;
}

export async function putEnrollment(enrollment) {
  return putRecord(STORES.enrollments, enrollment);
}

export async function listWeekInstances() {
  return readAll(STORES.weekInstances);
}

export async function getWeekInstance(id) {
  return getRecord(STORES.weekInstances, id);
}

export async function putWeekInstance(weekInstance) {
  return putRecord(STORES.weekInstances, weekInstance);
}

export async function listWeeklyReviews() {
  return readAll(STORES.weeklyReviews);
}

export async function getWeeklyReview(id) {
  return getRecord(STORES.weeklyReviews, id);
}

export async function putWeeklyReview(review) {
  return putRecord(STORES.weeklyReviews, review);
}

// Atomically persist a weekly progression decision inside a single multi-store
// transaction with an in-transaction idempotency guard (double-advance impossible).
export async function commitWeeklyTransition({
  enrollment,
  closedWeekInstance,
  nextWeekInstance = null,
  review,
}) {
  const db = await openDatabase();
  if (!db) {
    const existingReview = fallbackRead(STORES.weeklyReviews).find((r) => r?.id === review?.id);
    if (existingReview && existingReview.status !== 'pending') {
      return { committed: false, reason: 'already_resolved' };
    }
    const existingEnrollment = fallbackRead(STORES.enrollments).find((e) => e?.id === enrollment?.id);
    if (existingEnrollment && existingEnrollment.activeWeekInstanceId !== review?.weekInstanceId) {
      return { committed: false, reason: 'stale_week' };
    }
    const stores = [STORES.enrollments, STORES.weekInstances, STORES.weeklyReviews];
    const previous = Object.fromEntries(stores.map((s) => [s, fallbackRead(s)]));
    try {
      const upsert = (storeName, record) => {
        if (!record) return;
        const rows = fallbackRead(storeName);
        const idx = rows.findIndex((item) => item?.id === record.id);
        if (idx >= 0) rows[idx] = record;
        else rows.push(record);
        fallbackWrite(storeName, rows);
      };
      upsert(STORES.weeklyReviews, review);
      upsert(STORES.weekInstances, closedWeekInstance);
      if (nextWeekInstance) upsert(STORES.weekInstances, nextWeekInstance);
      upsert(STORES.enrollments, enrollment);
    } catch (error) {
      stores.forEach((s) => {
        try { fallbackWrite(s, previous[s]); } catch { /* best effort */ }
      });
      throw error;
    }
    return { committed: true };
  }

  const tx = db.transaction([STORES.enrollments, STORES.weekInstances, STORES.weeklyReviews], 'readwrite');
  const enrStore = tx.objectStore(STORES.enrollments);
  const wkStore = tx.objectStore(STORES.weekInstances);
  const revStore = tx.objectStore(STORES.weeklyReviews);

  const [existingReview, existingEnrollment] = await Promise.all([
    requestResult(revStore.get(review.id)),
    requestResult(enrStore.get(enrollment.id)),
  ]);
  if (existingReview && existingReview.status !== 'pending') {
    tx.abort();
    return { committed: false, reason: 'already_resolved' };
  }
  if (existingEnrollment && existingEnrollment.activeWeekInstanceId !== review.weekInstanceId) {
    tx.abort();
    return { committed: false, reason: 'stale_week' };
  }

  revStore.put(review);
  wkStore.put(closedWeekInstance);
  if (nextWeekInstance) wkStore.put(nextWeekInstance);
  enrStore.put(enrollment);

  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not save weekly transition.'));
    tx.onabort = () => reject(tx.error || new Error('Weekly transition was cancelled.'));
  });
  return { committed: true };
}

export const LOCAL_DATA_INFO = Object.freeze({
  databaseName: DB_NAME,
  version: DB_VERSION,
  storage: 'IndexedDB',
  sync: false,
});
