import { distanceMeters } from './places';
import { formatClock } from './time';

export const REPORT_RADIUS_M = 1000;
export const REPORT_TTL_MS = 2 * 60 * 60 * 1000;

const KIND_WORD = { traffic: 'macet', flood: 'banjir' };
export const REPORT_KIND_TITLE = { traffic: 'Macet parah', flood: 'Banjir/genangan' };
export const REPORT_KIND_ICON = { traffic: 'car-sport-outline', flood: 'water-outline' };
const KIND_ORDER = ['traffic', 'flood'];

function toMs(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? (value < 1e12 ? value * 1000 : value) : null;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return toMs(numeric);
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function reportCreatedAt(report) {
  const created = toMs(report && (report.created_at ?? report.createdAt));
  if (created != null) return created;
  const expires = toMs(report && report.expires);
  return expires == null ? null : expires - REPORT_TTL_MS;
}

export function reportExpiresAt(report) {
  const expires = toMs(report && report.expires);
  if (expires != null) return expires;
  const created = reportCreatedAt(report);
  return created == null ? null : created + REPORT_TTL_MS;
}

export function isActiveReport(report, now = Date.now()) {
  const created = reportCreatedAt(report);
  const expires = reportExpiresAt(report);
  if (created == null || expires == null) return false;
  return expires > now && created > now - REPORT_TTL_MS && created <= now + 60000;
}

function reportPoint(report) {
  const lat = Number(report.lat ?? report.latitude);
  const lon = Number(report.lon ?? report.lng ?? report.longitude);
  return Number.isFinite(lat) && Number.isFinite(lon) ? [lat, lon] : null;
}

export function mergeReports(groups, radiusM = REPORT_RADIUS_M) {
  const byId = new Map();
  groups.forEach(({ side, point, items }) => {
    (Array.isArray(items) ? items : []).forEach((item) => {
      if (!item || item.id == null) return;
      const at = reportPoint(item);
      const distance = at ? distanceMeters(point, at) : null;
      if (distance != null && distance > radiusM) return;
      const key = String(item.id);
      const found = byId.get(key) || { ...item, near: {} };
      found.near = { ...found.near, [side]: distance };
      byId.set(key, found);
    });
  });
  return [...byId.values()];
}

export function activeReports(reports, now = Date.now()) {
  return (reports || [])
    .filter((r) => isActiveReport(r, now))
    .sort((a, b) => reportCreatedAt(b) - reportCreatedAt(a));
}

export function timeAgo(ms, now = Date.now()) {
  const minutes = Math.floor((now - ms) / 60000);
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  return `${Math.floor(minutes / 60)} jam lalu`;
}

function joinWords(words) {
  if (words.length <= 1) return words[0] || '';
  return `${words.slice(0, -1).join(', ')} dan ${words[words.length - 1]}`;
}

function sideLabel(side, names) {
  return side === 'origin' ? `asal ${names.originName}` : `tujuan ${names.destinationName}`;
}

export function reportSummary(reports, names, now = Date.now()) {
  if (!reports || reports.length === 0) return null;
  const kinds = KIND_ORDER.filter((k) => reports.some((r) => r.kind === k));
  if (reports.some((r) => !KIND_WORD[r.kind])) kinds.push('other');
  const kindText = joinWords(kinds.map((k) => KIND_WORD[k] || 'gangguan jalan'));
  const sides = ['origin', 'destination'].filter((s) => reports.some((r) => r.near && s in r.near));
  const placeText = joinWords(sides.map((s) => sideLabel(s, names)));
  const latest = Math.max(...reports.map((r) => reportCreatedAt(r)));
  return `Potensi ${kindText} di sekitar ${placeText} (${reports.length} laporan, terakhir ${timeAgo(latest, now)}). Sebaiknya berangkat lebih awal.`;
}

export function reportDetail(report, names, now = Date.now()) {
  const sides = ['origin', 'destination'].filter((s) => report.near && s in report.near);
  const where = sides
    .map((s) => {
      const d = report.near[s];
      const label = sideLabel(s, names);
      return d == null ? `dekat ${label}` : `±${d < 1000 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'} dari ${label}`;
    })
    .join(', ');
  const until = reportExpiresAt(report);
  return `${where} · dilaporkan ${timeAgo(reportCreatedAt(report), now)} · berlaku sampai ${formatClock(new Date(until))}`;
}
