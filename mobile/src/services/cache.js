import { ApiError } from './http';
import { parseJson, safeGet, safeKeys, safeRemove, safeSet } from './storage';

const PREFIX = 'ontime.cache.';
const DAY_MS = 24 * 60 * 60 * 1000;

export function cacheKey(name, params) {
  return `${name}:${JSON.stringify(params)}`;
}

export function isRetryable(error) {
  if (!(error instanceof ApiError)) return false;
  if (error.kind === 'timeout' || error.kind === 'network') return true;
  return error.status === 429 || error.status >= 500;
}

async function readCache(key, maxAgeMs) {
  const entry = parseJson(await safeGet(PREFIX + key));
  if (!entry || typeof entry.savedAt !== 'number' || !('data' in entry)) return null;
  if (Date.now() - entry.savedAt > maxAgeMs) return null;
  return entry;
}

export async function cachedCall(key, fn, { maxAgeMs = DAY_MS, usable = () => true } = {}) {
  try {
    const data = await fn();
    await safeSet(PREFIX + key, JSON.stringify({ savedAt: Date.now(), data }));
    return { data, cached: false, savedAt: null, error: null };
  } catch (error) {
    if (!isRetryable(error) || !usable()) throw error;
    const entry = await readCache(key, maxAgeMs);
    if (!entry) throw error;
    return { data: entry.data, cached: true, savedAt: entry.savedAt, error };
  }
}

export async function clearCache() {
  const keys = await safeKeys();
  const ours = keys.filter((k) => k.startsWith(PREFIX));
  if (ours.length) await safeRemove(ours);
}
