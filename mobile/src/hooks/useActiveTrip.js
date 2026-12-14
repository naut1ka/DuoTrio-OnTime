import { useCallback, useEffect, useState } from 'react';
import ApiService, { onActiveTripChange } from '../services/ApiService';
import { isTripOverdue } from '../utils/tripLimit';

const TICK_MS = 30000;

async function confirmedTrip() {
  try {
    return await ApiService.getConfirmedActiveTrip();
  } catch {
    return null;
  }
}

export default function useActiveTrip() {
  const [trip, setTrip] = useState(null);
  const [now, setNow] = useState(Date.now());

  const reload = useCallback(async () => {
    const found = await confirmedTrip();
    setTrip(found);
    setNow(Date.now());
    return found;
  }, []);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      confirmedTrip().then((found) => {
        if (!alive) return;
        setTrip(found);
        setNow(Date.now());
      });
    };
    refresh();
    const unsubscribe = onActiveTripChange(refresh);
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      alive = false;
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  return { trip, now, overdue: isTripOverdue(trip, now), reload };
}
