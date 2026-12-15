import { useCallback, useEffect, useRef, useState } from 'react';
import ApiService from '../services/ApiService';
import { REPORT_RADIUS_M, activeReports, mergeReports } from '../utils/reports';

function validPoint(point) {
  return Array.isArray(point) && point.length >= 2 && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1]))
    ? [Number(point[0]), Number(point[1])]
    : null;
}

export default function useNearbyReports(origin, destination, { radius = REPORT_RADIUS_M } = {}) {
  const [state, setState] = useState({ status: 'idle', items: [] });
  const requestId = useRef(0);
  const a = validPoint(origin);
  const b = validPoint(destination);
  const oLat = a ? a[0] : null;
  const oLon = a ? a[1] : null;
  const dLat = b ? b[0] : null;
  const dLon = b ? b[1] : null;

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const sides = [];
    if (oLat != null) sides.push({ side: 'origin', point: [oLat, oLon] });
    if (dLat != null) sides.push({ side: 'destination', point: [dLat, dLon] });
    if (sides.length === 0) {
      setState({ status: 'idle', items: [] });
      return;
    }
    setState({ status: 'loading', items: [] });
    try {
      const groups = await Promise.all(
        sides.map(async (s) => ({ ...s, items: await ApiService.getConditions(s.point[0], s.point[1]) })),
      );
      if (id !== requestId.current) return;
      setState({ status: 'ready', items: mergeReports(groups, radius) });
    } catch {
      if (id !== requestId.current) return;
      setState({ status: 'error', items: [] });
    }
  }, [oLat, oLon, dLat, dLon, radius]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => () => {
    requestId.current += 1;
  }, []);

  const reports = state.status === 'ready' ? activeReports(state.items) : [];
  return { status: state.status, reports, reload: load };
}
