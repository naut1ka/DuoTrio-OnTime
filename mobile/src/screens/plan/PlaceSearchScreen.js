import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import EmptyState from '../../components/EmptyState';
import LoadingState from '../../components/LoadingState';
import RequestError from '../../components/RequestError';
import useRequest from '../../hooks/useRequest';
import ApiService from '../../services/ApiService';
import { formatCoord, formatDistance, samePoint } from '../../utils/places';
import { validatePoint } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

const RADII = [800, 1500, 5000];
const LIMIT = 10;

export default function PlaceSearchScreen({ navigation, route }) {
  const { origin, originLabel, vehicle, targetArrival, returnTo, returnTarget } = route.params;
  const [center, setCenter] = useState(origin);
  const [radius, setRadius] = useState(RADII[0]);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState({ latitude: '', longitude: '' });
  const [manualErrors, setManualErrors] = useState({});
  const places = useRequest();

  useEffect(() => {
    setCenter((current) => (samePoint(current, origin) ? current : origin));
    setEditing(false);
  }, [origin[0], origin[1]]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(category.trim()), 600);
    return () => clearTimeout(timer);
  }, [category]);

  const search = useCallback(() => {
    const params = { lat: center[0], lon: center[1], radius, limit: LIMIT, category: query || undefined };
    places.run(() => ApiService.searchPlaces(params));
  }, [center, radius, query, places.run]);

  useEffect(() => {
    places.reset();
    search();
  }, [search, places.reset]);

  const applyManual = () => {
    const { errors, point } = validatePoint(manual);
    setManualErrors(errors);
    if (!point) return;
    setCenter(point);
    setEditing(false);
  };

  const choose = (place) => {
    if (returnTo) {
      navigation.navigate(
        returnTo,
        { pickedLocation: { target: returnTarget, name: place.name, location: place.location, source: 'places' } },
        { merge: true, pop: true },
      );
      return;
    }
    navigation.navigate('TripOptions', { origin, originLabel, vehicle, targetArrival, destination: place });
  };

  const items = places.data ? places.data.items : [];
  const atOrigin = samePoint(center, origin);

  return (
    <Screen>
      <Card style={styles.block}>
        <Text style={styles.label}>Mencari di sekitar</Text>
        <Text style={styles.body}>{atOrigin ? `${originLabel} (titik awal)` : formatCoord(center)}</Text>
        <View style={styles.chipRow}>
          <Chip label="Ubah lokasi" icon="create-outline" onPress={() => setEditing((v) => !v)} selected={editing} />
          {!atOrigin ? <Chip label="Pakai titik awal" icon="locate-outline" onPress={() => setCenter(origin)} /> : null}
        </View>
        {editing ? (
          <View style={styles.editor}>
            <TextField
              label="Latitude"
              value={manual.latitude}
              onChangeText={(t) => setManual((m) => ({ ...m, latitude: t }))}
              placeholder="-6.9219"
              keyboardType="numbers-and-punctuation"
              error={manualErrors.latitude}
            />
            <TextField
              label="Longitude"
              value={manual.longitude}
              onChangeText={(t) => setManual((m) => ({ ...m, longitude: t }))}
              placeholder="107.6072"
              keyboardType="numbers-and-punctuation"
              error={manualErrors.longitude}
            />
            <PrimaryButton title="Cari di titik ini" compact onPress={applyManual} />
          </View>
        ) : null}
      </Card>

      <Text style={styles.label}>Radius</Text>
      <View style={[styles.chipRow, styles.block]}>
        {RADII.map((r) => (
          <Chip key={r} label={formatDistance(r)} selected={radius === r} onPress={() => setRadius(r)} />
        ))}
      </View>
      <TextField
        label="Kategori (opsional)"
        value={category}
        onChangeText={setCategory}
        placeholder="misalnya budaya"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <SectionTitle>Destinasi</SectionTitle>
      {places.loading ? <LoadingState skeleton rows={2} /> : null}
      {places.status === 'error' ? <RequestError error={places.error} onRetry={search} /> : null}
      {places.status === 'ready' && items.length === 0 ? (
        <EmptyState
          icon="map-outline"
          title="Tidak ada destinasi di sekitar titik ini"
          message="Coba perbesar radius, hapus kategori, atau ubah lokasi pencarian."
          actionLabel="Ubah lokasi"
          onAction={() => setEditing(true)}
        />
      ) : null}
      {items.map((place) => (
        <Card key={place.id} style={styles.item} onPress={() => choose(place)} accessibilityLabel={`Pilih ${place.name}`}>
          <View style={styles.itemRow}>
            <Ionicons name="location-outline" size={22} color={colors.primary} style={styles.itemIcon} />
            <View style={styles.itemText}>
              <Text style={styles.itemName}>{place.name}</Text>
              <Text style={styles.itemSub}>{formatCoord(place.location)}</Text>
            </View>
            <Ionicons name="chevron-forward-outline" size={20} color={colors.textSecondary} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: {
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  body: {
    fontFamily: fonts.sansMedium,
    fontSize: 17,
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  editor: {
    marginTop: spacing.lg,
  },
  item: {
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemIcon: {
    marginRight: spacing.md,
  },
  itemText: {
    flex: 1,
  },
  itemName: {
    fontFamily: fonts.sansBold,
    fontSize: 18,
    color: colors.text,
  },
  itemSub: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
});
