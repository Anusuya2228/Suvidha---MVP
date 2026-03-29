const CACHE_NAME = 'suvidha-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
];

const DB_NAME = 'suvidha_offline';
const STORE_NAME = 'offline_queue';
const GRIEV_URL = self.GRIEV_URL || 'http://localhost:3003';

// Open IndexedDB
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'localId', autoIncrement: true });
        store.createIndex('status', 'status', { unique: false });
      }
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = () => reject(req.error);
  });
}

async function getPendingEntries() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result.filter(e => e.status === 'pending'));
    req.onerror = () => reject(req.error);
  });
}

async function markAsSynced(localId, serverRef) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(localId);
    getReq.onsuccess = () => {
      const entry = getReq.result;
      if (entry) {
        entry.status = 'synced';
        entry.syncedAt = new Date().toISOString();
        entry.serverReferenceNumber = serverRef;
        store.put(entry);
      }
      resolve();
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

// Install: cache static assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean old caches, notify clients
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => {
      self.clients.matchAll({ includeUncontrolled: true }).then(clients => {
        clients.forEach(client => client.postMessage({ type: 'SW_UPDATED' }));
      });
      return self.clients.claim();
    })
  );
});

// Fetch: Cache-First for static, Network-First for API
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Static assets: Cache-First
  if (request.method === 'GET' && (url.origin === self.location.origin || STATIC_ASSETS.includes(url.pathname))) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // API calls: Network-First with 5s timeout
  if (request.method === 'GET' && (url.port === '3001' || url.port === '3002' || url.port === '3003')) {
    event.respondWith(
      Promise.race([
        fetch(request),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
      ]).catch(() => caches.match(request))
    );
    return;
  }
});

// Background Sync: sync offline grievances
self.addEventListener('sync', event => {
  if (event.tag === 'grievance-sync') {
    event.waitUntil(syncGrievances());
  }
});

async function syncGrievances() {
  const pending = await getPendingEntries();
  for (const entry of pending) {
    try {
      const formData = new FormData();
      formData.append('userId', entry.userId || '');
      formData.append('type', entry.type);
      formData.append('description', entry.description);
      if (entry.location) formData.append('location', entry.location);

      const res = await fetch(`${GRIEV_URL}/grievances`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        await markAsSynced(entry.localId, data.data?.referenceNumber);
      }
    } catch (err) {
      console.error('Sync failed for entry', entry.localId, err);
    }
  }
}
