import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import SegmentedControl from '../../components/SegmentedControl';
import LoadingState from '../../components/LoadingState';
import RequestError from '../../components/RequestError';
import LocationPicker, { locationLabel } from '../../components/LocationPicker';
import useRequest from '../../hooks/useRequest';
import ApiService from '../../services/ApiService';
import { TRAVEL_MODES } from '../../utils/places';
import { defaultArrivalInputs, formatClock, formatDate } from '../../utils/time';
import { hasErrors, validateArrival } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

export default function PlanTripScreen({ navigation, route }) {
  const [origin, setOrigin] = useState(null);
  const [vehicle, setVehicle] = useState('motorcycle');
  const [arrival, setArrival] = useState(() => defaultArrivalInputs(60));
  const [errors, setErrors] = useState({});
  const favorites = useRequest();

  const loadFavorites = useCallback(() => {
    favorites.run(() => ApiService.getFavorites());
  }, [favorites.run]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const favoriteList = favorites.data || [];

  const clearError = (field) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const changeOrigin = (value) => {
    setOrigin(value);
    clearError('origin');
  };

  const submit = () => {
    const found = {};
    if (!origin) found.origin = 'Pilih titik awal.';
    const { errors: arrivalErrors, iso } = validateArrival(arrival);
    Object.assign(found, arrivalErrors);
    setErrors(found);
    if (hasErrors(found)) return;
    navigation.navigate('PlaceSearch', {
      origin: origin.location,
      originLabel: locationLabel(origin),
      vehicle,
      targetArrival: iso,
    });
  };

  const preview = validateArrival(arrival).iso;

  const favoritesState = (
    <>
      {favorites.loading ? <LoadingState message="Memuat tempat favorit…" style={styles.compactLoading} /> : null}
      {favorites.status === 'error' ? <RequestError error={favorites.error} onRetry={loadFavorites} /> : null}
      {favorites.status === 'ready' && favoriteList.length === 0 ? (
        <Card onPress={() => navigation.navigate('Favorites')}>
          <Text style={styles.link}>Belum ada tempat favorit. Ketuk untuk menambah.</Text>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen footer={<PrimaryButton title="Pilih destinasi" icon="search-outline" onPress={submit} />}>
      <Text style={styles.intro}>Cari destinasi wisata dan opsi bus untuk perjalanan sekali jalan.</Text>
      <SectionTitle style={styles.firstTitle}>Titik awal</SectionTitle>
      <LocationPicker
        id="start"
        value={origin}
        onChange={changeOrigin}
        favorites={favoriteList}
        favoritesState={favoritesState}
        navigation={navigation}
        route={route}
        error={errors.origin}
      />

      <SectionTitle>Mode perjalanan</SectionTitle>
      <SegmentedControl options={TRAVEL_MODES} value={vehicle} onChange={setVehicle} style={styles.block} />

      <SectionTitle>Target tiba (WIB)</SectionTitle>
      <TextField
        label="Tanggal"
        value={arrival.date}
        onChangeText={(t) => {
          setArrival((a) => ({ ...a, date: t }));
          clearError('date');
        }}
        placeholder="2026-12-10"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={errors.date}
        hint="Format YYYY-MM-DD, maksimal 7 hari dari sekarang"
      />
      <TextField
        label="Jam tiba"
        value={arrival.time}
        onChangeText={(t) => {
          setArrival((a) => ({ ...a, time: t }));
          clearError('time');
        }}
        placeholder="07:00"
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        error={errors.time}
        hint="Format 24 jam HH:MM"
      />
      {preview ? (
        <Text style={styles.preview}>
          Tiba {formatDate(preview)}, pukul {formatClock(preview)} WIB
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.textSecondary,
  },
  firstTitle: {
    marginTop: 0,
  },
  block: {
    marginBottom: spacing.lg,
  },
  link: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primary,
  },
  compactLoading: {
    paddingVertical: spacing.lg,
  },
  preview: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.textSecondary,
  },
});
