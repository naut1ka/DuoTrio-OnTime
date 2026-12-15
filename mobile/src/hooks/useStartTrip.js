import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import useSingleFlight from './useSingleFlight';
import ApiService, { ApiError, errorMessage } from '../services/ApiService';
import { openMaps } from '../utils/places';

export default function useStartTrip(navigation, { onStarted } = {}) {
  const [runStart] = useSingleFlight();
  const [starting, setStarting] = useState(false);
  const startedRef = useRef(onStarted);
  startedRef.current = onStarted;

  const startNow = useCallback(async (trip) => {
    setStarting(true);
    try {
      const started = await ApiService.startTrip(trip);
      if (startedRef.current) startedRef.current(started);
      const opened = await openMaps(trip.origin, trip.destination, trip.vehicle);
      if (!opened) Alert.alert('Google Maps', 'Tidak dapat membuka Google Maps di perangkat ini.');
      navigation.navigate('ActiveTrip');
      return started;
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'stale_trip') {
        Alert.alert(
          'Perjalanan lama masih aktif di server',
          'Server hanya bisa menutup perjalanan lama dengan mencatat durasinya sampai sekarang, dan durasi itu akan masuk riwayat prediksi. Tutup perjalanan lama lalu mulai yang baru?',
          [
            { text: 'Batal', style: 'cancel' },
            {
              text: 'Tutup dan mulai',
              onPress: async () => {
                try {
                  await ApiService.closeStaleTrip(e.data.id);
                  await runStart(() => startNow(trip));
                } catch (err) {
                  Alert.alert('Gagal memulai perjalanan', errorMessage(err));
                }
              },
            },
          ],
        );
      } else {
        Alert.alert('Gagal memulai perjalanan', errorMessage(e));
      }
      return null;
    } finally {
      setStarting(false);
    }
  }, [navigation, runStart]);

  const start = useCallback((trip, { warning } = {}) => {
    if (!warning) return runStart(() => startNow(trip));
    Alert.alert('Ada laporan di sekitar rute', warning, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Tetap mulai', onPress: () => runStart(() => startNow(trip)) },
    ]);
    return Promise.resolve(null);
  }, [runStart, startNow]);

  return { start, starting };
}
