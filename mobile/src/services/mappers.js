import { planDepartures } from '../utils/departures';
import { ApiError } from './http';

const BISIN_STATUS = ['ok', 'cached', 'unavailable'];
const ETA_STATUS = ['ok', 'unavailable', 'not_requested'];

function isNum(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1])
    && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
}

function text(v) {
  return typeof v === 'string' ? v : '';
}

function badResponse(service, what) {
  return new ApiError({ kind: 'parse', service, message: `Respons ${what} tidak dikenali.` });
}

export function mapLogin(data) {
  if (!data || typeof data.token !== 'string' || !data.token) throw badResponse('core', 'login');
  return { token: data.token, expiresIn: isNum(data.expiresIn) ? data.expiresIn : null };
}

export function mapPlaces(data) {
  if (!data || !Array.isArray(data.items)) throw badResponse('integration', 'destinasi');
  const items = data.items
    .filter((p) => p && text(p.id) && text(p.name) && isPoint(p.location))
    .map((p) => ({ id: p.id, name: p.name, location: [p.location[0], p.location[1]] }));
  const meta = data.meta && typeof data.meta === 'object' && !Array.isArray(data.meta) ? data.meta : {};
  return { items, meta };
}

function mapSlot(slot) {
  if (!slot || typeof slot !== 'object') return null;
  if (!text(slot.departure) || Number.isNaN(Date.parse(slot.departure))) return null;
  if (!isNum(slot.durationMinutes)) return null;
  return { ...slot };
}

export function mapPrediction(data, service = 'core') {
  if (!data || typeof data !== 'object' || !('latestSafe' in data)) throw badResponse(service, 'prediksi');
  const slots = Array.isArray(data.slots) ? data.slots.map(mapSlot).filter(Boolean) : [];
  return planDepartures({
    targetArrival: text(data.targetArrival) || null,
    bufferMinutes: isNum(data.bufferMinutes) ? data.bufferMinutes : null,
    slots,
    latestSafe: mapSlot(data.latestSafe),
    fastest: mapSlot(data.fastest),
  });
}

function mapEta(value) {
  return isNum(value) && value >= 0 ? Math.round(value) : null;
}

function mapBusOption(o) {
  if (!o || typeof o !== 'object' || !text(o.routeId) || !text(o.boardingStop)) return null;
  if (!isPoint(o.boardingStopLocation)) return null;
  const etaMinutes = mapEta(o.etaMinutes);
  return {
    routeId: o.routeId,
    routeName: text(o.routeName) || 'Rute bus',
    boardingStop: {
      id: text(o.boardingStopId) || null,
      name: o.boardingStop,
      location: [o.boardingStopLocation[0], o.boardingStopLocation[1]],
    },
    alightingStop: {
      name: text(o.alightingStop) || 'Halte turun',
      location: isPoint(o.alightingStopLocation) ? [o.alightingStopLocation[0], o.alightingStopLocation[1]] : null,
    },
    accessDistanceM: isNum(o.accessDistanceM) ? Math.round(o.accessDistanceM) : null,
    etaMinutes,
    hasEta: etaMinutes !== null,
  };
}

function pick(value, allowed) {
  return allowed.includes(value) ? value : 'unavailable';
}

export function mapTripOptions(data) {
  if (!data || typeof data !== 'object') throw badResponse('integration', 'opsi perjalanan');
  const prediction = mapPrediction(data.prediction, 'integration');
  const busOptions = Array.isArray(data.busOptions) ? data.busOptions.map(mapBusOption).filter(Boolean) : [];
  const sources = data.sources && typeof data.sources === 'object' ? data.sources : {};
  return {
    prediction,
    busOptions,
    sources: {
      bisin: pick(sources.bisin, BISIN_STATUS),
      eta: pick(sources.eta, ETA_STATUS),
    },
    hasBusOptions: busOptions.length > 0,
  };
}

export function etaLabel(etaMinutes) {
  if (etaMinutes === null || etaMinutes === undefined) return 'Estimasi kedatangan bus belum tersedia';
  if (etaMinutes === 0) return 'Bus diperkirakan tiba di halte naik sekarang';
  return `Bus diperkirakan tiba di halte naik ±${etaMinutes} mnt lagi`;
}
