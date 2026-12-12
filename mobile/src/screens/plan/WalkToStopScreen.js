import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import LoadingState from '../../components/LoadingState';
import RequestError from '../../components/RequestError';
import CachedNotice from '../../components/CachedNotice';
import useCachedRequest from '../../hooks/useCachedRequest';
import ApiService from '../../services/ApiService';
import { cacheKey } from '../../services/cache';
import { etaLabel } from '../../services/mappers';
import { formatDistance } from '../../utils/places';
import { defaultArrivalInputs, formatClock, formatDate } from '../../utils/time';
import { validateArrival } from '../../utils/validation';
import { colors, fonts, spacing, type } from '../../theme';

export default function WalkToStopScreen({ route }) {
  const { option, origin } = route.params;
  const [arrival, setArrival] = useState(() => defaultArrivalInputs(15));
  const [errors, setErrors] = useState({});
  const walk = useCachedRequest();

  const update = (patch, field) => {
    setArrival((a) => ({ ...a, ...patch }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    walk.reset();
  };

  const calculate = useCallback(() => {
    const { errors: found, iso } = validateArrival(arrival);
    setErrors(found);
    if (!iso) return;
    const body = { origin, boardingStopLocation: option.boardingStop.location, targetArrival: iso };
    walk.run(cacheKey('walk', body), () => ApiService.predictWalkToStop(body), {
      maxAgeMs: 6 * 60 * 60 * 1000,
      usable: () => Date.parse(iso) > Date.now(),
    });
  }, [arrival, origin, option, walk.run]);

  const slot = walk.result ? walk.result.data.latestSafe : null;
  const buffer = walk.result ? walk.result.data.bufferMinutes : null;

  return (
    <Screen footer={<PrimaryButton title="Hitung waktu jalan" icon="walk" onPress={calculate} loading={walk.loading} />}>
      <Card style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="bus" size={20} color={colors.primary} />
          <Text style={styles.cardTitle}>{option.routeName}</Text>
        </View>
        <Text style={type.body}>Naik di {option.boardingStop.name}</Text>
        <Text style={type.body}>Turun di {option.alightingStop.name}</Text>
        <Text style={styles.meta}>Jarak jalan kaki total ±{formatDistance(option.accessDistanceM)}</Text>
        <Chip label={etaLabel(option.etaMinutes)} icon="time-outline" tone={option.hasEta ? 'info' : 'primary'} style={styles.chipTop} />
        <Text style={styles.note}>
          ETA berlaku saat data diminta. Waktu di dalam bus dan jam tiba di tujuan belum tersedia.
        </Text>
      </Card>

      <SectionTitle>Jam tiba di halte (WIB)</SectionTitle>
      <TextField
        label="Tanggal"
        value={arrival.date}
        onChangeText={(t) => update({ date: t }, 'date')}
        placeholder="2026-12-10"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={errors.date}
      />
      <TextField
        label="Jam"
        value={arrival.time}
        onChangeText={(t) => update({ time: t }, 'time')}
        placeholder="07:00"
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        error={errors.time}
        hint="Format 24 jam HH:MM"
      />

      {walk.loading ? <LoadingState message="Menghitung waktu jalan…" /> : null}
      {walk.status === 'error' ? <RequestError error={walk.error} onRetry={calculate} /> : null}
      <CachedNotice result={walk.result} onRetry={calculate} />

      {walk.result ? (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="walk" size={20} color={colors.primary} />
            <Text style={styles.cardTitle}>Jalan kaki ke {option.boardingStop.name}</Text>
          </View>
          {slot ? (
            <>
              <Text style={type.label}>Mulai jalan paling lambat</Text>
              <Text style={styles.clock}>{formatClock(slot.departure)} WIB</Text>
              <Text style={type.bodySecondary}>
                {formatDate(slot.departure)} · durasi ±{slot.durationMinutes} mnt
                {buffer != null ? `, sudah termasuk cadangan ${buffer} menit` : ''}
              </Text>
              {slot.source === 'walking_estimate' ? (
                <Chip label="Estimasi dari jarak garis lurus" icon="information-circle-outline" style={styles.chipTop} />
              ) : null}
            </>
          ) : (
            <Text style={type.body}>Waktunya terlalu sempit untuk sampai di halte. Ubah jam tiba di halte.</Text>
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  note: {
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
  chipTop: {
    marginTop: spacing.md,
  },
});
