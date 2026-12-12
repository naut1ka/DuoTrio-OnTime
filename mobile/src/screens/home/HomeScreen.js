import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import PrimaryButton from '../../components/PrimaryButton';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import ApiService, { errorMessage } from '../../services/ApiService';
import { formatClock, formatDate, nextOccurrence } from '../../utils/time';
import { openMaps, placeName, vehicleIcon, vehicleLabel } from '../../utils/places';
import { colors, fonts, radius, spacing, type } from '../../theme';

export const CONFIDENCE_LABEL = { high: 'Tinggi', medium: 'Sedang', low: 'Rendah' };

function pickNextPlan(plans) {
  const now = new Date();
  let best = null;
  for (const plan of plans) {
    const occ = nextOccurrence(plan, now);
    if (occ && (!best || occ.date < best.occurrence.date)) best = { plan, occurrence: occ };
  }
  return best;
}

export default function HomeScreen({ navigation }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [plans, setPlans] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [next, setNext] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [predictionStatus, setPredictionStatus] = useState('idle');
  const [predictionError, setPredictionError] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  const requestId = useRef(0);
  const hasData = useRef(false);

  const runPrediction = useCallback(async (target, id) => {
    setPredictionStatus('loading');
    setPredictionError(null);
    try {
      const data = await ApiService.predict({
        origin: target.plan.origin,
        destination: target.plan.destination,
        vehicle: target.plan.vehicle,
        targetArrival: target.occurrence.iso,
      });
      if (id !== requestId.current) return;
      if (!data || !Array.isArray(data.slots)) throw new Error('invalid');
      setPrediction(data);
      setPredictionStatus('ready');
    } catch (e) {
      if (id !== requestId.current) return;
      setPrediction(null);
      setPredictionError(errorMessage(e));
      setPredictionStatus('error');
    }
  }, []);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    if (!hasData.current) setStatus('loading');
    setError(null);
    ApiService.getActiveTrip().then((trip) => {
      if (id === requestId.current) setActiveTrip(trip);
    });
    try {
      const [planItems, favItems] = await Promise.all([
        ApiService.getPlans(),
        ApiService.getFavorites().catch(() => []),
      ]);
      if (id !== requestId.current) return;
      setPlans(planItems);
      setFavorites(favItems);
      hasData.current = true;
      if (planItems.length === 0) {
        setNext(null);
        setPrediction(null);
        setStatus('empty');
        return;
      }
      const picked = pickNextPlan(planItems);
      setNext(picked);
      setStatus('ready');
      if (picked) await runPrediction(picked, id);
      else {
        setPrediction(null);
        setPredictionStatus('idle');
      }
    } catch (e) {
      if (id !== requestId.current) return;
      setError(errorMessage(e));
      setStatus(hasData.current ? 'ready' : 'error');
    }
  }, [runPrediction]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const startTrip = async () => {
    if (!next) return;
    setStarting(true);
    try {
      const { origin, destination, vehicle } = next.plan;
      const trip = await ApiService.startTrip({ origin, destination, vehicle });
      setActiveTrip(trip);
      const opened = await openMaps(origin, destination, vehicle);
      if (!opened) Alert.alert('Google Maps', 'Tidak dapat membuka Google Maps di perangkat ini.');
      navigation.navigate('ActiveTrip');
    } catch (e) {
      Alert.alert('Gagal memulai perjalanan', errorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  const goToTripForm = () => navigation.navigate('TripForm');

  let body;
  if (status === 'loading') {
    body = <LoadingState skeleton rows={2} />;
  } else if (status === 'error') {
    body = <ErrorState message={error} onRetry={load} />;
  } else if (status === 'empty') {
    body = (
      <EmptyState
        icon="calendar-outline"
        title="Belum ada rencana perjalanan"
        message="Tambahkan rute rutin atau sekali jalan, lalu OnTime akan menghitung jam berangkatmu."
        actionLabel="Tambah Perjalanan"
        onAction={goToTripForm}
      />
    );
  } else if (!next) {
    body = (
      <EmptyState
        icon="hourglass-outline"
        title="Tidak ada perjalanan dalam 7 hari ke depan"
        message={`Kamu punya ${plans.length} rencana, tetapi belum ada yang jatuh dalam seminggu ini.`}
        actionLabel="Tambah Perjalanan"
        onAction={goToTripForm}
      />
    );
  } else {
    body = (
      <PredictionCard
        next={next}
        favorites={favorites}
        prediction={prediction}
        predictionStatus={predictionStatus}
        predictionError={predictionError}
        onRetry={() => runPrediction(next, requestId.current)}
        onDetail={() =>
          navigation.navigate('PredictionDetail', {
            prediction,
            originName: placeName(favorites, next.plan.origin),
            destinationName: placeName(favorites, next.plan.destination),
          })
        }
        onStart={startTrip}
        starting={starting}
        disableStart={Boolean(activeTrip)}
      />
    );
  }

  return (
    <Screen
      topInset
      title="Beranda"
      subtitle="Jam berangkat untuk perjalanan berikutnya"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      {activeTrip ? (
        <Pressable
          onPress={() => navigation.navigate('ActiveTrip')}
          style={({ pressed }) => [styles.banner, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="navigate" size={22} color={colors.onPrimary} />
          <View style={styles.bannerTextWrap}>
            <Text style={styles.bannerTitle}>Perjalanan sedang berlangsung</Text>
            <Text style={styles.bannerSub}>Ketuk untuk melihat atau menandai sampai</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.onPrimary} />
        </Pressable>
      ) : null}
      <PrimaryButton
        title="Rencanakan perjalanan"
        icon="navigate-outline"
        onPress={() => navigation.navigate('PlanTrip')}
        style={styles.planButton}
      />
      {error && status === 'ready' ? (
        <Text style={styles.staleNote}>Gagal memperbarui: {error}</Text>
      ) : null}
      {body}
    </Screen>
  );
}

function PredictionCard({
  next,
  favorites,
  prediction,
  predictionStatus,
  predictionError,
  onRetry,
  onDetail,
  onStart,
  starting,
  disableStart,
}) {
  const { plan, occurrence } = next;
  const latest = prediction ? prediction.latestSafe : null;
  const fastest = prediction ? prediction.fastest : null;

  return (
    <Card style={styles.card}>
      <View style={styles.routeRow}>
        <Text style={styles.routeText} numberOfLines={2}>
          {placeName(favorites, plan.origin)}
          <Text style={styles.arrow}>  →  </Text>
          {placeName(favorites, plan.destination)}
        </Text>
      </View>
      <View style={styles.metaRow}>
        <Chip icon={vehicleIcon(plan.vehicle)} label={vehicleLabel(plan.vehicle)} />
        <Chip icon="flag-outline" label={`Tiba ${formatClock(occurrence.date)}`} />
      </View>
      <Text style={styles.dateText}>{formatDate(occurrence.date)}</Text>

      <View style={styles.divider} />

      {predictionStatus === 'loading' ? (
        <LoadingState message="Menghitung jam berangkat…" style={styles.inlineLoading} />
      ) : predictionStatus === 'error' ? (
        <ErrorState message={predictionError} onRetry={onRetry} style={styles.inlineError} />
      ) : prediction ? (
        <>
          {latest ? (
            <>
              <Text style={styles.kicker}>Berangkat paling lambat</Text>
              <Text style={type.bigClock} accessibilityLabel={`Berangkat paling lambat pukul ${formatClock(latest.departure)}`}>
                {formatClock(latest.departure)}
              </Text>
              <Text style={styles.subtle}>
                Perkiraan {latest.durationMinutes} mnt di jalan, sudah termasuk cadangan {prediction.bufferMinutes ?? 5} menit
              </Text>
              <View style={styles.metaRow}>
                <Chip
                  icon="shield-checkmark-outline"
                  label={`Keyakinan ${CONFIDENCE_LABEL[latest.confidence] || '-'}`}
                />
                {latest.weatherAvailable === false ? (
                  <Chip tone="info" icon="cloud-offline-outline" label="Data cuaca tidak tersedia" />
                ) : (
                  <Chip tone="info" icon="partly-sunny-outline" label="Cuaca diperhitungkan" />
                )}
              </View>
            </>
          ) : (
            <View style={styles.tooLate}>
              <Ionicons name="alert-circle-outline" size={22} color={colors.danger} />
              <Text style={styles.tooLateText}>Target terlalu dekat, tidak ada jam berangkat yang memenuhi</Text>
            </View>
          )}

          {fastest ? (
            <Pressable onPress={onDetail} style={({ pressed }) => [styles.fastest, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Ionicons name="flash-outline" size={20} color={colors.info} />
              <Text style={styles.fastestText}>
                Tercepat di jalan: {formatClock(fastest.departure)} · {fastest.durationMinutes} mnt
              </Text>
              <Ionicons name="chevron-forward" size={20} color={colors.info} />
            </Pressable>
          ) : prediction.slots.length > 0 ? (
            <Pressable onPress={onDetail} style={styles.fastest} accessibilityRole="button">
              <Text style={styles.fastestText}>Lihat semua slot keberangkatan</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.info} />
            </Pressable>
          ) : null}
        </>
      ) : null}

      <PrimaryButton
        title={disableStart ? 'Perjalanan sedang berlangsung' : 'Mulai Perjalanan'}
        icon="navigate"
        onPress={onStart}
        loading={starting}
        disabled={disableStart}
        style={styles.startButton}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  planButton: {
    marginBottom: spacing.lg,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  bannerTextWrap: {
    flex: 1,
    marginHorizontal: spacing.md,
  },
  bannerTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: colors.onPrimary,
  },
  bannerSub: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.onPrimary,
    opacity: 0.85,
  },
  staleNote: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.danger,
    marginBottom: spacing.md,
  },
  card: {
    padding: spacing.xl,
  },
  routeRow: {
    marginBottom: spacing.md,
  },
  routeText: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.text,
  },
  arrow: {
    color: colors.primary,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  dateText: {
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  subtle: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  tooLate: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerBg,
    borderRadius: radius.button,
    padding: spacing.md,
  },
  tooLateText: {
    flex: 1,
    marginLeft: spacing.sm,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.danger,
  },
  fastest: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.infoBg,
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  fastestText: {
    flex: 1,
    marginHorizontal: spacing.sm,
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.info,
    fontVariant: ['tabular-nums'],
  },
  inlineLoading: {
    paddingVertical: spacing.xl,
  },
  inlineError: {
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  startButton: {
    marginTop: spacing.xl,
  },
});
