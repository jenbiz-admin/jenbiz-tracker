/*
 * Optional Firebase adapter for the standalone PWA.
 *
 * No Firebase configuration is stored in this file. On Firebase Hosting the
 * configuration is read from Hosting's reserved /__/firebase/init.json URL.
 * A local/test configuration can be supplied as window.TRACKER_FIREBASE_CONFIG.
 */
/* global TrackerDB, TrackerFirebaseSDK */
(function () {
  'use strict';

  const SDK = window.TrackerFirebaseSDK;
  let auth = null;
  let firestore = null;
  let remoteAdapter = null;
  let initPromise = null;

  function isFirebaseHost() {
    return /(^|\.)(web\.app|firebaseapp\.com)$/.test(window.location.hostname);
  }

  function configRequested() {
    return Boolean(window.TRACKER_FIREBASE_CONFIG) || isFirebaseHost() ||
      new URLSearchParams(window.location.search).get('firebase') === '1';
  }

  function isConfigured() {
    return configRequested();
  }

  async function loadConfig() {
    if (window.TRACKER_FIREBASE_CONFIG) return window.TRACKER_FIREBASE_CONFIG;
    if (!isFirebaseHost() && new URLSearchParams(window.location.search).get('firebase') !== '1') {
      throw new Error('Firebase 설정이 없습니다.');
    }

    // Firebase Hosting reserves this URL and supplies the active project config.
    const response = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Firebase 프로젝트 설정을 가져오지 못했습니다.');
    const config = await response.json();
    if (!config || !config.projectId || !config.apiKey) {
      throw new Error('Firebase 프로젝트 설정이 올바르지 않습니다.');
    }
    return config;
  }

  function clean(value) {
    if (value === undefined) return undefined;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      return value.map(clean).filter((item) => item !== undefined);
    }
    const result = {};
    Object.keys(value).forEach((key) => {
      const cleaned = clean(value[key]);
      if (cleaned !== undefined) result[key] = cleaned;
    });
    return result;
  }

  // Prefixing avoids Firestore's special "." and ".." document IDs and also
  // makes IDs containing slashes safe when a backup is imported.
  function documentId(key) {
    if (key == null || String(key) === '') throw new Error('데이터 키가 없습니다.');
    return 'row-' + encodeURIComponent(String(key));
  }

  function keyFromDocument(id) {
    try {
      return decodeURIComponent(id.slice(4));
    } catch (error) {
      return id;
    }
  }

  // Each write evaluates the approval rule's config lookup. Keep batches at
  // 20 operations so they stay within Firestore's rules access-call limit.
  const RULE_SAFE_BATCH_SIZE = 20;

  async function deleteInBatches(refs) {
    for (let start = 0; start < refs.length; start += RULE_SAFE_BATCH_SIZE) {
      const batch = SDK.writeBatch(firestore);
      refs.slice(start, start + RULE_SAFE_BATCH_SIZE).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  }

  async function writeInBatches(operations) {
    for (let start = 0; start < operations.length; start += RULE_SAFE_BATCH_SIZE) {
      const batch = SDK.writeBatch(firestore);
      operations.slice(start, start + RULE_SAFE_BATCH_SIZE).forEach((operation) => {
        if (operation.type === 'delete') batch.delete(operation.ref);
        else batch.set(operation.ref, operation.value);
      });
      await batch.commit();
    }
  }

  function makeAdapter(db) {
    return {
      active: false,

      async getAll(storeName) {
        const snapshot = await SDK.getDocs(SDK.collection(db, storeName));
        return snapshot.docs.map((document) => {
          const value = clean(document.data());
          const keyPath = TrackerDB.KEY_PATHS[storeName];
          if (value[keyPath] == null) value[keyPath] = keyFromDocument(document.id);
          return value;
        });
      },

      async get(storeName, key) {
        const document = await SDK.getDoc(SDK.doc(db, storeName, documentId(key)));
        if (!document.exists()) return null;
        const value = clean(document.data());
        const keyPath = TrackerDB.KEY_PATHS[storeName];
        if (value[keyPath] == null) value[keyPath] = keyFromDocument(document.id);
        return value;
      },

      async put(storeName, value) {
        const keyPath = TrackerDB.KEY_PATHS[storeName];
        const key = value && value[keyPath];
        if (key == null) throw new Error('데이터 키가 없습니다.');
        await SDK.setDoc(
          SDK.doc(db, storeName, documentId(key)),
          clean(value)
        );
        return key;
      },

      async remove(storeName, key) {
        await SDK.deleteDoc(SDK.doc(db, storeName, documentId(key)));
      },

      async clear(storeName) {
        const snapshot = await SDK.getDocs(SDK.collection(db, storeName));
        await deleteInBatches(snapshot.docs.map((document) => document.ref));
      },

      async replaceAll(data) {
        const operations = [];
        const snapshots = await Promise.all(
          TrackerDB.STORE_NAMES.map((storeName) => SDK.getDocs(SDK.collection(db, storeName)))
        );
        snapshots.forEach((snapshot) => {
          snapshot.docs.forEach((document) => operations.push({ type: 'delete', ref: document.ref }));
        });

        TrackerDB.STORE_NAMES.forEach((storeName) => {
          const keyPath = TrackerDB.KEY_PATHS[storeName];
          const rows = Array.isArray(data[storeName]) ? data[storeName] : [];
          rows.forEach((row) => {
            if (!row || row[keyPath] == null) return;
            operations.push({
              type: 'set',
              ref: SDK.doc(db, storeName, documentId(row[keyPath])),
              value: clean(row)
            });
          });
        });
        await writeInBatches(operations);
      }
    };
  }

  async function initialize() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (!SDK) throw new Error('Firebase SDK를 불러오지 못했습니다.');
      const config = await loadConfig();
      const app = SDK.initializeApp(config);
      auth = SDK.getAuth(app);
      firestore = SDK.getFirestore(app);
      const useEmulators = new URLSearchParams(window.location.search).get('firebase') === '1' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      if (useEmulators) {
        SDK.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableBanner: true });
        SDK.connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
      }
      remoteAdapter = makeAdapter(firestore);
      // Keep remote mode active even while signed out, so the app can never
      // silently fall back to local/demo data in Firebase mode.
      TrackerDB.setRemoteAdapter(remoteAdapter);
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
    return initPromise;
  }

  function onAuthStateChanged(callback) {
    if (!auth || !remoteAdapter) throw new Error('Firebase를 먼저 초기화해 주세요.');
    return SDK.onAuthStateChanged(auth, (user) => {
      remoteAdapter.active = Boolean(user);
      Promise.resolve(callback(user)).catch(() => {
        // The UI callback owns user-facing errors; avoid logging credentials.
        console.error('Firebase authentication callback failed');
      });
    });
  }

  async function signIn(email, password) {
    if (!auth) throw new Error('Firebase를 먼저 초기화해 주세요.');
    return SDK.signInWithEmailAndPassword(auth, email, password);
  }

  async function signOut() {
    if (!auth) throw new Error('Firebase를 먼저 초기화해 주세요.');
    return SDK.signOut(auth);
  }

  async function resetPassword(email) {
    if (!auth) throw new Error('Firebase를 먼저 초기화해 주세요.');
    return SDK.sendPasswordResetEmail(auth, email);
  }

  window.TrackerFirebase = {
    isConfigured,
    initialize,
    onAuthStateChanged,
    signIn,
    signOut,
    resetPassword,
    getCurrentUser: () => auth ? auth.currentUser : null
  };
})();
