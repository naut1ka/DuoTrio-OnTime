import { INTEGRATION_BASE_URL } from '../config';
import { STORAGE_KEYS, safeGet, safeRemove, safeSet } from './storage';

function isPrivateIpv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function isLocalHost(host) {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (isPrivateIpv4(host)) return true;
  if (host.startsWith('[')) {
    const ip = host.slice(1, -1);
    return ip === '::' || ip === '::1' || /^f[cd]/.test(ip) || /^fe80/.test(ip) || /^::ffff:/.test(ip);
  }
  return false;
}

export function normalizeIntegrationUrl(input) {
  const value = String(input ?? '').trim();
  if (!value) return { url: null, error: 'URL layanan integrasi wajib diisi.' };
  const m = /^https:\/\/(\[[0-9a-f:.]+\]|[^/?#:@\s]+)(:\d{1,5})?(\/[^?#\s]*)?$/i.exec(value);
  if (!m) {
    if (!/^https:\/\//i.test(value)) return { url: null, error: 'URL harus diawali https://' };
    return { url: null, error: 'Format URL tidak valid, contoh https://contoh.trycloudflare.com/api' };
  }
  const host = m[1].toLowerCase();
  if (isLocalHost(host)) {
    return { url: null, error: 'Alamat localhost atau IP jaringan lokal tidak bisa dipakai. Gunakan URL publik https.' };
  }
  let path = (m[3] || '').replace(/\/+$/, '');
  path = path.replace(/\/health$/i, '').replace(/\/+$/, '');
  if (!/\/api$/i.test(path)) path = `${path}/api`;
  return { url: `https://${host}${m[2] || ''}${path}`, error: null };
}

export function defaultIntegrationUrl(envValue = INTEGRATION_BASE_URL) {
  if (!envValue) return '';
  const { url } = normalizeIntegrationUrl(envValue);
  return url || envValue;
}

export async function getStoredIntegrationUrl() {
  const stored = await safeGet(STORAGE_KEYS.integrationUrl);
  if (!stored) return null;
  const { url } = normalizeIntegrationUrl(stored);
  return url;
}

export async function getIntegrationBaseUrl() {
  return (await getStoredIntegrationUrl()) || defaultIntegrationUrl();
}

export async function saveIntegrationUrl(input) {
  const result = normalizeIntegrationUrl(input);
  if (result.url) await safeSet(STORAGE_KEYS.integrationUrl, result.url);
  return result;
}

export async function resetIntegrationUrl() {
  await safeRemove([STORAGE_KEYS.integrationUrl]);
  return defaultIntegrationUrl();
}
