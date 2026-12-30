/*
 * Local data layer for the standalone PWA.
 *
 * Primary storage: IndexedDB (persistent in a normal browser).
 * Fallback: an in-memory store for restricted preview environments.
 * An optional Firebase adapter can delegate these operations to Firestore.
 */
(function () {
  'use strict';

  const DB_NAME = 'jenbiz-tracker-local';
  const DB_VERSION = 1;
  const STORE_NAMES = ['income', 'expenses', 'fixedTemplates', 'fixedApplications', 'meta'];
  const KEY_PATHS = {
    income: 'date',
    expenses: 'id',
    fixedTemplates: 'id',
    fixedApplications: 'id',
    meta: 'key'
  };

  let dbPromise = null;
  let remoteAdapter = null;
  let remoteMode = false;
  const memoryStores = Object.fromEntries(STORE_NAMES.map((name) => [name, new Map()]));

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) {
        resolve(null);
        return;
      }

      let request;
      try {
        request = window.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        resolve(null);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains('income')) {
          const store = db.createObjectStore('income', { keyPath: 'date' });
          store.createIndex('month', 'month', { unique: false });
          store.createIndex('year', 'year', { unique: false });
        }
        if (!db.objectStoreNames.contains('expenses')) {
          const store = db.createObjectStore('expenses', { keyPath: 'id' });
          store.createIndex('date', 'date', { unique: false });
          store.createIndex('month', 'month', { unique: false });
          store.createIndex('category', 'category', { unique: false });
        }
        if (!db.objectStoreNames.contains('fixedTemplates')) {
          db.createObjectStore('fixedTemplates', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('fixedApplications')) {
          const store = db.createObjectStore('fixedApplications', { keyPath: 'id' });
          store.createIndex('month', 'month', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => resolve(null);
      // A blocked upgrade should not leave the UI waiting forever.
      request.onblocked = () => resolve(null);
    });

    return dbPromise;
  }

  function runRequest(db, storeName, mode, operation) {
    return new Promise((resolve, reject) => {
      let transaction;
      try {
        transaction = db.transaction(storeName, mode);
      } catch (error) {
        reject(error);
        return;
      }

      let request;
      let result;
      try {
        request = operation(transaction.objectStore(storeName));
      } catch (error) {
        reject(error);
        return;
      }

      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB transaction failed'));
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
    });
  }

  function setRemoteAdapter(adapter) {
    remoteAdapter = adapter;
    remoteMode = Boolean(adapter);
  }

  function setRemoteActive(active) {
    if (remoteAdapter) remoteAdapter.active = Boolean(active);
  }

  function assertRemoteActive() {
    if (!remoteAdapter || !remoteAdapter.active) {
      throw new Error('Firebase 로그인 후 사용할 수 있습니다.');
    }
  }

  async function getAll(storeName) {
    if (remoteMode) {
      assertRemoteActive();
      return remoteAdapter.getAll(storeName);
    }
    const db = await openDB();
    if (!db) return Array.from(memoryStores[storeName].values()).map(clone);
    return runRequest(db, storeName, 'readonly', (store) => store.getAll());
  }

  async function get(storeName, key) {
    if (remoteMode) {
      assertRemoteActive();
      return remoteAdapter.get(storeName, key);
    }
    const db = await openDB();
    if (!db) return clone(memoryStores[storeName].get(key)) || null;
    return runRequest(db, storeName, 'readonly', (store) => store.get(key));
  }

  async function put(storeName, value) {
    if (remoteMode) {
      assertRemoteActive();
      return remoteAdapter.put(storeName, value);
    }
    const db = await openDB();
    if (!db) {
      const key = value[KEY_PATHS[storeName]];
      if (key == null) throw new Error('A key is required for ' + storeName);
      memoryStores[storeName].set(key, clone(value));
      return key;
    }
    return runRequest(db, storeName, 'readwrite', (store) => store.put(value));
  }

  async function remove(storeName, key) {
    if (remoteMode) {
      assertRemoteActive();
      return remoteAdapter.remove(storeName, key);
    }
    const db = await openDB();
    if (!db) {
      memoryStores[storeName].delete(key);
      return;
    }
    return runRequest(db, storeName, 'readwrite', (store) => store.delete(key));
  }

  async function clear(storeName) {
    if (remoteMode) {
      assertRemoteActive();
      return remoteAdapter.clear(storeName);
    }
    const db = await openDB();
    if (!db) {
      memoryStores[storeName].clear();
      return;
    }
    return runRequest(db, storeName, 'readwrite', (store) => store.clear());
  }

  async function isPersistent() {
    if (remoteMode) return Boolean(remoteAdapter && remoteAdapter.active);
    return Boolean(await openDB());
  }

  async function exportAll() {
    const entries = await Promise.all(STORE_NAMES.map(async (name) => [name, await getAll(name)]));
    return {
      format: 'jenbiz-tracker-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: Object.fromEntries(entries)
    };
  }

  async function replaceAll(data) {
    if (!data || typeof data !== 'object') throw new Error('Backup data is missing');
    if (remoteMode) {
      assertRemoteActive();
      return remoteAdapter.replaceAll(data);
    }

    const db = await openDB();
    if (!db) {
      for (const storeName of STORE_NAMES) {
        memoryStores[storeName] = new Map();
        const rows = Array.isArray(data[storeName]) ? data[storeName] : [];
        for (const row of rows) {
          const key = row[KEY_PATHS[storeName]];
          if (key != null) memoryStores[storeName].set(key, clone(row));
        }
      }
      return;
    }

    await new Promise((resolve, reject) => {
      let transaction;
      try {
        transaction = db.transaction(STORE_NAMES, 'readwrite');
      } catch (error) {
        reject(error);
        return;
      }

      for (const storeName of STORE_NAMES) {
        const store = transaction.objectStore(storeName);
        store.clear();
        const rows = Array.isArray(data[storeName]) ? data[storeName] : [];
        for (const row of rows) {
          if (row && row[KEY_PATHS[storeName]] != null) store.put(row);
        }
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Backup restore failed'));
      transaction.onabort = () => reject(transaction.error || new Error('Backup restore aborted'));
    });
  }

  window.TrackerDB = {
    STORE_NAMES,
    KEY_PATHS,
    getAll,
    get,
    put,
    remove,
    clear,
    isPersistent,
    exportAll,
    replaceAll,
    setRemoteAdapter,
    setRemoteActive,
    isRemoteMode: () => remoteMode
  };
})();
