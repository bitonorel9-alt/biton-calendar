const DB = (() => {
  const DB_NAME = 'rasarBitonDB';
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('items')) {
          const items = db.createObjectStore('items', { keyPath: 'id' });
          items.createIndex('date', 'date');
          items.createIndex('type', 'type');
        }
        if (!db.objectStoreNames.contains('completions')) {
          db.createObjectStore('completions', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('rosterImports')) {
          db.createObjectStore('rosterImports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('historyLog')) {
          db.createObjectStore('historyLog', { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
    return dbPromise;
  }

  function tx(storeName, mode) {
    return open().then(db => db.transaction(storeName, mode).objectStore(storeName));
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  const DEFAULT_CATEGORIES = [
    { id: 'shift', name: 'משמרת', color: 'var(--cat-shift)', tip: '', isCustom: false },
    { id: 'training', name: 'אימון', color: 'var(--cat-training)', tip: '', isCustom: false },
    { id: 'inspection', name: 'ביקורת', color: 'var(--cat-inspection)', tip: 'לוודא טפסים ונקיון משרד', isCustom: false },
    { id: 'personal', name: 'אישי', color: 'var(--cat-personal)', tip: '', isCustom: false }
  ];

  async function seedDefaults() {
    const store = await tx('categories', 'readwrite');
    const existing = await reqToPromise(store.getAll());
    if (existing.length === 0) {
      const wstore = await tx('categories', 'readwrite');
      for (const cat of DEFAULT_CATEGORIES) {
        wstore.put(cat);
      }
    }
  }

  async function getCategories() {
    const store = await tx('categories', 'readonly');
    return reqToPromise(store.getAll());
  }

  async function getCategory(id) {
    const store = await tx('categories', 'readonly');
    return reqToPromise(store.get(id));
  }

  async function saveCategory(cat) {
    const store = await tx('categories', 'readwrite');
    store.put(cat);
  }

  async function getAllItems() {
    const store = await tx('items', 'readonly');
    return reqToPromise(store.getAll());
  }

  async function getItem(id) {
    const store = await tx('items', 'readonly');
    return reqToPromise(store.get(id));
  }

  async function saveItem(item) {
    if (!item.id) item.id = uid();
    item.updatedAt = new Date().toISOString();
    const store = await tx('items', 'readwrite');
    store.put(item);
    return item;
  }

  async function deleteItem(id) {
    const store = await tx('items', 'readwrite');
    store.delete(id);
  }

  function weekdayIndex(dateStr) {
    return new Date(dateStr + 'T00:00:00').getDay();
  }

  function itemMatchesDate(it, dateStr) {
    if (it.recurrence && it.recurrence.days && it.recurrence.days.length) {
      if (it.recurrence.until && dateStr > it.recurrence.until) return false;
      if (it.date && dateStr < it.date) return false;
      return it.recurrence.days.includes(weekdayIndex(dateStr));
    }
    return it.date === dateStr;
  }

  async function getItemsForDate(dateStr) {
    const all = await getAllItems();
    return all.filter(it => itemMatchesDate(it, dateStr));
  }

  async function isDone(item, dateStr) {
    if (item.recurrence) {
      const store = await tx('completions', 'readonly');
      const rec = await reqToPromise(store.get(item.id + '_' + dateStr));
      return !!(rec && rec.done);
    }
    return !!item.done;
  }

  async function toggleDone(item, dateStr) {
    if (item.recurrence) {
      const key = item.id + '_' + dateStr;
      const store = await tx('completions', 'readonly');
      const rec = await reqToPromise(store.get(key));
      const nowDone = !(rec && rec.done);
      const wstore = await tx('completions', 'readwrite');
      wstore.put({ key, itemId: item.id, date: dateStr, done: nowDone, doneAt: nowDone ? new Date().toISOString() : null });
      return nowDone;
    } else {
      const nowDone = !item.done;
      item.done = nowDone;
      item.doneAt = nowDone ? new Date().toISOString() : null;
      await saveItem(item);
      return nowDone;
    }
  }

  async function getSetting(key, fallback) {
    const store = await tx('settings', 'readonly');
    const rec = await reqToPromise(store.get(key));
    return rec ? rec.value : fallback;
  }

  async function setSetting(key, value) {
    const store = await tx('settings', 'readwrite');
    store.put({ key, value });
  }

  return {
    uid, todayStr, weekdayIndex, itemMatchesDate,
    seedDefaults, getCategories, getCategory, saveCategory,
    getAllItems, getItem, saveItem, deleteItem,
    getItemsForDate, isDone, toggleDone,
    getSetting, setSetting
  };
})();
