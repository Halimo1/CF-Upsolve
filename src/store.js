CFU.load = async () => {
  const K = CFU.KEYS;
  const d = await chrome.storage.local.get(Object.values(K));
  return {
    state: d[K.STATE] || null,
    oldState: d[K.OLD_STATE] || null,
    manual: d[K.MANUAL] || {},
    skipped: d[K.SKIPPED] || {},
    upsolved: d[K.UPSOLVED] || {},
    notes: d[K.NOTES] || {},
    problemset: d[K.PROBLEMSET] || null,
    gymInfo: d[K.GYMS] || {},
    daily: d[K.DAILY] || null,
    reviews: d[K.REVIEWS] || {},
    prompts: d[K.PROMPTS] || [],
    hints: d[K.HINTS] || {},
    topics: d[K.TOPICS] || null,
    levelup: d[K.LEVELUP] || {},
    levelLog: d[K.LEVEL_LOG]?.list || [],
    virtual: d[K.VIRTUAL] || null,
    vprefs: { count: 3, minutes: 60, min: "", max: "", ...(d[K.VPREFS] || {}) },
    theme: d[K.THEME] || "original",
    filter: { min: "", max: "", tags: [], mode: "any", ...(d[K.FILTER] || {}) }
  };
};

CFU.save = (key, value) => chrome.storage.local.set({ [key]: value });

// Read-modify-write one object, serialized across tabs so nothing gets overwritten.
CFU.update = (key, mutate) => navigator.locks.request(`cfu-store-${key}`, async () => {
  const d = await chrome.storage.local.get(key);
  const value = d[key] || {};
  mutate(value);
  await CFU.save(key, value);
  return value;
});
