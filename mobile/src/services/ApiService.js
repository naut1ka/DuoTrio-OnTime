import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL, REQUEST_TIMEOUT_MS } from '../config';

export const STORAGE_KEYS = {
  token: 'ontime.token',
  email: 'ontime.email',
  activeTrip: 'ontime.activeTrip',
};

const MESSAGES = {
  0: 'Server tidak dapat dihubungi. Periksa koneksi internetmu.',
  400: 'Data yang dikirim belum valid.',
  401: 'Sesi berakhir. Silakan masuk kembali.',
  404: 'Data tidak ditemukan.',
  409: 'Data sudah ada.',
  429: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.',
  503: 'Layanan rute sedang tidak tersedia.',
};

export class ApiError extends Error {
  constructor(status, message, detail, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.data = data;
  }
}

export function messageForStatus(status) {
  if (MESSAGES[status]) return MESSAGES[status];
  if (status >= 500) return 'Terjadi gangguan pada server. Coba lagi nanti.';
  return 'Terjadi kesalahan. Coba lagi.';
}

export function errorMessage(error) {
  if (error instanceof ApiError) return error.message;
  return 'Terjadi kesalahan yang tidak terduga.';
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

async function safeGet(key) {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function safeSet(key, value) {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    return;
  }
}

async function safeRemove(keys) {
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    return;
  }
}

function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = await safeGet(STORAGE_KEYS.token);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  let text = '';
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    text = await response.text();
  } catch {
    throw new ApiError(0, MESSAGES[0]);
  } finally {
    clearTimeout(timer);
  }

  const data = parseJson(text);
  if (!response.ok) {
    const detail = data && typeof data.error === 'string' ? data.error : undefined;
    if (response.status === 401 && auth) {
      await safeRemove([STORAGE_KEYS.token, STORAGE_KEYS.activeTrip]);
      if (unauthorizedHandler) unauthorizedHandler();
    }
    throw new ApiError(response.status, messageForStatus(response.status), detail, data);
  }
  return data;
}

function items(data) {
  return data && Array.isArray(data.items) ? data.items : [];
}

async function readActiveTrip() {
  const raw = await safeGet(STORAGE_KEYS.activeTrip);
  const trip = parseJson(raw);
  return trip && trip.id != null ? trip : null;
}

export const ApiService = {
  health() {
    return request('/health', { auth: false });
  },

  register(email, password) {
    return request('/auth/register', { method: 'POST', body: { email, password }, auth: false });
  },

  async login(email, password) {
    const data = await request('/auth/login', { method: 'POST', body: { email, password }, auth: false });
    if (!data || typeof data.token !== 'string') {
      throw new ApiError(500, 'Respons server tidak dikenali.');
    }
    await safeSet(STORAGE_KEYS.token, data.token);
    await safeSet(STORAGE_KEYS.email, String(email).trim().toLowerCase());
    return data;
  },

  async logout() {
    await safeRemove([STORAGE_KEYS.token, STORAGE_KEYS.email, STORAGE_KEYS.activeTrip]);
  },

  getToken() {
    return safeGet(STORAGE_KEYS.token);
  },

  getEmail() {
    return safeGet(STORAGE_KEYS.email);
  },

  async getFavorites() {
    return items(await request('/favorites'));
  },

  addFavorite(place) {
    return request('/favorites', { method: 'POST', body: place });
  },

  updateFavorite(id, place) {
    return request(`/favorites/${id}`, { method: 'PUT', body: place });
  },

  deleteFavorite(id) {
    return request(`/favorites/${id}`, { method: 'DELETE' });
  },

  async getPlans() {
    return items(await request('/plans'));
  },

  addPlan(plan) {
    return request('/plans', { method: 'POST', body: plan });
  },

  updatePlan(id, plan) {
    return request(`/plans/${id}`, { method: 'PUT', body: plan });
  },

  deletePlan(id) {
    return request(`/plans/${id}`, { method: 'DELETE' });
  },

  predict({ origin, destination, vehicle, targetArrival }) {
    return request('/predict', { method: 'POST', body: { origin, destination, vehicle, targetArrival } });
  },

  async startTrip({ origin, destination, vehicle }) {
    let id;
    let resumed = false;
    try {
      const data = await request('/trips/start', { method: 'POST', body: { origin, destination, vehicle } });
      id = data && data.id;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.data && error.data.id != null) {
        id = error.data.id;
        resumed = true;
      } else {
        throw error;
      }
    }
    if (id == null) throw new ApiError(500, 'Respons server tidak dikenali.');
    const existing = await readActiveTrip();
    const trip = existing && existing.id === id
      ? existing
      : { id, startedAt: Date.now(), origin, destination, vehicle };
    await safeSet(STORAGE_KEYS.activeTrip, JSON.stringify(trip));
    return { ...trip, resumed };
  },

  async finishTrip(id) {
    const data = await request(`/trips/${id}/finish`, { method: 'POST' });
    await safeRemove([STORAGE_KEYS.activeTrip]);
    return data;
  },

  async clearActiveTrip() {
    await safeRemove([STORAGE_KEYS.activeTrip]);
  },

  getActiveTrip() {
    return readActiveTrip();
  },

  reportCondition(kind, location) {
    return request('/conditions', { method: 'POST', body: { kind, location } });
  },

  async getConditions(lat, lon) {
    return items(await request(`/conditions?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`));
  },
};

export default ApiService;
