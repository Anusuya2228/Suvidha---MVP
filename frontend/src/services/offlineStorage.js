import { openDB } from 'idb';

const DB_NAME = 'suvidha_offline';
const DB_VERSION = 1;
const STORE_NAME = 'offline_queue';

async function getDB() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'localId',
          autoIncrement: true,
        });
        store.createIndex('status', 'status', { unique: false });
      }
    },
  });
}

export async function addToQueue(entry) {
  const db = await getDB();
  return db.add(STORE_NAME, {
    ...entry,
    status: 'pending',
    syncedAt: null,
    serverReferenceNumber: null,
    createdAt: new Date().toISOString(),
  });
}

export async function getPendingEntries() {
  const db = await getDB();
  const all = await db.getAll(STORE_NAME);
  return all.filter(e => e.status === 'pending');
}

export async function markAsSynced(localId, serverRef) {
  const db = await getDB();
  const entry = await db.get(STORE_NAME, localId);
  if (entry) {
    entry.status = 'synced';
    entry.syncedAt = new Date().toISOString();
    entry.serverReferenceNumber = serverRef;
    await db.put(STORE_NAME, entry);
  }
}

export async function getPendingCount() {
  const db = await getDB();
  const index = db.transaction(STORE_NAME).store.index('status');
  return index.count('pending');
}

export async function getEntryByRef(referenceNumber) {
  const db = await getDB();
  const all = await db.getAll(STORE_NAME);
  return all.find(e => e.referenceNumber === referenceNumber) || null;
}
