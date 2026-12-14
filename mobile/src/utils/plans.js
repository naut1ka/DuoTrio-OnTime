import { samePoint } from './places';
import { nextOccurrence } from './time';

function sameDays(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const x = [...a].sort((m, n) => m - n);
  const y = [...b].sort((m, n) => m - n);
  return x.every((d, i) => d === y[i]);
}

function sameInstant(a, b) {
  const x = Date.parse(a);
  const y = Date.parse(b);
  return Number.isFinite(x) && x === y;
}

export function isSamePlan(a, b) {
  if (!a || !b || a.kind !== b.kind || a.vehicle !== b.vehicle) return false;
  if (!samePoint(a.origin, b.origin) || !samePoint(a.destination, b.destination)) return false;
  if (a.kind === 'routine') return sameDays(a.weekdays, b.weekdays) && String(a.arrivalTime).trim() === String(b.arrivalTime).trim();
  return sameInstant(a.targetArrival, b.targetArrival);
}

export function findDuplicatePlan(plans, payload, ignoreId = null) {
  if (!Array.isArray(plans)) return null;
  return plans.find((p) => p.id !== ignoreId && isSamePlan(p, payload)) || null;
}

export function pickNextPlan(plans, now = new Date()) {
  let best = null;
  for (const plan of Array.isArray(plans) ? plans : []) {
    const occurrence = nextOccurrence(plan, now);
    if (occurrence && (!best || occurrence.date < best.occurrence.date)) best = { plan, occurrence };
  }
  return best;
}

export function chooseHomePlan(plans, preferredId, now = new Date()) {
  const auto = pickNextPlan(plans, now);
  if (preferredId == null) return { next: auto, mode: 'auto', missing: false };
  const plan = (Array.isArray(plans) ? plans : []).find((p) => String(p.id) === String(preferredId));
  if (!plan) return { next: auto, mode: 'auto', missing: true };
  const occurrence = nextOccurrence(plan, now);
  if (!occurrence) return { next: auto, mode: 'unavailable', missing: false };
  return { next: { plan, occurrence }, mode: 'manual', missing: false };
}
