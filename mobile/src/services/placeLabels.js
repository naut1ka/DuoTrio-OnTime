import { reverseGeocodeLabel, meaningfulName } from '../utils/geocode';
import { safeGet, safeKeys, safeMultiGet, safeRemove, safeSet } from './storage';

const PLAN_PREFIX = 'ontime.planLabel.';
const GEOCODE_PREFIX = 'ontime.geocode.';

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
}

export function coordKey(point) {
  return isPoint(point) ? `${point[0].toFixed(4)},${point[1].toFixed(4)}` : null;
}

function planLabelKey(planId, point) {
  const coord = coordKey(point);
  return planId != null && coord ? `${PLAN_PREFIX}${planId}.${coord}` : null;
}

export async function forgetPlanLabels(planId) {
  if (planId == null) return;
  const keys = await safeKeys();
  const ours = keys.filter((k) => k.startsWith(`${PLAN_PREFIX}${planId}.`));
  if (ours.length) await safeRemove(ours);
}

export async function savePlanLabels(planId, plan) {
  if (planId == null || !plan) return;
  await forgetPlanLabels(planId);
  const entries = [
    [planLabelKey(planId, plan.origin), meaningfulName(plan.originName)],
    [planLabelKey(planId, plan.destination), meaningfulName(plan.destinationName)],
  ].filter(([key, name]) => key && name);
  await Promise.all(entries.map(([key, name]) => safeSet(key, name)));
}

export async function withPlanLabels(plans) {
  if (!Array.isArray(plans) || !plans.length) return Array.isArray(plans) ? plans : [];
  const wanted = [];
  plans.forEach((plan) => {
    if (!meaningfulName(plan.originName)) wanted.push(planLabelKey(plan.id, plan.origin));
    if (!meaningfulName(plan.destinationName)) wanted.push(planLabelKey(plan.id, plan.destination));
  });
  const keys = wanted.filter(Boolean);
  if (!keys.length) return plans;
  const stored = Object.fromEntries((await safeMultiGet(keys)).filter(([, v]) => v));
  return plans.map((plan) => {
    const originName = meaningfulName(plan.originName) || stored[planLabelKey(plan.id, plan.origin)];
    const destinationName = meaningfulName(plan.destinationName) || stored[planLabelKey(plan.id, plan.destination)];
    if (originName === plan.originName && destinationName === plan.destinationName) return plan;
    return {
      ...plan,
      ...(originName ? { originName } : {}),
      ...(destinationName ? { destinationName } : {}),
    };
  });
}

const pending = new Map();

export function cachedPlaceName(point) {
  const key = coordKey(point);
  if (!key) return Promise.resolve(null);
  if (!pending.has(key)) {
    pending.set(key, (async () => {
      const saved = meaningfulName(await safeGet(GEOCODE_PREFIX + key));
      if (saved) return saved;
      const found = meaningfulName(await reverseGeocodeLabel(point));
      if (found) await safeSet(GEOCODE_PREFIX + key, found);
      return found;
    })());
  }
  return pending.get(key);
}

export function resetPlaceNameLookups() {
  pending.clear();
}
