import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Card from './Card';
import Chip from './Chip';
import TextField from './TextField';
import PrimaryButton from './PrimaryButton';
import LoadingState from './LoadingState';
import NoticeBanner from './NoticeBanner';
import PlaceNameSearch from './PlaceNameSearch';
import useCurrentLocation from '../hooks/useCurrentLocation';
import { coordLabel, distanceMeters, formatCoord } from '../utils/places';
import { FALLBACK_LOCATION_NAME, reverseGeocodeLabel } from '../utils/geocode';
import { parseLatLonInput } from '../utils/validation';
import { colors, fonts, spacing, type } from '../theme';

export const LOCATION_MODES = [
  { value: 'gps', label: 'Lokasi saat ini', icon: 'locate-outline' },
  { value: 'map', label: 'Pilih di peta', icon: 'map-outline' },
  { value: 'manual', label: 'Koordinat manual', icon: 'create-outline' },
];

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
}

const MANUAL_GEOCODE_DELAY_MS = 500;
export const SEARCH_KEEP_NAME_METERS = 30;

export function locationLabel(value) {
  if (!value) return '-';
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  return name || coordLabel(value.location);
}

function nameHint(status) {
  if (status === 'loading') return 'Mencari nama lokasi…';
  if (status === 'failed') return 'Nama lokasi tidak ditemukan otomatis. Isi nama lokasi.';
  return 'Diisi otomatis dari alamat, boleh diubah.';
}

