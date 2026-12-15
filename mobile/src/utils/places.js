import { Linking } from 'react-native';
import { meaningfulName } from './geocode';

export const VEHICLES = [
  { value: 'motorcycle', label: 'Motor', icon: 'speedometer-outline' },
  { value: 'car', label: 'Mobil', icon: 'car-outline' },
];

export const TRAVEL_MODES = [...VEHICLES, { value: 'walk', label: 'Jalan kaki', icon: 'walk-outline' }];

export function vehicleLabel(value) {
  return TRAVEL_MODES.find((v) => v.value === value)?.label || '-';
}

export function vehicleIcon(value) {
  return TRAVEL_MODES.find((v) => v.value === value)?.icon || 'navigate';
}

export const WALK_SPEED_KMH = 5;
const EARTH_RADIUS_M = 6371000;

export function distanceMeters(a, b) {
  if (!isPoint(a) || !isPoint(b)) return null;
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function walkingMinutes(meters, speedKmh = WALK_SPEED_KMH) {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0 || !(speedKmh > 0)) return null;
  const metersPerMinute = (speedKmh * 1000) / 60;
  return Math.max(1, Math.ceil(meters / metersPerMinute));
}

export function formatDistance(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '-';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
}

export function samePoint(a, b) {
  if (!isPoint(a) || !isPoint(b)) return false;
  return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
}

export function formatCoord(p) {
  if (!isPoint(p)) return '-';
  return `${p[0].toFixed(3)}, ${p[1].toFixed(3)}`;
}

export function findFavorite(favorites, point) {
  if (!Array.isArray(favorites)) return null;
  return favorites.find((f) => samePoint(f.location, point)) || null;
}

export function coordLabel(point) {
  return `Lokasi (${formatCoord(point)})`;
}

export function placeName(favorites, point, label, lookedUp) {
  const own = meaningfulName(label);
  if (own) return own;
  const fav = findFavorite(favorites, point);
  if (fav) return fav.name;
  return meaningfulName(lookedUp) || coordLabel(point);
}

export function needsPlaceName(favorites, point, label) {
  return isPoint(point) && !meaningfulName(label) && !findFavorite(favorites, point);
}

export function mapsUrl(origin, destination, vehicle) {
  const mode = vehicle === 'walk' ? 'walking' : vehicle === 'motorcycle' ? 'two-wheeler' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&origin=${origin[0]},${origin[1]}&destination=${destination[0]},${destination[1]}&travelmode=${mode}`;
}

export async function openMaps(origin, destination, vehicle) {
  if (!isPoint(origin) || !isPoint(destination)) return false;
  try {
    await Linking.openURL(mapsUrl(origin, destination, vehicle));
    return true;
  } catch {
    return false;
  }
}
