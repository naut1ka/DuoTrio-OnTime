import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import PrimaryButton from '../../components/PrimaryButton';
import EmptyState from '../../components/EmptyState';
import LoadingState from '../../components/LoadingState';
import ErrorState, { ErrorBanner } from '../../components/ErrorState';
import OverdueTripPrompt from '../../components/OverdueTripPrompt';
import useSingleFlight from '../../hooks/useSingleFlight';
import ApiService, { ApiError, errorMessage } from '../../services/ApiService';
import { formatClock, formatDurationText, formatElapsed } from '../../utils/time';
import { openMaps, placeName, vehicleIcon, vehicleLabel } from '../../utils/places';
import { isTripOverdue } from '../../utils/tripLimit';
import { colors, fonts, spacing, type } from '../../theme';

export default function ActiveTripScreen({ navigation }) {
  const [trip, setTrip] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [finishing, setFinishing] = useState(false);
  const [runFinish] = useSingleFlight();
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const loadId = useRef(0);

  const load = useCallback(async () => {
    const id = ++loadId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await ApiService.loadActiveTrip();
      if (id !== loadId.current) return;
      setTrip(data.trip);
      setFavorites(data.favorites);
    } catch (e) {
      if (id !== loadId.current) return;
      setTrip(null);
      setFavorites([]);
      setLoadError(errorMessage(e));
    } finally {
      if (id === loadId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        loadId.current += 1;
      };
    }, [load]),
  );

  useEffect(() => {
    if (!trip) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [trip]);

  const backHome = () => navigation.popToTop();

  const finish = () => runFinish(finishNow);

  const finishNow = async () => {
    if (!trip) return;
    setFinishing(true);
    setError(null);
    try {
      const data = await ApiService.finishTrip(trip.id);
      const seconds = data && typeof data.durationSeconds === 'number'
        ? data.durationSeconds
        : Math.round((Date.now() - trip.startedAt) / 1000);
      setResult(seconds);
      setTrip(null);
      Alert.alert('Kamu sudah sampai', `Durasi perjalanan: ${formatDurationText(seconds)}.`, [
        { text: 'Kembali ke Beranda', onPress: backHome },
      ]);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        await ApiService.clearActiveTrip();
        setTrip(null);
        setError('Perjalanan ini tidak ditemukan di server, jadi sudah dihapus dari perangkat.');
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setFinishing(false);
    }
  };

  const reopenMaps = async () => {
    const ok = await openMaps(trip.origin, trip.destination, trip.vehicle);
    if (!ok) Alert.alert('Google Maps', 'Tidak dapat membuka Google Maps di perangkat ini.');
  };

  if (loading) return <Screen><LoadingState /></Screen>;
  if (loadError) return <Screen><ErrorState message={loadError} onRetry={load} /></Screen>;

  if (!trip) {
    return (
      <Screen>
        <ErrorBanner message={error} />
        {result != null ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="Perjalanan selesai"
            message={`Durasi perjalanan: ${formatDurationText(result)}. Data ini membantu prediksi berikutnya.`}
            actionLabel="Kembali ke Beranda"
            onAction={backHome}
          />
        ) : (
          <EmptyState
            icon="navigate-outline"
            title="Tidak ada perjalanan aktif"
            message="Mulai perjalanan dari Beranda saat kamu berangkat."
            actionLabel="Kembali ke Beranda"
            onAction={backHome}
          />
        )}
      </Screen>
    );
  }

  const elapsed = (now - (trip.startedAt || now)) / 1000;

  return (
    <Screen>
      <ErrorBanner message={error} />
      <Card style={styles.card}>
        <Text style={styles.kicker}>Sudah di jalan selama</Text>
        <Text style={[type.bigClock, styles.timer]} accessibilityLabel={`Sudah berjalan ${formatDurationText(elapsed)}`}>
          {formatElapsed(elapsed)}
        </Text>
        <Text style={styles.started}>Mulai pukul {formatClock(trip.startedAt)} WIB</Text>
        <View style={styles.divider} />
        <Text style={styles.route}>
          {placeName(favorites, trip.origin, trip.originName)} <Text style={styles.arrow}>→</Text> {placeName(favorites, trip.destination, trip.destinationName)}
        </Text>
        <View style={styles.chips}>
          <Chip icon={vehicleIcon(trip.vehicle)} label={vehicleLabel(trip.vehicle)} />
        </View>
      </Card>

      {isTripOverdue(trip, now) ? (
        <OverdueTripPrompt trip={trip} now={now} onResolved={backHome} style={styles.button} />
      ) : (
        <PrimaryButton title="Sampai" icon="flag-outline" onPress={finish} loading={finishing} style={styles.button} />
      )}
      <PrimaryButton
        title="Buka Google Maps lagi"
        icon="map-outline"
        variant="secondary"
        onPress={reopenMaps}
        style={styles.button}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.xl,
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  timer: {
    fontSize: 60,
    lineHeight: 72,
  },
  started: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  route: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.text,
  },
  arrow: {
    color: colors.primary,
  },
  chips: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  button: {
    marginTop: spacing.lg,
  },
});
