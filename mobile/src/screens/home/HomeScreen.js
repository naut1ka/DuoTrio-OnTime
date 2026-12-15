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
import OverdueTripBanner from '../../components/OverdueTripBanner';
import useSingleFlight from '../../hooks/useSingleFlight';
import ApiService, { ApiError, errorMessage } from '../../services/ApiService';
import { expectedMinutesFrom } from '../../utils/tripLimit';
import { formatClock, formatDate } from '../../utils/time';
import { chooseHomePlan } from '../../utils/plans';
import PlanSwitcher from '../../components/PlanSwitcher';
import { needsPlaceName, openMaps, placeName, vehicleIcon, vehicleLabel } from '../../utils/places';
import usePlaceNames from '../../hooks/usePlaceNames';
import { colors, fonts, radius, spacing, type } from '../../theme';

export const CONFIDENCE_LABEL = { high: 'Tinggi', medium: 'Sedang', low: 'Rendah' };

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
  const [homePlanId, setHomePlanId] = useState(null);
  const [homeMode, setHomeMode] = useState('auto');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [runStart] = useSingleFlight();
  const requestId = useRef(0);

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

  const load = useCallback(async ({ quiet = false } = {}) => {
    const id = ++requestId.current;
    if (!quiet) setStatus('loading');
    setError(null);
    try {
      const [planItems, favItems, preferredId, storedTrip] = await Promise.all([
        ApiService.getPlans(),
        ApiService.getFavorites().catch(() => []),
        ApiService.getHomePlanId(),
        ApiService.getActiveTrip(),
      ]);
      if (id !== requestId.current) return;
      const choice = chooseHomePlan(planItems, preferredId);
      if (choice.missing) await ApiService.setHomePlanId(null);
      if (id !== requestId.current) return;
      setPlans(planItems);
      setFavorites(favItems);
      setHomePlanId(choice.missing ? null : preferredId);
      setHomeMode(choice.mode);
      setActiveTrip(storedTrip);
      if (planItems.length === 0) {
        setNext(null);
        setPrediction(null);
        setStatus('empty');
        return;
      }
      const picked = choice.next;
      setNext(picked);
      setStatus('ready');
      if (picked) await runPrediction(picked, id);
      else {
        setPrediction(null);
        setPredictionStatus('idle');
      }
    } catch (e) {
      if (id !== requestId.current) return;
      setPlans([]);
      setFavorites([]);
      setNext(null);
      setPrediction(null);
      setPredictionStatus('idle');
      setActiveTrip(null);
      setError(errorMessage(e));
      setStatus('error');
    }
  }, [runPrediction]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load({ quiet: true });
    setRefreshing(false);
  };

  const unnamed = plans
    .flatMap((p) => [[p.origin, p.originName], [p.destination, p.destinationName]])
    .filter(([point, label]) => needsPlaceName(favorites, point, label))
    .map(([point]) => point);
  const lookedUp = usePlaceNames(unnamed);
  const nameOf = (point, label) => placeName(favorites, point, label, lookedUp(point));

  const chooseTrip = async (planId) => {
    setSwitcherOpen(false);
    const id = ++requestId.current;
    await ApiService.setHomePlanId(planId);
    if (id !== requestId.current) return;
    const choice = chooseHomePlan(plans, planId);
    setHomePlanId(planId == null ? null : String(planId));
    setHomeMode(choice.mode);
    setNext(choice.next);
    setPrediction(null);
    if (choice.next) await runPrediction(choice.next, id);
    else setPredictionStatus('idle');
  };

  const startTrip = () => runStart(startTripNow);

  const startTripNow = async () => {
    if (!next) return;
    setStarting(true);
    const { origin, destination, vehicle } = next.plan;
    try {
      const trip = await ApiService.startTrip({
        origin,
        destination,
        vehicle,
        expectedMinutes: expectedMinutesFrom(prediction),
        originName: nameOf(origin, next.plan.originName),
        destinationName: nameOf(destination, next.plan.destinationName),
      });
      setActiveTrip(trip);
      const opened = await openMaps(origin, destination, vehicle);
      if (!opened) Alert.alert('Google Maps', 'Tidak dapat membuka Google Maps di perangkat ini.');
      navigation.navigate('ActiveTrip');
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
                  await startTrip();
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
        title="Belum ada rute rutin"
        message="Tambahkan rute yang sering kamu tempuh, lalu OnTime akan menghitung jam berangkatmu."
        actionLabel="Tambah Rute Rutin"
        onAction={goToTripForm}
      />
    );
  } else if (!next) {
    body = (
      <EmptyState
        icon="hourglass-outline"
        title="Tidak ada rute rutin dalam 7 hari ke depan"
        message={`Kamu punya ${plans.length} rute rutin, tetapi belum ada yang jatuh dalam seminggu ini.`}
        actionLabel="Tambah Rute Rutin"
        onAction={goToTripForm}
      />
    );
  } else {
    body = (
      <PredictionCard
        next={next}
        nameOf={nameOf}
        prediction={prediction}
        predictionStatus={predictionStatus}
        predictionError={predictionError}
        onRetry={() => runPrediction(next, requestId.current)}
        onDetail={() =>
          navigation.navigate('PredictionDetail', {
            prediction,
            originName: nameOf(next.plan.origin, next.plan.originName),
            destinationName: nameOf(next.plan.destination, next.plan.destinationName),
          })
        }
        onStart={startTrip}
        homeMode={homeMode}
        onSwitch={() => setSwitcherOpen(true)}
        starting={starting}
        disableStart={Boolean(activeTrip)}
      />
    );
  }

  return (
    <Screen
      topInset
      title="Beranda"
      subtitle="Jam berangkat untuk rute rutin berikutnya"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      {activeTrip && status !== 'loading' ? (
        <Pressable
          onPress={() => navigation.navigate('ActiveTrip')}
          style={({ pressed }) => [styles.banner, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="navigate-outline" size={22} color={colors.onPrimary} />
          <View style={styles.bannerTextWrap}>
            <Text style={styles.bannerTitle}>Perjalanan sedang berlangsung</Text>
            <Text style={styles.bannerSub}>Ketuk untuk melihat atau menandai sampai</Text>
          </View>
          <Ionicons name="chevron-forward-outline" size={22} color={colors.onPrimary} />
        </Pressable>
      ) : null}
      <OverdueTripBanner onResolved={load} />
      <PrimaryButton
        title="Jelajah Tempat"
        icon="compass-outline"
        onPress={() => navigation.navigate('PlanTrip')}
        style={styles.planButton}
      />
      {body}
      <PlanSwitcher
        visible={switcherOpen}
        plans={plans}
        selectedId={homeMode === 'auto' ? null : homePlanId}
        nameOf={nameOf}
        onSelect={chooseTrip}
        onClose={() => setSwitcherOpen(false)}
      />
    </Screen>
  );
}

function PredictionCard({
  next,
  nameOf,
  prediction,
  predictionStatus,
  predictionError,
  onRetry,
  onDetail,
  onStart,
  homeMode,
  onSwitch,
  starting,
  disableStart,
}) {
  const { plan, occurrence } = next;
  const latest = prediction ? prediction.latestSafe : null;
  const fastest = prediction ? prediction.fastest : null;

  return (
    <Card style={styles.card}>
      <View style={styles.pickRow}>
        <Text style={styles.pickLabel}>{homeMode === 'manual' ? 'Pilihanmu' : 'Terdekat'}</Text>
        <PrimaryButton title="Ganti" icon="swap-horizontal-outline" variant="secondary" compact onPress={onSwitch} />
      </View>
      {homeMode === 'unavailable' ? (
        <Text style={styles.pickNote}>Rute pilihanmu tidak punya jadwal dalam 7 hari ke depan, jadi yang terdekat ditampilkan.</Text>
      ) : null}
      <View style={styles.routeRow}>
        <Text style={styles.routeText} numberOfLines={2}>
          {nameOf(plan.origin, plan.originName)}
          <Text style={styles.arrow}>  →  </Text>
          {nameOf(plan.destination, plan.destinationName)}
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
              <Ionicons name="chevron-forward-outline" size={20} color={colors.info} />
            </Pressable>
          ) : prediction.slots.length > 0 ? (
            <Pressable onPress={onDetail} style={styles.fastest} accessibilityRole="button">
              <Text style={styles.fastestText}>Lihat semua slot keberangkatan</Text>
              <Ionicons name="chevron-forward-outline" size={20} color={colors.info} />
            </Pressable>
          ) : null}
        </>
      ) : null}

      <PrimaryButton
        title={disableStart ? 'Perjalanan sedang berlangsung' : 'Mulai Perjalanan'}
        icon="navigate-outline"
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
  card: {
    padding: spacing.xl,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  pickLabel: {
    flex: 1,
    marginRight: spacing.md,
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: colors.textSecondary,
  },
  pickNote: {
    marginBottom: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
  routeRow: {
    marginBottom: spacing.md,
  },
  routeText: {
    fontFamily: fonts.display,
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
