import { INTEGRATION_TIMEOUT_MS, ONTIME_BASE_URL, ONTIME_TIMEOUT_MS, PLACES_TIMEOUT_MS } from '../config';
import { STORAGE_KEYS, safeGet, safeRemove } from './storage';
import { getIntegrationBaseUrl } from './integrationUrl';

export const INTEGRATION_UNREACHABLE = 'Layanan integrasi tidak bisa dihubungi. Cek URL di Profil → Pengaturan.';

function logRequest(service, method, url, status) {
  console.info(`[OnTime] ${service} ${method} ${url} → ${status}`);
}

let placesRetryAt = 0;
const PLACES_BUSY = 'Pencarian destinasi sedang sibuk. Coba lagi setelah hitung mundur selesai.';

const SERVICES = {
  core: { baseUrl: () => ONTIME_BASE_URL, timeoutMs: ONTIME_TIMEOUT_MS, label: 'Server OnTime' },
  integration: { baseUrl: () => getIntegrationBaseUrl(), timeoutMs: INTEGRATION_TIMEOUT_MS, label: 'Layanan integrasi' },
};

export class ApiError extends Error {
  constructor({ kind, status = 0, message, detail, data, retryAfter = null, service = 'core' }) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.detail = detail;
    this.data = data;
    this.retryAfter = retryAfter;
    this.service = service;
  }
}

const MESSAGES = {
  400: 'Data yang dikirim belum valid.',
  401: 'Sesi berakhir. Silakan masuk kembali.',
  403: 'Kamu tidak punya akses ke data ini.',
  404: 'Data tidak ditemukan.',
  409: 'Data sudah ada.',
};

export function messageForStatus(status, service = 'core', retryAfter = null, session = true) {
  if (status === 401 && !session) return 'Email atau password salah.';
  if (status === 429) {
    return retryAfter
      ? `Terlalu banyak permintaan. Coba lagi dalam ${retryAfter} detik.`
      : 'Terlalu banyak permintaan. Coba lagi sebentar lagi.';
  }
  if (status === 503) {
    return service === 'integration'
      ? 'Data rute dan destinasi sedang tidak tersedia. Coba lagi nanti.'
      : 'Layanan rute sedang tidak tersedia.';
  }
  if (status === 404 && service === 'integration') return INTEGRATION_UNREACHABLE;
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

export function joinUrl(baseUrl, path) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  let rest = String(path || '');
  if (!rest.startsWith('/')) rest = `/${rest}`;
  if (/\/api$/i.test(base) && /^\/api(\/|$)/i.test(rest)) rest = rest.slice(4) || '/';
  return base + rest;
}

function queryString(params) {
  if (!params) return '';
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function parseRetryAfter(value, now = Date.now()) {
  if (!value) return null;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const at = Date.parse(text);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

function serverDetail(data) {
  if (!data || typeof data !== 'object') return undefined;
  if (typeof data.error === 'string') return data.error;
  if (typeof data.message === 'string') return data.message;
  return undefined;
}

export async function requestJson(service, path, { method = 'GET', params, body, token, session = false, baseUrl } = {}) {
  const config = SERVICES[service];
  if (!config) throw new Error(`Layanan tidak dikenal: ${service}`);
  const base = baseUrl || (await config.baseUrl());
  if (!base) {
    throw new ApiError({
      kind: 'network',
      service,
      message: `${config.label} belum diatur. Isi URL-nya di Profil → Pengaturan.`,
    });
  }

  const isPlaces = service === 'integration' && path === '/places';
  const timeoutMs = isPlaces ? PLACES_TIMEOUT_MS : config.timeoutMs;
  // Filter changes trigger a new search even when the retry button is disabled.
  const remaining = placesRetryAt - Date.now();
  if (isPlaces && remaining > 0) {
    throw new ApiError({
      kind: 'http', status: 503, service, message: PLACES_BUSY,
      retryAfter: Math.ceil(remaining / 1000),
    });
  }
  if (isPlaces) placesRetryAt = 0;
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const bearer = token || (session ? await safeGet(STORAGE_KEYS.token) : null);
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  const url = joinUrl(base, path) + queryString(params);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  let text = '';
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    text = await response.text();
  } catch {
    logRequest(service, method, url, controller.signal.aborted ? 'timeout' : 'network error');
    if (controller.signal.aborted) {
      throw new ApiError({
        kind: 'timeout',
        service,
        message: `${config.label} tidak merespons dalam ${Math.ceil(timeoutMs / 1000)} detik. Coba lagi.`,
      });
    }
    throw new ApiError({
      kind: 'network',
      service,
      message:
        service === 'integration'
          ? INTEGRATION_UNREACHABLE
          : `${config.label} tidak dapat dihubungi. Periksa koneksi internetmu.`,
    });
  } finally {
    clearTimeout(timer);
  }

  logRequest(service, method, url, response.status);

  let data = null;
  let parseFailed = false;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      parseFailed = true;
    }
  }

  if (!response.ok) {
    const status = response.status;
    let retryAfter = parseRetryAfter(response.headers && response.headers.get && response.headers.get('Retry-After'));
    const placesBusy = isPlaces && status === 503;
    if (placesBusy) {
      const seconds = Number(data?.retry_after_seconds);
      const wait = Math.max(retryAfter || 0, Number.isSafeInteger(seconds) ? seconds : 0) || 30;
      const now = Date.now();
      placesRetryAt = Math.max(placesRetryAt, now + wait * 1000);
      retryAfter = Math.ceil((placesRetryAt - now) / 1000);
    }
    if (status === 401 && session) {
      await safeRemove([STORAGE_KEYS.token, STORAGE_KEYS.activeTrip]);
      if (unauthorizedHandler) unauthorizedHandler();
    }
    throw new ApiError({
      kind: 'http',
      status,
      service,
      retryAfter,
      detail: serverDetail(data),
      data,
      message: placesBusy ? PLACES_BUSY : messageForStatus(status, service, retryAfter, session),
    });
  }
  if (parseFailed) {
    throw new ApiError({ kind: 'parse', status: response.status, service, message: 'Respons server tidak dikenali.' });
  }
  return data;
}

export function getJson(service, path, options) {
  return requestJson(service, path, { ...options, method: 'GET' });
}

export function postJson(service, path, body, options) {
  return requestJson(service, path, { ...options, method: 'POST', body });
}
