const cacheStore = new Map();

const cloneValue = (value) => {
  if (value == null) return value;
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
};

export const getCachedValue = (key) => {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cacheStore.delete(key);
    return null;
  }
  return cloneValue(entry.value);
};

export const setCachedValue = (key, value, ttlMs = 60000) => {
  cacheStore.set(key, {
    value: cloneValue(value),
    expiresAt: Date.now() + Math.max(1000, Number(ttlMs) || 0),
  });
};

export const invalidateCache = (prefix) => {
  if (!prefix) return;
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
};
