import { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import LoadingState from '../../components/LoadingState';
import NoticeBanner from '../../components/NoticeBanner';
import RequestError from '../../components/RequestError';
import CachedNotice from '../../components/CachedNotice';
import useCachedRequest from '../../hooks/useCachedRequest';
import ApiService from '../../services/ApiService';
import { cacheKey } from '../../services/cache';
import { etaLabel } from '../../services/mappers';
import { formatDistance, vehicleIcon, vehicleLabel } from '../../utils/places';
import { formatClock, formatDate } from '../../utils/time';
import { colors, fonts, spacing, type } from '../../theme';

export default function TripOptionsScreen({ navigation, route }) {
  const { origin, originLabel, vehicle, targetArrival, destination } = route.params;
  const trip = useCachedRequest();

  const load = useCallback(() => {
    const body = { origin, destination: destination.location, vehicle, targetArrival, stopRadiusM: 800 };
    trip.run(cacheKey('trip-options', body), () => ApiService.getTripOptions(body), {
      maxAgeMs: 6 * 60 * 60 * 1000,
      usable: () => Date.parse(targetArrival) > Date.now(),
    });
  }, [origin, destination, vehicle, targetArrival, trip.run]);

  useEffect(() => {
    load();
  }, [load]);

  const data = trip.result ? trip.result.data : null;

  return (
    <Screen>
      <View style={styles.summary}>
        <Text style={styles.route}>
          {originLabel} <Text style={styles.arrow}>→</Text> {destination.name}
        </Text>
        <Text style={styles.target}>
          Target tiba {formatClock(targetArrival)} WIB · {formatDate(targetArrival)}
        </Text>
      </View>

      {trip.loading ? <LoadingState skeleton rows={2} /> : null}
      {trip.status === 'error' ? <RequestError error={trip.error} onRetry={load} /> : null}
      <CachedNotice result={trip.result} onRetry={load} />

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
          {slot.source === 'walking_estimate' ? (
            <Chip label="Estimasi dari jarak garis lurus" icon="information-circle-outline" style={styles.chipTop} />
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
        <NoticeBanner icon="archive-outline" message="Data halte dan rute berasal dari cache layanan integrasi." />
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
        <Ionicons name="bus" size={20} color={colors.primary} />
        <Text style={styles.cardTitle}>{option.routeName}</Text>
      </View>
      <Text style={type.body}>Naik di {option.boardingStop.name}</Text>
      <Text style={type.body}>Turun di {option.alightingStop.name}</Text>
      <Text style={styles.meta}>Jarak jalan kaki total ±{formatDistance(option.accessDistanceM)}</Text>
      <Chip
        label={etaLabel(option.etaMinutes)}
        icon="time-outline"
        tone={option.hasEta ? 'info' : 'primary'}
        style={styles.chipTop}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  summary: {
    marginBottom: spacing.lg,
  },
  route: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.text,
  },
  arrow: {
    color: colors.primary,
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
  hint: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
});
