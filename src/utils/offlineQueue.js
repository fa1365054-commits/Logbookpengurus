const DATABASE_NAME = 'logbook-operasional';
const DATABASE_VERSION = 1;
const STORE_NAME = 'offline-submissions';
const FALLBACK_KEY = 'logbook-offline-queue-v1';
let databasePromise;
let activeSync;

const notifyQueueChange = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('logbook-offline-queue-change'));
};

function openQueueDatabase() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB tidak tersedia.'));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Basis data antrean tidak dapat dibuka.'));
      request.onblocked = () => reject(new Error('Basis data antrean sedang digunakan tab lain.'));
    });
  }
  return databasePromise;
}

function localQueue() {
  return JSON.parse(window.localStorage.getItem(FALLBACK_KEY) || '[]');
}

function saveLocalQueue(items) {
  window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Operasi antrean offline gagal.'));
  });
}

function transactionResult(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Transaksi antrean gagal.'));
    transaction.onabort = () => reject(transaction.error || new Error('Transaksi antrean dibatalkan.'));
  });
}

export async function enqueueOfflineSubmission({ id, ownerId, kind, payload }) {
  const record = {
    id: id || `offline-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    ownerId,
    kind,
    payload,
    status: 'Menunggu Sinkronisasi (Offline)',
    enqueuedAt: Date.now(),
  };
  try {
    const database = await openQueueDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    await Promise.all([
      requestResult(transaction.objectStore(STORE_NAME).put(record)),
      transactionResult(transaction),
    ]);
    saveLocalQueue(localQueue().filter((item) => item.id !== record.id));
  } catch {
    const items = localQueue();
    const previousIndex = items.findIndex((item) => item.id === record.id);
    if (previousIndex >= 0) items[previousIndex] = record;
    else items.push(record);
    saveLocalQueue(items);
  }
  notifyQueueChange();
  return record;
}

export async function getOfflineQueue(ownerId) {
  let items = [];
  try {
    const database = await openQueueDatabase();
    const transaction = database.transaction(STORE_NAME, 'readonly');
    items = await requestResult(transaction.objectStore(STORE_NAME).getAll());
  } catch {
    items = [];
  }
  const knownIds = new Set(items.map((item) => item.id));
  const localItems = localQueue().filter((item) => !knownIds.has(item.id));
  const combined = [...items, ...localItems];
  return ownerId ? combined.filter((item) => item.ownerId === ownerId) : combined;
}

export async function removeOfflineSubmission(id) {
  try {
    const database = await openQueueDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    await Promise.all([
      requestResult(transaction.objectStore(STORE_NAME).delete(id)),
      transactionResult(transaction),
    ]);
  } catch (error) {
    if (!window.localStorage) throw error;
  }
  saveLocalQueue(localQueue().filter((item) => item.id !== id));
  notifyQueueChange();
}

export async function syncOfflineQueue(syncHandler, ownerId) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { synced: 0, failed: 0 };
  if (activeSync) return activeSync;
  activeSync = (async () => {
    const items = await getOfflineQueue(ownerId);
    let synced = 0;
    let failed = 0;
    for (const item of items) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break;
      try {
        const accepted = await syncHandler(item);
        if (!accepted) {
          failed += 1;
          continue;
        }
        await removeOfflineSubmission(item.id);
        synced += 1;
      } catch {
        failed += 1;
      }
    }
    return { synced, failed };
  })().finally(() => { activeSync = null; });
  return activeSync;
}

export function listenForNetworkRestore(syncHandler) {
  const handleOnline = () => { void syncOfflineQueue(syncHandler); };
  window.addEventListener('online', handleOnline);
  if (navigator.onLine) handleOnline();
  return () => window.removeEventListener('online', handleOnline);
}

export function subscribeToOfflineQueue(listener) {
  window.addEventListener('logbook-offline-queue-change', listener);
  window.addEventListener('storage', listener);
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('logbook-offline-queue-change', listener);
    window.removeEventListener('storage', listener);
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}
