import { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import InfoBadge from '../../components/InfoBadge';
import LoadingState from '../../components/LoadingState';
import NoticeBanner from '../../components/NoticeBanner';
import RequestError from '../../components/RequestError';
import PrimaryButton from '../../components/PrimaryButton';
import useRequest from '../../hooks/useRequest';
import useStartTrip from '../../hooks/useStartTrip';
import useActiveTrip from '../../hooks/useActiveTrip';
import useNearbyReports from '../../hooks/useNearbyReports';
import ReportWarning, { reportWarningText } from '../../components/ReportWarning';
import ApiService from '../../services/ApiService';
import { etaLabel } from '../../services/mappers';
import { distanceMeters, formatDistance, vehicleIcon, vehicleLabel } from '../../utils/places';
import { expectedMinutesFrom } from '../../utils/tripLimit';
import { formatClock, formatDate } from '../../utils/time';
import { estimateNote, sourceChipLabel } from '../../utils/departures';
import { colors, fonts, spacing, type } from '../../theme';

export default function TripOptionsScreen({ navigation, route }) {
  const { origin, originLabel, vehicle, targetArrival, destination, fromTripForm } = route.params;

  const saveAsRoutine = () =>
    navigation.navigate('TripForm', {
      prefill: {
        origin: { name: originLabel, location: origin },
        destination: { name: destination.name, location: destination.location },
        vehicle,
        targetArrival,
      },
    });
  const trip = useRequest();
  const startFlow = useStartTrip(navigation);
  const active = useActiveTrip();
  const direct = useRequest();
  const nearby = useNearbyReports(origin, destination.location);
  const names = { originName: originLabel, destinationName: destination.name };

  const load = useCallback(() => {
    const body = { origin, destination: destination.location, vehicle, targetArrival, stopRadiusM: 800 };
    trip.run(() => ApiService.getTripOptions(body));
  }, [origin, destination, vehicle, targetArrival, trip.run]);

  const loadDirect = useCallback(() => {
    const body = { origin, destination: destination.location, vehicle, targetArrival };
    direct.run(() => ApiService.predictDirect(body));
  }, [origin, destination, vehicle, targetArrival, direct.run]);

  useEffect(() => {
    load();
  }, [load]);

  const unavailable = trip.status === 'error' && trip.error && trip.error.status === 503;

  useEffect(() => {
    if (unavailable) loadDirect();
    else direct.reset();
  }, [unavailable, loadDirect, direct.reset]);

  const data = trip.data;
  const partial = unavailable ? direct.data : null;
  const prediction = data ? data.prediction : partial;

  const startTrip = () =>
    startFlow.start(
      {
        origin,
        destination: destination.location,
        vehicle,
        expectedMinutes: expectedMinutesFrom(prediction),
        originName: originLabel,
        destinationName: destination.name,
      },
      { warning: reportWarningText(nearby, names) },
    );

  const warning = <ReportWarning nearby={nearby} {...names} style={styles.warning} />;

  const footer = fromTripForm ? null : (
    <View style={styles.actions}>
      {warning}
      <PrimaryButton
        title={active.trip ? 'Perjalanan sedang berlangsung' : 'Mulai Perjalanan'}
        icon="navigate-outline"
        onPress={startTrip}
        loading={startFlow.starting}
        disabled={Boolean(active.trip)}
      />
      <PrimaryButton
        title="Simpan ke Rute Saya"
        icon="repeat-outline"
        variant="secondary"
        compact
        onPress={saveAsRoutine}
      />
    </View>
  );

  return (
    <Screen footer={footer}>
      <View style={styles.summary}>
        <Text style={styles.route}>
          {originLabel} <Text style={styles.arrow}>→</Text> {destination.name}
        </Text>
        <Text style={styles.target}>
          Target tiba {formatClock(targetArrival)} WIB · {formatDate(targetArrival)}
        </Text>
        {vehicle === 'walk' ? (
          <Text style={styles.meta}>Jarak garis lurus ±{formatDistance(distanceMeters(origin, destination.location))}</Text>
        ) : null}
        {fromTripForm ? <ReportWarning nearby={nearby} {...names} /> : null}
      </View>

      {trip.loading ? <LoadingState skeleton rows={2} /> : null}
      {trip.status === 'error' && !partial && !(unavailable && direct.loading) ? <RequestError error={trip.error} onRetry={load} /> : null}

      {unavailable && direct.loading ? <LoadingState skeleton rows={1} /> : null}
      {partial ? (
        <>
          <NoticeBanner
            icon="cloud-offline-outline"
            title="Sebagian layanan sedang tidak tersedia"
            message="Layanan integrasi membalas 503, jadi opsi bus Bis.In belum bisa ditampilkan. Prediksi perjalanan langsung dari server OnTime tetap tersedia."
            actionLabel="Coba lagi"
            onAction={load}
          />
          <DirectCard prediction={partial} vehicle={vehicle} />
        </>
      ) : null}

      {data ? (
        <>
          <DirectCard prediction={data.prediction} vehicle={vehicle} />
          <SectionTitle>Alternatif bus</SectionTitle>
          <BusSourceNotice data={data} />
          {data.busOptions.map((option) => (
            <BusCard
              key={`${option.routeId}-${option.boardingStop.name}`}
              option={option}
              onPress={() =>
                navigation.navigate('WalkToStop', { option, origin, originLabel, destination, targetArrival })
              }
            />
          ))}
          {data.hasBusOptions ? (
            <Text style={styles.hint}>Ketuk opsi bus untuk menghitung kapan mulai jalan ke halte naik.</Text>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function DirectCard({ prediction, vehicle }) {
  const slot = prediction.latestSafe;
  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <Ionicons name={vehicleIcon(vehicle)} size={20} color={colors.primary} />
        <Text style={styles.cardTitle}>Langsung · {vehicleLabel(vehicle)}</Text>
      </View>
      {slot ? (
        <>
          <Text style={type.label}>Berangkat paling lambat</Text>
          <Text style={styles.clock}>{formatClock(slot.departure)} WIB</Text>
          <Text style={type.bodySecondary}>
            Perkiraan {slot.durationMinutes} mnt di jalan
            {prediction.bufferMinutes != null ? `, sudah termasuk cadangan ${prediction.bufferMinutes} menit` : ''}
          </Text>
          {sourceChipLabel(slot.source) ? (
            <>
              <InfoBadge tone="info" label={sourceChipLabel(slot.source)} icon="analytics-outline" style={styles.chipTop} />
              <Text style={[type.small, styles.chipNote]}>{estimateNote(prediction)}</Text>
            </>
          ) : null}
        </>
      ) : (
        <Text style={type.body}>
          Belum ada waktu berangkat yang memenuhi target. Coba target tiba yang lebih longgar.
        </Text>
      )}
    </Card>
  );
}

function BusSourceNotice({ data }) {
  const { bisin, eta } = data.sources;
  if (bisin === 'unavailable') {
    return (
      <NoticeBanner
        icon="bus-outline"
        title="Data bus sementara tidak tersedia"
        message="Prediksi perjalanan langsung di atas tetap bisa dipakai."
      />
    );
  }
  return (
    <>
      {bisin === 'cached' ? (
        <NoticeBanner icon="bus-outline" message="Data halte dan rute dari layanan integrasi (Bis.In)." />
      ) : null}
      {!data.hasBusOptions ? (
        <NoticeBanner icon="bus-outline" message="Belum ditemukan opsi bus yang cocok untuk rute ini." />
      ) : null}
      {data.hasBusOptions && eta === 'unavailable' ? (
        <NoticeBanner icon="time-outline" message="Estimasi kedatangan bus sedang tidak tersedia. Rute dan halte tetap ditampilkan." />
      ) : null}
    </>
  );
}

function BusCard({ option, onPress }) {
  return (
    <Card style={styles.card} onPress={onPress} accessibilityLabel={`Pilih bus ${option.routeName}`}>
      <View style={styles.cardHeader}>
        <Ionicons name="bus-outline" size={20} color={colors.primary} />
        <Text style={styles.cardTitle}>{option.routeName}</Text>
      </View>
      <Text style={type.body}>Naik di {option.boardingStop.name}</Text>
      <Text style={type.body}>Turun di {option.alightingStop.name}</Text>
      <Text style={styles.meta}>Jarak jalan kaki total ±{formatDistance(option.accessDistanceM)}</Text>
      <InfoBadge
        label={etaLabel(option.etaMinutes)}
        icon="time-outline"
        tone={option.hasEta ? 'info' : 'neutral'}
        style={styles.chipTop}
        testID="bus-eta-badge"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  summary: {
    marginBottom: spacing.lg,
  },
  route: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  arrow: {
    color: colors.primary,
  },
  warning: {
    marginTop: 0,
  },
  actions: {
    gap: spacing.sm,
  },
  target: {
    marginTop: spacing.xs,
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.textSecondary,
  },
  card: {
    marginBottom: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontFamily: fonts.sansBold,
    fontSize: 18,
    color: colors.text,
  },
  clock: {
    fontFamily: fonts.serif,
    fontSize: 44,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  meta: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
  },
  chipTop: {
    marginTop: spacing.md,
  },
  chipNote: {
    marginTop: spacing.xs,
  },
  hint: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
});
