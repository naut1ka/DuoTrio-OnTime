const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const WEEKDAYS = [
  { value: 1, short: 'Sen', long: 'Senin' },
  { value: 2, short: 'Sel', long: 'Selasa' },
  { value: 3, short: 'Rab', long: 'Rabu' },
  { value: 4, short: 'Kam', long: 'Kamis' },
  { value: 5, short: 'Jum', long: 'Jumat' },
  { value: 6, short: 'Sab', long: 'Sabtu' },
  { value: 7, short: 'Min', long: 'Minggu' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const pad = (n) => String(n).padStart(2, '0');

function toDate(value) {
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function wibParts(value) {
  const d = toDate(value);
  if (!d) return null;
  const shifted = new Date(d.getTime() + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    isoWeekday: ((shifted.getUTCDay() + 6) % 7) + 1,
  };
}

export function formatClock(value) {
  const p = wibParts(value);
  return p ? `${pad(p.hour)}.${pad(p.minute)}` : '--.--';
}

export function formatHHMM(hhmm) {
  return typeof hhmm === 'string' ? hhmm.replace(':', '.') : '--.--';
}

export function formatDate(value) {
  const p = wibParts(value);
  if (!p) return '-';
  const day = WEEKDAYS.find((w) => w.value === p.isoWeekday);
  return `${day ? day.long : ''}, ${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

export function formatDateShort(value) {
  const p = wibParts(value);
  if (!p) return '-';
  const day = WEEKDAYS.find((w) => w.value === p.isoWeekday);
  return `${day ? day.short : ''}, ${p.day} ${MONTHS[p.month - 1]}`;
}

export function formatWeekdays(days) {
  if (!Array.isArray(days) || days.length === 0) return '-';
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Setiap hari';
  if (sorted.join(',') === '1,2,3,4,5') return 'Sen–Jum';
  return sorted.map((d) => WEEKDAYS.find((w) => w.value === d)?.short).filter(Boolean).join(', ');
}

export function wibIso(year, month, day, hour, minute) {
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+07:00`;
}

export function toWibIso(value) {
  const p = wibParts(value);
  return p ? wibIso(p.year, p.month, p.day, p.hour, p.minute) : null;
}

export function wibToDate(year, month, day, hour, minute) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - WIB_OFFSET_MS);
}

export function parseDateInput(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function parseTimeInput(timeStr) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function combineWib(dateStr, timeStr) {
  const d = parseDateInput(dateStr);
  const t = parseTimeInput(timeStr);
  if (!d || !t) return null;
  return {
    date: wibToDate(d.year, d.month, d.day, t.hour, t.minute),
    iso: wibIso(d.year, d.month, d.day, t.hour, t.minute),
  };
}

export function splitIsoToInputs(iso) {
  const p = wibParts(iso);
  if (!p) return { date: '', time: '' };
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}

export function todayInput(offsetDays = 0) {
  const p = wibParts(new Date(Date.now() + offsetDays * DAY_MS));
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function defaultArrivalInputs(minutesAhead, now = new Date()) {
  const step = 5 * 60000;
  const target = Math.ceil((now.getTime() + minutesAhead * 60000) / step) * step;
  return splitIsoToInputs(new Date(target));
}

export function isWithinNextWeek(date, now = new Date()) {
  const t = toDate(date);
  if (!t) return false;
  return t.getTime() > now.getTime() && t.getTime() <= now.getTime() + 7 * DAY_MS;
}

export function nextOccurrence(plan, now = new Date()) {
  if (!plan || typeof plan !== 'object') return null;
  if (plan.kind === 'once') {
    const t = toDate(plan.targetArrival);
    if (!t || !isWithinNextWeek(t, now)) return null;
    const p = wibParts(t);
    return { date: t, iso: wibIso(p.year, p.month, p.day, p.hour, p.minute) };
  }
  if (plan.kind === 'routine') {
    const time = parseTimeInput(plan.arrivalTime);
    if (!time || !Array.isArray(plan.weekdays)) return null;
    for (let i = 0; i <= 7; i += 1) {
      const p = wibParts(new Date(now.getTime() + i * DAY_MS));
      if (!plan.weekdays.includes(p.isoWeekday)) continue;
      const date = wibToDate(p.year, p.month, p.day, time.hour, time.minute);
      if (isWithinNextWeek(date, now)) {
        return { date, iso: wibIso(p.year, p.month, p.day, time.hour, time.minute) };
      }
    }
  }
  return null;
}

export function addMinutes(value, minutes) {
  const d = toDate(value);
  return d ? new Date(d.getTime() + minutes * 60000) : null;
}

export function formatElapsed(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

export function formatDurationText(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} jam ${m} menit`;
  if (m > 0) return `${m} menit`;
  return `${s} detik`;
}
