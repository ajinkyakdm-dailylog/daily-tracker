/* My Daily Tracker V3 - IndexedDB Storage & Migration Layer */
(function (global) {
  'use strict';

  const DB_NAME = 'MyDailyTrackerDB';
  const DB_VERSION = 3;
  const APP_VERSION = '3.0.2';

  const STORES = [
    'settings',
    'foodDiary',
    'foodCustom',
    'healthRecords',
    'exerciseRecords',
    'workShifts',
    'studySessions',
    'plannerTasks',
    'habits',
    'goals',
    'reminders',
    'savedMeals'
  ];

  const DEFAULT_SETTINGS = {
    theme: 'light',
    targets: {
      calories: 1750,
      protein: 100,
      steps: 8000,
      water: 2.5,
      sleep: 7.5,
      exerciseMinutes: 30,
      studyMinutes: 60
    },
    dashboardWidgets: {
      summaryCards: true,
      progressBars: true,
      quickAdd: true,
      weeklyOverview: true,
      goalProgress: true,
      recentActivities: true,
      smartInsights: true,
      upcomingReminders: true
    },
    favoriteFoodIds: ['chapati', 'dal', 'banana', 'poha', 'curd', 'paneer'],
    recentFoodIds: [],
    plannerTemplates: [],
    backupHistory: [],
    backupReminderDays: 7,
    lastBackupDate: null,
    localStorageMigrated: false
  };

  let dbInstance = null;

  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('IndexedDB is not supported in this browser.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('foodDiary')) {
          const s = db.createObjectStore('foodDiary', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date', { unique: false });
          s.createIndex('meal', 'meal', { unique: false });
        }
        if (!db.objectStoreNames.contains('foodCustom')) {
          const s = db.createObjectStore('foodCustom', { keyPath: 'id' });
          s.createIndex('name', 'name', { unique: false });
          s.createIndex('type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains('healthRecords')) {
          const s = db.createObjectStore('healthRecords', { keyPath: 'date' });
          s.createIndex('date', 'date', { unique: true });
        }
        if (!db.objectStoreNames.contains('exerciseRecords')) {
          const s = db.createObjectStore('exerciseRecords', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date', { unique: false });
          s.createIndex('type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains('workShifts')) {
          const s = db.createObjectStore('workShifts', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains('studySessions')) {
          const s = db.createObjectStore('studySessions', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date', { unique: false });
          s.createIndex('subject', 'subject', { unique: false });
        }
        if (!db.objectStoreNames.contains('plannerTasks')) {
          const s = db.createObjectStore('plannerTasks', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date', { unique: false });
          s.createIndex('status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('habits')) {
          const s = db.createObjectStore('habits', { keyPath: 'id', autoIncrement: true });
          s.createIndex('name', 'name', { unique: false });
        }
        if (!db.objectStoreNames.contains('goals')) {
          const s = db.createObjectStore('goals', { keyPath: 'id', autoIncrement: true });
          s.createIndex('category', 'category', { unique: false });
          s.createIndex('status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('reminders')) {
          const s = db.createObjectStore('reminders', { keyPath: 'id', autoIncrement: true });
          s.createIndex('category', 'category', { unique: false });
        }
        if (!db.objectStoreNames.contains('savedMeals')) {
          const s = db.createObjectStore('savedMeals', { keyPath: 'id', autoIncrement: true });
          s.createIndex('name', 'name', { unique: false });
        }
      };

      req.onsuccess = (event) => {
        dbInstance = event.target.result;
        dbInstance.onversionchange = () => {
          dbInstance.close();
          dbInstance = null;
        };
        resolve(dbInstance);
      };

      req.onerror = () => {
        reject(req.error || new Error('Failed to open IndexedDB.'));
      };
    });
  }

  function runTx(storeName, mode, callback) {
    return openDB().then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = callback(store, tx);
        } catch (err) {
          reject(err);
          return;
        }
        if (result && typeof result.onsuccess !== 'undefined') {
          result.onsuccess = () => resolve(result.result);
          result.onerror = () => reject(result.error);
        } else {
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error || new Error('Transaction failed'));
          tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
        }
      });
    });
  }

  function getAll(storeName) {
    return runTx(storeName, 'readonly', (store) => store.getAll());
  }

  function getByKey(storeName, key) {
    return runTx(storeName, 'readonly', (store) => store.get(key));
  }

  function getByIndex(storeName, indexName, value) {
    return runTx(storeName, 'readonly', (store) => store.index(indexName).getAll(value));
  }

  function getByDateRange(storeName, startDate, endDate) {
    return runTx(storeName, 'readonly', (store) => {
      const range = IDBKeyRange.bound(startDate, endDate);
      if (storeName === 'healthRecords') {
        return store.getAll(range);
      }
      return store.index('date').getAll(range);
    });
  }

  function add(storeName, item) {
    return runTx(storeName, 'readwrite', (store) => store.add(item));
  }

  function put(storeName, item) {
    return runTx(storeName, 'readwrite', (store) => store.put(item));
  }

  function remove(storeName, key) {
    return runTx(storeName, 'readwrite', (store) => store.delete(key));
  }

  function clearStore(storeName) {
    return runTx(storeName, 'readwrite', (store) => store.clear());
  }

  async function getSettings() {
    const rec = await getByKey('settings', 'appSettings');
    const saved = rec ? rec.value : {};
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      targets: { ...DEFAULT_SETTINGS.targets, ...(saved.targets || {}) },
      dashboardWidgets: { ...DEFAULT_SETTINGS.dashboardWidgets, ...(saved.dashboardWidgets || {}) }
    };
  }

  async function saveSettings(newSettings) {
    const current = await getSettings();
    const merged = {
      ...current,
      ...newSettings,
      targets: { ...current.targets, ...(newSettings.targets || {}) },
      dashboardWidgets: { ...current.dashboardWidgets, ...(newSettings.dashboardWidgets || {}) }
    };
    await put('settings', { key: 'appSettings', value: merged });
    return merged;
  }

  async function getStorageEstimate() {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usage = est.usage || 0;
        const quota = est.quota || 0;
        const percent = quota > 0 ? Math.round((usage / quota) * 1000) / 10 : 0;
        return {
          supported: true,
          usageBytes: usage,
          quotaBytes: quota,
          percent,
          warning: percent >= 80
        };
      } catch (e) {
        return { supported: false, usageBytes: 0, quotaBytes: 0, percent: 0, warning: false };
      }
    }
    return { supported: false, usageBytes: 0, quotaBytes: 0, percent: 0, warning: false };
  }

  function detectLegacyLocalStorage() {
    const legacyKeys = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (/^(mdt_|dailyTracker|myDailyTracker)/i.test(k))) {
          legacyKeys.push(k);
        }
      }
    } catch (e) {
      return [];
    }
    return legacyKeys;
  }

  async function migrateFromLocalStorage() {
    const keys = detectLegacyLocalStorage();
    if (!keys.length) return { found: false, migratedCount: 0, verified: false, keys: [] };

    let migratedCount = 0;
    const mapping = {
      foodDiary: ['mdt_foodDiary', 'dailyTracker_food', 'myDailyTracker_food'],
      healthRecords: ['mdt_healthRecords', 'dailyTracker_health'],
      exerciseRecords: ['mdt_exerciseRecords', 'dailyTracker_exercise'],
      workShifts: ['mdt_workShifts', 'dailyTracker_work'],
      studySessions: ['mdt_studySessions', 'dailyTracker_study'],
      plannerTasks: ['mdt_plannerTasks', 'dailyTracker_tasks'],
      habits: ['mdt_habits', 'dailyTracker_habits'],
      goals: ['mdt_goals', 'dailyTracker_goals']
    };

    for (const [storeName, candidateKeys] of Object.entries(mapping)) {
      for (const k of candidateKeys) {
        if (!keys.includes(k)) continue;
        try {
          const parsed = JSON.parse(localStorage.getItem(k));
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (item && typeof item === 'object') {
                await put(storeName, item);
                migratedCount++;
              }
            }
          }
        } catch (e) {
          console.warn('Skipping invalid legacy key:', k, e);
        }
      }
    }

    // Verify by reading back totals
    let verified = false;
    if (migratedCount > 0) {
      let totalNow = 0;
      for (const storeName of Object.keys(mapping)) {
        const all = await getAll(storeName);
        totalNow += all.length;
      }
      verified = totalNow >= migratedCount;
    }

    await saveSettings({ localStorageMigrated: true });
    return { found: true, migratedCount, verified, keys };
  }

  function clearLegacyLocalStorage(keys) {
    (keys || detectLegacyLocalStorage()).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch (e) {
        // ignore
      }
    });
  }

  async function exportAllData() {
    const data = {};
    for (const storeName of STORES) {
      data[storeName] = await getAll(storeName);
    }
    return {
      app: 'My Daily Tracker',
      appVersion: APP_VERSION,
      schemaVersion: DB_VERSION,
      exportedAt: new Date().toISOString(),
      stores: data
    };
  }

  async function clearAllData() {
    for (const storeName of STORES) {
      await clearStore(storeName);
    }
  }

  global.MDT_DB = {
    DB_NAME,
    DB_VERSION,
    APP_VERSION,
    STORES,
    DEFAULT_SETTINGS,
    openDB,
    getAll,
    getByKey,
    getByIndex,
    getByDateRange,
    add,
    put,
    remove,
    clearStore,
    getSettings,
    saveSettings,
    getStorageEstimate,
    detectLegacyLocalStorage,
    migrateFromLocalStorage,
    clearLegacyLocalStorage,
    exportAllData,
    clearAllData
  };
})(window);
