import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import LocationPicker, { locationLabel } from '../../components/LocationPicker';
import ErrorState, { ErrorBanner } from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import useSingleFlight from '../../hooks/useSingleFlight';
import ApiService, { errorMessage } from '../../services/ApiService';
import { formatClock } from '../../utils/time';
import { colors, fonts, radius, shadow, spacing } from '../../theme';

const KINDS = [
  { kind: 'traffic', title: 'Macet parah', subtitle: 'Lalu lintas tersendat atau berhenti', icon: 'car-sport-outline' },
  { kind: 'flood', title: 'Banjir/genangan', subtitle: 'Jalan tergenang dan sulit dilalui', icon: 'water-outline' },
];

const KIND_LABEL = { traffic: 'Macet parah', flood: 'Banjir/genangan' };

export default function ReportScreen({ navigation, route }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [places, setPlaces] = useState([]);
  const [location, setLocation] = useState(null);
  const [sending, setSending] = useState(null);
  const [sent, setSent] = useState(null);
  const [sendError, setSendError] = useState(null);
  const [nearby, setNearby] = useState(null);
  const [runSend] = useSingleFlight();
  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const items = await ApiService.getFavorites();
      setPlaces(items);
      setLocation((current) => {
        if (current) return current;
        return items.length ? { source: 'favorite', id: items[0].id, name: items[0].name, location: items[0].location } : null;
      });
      setError(null);
      setStatus('ready');
    } catch (e) {
      setPlaces([]);
      setNearby(null);
      setLocation((current) => (current && current.source === 'favorite' ? null : current));
      setError(errorMessage(e));
      setStatus('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const loadNearby = useCallback(async (point) => {
    if (!point) {
      setNearby(null);
      return;
    }
    try {
      const items = await ApiService.getConditions(point[0], point[1]);
      setNearby(items);
    } catch {
      setNearby(null);
    }
  }, []);

  const point = location ? location.location : null;

  useEffect(() => {
    loadNearby(point);
  }, [point && point[0], point && point[1], loadNearby]);

  const changeLocation = (value) => {
    setLocation(value);
    setSent(null);
    setSendError(null);
  };

  const send = (kind) => runSend(() => sendNow(kind));

  const sendNow = async (kind) => {
    if (!location) {
      setSendError('Pilih lokasi kejadian dulu.');
      return;
    }
    setSending(kind);
    setSendError(null);
    setSent(null);
    try {
      await ApiService.reportCondition(kind, location.location);
      setSent({ kind, place: locationLabel(location), at: new Date() });
      loadNearby(location.location);
    } catch (e) {
      setSendError(errorMessage(e));
    } finally {
      setSending(null);
    }
  };

  let body;
  if (status === 'loading') body = <LoadingState />;
  else if (status === 'error') body = <ErrorState message={error} onRetry={load} />;
  else {
    body = (
      <>
        <LocationPicker
          id="report"
          label="Lokasi kejadian"
          value={location}
          onChange={changeLocation}
          favorites={places}
          favoritesState={
            places.length === 0 ? (
              <Card style={styles.hint} onPress={() => navigation.navigate('Favorites')}>
                <Text style={styles.hintText}>Belum ada tempat favorit. Ketuk untuk menambah, atau pilih cara lain.</Text>
              </Card>
            ) : null
          }
          navigation={navigation}
          route={route}
        />
        {nearby ? (
          <Text style={styles.nearby}>
            {nearby.length
              ? `${nearby.length} laporan aktif di sekitar lokasi ini.`
              : 'Belum ada laporan aktif di sekitar lokasi ini.'}
          </Text>
        ) : null}

        {sent ? (
          <View style={styles.success} accessibilityRole="alert">
            <Ionicons name="checkmark-circle-outline" size={24} color={colors.info} />
            <Text style={styles.successText}>
              Laporan "{KIND_LABEL[sent.kind]}" di {sent.place} terkirim pukul {formatClock(sent.at)}. Terima kasih! Laporan berlaku selama 2 jam.
            </Text>
          </View>
        ) : null}
        <ErrorBanner message={sendError} style={styles.errorTop} />

        <SectionTitle>Apa yang terjadi?</SectionTitle>
        {KINDS.map((k) => (
          <Pressable
            key={k.kind}
            onPress={() => send(k.kind)}
            disabled={Boolean(sending)}
            accessibilityRole="button"
            accessibilityLabel={`Laporkan ${k.title}`}
            style={({ pressed }) => [styles.bigCard, pressed && styles.bigCardPressed, sending && sending !== k.kind && styles.dim]}
          >
            <View style={styles.bigIcon}>
              <Ionicons name={k.icon} size={34} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.bigTitle}>{k.title}</Text>
              <Text style={styles.bigSub}>{k.subtitle}</Text>
            </View>
            {sending === k.kind ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Ionicons name="send-outline" size={22} color={colors.primary} />
            )}
          </Pressable>
        ))}
      </>
    );
  }

  return (
    <Screen topInset title="Lapor" subtitle="Bantu pengguna lain dengan kondisi jalan terkini">
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  hintText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primary,
  },
  nearby: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
  },
  success: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.infoBg,
    borderRadius: radius.button,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  successText: {
    flex: 1,
    marginLeft: spacing.sm,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.info,
  },
  errorTop: {
    marginTop: spacing.lg,
    marginBottom: 0,
  },
  bigCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 110,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow,
  },
  bigCardPressed: {
    backgroundColor: colors.border,
  },
  dim: {
    opacity: 0.5,
  },
  bigIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.lg,
  },
  flex: {
    flex: 1,
  },
  bigTitle: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.text,
  },
  bigSub: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
  },
});
