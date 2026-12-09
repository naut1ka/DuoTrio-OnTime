import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import PrimaryButton from '../../components/PrimaryButton';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import ApiService, { errorMessage } from '../../services/ApiService';
import { formatClock, formatDate, formatHHMM, formatWeekdays } from '../../utils/time';
import { placeName, vehicleIcon, vehicleLabel } from '../../utils/places';
import { colors, fonts, spacing } from '../../theme';

export default function MyTripsScreen({ navigation }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [plans, setPlans] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    if (!loaded.current) setStatus('loading');
    try {
      const [planItems, favItems] = await Promise.all([
        ApiService.getPlans(),
        ApiService.getFavorites().catch(() => []),
      ]);
      setPlans(planItems);
      setFavorites(favItems);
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

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const confirmDelete = (plan) => {
    Alert.alert('Hapus perjalanan?', 'Rencana ini akan dihapus permanen.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setDeletingId(plan.id);
          try {
            await ApiService.deletePlan(plan.id);
            setPlans((list) => list.filter((p) => p.id !== plan.id));
          } catch (e) {
            Alert.alert('Gagal menghapus', errorMessage(e));
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  const routines = plans.filter((p) => p.kind === 'routine');
  const onces = plans.filter((p) => p.kind === 'once');

  const renderPlan = (plan) => (
    <Card
      key={plan.id}
      style={styles.card}
      onPress={() => navigation.navigate('TripForm', { plan })}
      accessibilityLabel="Ubah perjalanan"
    >
      <View style={styles.cardTop}>
        <Text style={styles.route} numberOfLines={2}>
          {placeName(favorites, plan.origin)} <Text style={styles.arrow}>→</Text> {placeName(favorites, plan.destination)}
        </Text>
        <Pressable
          onPress={() => confirmDelete(plan)}
          disabled={deletingId === plan.id}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Hapus perjalanan"
          style={styles.deleteBtn}
        >
          <Ionicons name="trash-outline" size={22} color={deletingId === plan.id ? colors.border : colors.danger} />
        </Pressable>
      </View>
      <View style={styles.chips}>
        <Chip icon={vehicleIcon(plan.vehicle)} label={vehicleLabel(plan.vehicle)} />
        {plan.kind === 'routine' ? (
          <>
            <Chip icon="repeat" label={formatWeekdays(plan.weekdays)} />
            <Chip icon="flag-outline" label={`Tiba ${formatHHMM(plan.arrivalTime)}`} />
          </>
        ) : (
          <>
            <Chip icon="calendar-outline" label={formatDate(plan.targetArrival)} />
            <Chip icon="flag-outline" label={`Tiba ${formatClock(plan.targetArrival)}`} />
          </>
        )}
      </View>
    </Card>
  );

  let body;
  if (status === 'loading') body = <LoadingState skeleton rows={3} />;
  else if (status === 'error') body = <ErrorState message={error} onRetry={load} />;
  else if (plans.length === 0) {
    body = (
      <EmptyState
        icon="map-outline"
        title="Belum ada rencana perjalanan"
        message="Simpan perjalanan rutin seperti ke kampus, atau perjalanan sekali jalan."
        actionLabel="Tambah Perjalanan"
        onAction={() => navigation.navigate('TripForm')}
      />
    );
  } else {
    body = (
      <>
        <SectionTitle>Rutin</SectionTitle>
        {routines.length ? routines.map(renderPlan) : <Text style={styles.none}>Belum ada perjalanan rutin.</Text>}
        <SectionTitle>Sekali jalan</SectionTitle>
        {onces.length ? onces.map(renderPlan) : <Text style={styles.none}>Belum ada perjalanan sekali jalan.</Text>}
      </>
    );
  }

  return (
    <Screen
      topInset
      title="Perjalanan"
      subtitle="Rencana yang kamu simpan"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <View style={styles.actions}>
        <PrimaryButton title="Tambah Perjalanan" icon="add" onPress={() => navigation.navigate('TripForm')} style={styles.flex} />
      </View>
      <PrimaryButton
        title="Kelola Tempat Favorit"
        icon="star-outline"
        variant="secondary"
        compact
        onPress={() => navigation.navigate('Favorites')}
      />
      {error && status === 'ready' ? <Text style={styles.stale}>Gagal memperbarui: {error}</Text> : null}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    marginBottom: spacing.md,
  },
  flex: {
    flex: 1,
  },
  card: {
    marginBottom: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  route: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 19,
    color: colors.text,
  },
  arrow: {
    color: colors.primary,
  },
  deleteBtn: {
    marginLeft: spacing.md,
    padding: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  none: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  stale: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.danger,
  },
});
