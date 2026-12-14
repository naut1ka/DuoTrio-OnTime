import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  token: 'ontime.token',
  email: 'ontime.email',
  activeTrip: 'ontime.activeTrip',
  integrationUrl: 'ontime.integrationUrl',
  discardedTrips: 'ontime.discardedTrips',
  homePlan: 'ontime.homePlan',
};

export async function safeGet(key) {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function safeSet(key, value) {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    return;
  }
}

export async function safeRemove(keys) {
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    return;
  }
}

export async function safeMultiGet(keys) {
  try {
    return await AsyncStorage.multiGet(keys);
  } catch {
    return [];
  }
}

export const LEGACY_CACHE_PREFIX = 'ontime.cache.';

export async function removeLegacyCache() {
  const keys = await safeKeys();
  const old = keys.filter((k) => k.startsWith(LEGACY_CACHE_PREFIX));
  if (old.length) await safeRemove(old);
}

export function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function safeKeys() {
  try {
    return await AsyncStorage.getAllKeys();
  } catch {
    return [];
  }
}
