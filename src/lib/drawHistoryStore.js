import { getLocalStorage } from './appCore.js';
import {
  clearDrawHistoryStorage, DRAW_HISTORY_KEY, DRAW_HISTORY_PROJECTION_KEY, mergeDrawHistory, mutateDrawHistory,
  prepareDrawHistory, readDrawHistoryState, withDrawHistoryLock, writeDrawHistoryProjection,
} from './drawReceipts.js';

const databaseName = 'sameko-draw-history';
const storeName = 'history';
const snapshotKey = 'current';
let connection;
let channel;

function openDatabase() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return resolve(null);
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => {
    connection = undefined;
    if (['SecurityError', 'InvalidStateError', 'NotSupportedError'].includes(error?.name)) return null;
    throw error;
  });
  return connection;
}

function transaction(db, mode, visit) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const read = store.get(snapshotKey);
    let result;
    let failure;
    read.onsuccess = () => {
      try {
        result = visit(read.result, store);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('本机开奖记录事务已中止'));
  });
}

function stateFrom(snapshot) {
  if (snapshot) return { items: snapshot.items, safeToPersist: true, recoveryProtected: false, reason: '' };
  return readDrawHistoryState();
}

// A previous app version may have edited its copy while no current tab was open.
function reconcileLegacyHistory(snapshot, store) {
  if (!snapshot) return snapshot;
  const storage = getLocalStorage();
  let marker;
  let raw;
  try {
    marker = storage.getItem(DRAW_HISTORY_PROJECTION_KEY);
    if (!marker || marker !== String(snapshot.projectionRevision ?? snapshot.revision)) return snapshot;
    raw = storage.getItem(DRAW_HISTORY_KEY);
  } catch {
    return snapshot;
  }
  if (raw === snapshot.legacyValue || (raw === null && !snapshot.items.length)) return snapshot;
  if (raw !== null && projectionRevision(raw) !== undefined) return snapshot;
  if (raw === null) {
    const empty = { items: [], revision: snapshot.revision + 1 };
    store.put(empty, snapshotKey);
    return empty;
  }
  const state = readDrawHistoryState(storage);
  if (!state.safeToPersist) return snapshot;
  const next = {
    items: mergeDrawHistory(snapshot.items, state.items),
    revision: snapshot.revision + 1,
    legacyValue: raw,
    projectionRevision: Number(marker),
  };
  store.put(next, snapshotKey);
  return next;
}

export async function readLatestDrawHistory() {
  const db = await openDatabase();
  return db
    ? transaction(db, 'readwrite', (snapshot, store) => stateFrom(reconcileLegacyHistory(snapshot, store)))
    : readDrawHistoryState();
}

function notify(cleared) {
  channel?.postMessage({ cleared });
}

export async function updateStoredDrawHistory(updater) {
  const db = await openDatabase();
  if (!db) return mutateDrawHistory(getLocalStorage(), updater);
  return withDrawHistoryLock(async () => {
    let revision;
    const saved = await transaction(db, 'readwrite', (previous, store) => {
      const snapshot = reconcileLegacyHistory(previous, store);
      const current = stateFrom(snapshot);
      if (!current.safeToPersist && current.reason !== 'migration-write') {
        return { ...current, ok: false, stored: 0, dropped: 0, bytes: 0, attempts: 0 };
      }
      const updated = updater(current.items);
      if (!Array.isArray(updated)) throw new TypeError('开奖记录更新必须返回记录列表');
      const result = prepareDrawHistory(updated);
      revision = (snapshot?.revision ?? 0) + 1;
      if (result.ok) store.put({ items: result.items, revision }, snapshotKey);
      return result;
    });
    if (saved.ok) {
      writeDrawHistoryProjection(getLocalStorage(), saved.items, revision);
      notify(false);
    }
    return saved;
  });
}

export async function clearStoredDrawHistory() {
  const db = await openDatabase();
  return withDrawHistoryLock(async () => {
    if (!db) return clearDrawHistoryStorage();
    const result = await transaction(db, 'readwrite', (previous, store) => {
      const cleared = clearDrawHistoryStorage();
      if (cleared.ok) store.put({ items: [], revision: (previous?.revision ?? 0) + 1 }, snapshotKey);
      return cleared;
    });
    if (result.ok) notify(true);
    return result;
  });
}

function projectionRevision(value) {
  try { return JSON.parse(value)?.revision; } catch { return undefined; }
}

// Older tabs write directly to localStorage. Only apply an edit to the snapshot it was based on.
async function acceptStorageEvent(event) {
  const cleared = event.newValue === null;
  const db = await openDatabase();
  if (!db) return { cleared };
  if (!cleared && projectionRevision(event.newValue)) return { cleared: false };
  return transaction(db, 'readwrite', (snapshot, store) => {
    if (!snapshot) return { cleared };
    if (cleared && !snapshot.items.length) return { cleared: true };
    const matchesPrevious = snapshot.revision === projectionRevision(event.oldValue)
      || snapshot.legacyValue === event.oldValue;
    if (!matchesPrevious) return null;
    const revision = snapshot.revision + 1;
    if (cleared) {
      store.put({ items: [], revision }, snapshotKey);
      return { cleared };
    }
    const legacy = readDrawHistoryState();
    if (!legacy.safeToPersist) return null;
    store.put({
      items: mergeDrawHistory(snapshot.items, legacy.items),
      revision,
      legacyValue: event.newValue,
      projectionRevision: snapshot.projectionRevision ?? snapshot.revision,
    }, snapshotKey);
    return { cleared };
  });
}

export function subscribeDrawHistory(handler) {
  let subscribed = true;
  if (!channel && typeof BroadcastChannel === 'function') channel = new BroadcastChannel(databaseName);
  const onMessage = event => handler({ cleared: event.data?.cleared === true });
  const onStorage = event => {
    if (event.storageArea !== getLocalStorage() || (event.key !== null && event.key !== DRAW_HISTORY_KEY)) return;
    acceptStorageEvent(event).then(change => {
      if (subscribed && change) handler(change);
    }).catch(() => { if (subscribed) handler({ cleared: false }); });
  };
  channel?.addEventListener('message', onMessage);
  window.addEventListener('storage', onStorage);
  return () => {
    subscribed = false;
    channel?.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
  };
}
