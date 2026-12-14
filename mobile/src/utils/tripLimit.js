import { formatClock, formatDurationText, parseTimeInput, wibParts, wibToDate } from './time';

export const MAX_TRIP_MINUTES = 240;
export const SEND_TOLERANCE_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function validMinutes(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function tripLimitMinutes(expectedMinutes) {
  if (!validMinutes(expectedMinutes)) return MAX_TRIP_MINUTES;
  return Math.min(MAX_TRIP_MINUTES, Math.max(expectedMinutes * 3, expectedMinutes + 60));
}

export function tripDeadline(trip) {
  if (!trip || typeof trip.startedAt !== 'number') return null;
  return trip.startedAt + tripLimitMinutes(trip.expectedMinutes) * 60000;
}

export function isTripOverdue(trip, now = Date.now()) {
  const deadline = tripDeadline(trip);
  return deadline != null && now > deadline;
}

export function elapsedHours(trip, now = Date.now()) {
  return Math.max(0, Math.floor((now - trip.startedAt) / 3600000));
}

export function expectedMinutesFrom(prediction) {
  if (!prediction) return null;
  const slot = prediction.latestSafe || (Array.isArray(prediction.slots) && prediction.slots.length ? prediction.slots[prediction.slots.length - 1] : null);
  return slot && validMinutes(slot.durationMinutes) ? slot.durationMinutes : null;
}

export function resolveArrivalTime(text, startedAt, now = Date.now()) {
  const time = parseTimeInput(text);
  if (!time) return { date: null, error: 'Format jam HH:MM, contoh 07:30.' };
  const startMinute = Math.floor(startedAt / 60000) * 60000;
  for (let i = 0; i <= 7; i += 1) {
    const p = wibParts(new Date(now - i * DAY_MS));
    const candidate = wibToDate(p.year, p.month, p.day, time.hour, time.minute);
    if (candidate.getTime() < startMinute) break;
    if (candidate.getTime() <= now) return { date: candidate, error: null };
  }
  return {
    date: null,
    error: `Jam tiba harus di antara jam mulai (${formatClock(startedAt)}) dan sekarang (${formatClock(now)}).`,
  };
}

export function overdueResultMessage(result) {
  if (!result) return '';
  if (result.sent) return `Perjalanan selesai. Durasi ${formatDurationText(result.durationSeconds)} disimpan sebagai riwayat.`;
  if (result.durationSeconds != null) {
    return `Durasi sebenarnya ${formatDurationText(result.durationSeconds)}. Durasi ini tidak dikirim ke server karena server hanya bisa mencatat durasi sampai sekarang.`;
  }
  return 'Perjalanan dibatalkan dan tidak disimpan.';
}
