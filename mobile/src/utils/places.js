import { Linking } from 'react-native';

export const VEHICLES = [
  { value: 'motorcycle', label: 'Motor', icon: 'speedometer-outline' },
  { value: 'car', label: 'Mobil', icon: 'car' },
];

export function vehicleLabel(value) {
  return VEHICLES.find((v) => v.value === value)?.label || '-';
}

export function vehicleIcon(value) {
  return VEHICLES.find((v) => v.value === value)?.icon || 'navigate';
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

export function placeName(favorites, point) {
  const fav = findFavorite(favorites, point);
  return fav ? fav.name : formatCoord(point);
}

export function mapsUrl(origin, destination, vehicle) {
  const mode = vehicle === 'motorcycle' ? 'two-wheeler' : 'driving';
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
