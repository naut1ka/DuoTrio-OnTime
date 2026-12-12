import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import Screen, { SectionTitle } from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import SegmentedControl from '../../components/SegmentedControl';
import LoadingState from '../../components/LoadingState';
import NoticeBanner from '../../components/NoticeBanner';
import RequestError from '../../components/RequestError';
import CachedNotice from '../../components/CachedNotice';
import { ErrorBanner } from '../../components/ErrorState';
import useCachedRequest from '../../hooks/useCachedRequest';
import ApiService from '../../services/ApiService';
import { cacheKey } from '../../services/cache';
import { TRAVEL_MODES, formatCoord } from '../../utils/places';
import { defaultArrivalInputs, formatClock, formatDate } from '../../utils/time';
import { hasErrors, parseLatLonInput, validateArrival } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

export const ORIGIN_MODES = [
  { value: 'favorite', label: 'Favorit' },
  { value: 'gps', label: 'Lokasi saat ini' },
  { value: 'manual', label: 'Manual' },
];

const GPS_TIMEOUT_MS = 15000;
const NEARBY_RADIUS_M = 800;

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

export default function PlanTripScreen({ navigation }) {
  const [originMode, setOriginMode] = useState('favorite');
  const [gps, setGps] = useState({ status: 'idle', point: null, message: null });
  const [gpsNotice, setGpsNotice] = useState(null);
  const [favoriteId, setFavoriteId] = useState(null);
  const [manualText, setManualText] = useState('');
  const [manualPlace, setManualPlace] = useState(null);
  const [vehicle, setVehicle] = useState('motorcycle');
  const [arrival, setArrival] = useState(() => defaultArrivalInputs(60));
  const [errors, setErrors] = useState({});
  const favorites = useCachedRequest();
  const nearby = useCachedRequest();
  const gpsRequest = useRef(0);

  const locate = useCallback(async () => {
    const id = ++gpsRequest.current;
    setGps({ status: 'locating', point: null, message: null });
    try {
      const enabled = await Location.hasServicesEnabledAsync();
      if (!enabled) {
        if (id === gpsRequest.current) {
          setGps({ status: 'error', point: null, message: 'Layanan lokasi di HP sedang mati. Nyalakan GPS, atau isi titik awal secara manual.' });
        }
        return;
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (id !== gpsRequest.current) return;
      if (status !== 'granted') {
        setGps({ status: 'denied', point: null, message: null });
        setGpsNotice('Izin lokasi ditolak. Isi titik awal secara manual.');
        setOriginMode('manual');
        return;
      }
      const last = await Location.getLastKnownPositionAsync({ maxAge: 60000 });
      const position = last || (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), GPS_TIMEOUT_MS));
      if (id !== gpsRequest.current) return;
      setGps({ status: 'ready', point: [position.coords.latitude, position.coords.longitude], message: null });
    } catch {
      if (id === gpsRequest.current) {
        setGps({ status: 'error', point: null, message: 'Lokasi belum bisa didapat. Coba lagi, atau isi titik awal secara manual.' });
      }
    }
  }, []);

  const loadFavorites = useCallback(() => {
    favorites.run(cacheKey('favorites', {}), () => ApiService.getFavorites());
  }, [favorites.run]);

  useEffect(() => {
    if (originMode === 'gps' && gps.status === 'idle') locate();
    if (originMode === 'favorite' && favorites.status === 'idle') loadFavorites();
  }, [originMode, gps.status, favorites.status, locate, loadFavorites]);

  const favoriteList = favorites.result ? favorites.result.data : [];
  const nearbyPlaces = nearby.result ? nearby.result.data.items : [];

  const clearError = (field) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const changeMode = (mode) => {
    setOriginMode(mode);
    clearError('origin');
    if (mode !== 'manual') setGpsNotice(null);
    if (mode === 'gps' && gps.status === 'denied') locate();
  };

  const changeManualText = (text) => {
    setManualText(text);
    setManualPlace(null);
    nearby.reset();
    clearError('manual');
  };

  const searchNearby = useCallback(() => {
    const { point, error } = parseLatLonInput(manualText);
    if (!point) {
      setErrors((e) => ({ ...e, manual: error }));
      return;
    }
    setManualPlace(null);
    const params = { lat: point[0], lon: point[1], radius: NEARBY_RADIUS_M, limit: 5 };
    nearby.run(cacheKey('places', params), () => ApiService.searchPlaces(params), { maxAgeMs: 7 * 24 * 60 * 60 * 1000 });
  }, [manualText, nearby.run]);

  const resolveOrigin = () => {
    if (originMode === 'gps') {
      return gps.point ? { point: gps.point, label: 'Lokasi saat ini' } : { error: 'Lokasi saat ini belum didapat.' };
    }
    if (originMode === 'favorite') {
      const fav = favoriteList.find((f) => f.id === favoriteId);
      return fav ? { point: fav.location, label: fav.name } : { error: 'Pilih tempat favorit.' };
    }
    if (manualPlace) return { point: manualPlace.location, label: manualPlace.name };
    const { point, error } = parseLatLonInput(manualText);
    if (!point) return { error: 'Periksa titik awal manual.', manual: error };
    return { point, label: formatCoord(point) };
  };

  const submit = () => {
    const found = {};
    const origin = resolveOrigin();
    if (origin.error) {
      found.origin = origin.error;
      if (origin.manual) found.manual = origin.manual;
    }
    const { errors: arrivalErrors, iso } = validateArrival(arrival);
    Object.assign(found, arrivalErrors);
    setErrors(found);
    if (hasErrors(found)) return;
    navigation.navigate('PlaceSearch', {
      origin: origin.point,
      originLabel: origin.label,
      vehicle,
      targetArrival: iso,
    });
  };

  const preview = validateArrival(arrival).iso;

  return (
    <Screen footer={<PrimaryButton title="Pilih destinasi" icon="search" onPress={submit} />}>
      <SectionTitle style={styles.firstTitle}>Titik awal</SectionTitle>
      <SegmentedControl options={ORIGIN_MODES} value={originMode} onChange={changeMode} style={styles.block} />
      <ErrorBanner message={errors.origin} />

      {originMode === 'favorite' ? (
        <View style={styles.block}>
          {favorites.loading ? <LoadingState message="Memuat tempat favorit…" style={styles.compactLoading} /> : null}
          {favorites.status === 'error' ? <RequestError error={favorites.error} onRetry={loadFavorites} /> : null}
          <CachedNotice result={favorites.result} onRetry={loadFavorites} />
          {favorites.status === 'ready' && favoriteList.length === 0 ? (
            <Card onPress={() => navigation.navigate('Favorites')}>
              <Text style={styles.link}>Belum ada tempat favorit. Ketuk untuk menambah.</Text>
            </Card>
          ) : null}
          <View style={styles.chipRow}>
            {favoriteList.map((f) => (
              <Chip
                key={String(f.id)}
                label={f.name}
                icon="location-outline"
                selected={favoriteId === f.id}
                onPress={() => {
                  setFavoriteId(f.id);
                  clearError('origin');
                }}
              />
            ))}
          </View>
        </View>
      ) : null}

      {originMode === 'gps' ? (
        <Card style={styles.block}>
          {gps.status === 'locating' ? <LoadingState message="Mencari lokasimu…" style={styles.compactLoading} /> : null}
          {gps.status === 'ready' ? <Text style={styles.body}>Lokasi saat ini: {formatCoord(gps.point)}</Text> : null}
          {gps.message ? <Text style={styles.body}>{gps.message}</Text> : null}
          {gps.status !== 'locating' ? (
            <View style={styles.chipRow}>
              <Chip label={gps.status === 'ready' ? 'Perbarui lokasi' : 'Coba lagi'} icon="locate-outline" onPress={locate} />
              {gps.status === 'error' ? (
                <Chip label="Isi manual" icon="create-outline" onPress={() => changeMode('manual')} />
              ) : null}
            </View>
          ) : null}
        </Card>
      ) : null}

      {originMode === 'manual' ? (
        <View style={styles.block}>
          {gpsNotice ? <NoticeBanner icon="location-outline" message={gpsNotice} /> : null}
          <TextField
            label="Latitude,longitude"
            value={manualText}
            onChangeText={changeManualText}
            placeholder="-6.8915,107.6107"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
            error={errors.manual}
            hint="Latitude -90 sampai 90, longitude -180 sampai 180"
          />
          <PrimaryButton
            title="Cari tempat di sekitar koordinat ini"
            icon="search"
            variant="secondary"
            compact
            onPress={searchNearby}
            loading={nearby.loading}
          />
          {nearby.status === 'error' ? <RequestError error={nearby.error} onRetry={searchNearby} /> : null}
          <CachedNotice result={nearby.result} onRetry={searchNearby} style={styles.topGap} />
          {nearby.status === 'ready' && nearbyPlaces.length === 0 ? (
            <Text style={[styles.body, styles.topGap]}>Tidak ada tempat di sekitar koordinat ini. Koordinatnya tetap bisa dipakai.</Text>
          ) : null}
          {nearbyPlaces.length ? (
            <View style={[styles.chipRow, styles.topGap]}>
              {nearbyPlaces.map((p) => (
                <Chip
                  key={p.id}
                  label={p.name}
                  icon="location-outline"
                  selected={manualPlace ? manualPlace.id === p.id : false}
                  onPress={() => {
                    setManualPlace(p);
                    clearError('origin');
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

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
  firstTitle: {
    marginTop: 0,
  },
  block: {
    marginBottom: spacing.lg,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  topGap: {
    marginTop: spacing.md,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.text,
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
