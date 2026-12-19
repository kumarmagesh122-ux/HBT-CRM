import { CRMState } from '../types/hbt';
import { INITIAL_PREVIEW_STATE } from '../data/seedData';

const DB_NAME = 'hbt_one_temp_db';
const DB_VERSION = 1;
const STORE_NAME = 'crm_store';
const STATE_KEY = 'hbt_crm_state';
const LEGACY_LOCALSTORAGE_KEY = 'hbt_one_crm_state_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function normalizeCRMState(partial?: Partial<CRMState> | null): CRMState {
  if (!partial) return INITIAL_PREVIEW_STATE;
  return {
    ...INITIAL_PREVIEW_STATE,
    ...partial,
    workEnquiries: partial.workEnquiries ?? INITIAL_PREVIEW_STATE.workEnquiries,
    workActivities: partial.workActivities ?? INITIAL_PREVIEW_STATE.workActivities,
  };
}

export async function loadTempDatabase(): Promise<CRMState> {
  try {
    const db = await openDB();
    const stored = await new Promise<CRMState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
      req.onsuccess = () => resolve(req.result as CRMState | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (stored) {
      return normalizeCRMState(stored);
    }

    // One-time migration from legacy localStorage if present
    const legacyRaw = localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
    if (legacyRaw) {
      const parsed = normalizeCRMState(JSON.parse(legacyRaw) as Partial<CRMState>);
      await saveTempDatabase(parsed);
      return parsed;
    }
  } catch {
    // Fallback to localStorage if IndexedDB is blocked
    try {
      const raw = localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
      if (raw) return normalizeCRMState(JSON.parse(raw) as Partial<CRMState>);
    } catch {
      // ignore
    }
  }
  return INITIAL_PREVIEW_STATE;
}

export async function saveTempDatabase(state: CRMState): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(LEGACY_LOCALSTORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }
}

export async function clearTempDatabase(): Promise<void> {
  localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
