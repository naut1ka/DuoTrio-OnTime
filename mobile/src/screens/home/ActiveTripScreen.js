import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import PrimaryButton from '../../components/PrimaryButton';
import EmptyState from '../../components/EmptyState';
import LoadingState from '../../components/LoadingState';
import { ErrorBanner } from '../../components/ErrorState';
import ApiService, { ApiError, errorMessage } from '../../services/ApiService';
import { formatClock, formatDurationText, formatElapsed } from '../../utils/time';
import { openMaps, placeName, vehicleIcon, vehicleLabel } from '../../utils/places';
import { colors, fonts, spacing, type } from '../../theme';

export default function ActiveTripScreen({ navigation }) {
  const [trip, setTrip] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const stored = await ApiService.getActiveTrip();
        if (!active) return;
        setTrip(stored);
        setLoading(false);
        try {
          const favs = await ApiService.getFavorites();
          if (active) setFavorites(favs);
        } catch {
          return;
        }
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    if (!trip) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [trip]);

  const backHome = () => navigation.popToTop();

  const finish = async () => {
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
          {placeName(favorites, trip.origin)} <Text style={styles.arrow}>→</Text> {placeName(favorites, trip.destination)}
        </Text>
        <View style={styles.chips}>
          <Chip icon={vehicleIcon(trip.vehicle)} label={vehicleLabel(trip.vehicle)} />
        </View>
      </Card>

      <PrimaryButton title="Sampai" icon="flag" onPress={finish} loading={finishing} style={styles.button} />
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
    fontFamily: fonts.serif,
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
