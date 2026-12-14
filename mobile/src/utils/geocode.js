import * as Location from 'expo-location';

const GEOCODE_TIMEOUT_MS = 8000;
export const FALLBACK_LOCATION_NAME = 'Titik di peta';

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function meaningfulName(name) {
  const value = clean(name);
  if (!value || value === FALLBACK_LOCATION_NAME || /^Lokasi \(.*\)$/.test(value)) return null;
  return value;
}

export function addressLabel(address) {
  if (!address) return null;
  const first = clean(address.street) || clean(address.name);
  const area = clean(address.district) || clean(address.city) || clean(address.subregion);
  const parts = [first, area].filter(Boolean).filter((part, i, all) => all.indexOf(part) === i);
  return parts.length ? parts.join(', ') : null;
}

export async function reverseGeocodeLabel(point) {
  try {
    const results = await withTimeout(Location.reverseGeocodeAsync({ latitude: point[0], longitude: point[1] }), GEOCODE_TIMEOUT_MS);
    return Array.isArray(results) ? results.map(addressLabel).find(Boolean) || null : null;
  } catch {
    return null;
  }
}
