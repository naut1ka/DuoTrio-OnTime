import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import TextField from './TextField';
import PrimaryButton from './PrimaryButton';
import { ErrorBanner } from './ErrorState';
import ApiService, { errorMessage } from '../services/ApiService';
import { elapsedHours, overdueResultMessage, resolveArrivalTime } from '../utils/tripLimit';
import { formatClock } from '../utils/time';
import { colors, fonts, radius, spacing } from '../theme';

export default function OverdueTripPrompt({ trip, now = Date.now(), onResolved, style }) {
  const [askTime, setAskTime] = useState(false);
  const [time, setTime] = useState('');
  const [timeError, setTimeError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const inFlight = useRef(false);

  const finish = async (kind, options) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    setError(null);
    try {
      const result = await ApiService.resolveOverdueTrip(trip, options);
      Alert.alert('Perjalanan', overdueResultMessage(result));
      if (onResolved) onResolved(result);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    } finally {
      inFlight.current = false;
    }
  };

  const confirmArrival = () => {
    const current = Date.now();
    const { date, error: invalid } = resolveArrivalTime(time, trip.startedAt, current);
    setTimeError(invalid);
    if (!date) return;
    finish('arrived', { arrivedAt: date.getTime(), now: current });
  };

  return (
    <View style={[styles.card, style]} accessibilityRole="alert">
      <View style={styles.row}>
        <Ionicons name="time-outline" size={22} color={colors.danger} style={styles.icon} />
        <Text style={styles.title}>Perjalanan ini sudah berjalan {elapsedHours(trip, now)} jam. Sudah sampai?</Text>
      </View>
      <Text style={styles.body}>Dimulai pukul {formatClock(trip.startedAt)} WIB. Durasi selama ini tidak dikirim otomatis.</Text>
      <ErrorBanner message={error} style={styles.gap} />
      {askTime ? (
        <>
          <TextField
            label="Jam tiba sebenarnya (WIB)"
            value={time}
            onChangeText={(t) => {
              setTime(t);
              setTimeError(null);
            }}
            placeholder={formatClock(now).replace('.', ':')}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={timeError}
            hint={`Antara ${formatClock(trip.startedAt)} dan sekarang, format HH:MM`}
            style={styles.gap}
          />
          <PrimaryButton title="Simpan jam tiba" icon="flag-outline" compact onPress={confirmArrival} loading={busy === 'arrived'} disabled={Boolean(busy)} />
        </>
      ) : (
        <PrimaryButton title="Sudah sampai jam…" icon="flag-outline" compact onPress={() => setAskTime(true)} disabled={Boolean(busy)} style={styles.gap} />
      )}
      <PrimaryButton
        title="Batalkan, jangan simpan"
        icon="close-outline"
        variant="secondary"
        compact
        onPress={() => finish('cancel', {})}
        loading={busy === 'cancel'}
        disabled={Boolean(busy)}
        style={styles.gap}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  icon: {
    marginRight: spacing.sm,
    marginTop: 2,
  },
  title: {
    flex: 1,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: colors.danger,
  },
  body: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.text,
  },
  gap: {
    marginTop: spacing.md,
  },
});