export default function LocationPicker({
  id,
  label,
  value,
  onChange,
  favorites = [],
  favoritesState = null,
  extraModes = [],
  mapCenter,
  navigation,
  route,
  error,
  footer = null,
}) {
  const [mode, setMode] = useState(value ? value.source : null);
  const [manualText, setManualText] = useState(value && value.source === 'manual' ? `${value.location[0]},${value.location[1]}` : '');
  const [manualTouched, setManualTouched] = useState(false);
  const [notice, setNotice] = useState(null);
  const gps = useCurrentLocation();
  const picked = route && route.params ? route.params.pickedLocation : null;
  const modes = [...LOCATION_MODES, ...extraModes];
  const geocodeId = useRef(0);
  const manualTimer = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(manualTimer.current);
    };
  }, []);

  const startLabel = (source, point) => {
    clearTimeout(manualTimer.current);
    const requestId = ++geocodeId.current;
    onChange({ source, name: '', location: point, labelStatus: 'loading' });
    return requestId;
  };

  const finishLabel = async (requestId, source, point) => {
    const found = await reverseGeocodeLabel(point);
    if (!mounted.current || requestId !== geocodeId.current) return;
    onChange({ source, location: point, name: found || FALLBACK_LOCATION_NAME, labelStatus: found ? 'ok' : 'failed' });
  };

  const choosePoint = (source, point) => finishLabel(startLabel(source, point), source, point);

  useEffect(() => {
    if (!picked || picked.target !== id || !isPoint(picked.location)) return;
    setMode(picked.source);
    setNotice(null);
    const confirmsSearch = value && value.source === 'search' && picked.source === 'map'
      && distanceMeters(value.location, picked.location) <= SEARCH_KEEP_NAME_METERS;
    if (picked.source === 'places' && picked.name) {
      geocodeId.current += 1;
      onChange({ source: 'places', name: picked.name, location: picked.location, labelStatus: 'ok' });
    } else if (confirmsSearch) {
      geocodeId.current += 1;
      setMode('search');
      onChange({ ...value, location: picked.location });
    } else {
      choosePoint(picked.source, picked.location);
    }
    navigation.setParams({ pickedLocation: undefined });
  }, [picked]);

  useEffect(() => {
    if (value && value.source !== mode && (value.source === 'favorite' || modes.some((m) => m.value === value.source))) setMode(value.source);
  }, [value && value.source]);

  const locate = async () => {
    const result = await gps.locate();
    if (!result) return;
    if (result.status === 'ready') {
      choosePoint('gps', result.point);
    } else if (result.status === 'denied') {
      setMode('manual');
      setNotice('Izin lokasi ditolak. Isi lokasi secara manual.');
    }
  };

  const changeMode = (next) => {
    if (next === mode) return;
    geocodeId.current += 1;
    clearTimeout(manualTimer.current);
    setMode(next);
    setNotice(null);
    if (value && value.source !== next) onChange(null);
    if (next === 'gps') locate();
    else gps.reset();
  };

  const changeManual = (text) => {
    setManualText(text);
    const { point } = parseLatLonInput(text);
    if (!point) {
      geocodeId.current += 1;
      clearTimeout(manualTimer.current);
      if (value) onChange(null);
      return;
    }
    const requestId = startLabel('manual', point);
    manualTimer.current = setTimeout(() => finishLabel(requestId, 'manual', point), MANUAL_GEOCODE_DELAY_MS);
  };

  const changeName = (text) => {
    geocodeId.current += 1;
    onChange({ ...value, name: text, labelStatus: 'edited' });
  };

  const openMap = (point) => {
    const initial = isPoint(point) ? point : value && isPoint(value.location) ? value.location : mapCenter;
    navigation.navigate('MapPicker', { initial, returnTo: route.name, target: id });
  };

  const chooseSearch = (result) => {
    geocodeId.current += 1;
    clearTimeout(manualTimer.current);
    setMode('search');
    setNotice(null);
    gps.reset();
    onChange({ source: 'search', name: result.name, location: result.location, labelStatus: 'ok' });
    openMap(result.location);
  };

  const manualError = manualText.trim() && (manualTouched || error) ? parseLatLonInput(manualText).error : null;
  const extra = extraModes.find((m) => m.value === mode);
  const editable = value && value.source !== 'favorite';
  const chooseFavorite = (f) => {
    geocodeId.current += 1;
    clearTimeout(manualTimer.current);
    setMode('favorite');
    setNotice(null);
    gps.reset();
    onChange({ source: 'favorite', id: f.id, name: f.name, location: f.location });
  };

  return (
    <View style={styles.block} testID={`location-picker-${id}`}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      {value ? (
        <Card style={styles.selected} testID={`location-selected-${id}`}>
          <View style={styles.selectedRow}>
            <Ionicons name="location-outline" size={22} color={colors.primary} />
            <View style={styles.selectedText}>
              <Text style={styles.selectedName}>
                Lokasi dipilih: {value.labelStatus === 'loading' && !value.name ? 'Mencari nama lokasi…' : locationLabel(value)}
              </Text>
              <Text style={styles.selectedCoord}>Koordinat {formatCoord(value.location)}</Text>
            </View>
          </View>
          {editable ? (
            <TextField
              label="Nama lokasi"
              value={value.name || ''}
              onChangeText={changeName}
              placeholder={value.labelStatus === 'loading' ? 'Mencari nama lokasi…' : 'Contoh: Kos, Kampus, Rumah'}
              maxLength={80}
              hint={nameHint(value.labelStatus)}
              style={styles.nameField}
            />
          ) : null}
          {footer}
        </Card>
      ) : null}

      {favorites.length ? (
        <View style={[styles.chipRow, styles.favoriteRow]}>
          {favorites.map((f) => (
            <Chip
              key={String(f.id)}
              label={f.name}
              icon="location-outline"
              selected={Boolean(value && value.source === 'favorite' && value.id === f.id)}
              onPress={() => chooseFavorite(f)}
            />
          ))}
        </View>
      ) : (
        favoritesState
      )}

      <PlaceNameSearch onPick={chooseSearch} testID={`place-name-search-${id}`} />

      <Text style={styles.switchLabel}>{value ? 'Ganti dengan:' : 'Pilih dengan:'}</Text>
      <View style={[styles.chipRow, styles.modeRow]}>
        {modes.map((m) => (
          <Chip key={m.value} label={m.label} icon={m.icon} selected={mode === m.value} onPress={() => changeMode(m.value)} />
        ))}
      </View>

      {mode === 'gps' ? (
        <Card>
          {gps.status === 'locating' ? <LoadingState message="Mencari lokasimu…" style={styles.compactLoading} /> : null}
          {gps.message && gps.status !== 'denied' ? <Text style={styles.body}>{gps.message}</Text> : null}
          {gps.status !== 'locating' ? (
            <View style={styles.chipRow}>
              <Chip label={value && value.source === 'gps' ? 'Perbarui lokasi' : 'Coba lagi'} icon="locate-outline" onPress={locate} />
              {gps.status === 'error' ? <Chip label="Isi manual" icon="create-outline" onPress={() => changeMode('manual')} /> : null}
            </View>
          ) : null}
        </Card>
      ) : null}

      {mode === 'map' ? (
        <PrimaryButton
          title={value && value.source === 'map' ? 'Ubah titik di peta' : 'Buka peta'}
          icon="map-outline"
          variant="secondary"
          compact
          onPress={() => openMap()}
        />
      ) : null}

      {mode === 'manual' ? (
        <>
          {notice ? <NoticeBanner icon="location-outline" message={notice} /> : null}
          <TextField
            label="Latitude,longitude"
            value={manualText}
            onChangeText={changeManual}
            onBlur={() => setManualTouched(true)}
            placeholder="Latitude,longitude"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
            error={manualError}
            hint="Latitude -90 sampai 90, longitude -180 sampai 180"
          />
        </>
      ) : null}

      {extra && extra.render ? extra.render() : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.display,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  modeRow: {
    marginBottom: spacing.md,
  },
  favoriteRow: {
    marginBottom: spacing.md,
  },
  switchLabel: {
    ...type.small,
    marginBottom: spacing.sm,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.text,
  },
  compactLoading: {
    paddingVertical: spacing.lg,
  },
  selected: {
    marginBottom: spacing.md,
  },
  selectedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  selectedText: {
    flex: 1,
  },
  selectedName: {
    ...type.name,
    fontSize: 18,
  },
  selectedCoord: {
    ...type.small,
    marginTop: 2,
  },
  nameField: {
    marginTop: spacing.md,
    marginBottom: 0,
  },
  error: {
    marginTop: spacing.xs,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.danger,
  },
});
