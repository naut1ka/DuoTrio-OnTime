import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import PrimaryButton from '../../components/PrimaryButton';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import ApiService, { errorMessage } from '../../services/ApiService';
import { formatCoord } from '../../utils/places';
import { colors, fonts, radius, spacing } from '../../theme';

export default function FavoritesScreen({ navigation }) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [places, setPlaces] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    if (!loaded.current) setStatus('loading');
    try {
      const items = await ApiService.getFavorites();
      setPlaces(items);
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

  const confirmDelete = (place) => {
    Alert.alert('Hapus tempat?', `"${place.name}" akan dihapus dari favorit.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setDeletingId(place.id);
          try {
            await ApiService.deleteFavorite(place.id);
            setPlaces((list) => list.filter((p) => p.id !== place.id));
          } catch (e) {
            Alert.alert('Gagal menghapus', errorMessage(e));
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  let body;
  if (status === 'loading') body = <LoadingState skeleton rows={2} />;
  else if (status === 'error') body = <ErrorState message={error} onRetry={load} />;
  else if (places.length === 0) {
    body = (
      <EmptyState
        icon="star-outline"
        title="Belum ada tempat favorit"
        message="Simpan tempat yang sering kamu tuju, seperti kos, rumah, atau kampus."
        actionLabel="Tambah Tempat"
        onAction={() => navigation.navigate('EditPlace')}
      />
    );
  } else {
    body = places.map((place) => (
      <Card
        key={place.id}
        style={styles.card}
        onPress={() => navigation.navigate('EditPlace', { place })}
        accessibilityLabel={`Ubah ${place.name}`}
      >
        <View style={styles.row}>
          <View style={styles.pin}>
            <Ionicons name="location" size={20} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>{place.name}</Text>
            <Text style={styles.coord}>{formatCoord(place.location)}</Text>
          </View>
          <Pressable
            onPress={() => confirmDelete(place)}
            disabled={deletingId === place.id}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${place.name}`}
            style={styles.delete}
          >
            <Ionicons name="trash-outline" size={22} color={deletingId === place.id ? colors.border : colors.danger} />
          </Pressable>
        </View>
      </Card>
    ));
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      {places.length > 0 ? (
        <PrimaryButton title="Tambah Tempat" icon="add" onPress={() => navigation.navigate('EditPlace')} style={styles.add} />
      ) : null}
      {error && status === 'ready' ? <Text style={styles.stale}>Gagal memperbarui: {error}</Text> : null}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: {
    marginBottom: spacing.lg,
  },
  card: {
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pin: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  flex: {
    flex: 1,
  },
  name: {
    fontFamily: fonts.serif,
    fontSize: 19,
    color: colors.text,
  },
  coord: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  delete: {
    padding: spacing.xs,
    marginLeft: spacing.sm,
  },
  stale: {
    marginBottom: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.danger,
  },
});
