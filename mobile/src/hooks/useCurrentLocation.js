import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';

const GPS_TIMEOUT_MS = 15000;

export const GPS_MESSAGES = {
  off: 'Layanan lokasi di HP sedang mati. Nyalakan GPS, atau pilih lokasi dengan cara lain.',
  denied: 'Izin lokasi ditolak.',
  error: 'Lokasi belum bisa didapat. Coba lagi, atau pilih lokasi dengan cara lain.',
};

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

export async function getCurrentPoint() {
  try {
    const enabled = await Location.hasServicesEnabledAsync();
    if (!enabled) return { status: 'error', point: null, message: GPS_MESSAGES.off };
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { status: 'denied', point: null, message: GPS_MESSAGES.denied };
    const last = await Location.getLastKnownPositionAsync({ maxAge: 60000 });
    const position = last || (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), GPS_TIMEOUT_MS));
    return { status: 'ready', point: [position.coords.latitude, position.coords.longitude], message: null };
  } catch {
    return { status: 'error', point: null, message: GPS_MESSAGES.error };
  }
}

export default function useCurrentLocation() {
  const [state, setState] = useState({ status: 'idle', point: null, message: null });
  const requestId = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const locate = useCallback(async () => {
    const id = ++requestId.current;
    setState({ status: 'locating', point: null, message: null });
    const result = await getCurrentPoint();
    if (!mounted.current || id !== requestId.current) return null;
    setState(result);
    return result;
  }, []);

  const reset = useCallback(() => {
    requestId.current += 1;
    setState({ status: 'idle', point: null, message: null });
  }, []);

  return { ...state, locate, reset };
}
