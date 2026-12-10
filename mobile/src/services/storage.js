import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  token: 'ontime.token',
  email: 'ontime.email',
  activeTrip: 'ontime.activeTrip',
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
