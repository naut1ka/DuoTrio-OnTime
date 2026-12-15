import { toWibIso } from '../utils/time';
import { ApiError, getJson, postJson, requestJson } from './http';
import { STORAGE_KEYS, parseJson, removeLegacyCache, safeGet, safeRemove, safeSet } from './storage';
import { mapLogin, mapPlaces, mapPrediction, mapTripOptions } from './mappers';
import { getIntegrationBaseUrl } from './integrationUrl';
import { SEND_TOLERANCE_MS } from '../utils/tripLimit';
import { planDepartures } from '../utils/departures';
import { forgetPlanLabels, savePlanLabels, withPlanLabels } from './placeLabels';

export { ApiError, errorMessage, messageForStatus, setUnauthorizedHandler } from './http';
export { STORAGE_KEYS } from './storage';

export function request(path, { method = 'GET', body, auth = true } = {}) {
  return requestJson('core', path, { method, body, session: auth });
}

function items(data) {
  return data && Array.isArray(data.items) ? data.items : [];
}

const tripListeners = new Set();

export function onActiveTripChange(listener) {
  tripListeners.add(listener);
  return () => tripListeners.delete(listener);
}

function notifyTripChange() {
  tripListeners.forEach((listener) => listener());
}

async function readDiscarded() {
  const list = parseJson(await safeGet(STORAGE_KEYS.discardedTrips));
  return Array.isArray(list) ? list : [];
}

async function writeDiscarded(list) {
  if (list.length) await safeSet(STORAGE_KEYS.discardedTrips, JSON.stringify(list.slice(-20)));
  else await safeRemove([STORAGE_KEYS.discardedTrips]);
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
    await safeSet(STORAGE_KEYS.token, result.token);
    await safeSet(STORAGE_KEYS.email, String(email).trim().toLowerCase());
    return result;
  },

  async logout() {
    await safeRemove([STORAGE_KEYS.token, STORAGE_KEYS.email, STORAGE_KEYS.activeTrip, STORAGE_KEYS.homePlan]);
  },

  removeLegacyCache() {
    return removeLegacyCache();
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
    return withPlanLabels(items(await request('/plans')));
  },

  async addPlan(plan) {
    const saved = await request('/plans', { method: 'POST', body: plan });
    if (saved && saved.id != null) await savePlanLabels(saved.id, plan);
    return saved;
  },

  async updatePlan(id, plan) {
    const result = await request(`/plans/${id}`, { method: 'PUT', body: plan });
    await savePlanLabels(id, plan);
    return result;
  },

  async deletePlan(id) {
    const result = await request(`/plans/${id}`, { method: 'DELETE' });
    await forgetPlanLabels(id);
    if ((await safeGet(STORAGE_KEYS.homePlan)) === String(id)) await safeRemove([STORAGE_KEYS.homePlan]);
    return result;
  },

  async getHomePlanId() {
    return (await safeGet(STORAGE_KEYS.homePlan)) || null;
  },

  async setHomePlanId(id) {
    if (id == null) await safeRemove([STORAGE_KEYS.homePlan]);
    else await safeSet(STORAGE_KEYS.homePlan, String(id));
  },

  async predict({ origin, destination, vehicle, targetArrival }) {
    return planDepartures(await request('/predict', { method: 'POST', body: { origin, destination, vehicle, targetArrival } }));
  },

  getIntegrationBaseUrl() {
    return getIntegrationBaseUrl();
  },

  async testIntegration(baseUrl) {
    const data = await getJson('integration', '/health', { baseUrl });
    return { ok: Boolean(data && data.status === 'ok'), service: data && data.service };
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

  async predictDirect({ origin, destination, vehicle, targetArrival }, token) {
    const body = { origin, destination, vehicle, targetArrival: isoWithZone(targetArrival) };
    const data = await postJson('core', '/predict', body, { token, session: true });
    return mapPrediction(data);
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

  async startTrip({ origin, destination, vehicle, expectedMinutes = null, originName = null, destinationName = null }) {
    let id;
    let resumed = false;
    try {
      const data = await request('/trips/start', { method: 'POST', body: { origin, destination, vehicle } });
      id = data && data.id;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.data && error.data.id != null) {
        if ((await readDiscarded()).includes(error.data.id)) {
          throw new ApiError({
            kind: 'stale_trip',
            status: 409,
            data: { id: error.data.id },
            message: 'Perjalanan lama yang tidak disimpan masih tercatat aktif di server.',
          });
        }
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
      : { id, startedAt: Date.now(), origin, destination, vehicle, expectedMinutes, originName, destinationName };
    await safeSet(STORAGE_KEYS.activeTrip, JSON.stringify(trip));
    notifyTripChange();
    return { ...trip, resumed };
  },

  async finishTrip(id) {
    const data = await request(`/trips/${id}/finish`, { method: 'POST' });
    await safeRemove([STORAGE_KEYS.activeTrip]);
    notifyTripChange();
    return data;
  },

  async clearActiveTrip() {
    await safeRemove([STORAGE_KEYS.activeTrip]);
    notifyTripChange();
  },

  async resolveOverdueTrip(trip, { arrivedAt = null, now = Date.now() } = {}) {
    if (arrivedAt != null && now - arrivedAt <= SEND_TOLERANCE_MS) {
      try {
        const data = await ApiService.finishTrip(trip.id);
        const seconds = data && typeof data.durationSeconds === 'number' ? data.durationSeconds : Math.round((now - trip.startedAt) / 1000);
        return { sent: true, durationSeconds: seconds };
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    }
    const discarded = await readDiscarded();
    if (!discarded.includes(trip.id)) await writeDiscarded([...discarded, trip.id]);
    await ApiService.clearActiveTrip();
    return { sent: false, durationSeconds: arrivedAt != null ? Math.max(0, Math.round((arrivedAt - trip.startedAt) / 1000)) : null };
  },

  async closeStaleTrip(id) {
    try {
      await request(`/trips/${id}/finish`, { method: 'POST' });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
    await writeDiscarded((await readDiscarded()).filter((x) => x !== id));
  },

  getActiveTrip() {
    return readActiveTrip();
  },

  async loadActiveTrip() {
    const [trip, favorites] = await Promise.all([readActiveTrip(), ApiService.getFavorites()]);
    return { trip, favorites };
  },

  async getConfirmedActiveTrip() {
    const stored = await readActiveTrip();
    if (!stored) return null;
    const { trip } = await ApiService.loadActiveTrip();
    return trip;
  },

  reportCondition(kind, location) {
    return request('/conditions', { method: 'POST', body: { kind, location } });
  },

  async getConditions(lat, lon) {
    return items(await request(`/conditions?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`));
  },
};

export default ApiService;
