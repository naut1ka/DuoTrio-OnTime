export const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
export const SEARCH_USER_AGENT = 'OnTime-app';
export const SEARCH_LIMIT = 5;
export const BANDUNG_VIEWBOX = '107.4300,-6.8000,107.8000,-7.0500';
export const SEARCH_TIMEOUT_MS = 10000;
export const SEARCH_ERROR = 'Gagal mencari tempat. Periksa koneksi lalu coba lagi.';

export class PlaceSearchError extends Error {}

export function searchUrl(query) {
  const params = [
    ['q', query],
    ['format', 'jsonv2'],
    ['limit', String(SEARCH_LIMIT)],
    ['countrycodes', 'id'],
    ['viewbox', BANDUNG_VIEWBOX],
    ['accept-language', 'id'],
  ];
  return `${NOMINATIM_SEARCH_URL}?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

function mapResult(item) {
  if (!item || typeof item !== 'object') return null;
  const lat = Number(item.lat);
  const lon = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const address = typeof item.display_name === 'string' ? item.display_name.trim() : '';
  const own = typeof item.name === 'string' ? item.name.trim() : '';
  const name = own || address.split(',')[0].trim();
  if (!name) return null;
  return { id: String(item.place_id ?? `${lat},${lon}`), name, address, location: [lat, lon] };
}

export async function searchPlaceByName(query, { fetchImpl = fetch, timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  const text = String(query ?? '').trim();
  if (!text) return [];
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller && controller.abort(), timeoutMs);
  let data;
  try {
    const response = await fetchImpl(searchUrl(text), {
      headers: { 'User-Agent': SEARCH_USER_AGENT, Accept: 'application/json' },
      signal: controller ? controller.signal : undefined,
    });
    if (!response || !response.ok) throw new PlaceSearchError(SEARCH_ERROR);
    data = JSON.parse(await response.text());
  } catch {
    throw new PlaceSearchError(SEARCH_ERROR);
  } finally {
    clearTimeout(timer);
  }
  if (!Array.isArray(data)) throw new PlaceSearchError(SEARCH_ERROR);
  return data.map(mapResult).filter(Boolean).slice(0, SEARCH_LIMIT);
}
