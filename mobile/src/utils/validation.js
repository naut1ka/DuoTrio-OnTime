import { combineWib, isWithinNextWeek, parseDateInput, parseTimeInput } from './time';

export function validateEmail(email) {
  const value = String(email || '').trim();
  if (!value) return 'Email wajib diisi.';
  if (!value.includes('@')) return 'Email harus mengandung @.';
  return null;
}

export function validatePassword(password, { minLength = 0 } = {}) {
  const value = String(password || '');
  if (!value) return 'Password wajib diisi.';
  if (minLength && value.length < minLength) return `Password minimal ${minLength} karakter.`;
  if (value.length > 256) return 'Password terlalu panjang.';
  return null;
}

export function validateLogin({ email, password }) {
  const errors = {};
  const e = validateEmail(email);
  const p = validatePassword(password);
  if (e) errors.email = e;
  if (p) errors.password = p;
  return errors;
}

export function validateRegister({ email, password, confirm }) {
  const errors = {};
  const e = validateEmail(email);
  const p = validatePassword(password, { minLength: 8 });
  if (e) errors.email = e;
  if (p) errors.password = p;
  if (!confirm) errors.confirm = 'Konfirmasi password wajib diisi.';
  else if (confirm !== password) errors.confirm = 'Konfirmasi password tidak sama.';
  return errors;
}

function parseCoordinate(text) {
  const value = String(text ?? '').trim().replace(',', '.');
  if (!value) return null;
  if (!/^-?\d+(\.\d+)?$/.test(value)) return NaN;
  return Number(value);
}

export function validatePlace({ name, latitude, longitude }) {
  const errors = {};
  const trimmed = String(name || '').trim();
  if (!trimmed) errors.name = 'Nama tempat wajib diisi.';
  else if (trimmed.length > 80) errors.name = 'Nama tempat maksimal 80 karakter.';

  const lat = parseCoordinate(latitude);
  if (lat === null) errors.latitude = 'Latitude wajib diisi.';
  else if (Number.isNaN(lat)) errors.latitude = 'Latitude harus berupa angka.';
  else if (lat < -90 || lat > 90) errors.latitude = 'Latitude harus di antara -90 dan 90.';

  const lon = parseCoordinate(longitude);
  if (lon === null) errors.longitude = 'Longitude wajib diisi.';
  else if (Number.isNaN(lon)) errors.longitude = 'Longitude harus berupa angka.';
  else if (lon < -180 || lon > 180) errors.longitude = 'Longitude harus di antara -180 dan 180.';

  return { errors, value: { name: trimmed, location: [lat, lon] } };
}

export function validatePoint({ latitude, longitude }) {
  const errors = {};
  const lat = parseCoordinate(latitude);
  if (lat === null) errors.latitude = 'Latitude wajib diisi.';
  else if (Number.isNaN(lat)) errors.latitude = 'Latitude harus berupa angka.';
  else if (lat < -90 || lat > 90) errors.latitude = 'Latitude harus di antara -90 dan 90.';

  const lon = parseCoordinate(longitude);
  if (lon === null) errors.longitude = 'Longitude wajib diisi.';
  else if (Number.isNaN(lon)) errors.longitude = 'Longitude harus berupa angka.';
  else if (lon < -180 || lon > 180) errors.longitude = 'Longitude harus di antara -180 dan 180.';

  return { errors, point: hasErrors(errors) ? null : [lat, lon] };
}

export function parseLatLonInput(text) {
  const value = String(text ?? '').trim();
  if (!value) return { point: null, error: 'Isi koordinat dengan format latitude,longitude.' };
  const m = /^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/.exec(value);
  if (!m) return { point: null, error: 'Format koordinat latitude,longitude, contoh -6.8915,107.6107.' };
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (lat < -90 || lat > 90) return { point: null, error: 'Latitude harus di antara -90 dan 90.' };
  if (lon < -180 || lon > 180) return { point: null, error: 'Longitude harus di antara -180 dan 180.' };
  return { point: [lat, lon], error: null };
}

export function validateArrival({ date, time }, now = new Date()) {
  const errors = {};
  if (!date) errors.date = 'Tanggal wajib diisi.';
  else if (!parseDateInput(date)) errors.date = 'Format tanggal YYYY-MM-DD, contoh 2026-11-24.';
  if (!time) errors.time = 'Jam wajib diisi.';
  else if (!parseTimeInput(time)) errors.time = 'Format jam HH:MM, contoh 07:00.';
  if (hasErrors(errors)) return { errors, iso: null };
  const combined = combineWib(date, time);
  if (!combined || !isWithinNextWeek(combined.date, now)) {
    return { errors: { time: 'Waktu harus di masa depan dan paling lambat 7 hari lagi.' }, iso: null };
  }
  return { errors, iso: combined.iso };
}

export function validateTrip(form) {
  const errors = {};
  if (form.originId == null) errors.origin = 'Pilih tempat asal.';
  if (form.destinationId == null) errors.destination = 'Pilih tempat tujuan.';
  if (form.originId != null && form.originId === form.destinationId) {
    errors.destination = 'Tujuan harus berbeda dari asal.';
  }
  if (!['motorcycle', 'car', 'walk'].includes(form.vehicle)) errors.vehicle = 'Pilih mode perjalanan.';

  if (form.kind === 'routine') {
    if (!Array.isArray(form.weekdays) || form.weekdays.length === 0) errors.weekdays = 'Pilih minimal satu hari.';
    if (!form.time) errors.time = 'Jam tiba wajib diisi.';
    else if (!parseTimeInput(form.time)) errors.time = 'Format jam HH:MM, contoh 07:00.';
  } else {
    if (!form.date) errors.date = 'Tanggal wajib diisi.';
    else if (!parseDateInput(form.date)) errors.date = 'Format tanggal YYYY-MM-DD, contoh 2026-11-24.';
    if (!form.time) errors.time = 'Jam tiba wajib diisi.';
    else if (!parseTimeInput(form.time)) errors.time = 'Format jam HH:MM, contoh 07:00.';
    if (!errors.date && !errors.time) {
      const combined = combineWib(form.date, form.time);
      if (!combined || !isWithinNextWeek(combined.date)) {
        errors.time = 'Waktu tiba harus di masa depan dan paling lambat 7 hari lagi.';
      }
    }
  }
  return errors;
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}
