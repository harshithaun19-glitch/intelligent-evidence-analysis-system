// CERBERUS-X Browser Persistence Layer (IndexedDB with LocalStorage fallback)
window.CerberusX = window.CerberusX || {};

window.CerberusX.Storage = (() => {
  const DB_NAME = "cerberus_x_db";
  const DB_VERSION = 1;
  const STORE_NAME = "app_state";
  const LS_KEY = "cerberus_x_state_v1";

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveState(state) {
    const serialized = JSON.stringify(state);
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(serialized, "state");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {
      // Fallback to localStorage
    }
    try {
      window.localStorage.setItem(LS_KEY, serialized);
    } catch (_) {
      // Storage quota full; fail silently without crashing UI
    }
  }

  async function loadState() {
    try {
      const db = await openDB();
      const raw = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get("state");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (raw) return JSON.parse(raw);
    } catch (_) {
      // Fallback to localStorage
    }
    try {
      const ls = window.localStorage.getItem(LS_KEY);
      if (ls) return JSON.parse(ls);
    } catch (_) {
      // Ignore parse errors
    }
    return null;
  }

  async function clearState() {
    try {
      window.localStorage.removeItem(LS_KEY);
    } catch (_) {}
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete("state");
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_) {}
  }

  return { saveState, loadState, clearState };
})();
