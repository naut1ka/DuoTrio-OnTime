import { useCallback, useState } from 'react';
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
import OverdueTripBanner from '../../components/OverdueTripBanner';
import ApiService, { errorMessage } from '../../services/ApiService';
import { formatClock, formatDate, formatHHMM, formatWeekdays } from '../../utils/time';
import { needsPlaceName, placeName, vehicleIcon, vehicleLabel } from '../../utils/places';
import usePlaceNames from '../../hooks/usePlaceNames';
import { colors, fonts, spacing } from '../../theme';

export default function MyTripsScreen({ navigation }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [plans, setPlans] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setStatus('loading');
    try {
      const [planItems, favItems] = await Promise.all([
        ApiService.getPlans(),
        ApiService.getFavorites().catch(() => []),
      ]);
      setPlans(planItems);
      setFavorites(favItems);
      setError(null);
      setStatus('ready');
    } catch (e) {
      setPlans([]);
      setFavorites([]);
      setError(errorMessage(e));
      setStatus('error');
    }
  }, []);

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

  const confirmDelete = (plan) => {
    Alert.alert('Hapus rute rutin?', 'Rute ini akan dihapus permanen.', [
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

  const unnamed = plans
    .flatMap((p) => [[p.origin, p.originName], [p.destination, p.destinationName]])
    .filter(([point, label]) => needsPlaceName(favorites, point, label))
    .map(([point]) => point);
  const lookedUp = usePlaceNames(status === 'ready' ? unnamed : []);
  const nameOf = (point, label) => placeName(favorites, point, label, lookedUp(point));

  const routines = plans.filter((p) => p.kind === 'routine');
  const onces = plans.filter((p) => p.kind === 'once');

  const renderPlan = (plan) => (
    <Card
      key={plan.id}
      style={styles.card}
      onPress={() => navigation.navigate('TripForm', { plan })}
      accessibilityLabel="Ubah rute rutin"
    >
      <View style={styles.cardTop}>
        <Text style={styles.route} numberOfLines={2}>
          {nameOf(plan.origin, plan.originName)} <Text style={styles.arrow}>→</Text> {nameOf(plan.destination, plan.destinationName)}
        </Text>
        <Pressable
          onPress={() => confirmDelete(plan)}
          disabled={deletingId === plan.id}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Hapus rute rutin"
          style={styles.deleteBtn}
        >
          <Ionicons name="trash-outline" size={22} color={deletingId === plan.id ? colors.border : colors.danger} />
        </Pressable>
      </View>
      <View style={styles.chips}>
        <Chip icon={vehicleIcon(plan.vehicle)} label={vehicleLabel(plan.vehicle)} />
        {plan.kind === 'routine' ? (
          <>
            <Chip icon="repeat-outline" label={formatWeekdays(plan.weekdays)} />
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
        title="Belum ada rute rutin"
        message="Simpan rute yang sering kamu tempuh, misal kos ke kampus."
        actionLabel="Tambah Rute Rutin"
        onAction={() => navigation.navigate('TripForm')}
      />
    );
  } else {
    body = (
      <>
        <SectionTitle>Tiap minggu</SectionTitle>
        {routines.length ? routines.map(renderPlan) : <Text style={styles.none}>Belum ada rute mingguan.</Text>}
        <SectionTitle>Sekali jalan</SectionTitle>
        {onces.length ? onces.map(renderPlan) : <Text style={styles.none}>Belum ada rute sekali jalan.</Text>}
      </>
    );
  }

  return (
    <Screen
      topInset
      title="Rute Rutin"
      subtitle="Rute yang kamu tempuh berulang, misal kos ke kampus. Dipakai untuk pengingat berangkat dan melatih prediksi."
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <OverdueTripBanner />
      <View style={styles.actions}>
        <PrimaryButton title="Tambah Rute Rutin" icon="add-outline" onPress={() => navigation.navigate('TripForm')} style={styles.flex} />
      </View>
      <PrimaryButton
        title="Kelola Tempat Favorit"
        icon="star-outline"
        variant="secondary"
        compact
        onPress={() => navigation.navigate('Favorites')}
      />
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
    fontFamily: fonts.display,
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
});
