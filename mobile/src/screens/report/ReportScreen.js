import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Chip from '../../components/Chip';
import EmptyState from '../../components/EmptyState';
import ErrorState, { ErrorBanner } from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import ApiService, { errorMessage } from '../../services/ApiService';
import { formatClock } from '../../utils/time';
import { colors, fonts, radius, shadow, spacing } from '../../theme';

const KINDS = [
  { kind: 'traffic', title: 'Macet parah', subtitle: 'Lalu lintas tersendat atau berhenti', icon: 'car-sport' },
  { kind: 'flood', title: 'Banjir/genangan', subtitle: 'Jalan tergenang dan sulit dilalui', icon: 'water' },
];

const KIND_LABEL = { traffic: 'Macet parah', flood: 'Banjir/genangan' };

export default function ReportScreen({ navigation }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [places, setPlaces] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [sending, setSending] = useState(null);
  const [sent, setSent] = useState(null);
  const [sendError, setSendError] = useState(null);
  const [nearby, setNearby] = useState(null);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    if (!loaded.current) setStatus('loading');
    try {
      const items = await ApiService.getFavorites();
      setPlaces(items);
      setSelectedId((id) => (items.some((p) => p.id === id) ? id : items.length ? items[0].id : null));
      setError(null);
      loaded.current = true;
      setStatus('ready');
    } catch (e) {
      setError(errorMessage(e));
      setStatus(loaded.current ? 'ready' : 'error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const selected = places.find((p) => p.id === selectedId) || null;

  const loadNearby = useCallback(async (place) => {
    if (!place) {
      setNearby(null);
      return;
    }
    try {
      const items = await ApiService.getConditions(place.location[0], place.location[1]);
      setNearby(items);
    } catch {
      setNearby(null);
    }
  }, []);

  useEffect(() => {
    loadNearby(selected);
  }, [selected, loadNearby]);

  const send = async (kind) => {
    if (!selected) return;
    setSending(kind);
    setSendError(null);
    setSent(null);
    try {
      await ApiService.reportCondition(kind, selected.location);
      setSent({ kind, place: selected.name, at: new Date() });
      loadNearby(selected);
    } catch (e) {
      setSendError(errorMessage(e));
    } finally {
      setSending(null);
    }
  };

  let body;
  if (status === 'loading') body = <LoadingState />;
  else if (status === 'error') body = <ErrorState message={error} onRetry={load} />;
  else if (places.length === 0) {
    body = (
      <EmptyState
        icon="location-outline"
        title="Belum ada tempat favorit"
        message="Laporan dikirim berdasarkan lokasi tempat favoritmu. Tambahkan tempat terlebih dahulu."
        actionLabel="Tambah Tempat"
        onAction={() => navigation.navigate('Favorites')}
      />
    );
  } else {
    body = (
      <>
        <Text style={styles.label}>Lokasi kejadian</Text>
        <View style={styles.chipRow}>
          {places.map((p) => (
            <Chip
              key={p.id}
              label={p.name}
              icon="location-outline"
              selected={p.id === selectedId}
              onPress={() => {
                setSelectedId(p.id);
                setSent(null);
              }}
            />
          ))}
        </View>
        {nearby ? (
          <Text style={styles.nearby}>
            {nearby.length
              ? `${nearby.length} laporan aktif di sekitar lokasi ini.`
              : 'Belum ada laporan aktif di sekitar lokasi ini.'}
          </Text>
        ) : null}

        {sent ? (
          <View style={styles.success} accessibilityRole="alert">
            <Ionicons name="checkmark-circle" size={24} color={colors.info} />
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
              <Ionicons name="send" size={22} color={colors.primary} />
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
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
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
