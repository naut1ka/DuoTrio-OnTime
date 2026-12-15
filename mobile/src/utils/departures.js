import { toWibIso } from './time';

const MINUTE = 60000;
export const SLOT_STEP_MINUTES = 5;
export const SLOT_COUNT = 4;
export const FALLBACK_SOURCES = ['osrm', 'walking_estimate'];

function baseSlots(slots) {
  return (Array.isArray(slots) ? slots : [])
    .map((slot) => ({ slot, time: Date.parse(slot && slot.departure) }))
    .filter(({ slot, time }) => Number.isFinite(time) && slot && Number.isFinite(slot.durationMinutes) && slot.durationMinutes > 0)
    .sort((a, b) => a.time - b.time);
}

function bucketAt(base, time) {
  let found = null;
  for (const item of base) {
    if (item.time <= time) found = item;
    else break;
  }
  return found;
}

function floorTo(time, stepMs) {
  return Math.floor(time / stepMs) * stepMs;
}

function makeSlot(bucket, time, target, bufferMs) {
  const arrival = time + bucket.slot.durationMinutes * MINUTE;
  return {
    ...bucket.slot,
    departure: toWibIso(time),
    meetsTarget: arrival + bufferMs <= target,
  };
}

export function planDepartures(prediction, { now = Date.now(), step = SLOT_STEP_MINUTES, count = SLOT_COUNT } = {}) {
  if (!prediction || typeof prediction !== 'object') return prediction;
  const target = Date.parse(prediction.targetArrival);
  const base = baseSlots(prediction.slots);
  if (!Number.isFinite(target) || base.length === 0) return prediction;
  const bufferMs = (Number.isFinite(prediction.bufferMinutes) ? prediction.bufferMinutes : 5) * MINUTE;
  const stepMs = step * MINUTE;
  const earliest = Math.max(base[0].time, floorTo(now, MINUTE));

  const safe = [];
  let late = null;
  for (let time = floorTo(target, stepMs); time >= earliest && safe.length < count; time -= stepMs) {
    const bucket = bucketAt(base, time);
    if (!bucket) break;
    const slot = makeSlot(bucket, time, target, bufferMs);
    if (slot.meetsTarget) safe.unshift(slot);
    else if (!safe.length) late = slot;
  }
  if (!safe.length) return prediction;

  const latestSafe = safe[safe.length - 1];
  const fastest = safe.reduce((best, slot) => (slot.durationMinutes <= best.durationMinutes ? slot : best), safe[0]);
  return {
    ...prediction,
    slots: late ? [...safe, late] : safe,
    latestSafe,
    fastest,
  };
}

const SOURCE_CHIP = {
  osrm: 'Tanpa data lalu lintas',
  walking_estimate: 'Estimasi jarak jalan kaki',
};

const SOURCE_NOTE = {
  osrm: 'Durasi dihitung dari jarak rute; prediksi lalu lintas belum tersedia.',
  walking_estimate: 'Durasi dihitung dari jarak garis lurus dengan kecepatan jalan kaki.',
};

export function sourceChipLabel(source) {
  return SOURCE_CHIP[source] || null;
}

export function estimateNote(prediction) {
  const slots = prediction && Array.isArray(prediction.slots) ? prediction.slots : [];
  const found = FALLBACK_SOURCES.find((source) => slots.some((slot) => slot.source === source));
  return found ? SOURCE_NOTE[found] : null;
}
