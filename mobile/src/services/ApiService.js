import { toWibIso } from '../utils/time';
import { ApiError, getJson, postJson, requestJson } from './http';
import { STORAGE_KEYS, parseJson, safeGet, safeRemove, safeSet } from './storage';
import { mapLogin, mapPlaces, mapPrediction, mapTripOptions } from './mappers';
import { clearCache } from './cache';

export { ApiError, errorMessage, messageForStatus, setUnauthorizedHandler } from './http';
export { STORAGE_KEYS } from './storage';

export function request(path, { method = 'GET', body, auth = true } = {}) {
  return requestJson('core', path, { method, body, session: auth });
}

function items(data) {
  return data && Array.isArray(data.items) ? data.items : [];
}

async function readActiveTrip() {
  const raw = await safeGet(STORAGE_KEYS.activeTrip);
  const trip = parseJson(raw);
  return trip && trip.id != null ? trip : null;
}

function isoWithZone(value) {
  if (typeof value === 'string' && /([+-]\d{2}:\d{2}|Z)$/.test(value)) return value;
  return toWibIso(value) || value;
}

export const ApiService = {
  health() {
    return request('/health', { auth: false });
  },

  register(email, password) {
    return request('/auth/register', { method: 'POST', body: { email, password }, auth: false });
  },

  async login(email, password) {
    const data = await postJson('core', '/auth/login', { email, password }, { session: false });
    const result = mapLogin(data);
    await clearCache();
    await safeSet(STORAGE_KEYS.token, result.token);
    await safeSet(STORAGE_KEYS.email, String(email).trim().toLowerCase());
    return result;
  },

  async logout() {
    await safeRemove([STORAGE_KEYS.token, STORAGE_KEYS.email, STORAGE_KEYS.activeTrip]);
    await clearCache();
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

  async searchPlaces({ lat, lon, radius = 800, limit = 5, category } = {}) {
    const data = await getJson('integration', '/places', { params: { lat, lon, radius, limit, category } });
    return mapPlaces(data);
  },

  async getTripOptions({ origin, destination, vehicle, targetArrival, stopRadiusM = 800 }, token) {
    const body = { origin, destination, vehicle, targetArrival: isoWithZone(targetArrival), stopRadiusM };
    const data = await postJson('integration', '/trip-options', body, { token, session: true });
    return mapTripOptions(data);
  },

  async predictWalkToStop({ origin, boardingStopLocation, targetArrival }, token) {
    const body = {
      origin,
      destination: boardingStopLocation,
      vehicle: 'walk',
      targetArrival: isoWithZone(targetArrival),
    };
    const data = await postJson('core', '/predict', body, { token, session: true });
    return mapPrediction(data);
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
    if (id == null) throw new ApiError({ kind: 'parse', status: 200, message: 'Respons server tidak dikenali.' });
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
