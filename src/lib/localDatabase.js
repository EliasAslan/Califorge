// Independent local data store for Califorge.
// Workout history and saved routines live in IndexedDB; localStorage is a
// compatibility fallback for browsers where IndexedDB is unavailable.

// Legacy storage identifiers from before the Califorge rename. They are never
// shown to users; keeping them preserves existing on-device training history.
const DB_NAME = 'apex-personal-training';
const DB_VERSION = 2;
const STORES = Object.freeze({ sessions: 'sessions', customWorkouts: 'customWorkouts', bodyweightEntries: 'bodyweightEntries' });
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
        Object.values(STORES).forEach((storeName) => {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        });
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

async function putRecord(storeName, record) {
  const db = await openDatabase();
  if (!db) {
    const rows = fallbackRead(storeName);
    const index = rows.findIndex((item) => item.id === record.id);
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

async function replaceAllStores({ sessions = [], customWorkouts = [], bodyweightEntries = [] }) {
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
  };
  const db = await openDatabase();
  if (!db) {
    // localStorage fallback cannot provide a multi-key transaction, but each
    // collection is prepared and validated before either key is overwritten.
    fallbackWrite(STORES.sessions, prepared[STORES.sessions]);
    fallbackWrite(STORES.customWorkouts, prepared[STORES.customWorkouts]);
    fallbackWrite(STORES.bodyweightEntries, prepared[STORES.bodyweightEntries]);
    return;
  }
  const tx = db.transaction([STORES.sessions, STORES.customWorkouts, STORES.bodyweightEntries], 'readwrite');
  Object.values(STORES).forEach((storeName) => {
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

function validateBackupPayload({ sessions, customWorkouts, bodyweightEntries } = {}) {
  // Older or partial backups may omit (or null out) a collection; treat that as empty.
  sessions = sessions ?? [];
  customWorkouts = customWorkouts ?? [];
  bodyweightEntries = bodyweightEntries ?? [];
  if (!Array.isArray(sessions) || !Array.isArray(customWorkouts)) {
    throw new Error('Backup file has an invalid data structure.');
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
  return { sessions, customWorkouts, bodyweightEntries };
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

export async function replaceAllTrainingData(payload = {}) {
  const { sessions, customWorkouts, bodyweightEntries } = validateBackupPayload(payload);
  await replaceAllStores({ sessions, customWorkouts, bodyweightEntries });
}

// Deletes every training record in one transaction, so a failure can't leave
// history half-deleted.
export async function clearAllTrainingData() {
  await replaceAllStores({ sessions: [], customWorkouts: [], bodyweightEntries: [] });
}

export async function mergeTrainingData(payload = {}) {
  const { sessions, customWorkouts, bodyweightEntries } = validateBackupPayload(payload);
  const [existingSessions, existingWorkouts, existingWeighIns] = await Promise.all([
    readAll(STORES.sessions),
    readAll(STORES.customWorkouts),
    readAll(STORES.bodyweightEntries),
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

  await replaceAllStores({
    sessions: mergedSessions,
    customWorkouts: mergedWorkouts,
    bodyweightEntries: mergedWeighIns,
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

export const LOCAL_DATA_INFO = Object.freeze({
  databaseName: DB_NAME,
  storage: 'IndexedDB',
  sync: false,
});
