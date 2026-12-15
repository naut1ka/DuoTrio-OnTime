import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import PlaceNameSearch from '../../components/PlaceNameSearch';
import { ErrorBanner } from '../../components/ErrorState';
import useSingleFlight from '../../hooks/useSingleFlight';
import { getCurrentPoint } from '../../hooks/useCurrentLocation';
import ApiService, { errorMessage } from '../../services/ApiService';
import { reverseGeocodeLabel } from '../../utils/geocode';
import { formatCoord } from '../../utils/places';
import { hasErrors, validatePlace } from '../../utils/validation';
import { colors, fonts, spacing, type } from '../../theme';

export const PLACE_TARGET = 'place';
const GEOCODE_DELAY_MS = 500;

function parsePoint(latitude, longitude) {
  const lat = Number(String(latitude).trim().replace(',', '.'));
  const lon = Number(String(longitude).trim().replace(',', '.'));
  if (!String(latitude).trim() || !String(longitude).trim()) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return [lat, lon];
}

export default function EditPlaceScreen({ navigation, route }) {
  const place = route.params ? route.params.place : null;
  const picked = route.params ? route.params.pickedLocation : null;
  const [name, setName] = useState(place ? place.name : '');
  const [latitude, setLatitude] = useState(place ? String(place.location[0]) : '');
  const [longitude, setLongitude] = useState(place ? String(place.location[1]) : '');
  const [manualOpen, setManualOpen] = useState(false);
  const [address, setAddress] = useState({ status: 'idle', text: null });
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [runSave] = useSingleFlight();
  const [runDelete] = useSingleFlight();
  const geocodeId = useRef(0);

  const point = parsePoint(latitude, longitude);
  const pointKey = point ? `${point[0]},${point[1]}` : '';

  useEffect(() => {
    const id = ++geocodeId.current;
    if (!point) {
      setAddress({ status: 'idle', text: null });
      return undefined;
    }
    setAddress({ status: 'loading', text: null });
    const timer = setTimeout(async () => {
      const found = await reverseGeocodeLabel(point);
      if (id !== geocodeId.current) return;
      setAddress(found ? { status: 'ok', text: found } : { status: 'failed', text: null });
    }, GEOCODE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pointKey]);

  const clear = (field) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const applyPoint = (next) => {
    setLatitude(String(next[0]));
    setLongitude(String(next[1]));
    setErrors((e) => ({ ...e, latitude: undefined, longitude: undefined, location: undefined }));
  };

  useEffect(() => {
    if (!picked || picked.target !== PLACE_TARGET || !Array.isArray(picked.location)) return;
    applyPoint(picked.location);
    setNotice(null);
    navigation.setParams({ pickedLocation: undefined });
  }, [picked]);

  const openMap = (initial = point) => {
    navigation.navigate('MapPicker', { initial, returnTo: route.name, target: PLACE_TARGET });
  };

  const chooseSearch = (result) => {
    applyPoint(result.location);
    setNotice(null);
    if (!name.trim()) {
      setName(result.name);
      clear('name');
    }
    openMap(result.location);
  };

  const locate = async () => {
    setLocating(true);
    setNotice(null);
    const result = await getCurrentPoint();
    setLocating(false);
    if (result.status === 'ready') {
      applyPoint(result.point);
      return;
    }
    setNotice(result.status === 'denied' ? 'Izin lokasi ditolak. Pilih di peta atau isi koordinat manual.' : result.message);
    if (result.status === 'denied') setManualOpen(true);
  };

  const saveNow = async () => {
    setSubmitError(null);
    if (!latitude.trim() && !longitude.trim()) {
      const { errors: found } = validatePlace({ name, latitude: '0', longitude: '0' });
      setErrors({ ...found, location: 'Pilih lokasi di peta, pakai lokasi saat ini, atau isi koordinat manual.' });
      return;
    }
    const { errors: found, value } = validatePlace({ name, latitude, longitude });
    setErrors(found);
    if (found.latitude || found.longitude) setManualOpen(true);
    if (hasErrors(found)) return;
    setSaving(true);
    try {
      if (place) await ApiService.updateFavorite(place.id, value);
      else await ApiService.addFavorite(value);
      navigation.goBack();
    } catch (e) {
      setSubmitError(errorMessage(e));
      setSaving(false);
    }
  };

  const remove = () => {
    Alert.alert('Hapus tempat?', `"${place.name}" akan dihapus dari favorit.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => runDelete(async () => {
          setDeleting(true);
          try {
            await ApiService.deleteFavorite(place.id);
            navigation.goBack();
          } catch (e) {
            setSubmitError(errorMessage(e));
            setDeleting(false);
          }
        }),
      },
    ]);
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const addressText = address.status === 'loading'
    ? 'Mencari alamat…'
    : address.status === 'ok'
      ? address.text
      : 'Alamat tidak ditemukan';

  return (
    <Screen footer={<PrimaryButton title={place ? 'Simpan Perubahan' : 'Simpan Tempat'} onPress={() => runSave(saveNow)} loading={saving} />}>
      {errorCount ? <ErrorBanner message="Periksa kembali isian yang ditandai." /> : null}
      <ErrorBanner message={submitError} />

      <Text style={styles.label}>Lokasi</Text>
      <View style={styles.actions}>
        <PrimaryButton title="Pilih di peta" icon="map-outline" onPress={() => openMap()} compact style={styles.action} />
        <PrimaryButton
          title="Lokasi saat ini"
          icon="locate-outline"
          variant="secondary"
          onPress={locate}
          loading={locating}
          compact
          style={styles.action}
        />
      </View>
      <PlaceNameSearch onPick={chooseSearch} />
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {errors.location ? <Text style={styles.error}>{errors.location}</Text> : null}

      {point ? (
        <Card style={styles.selected} testID="place-selected">
          <View style={styles.selectedRow}>
            <Ionicons name="location-outline" size={22} color={colors.primary} />
            <View style={styles.selectedText}>
              <Text style={styles.address}>{addressText}</Text>
              <Text style={type.small}>{formatCoord(point)}</Text>
            </View>
          </View>
        </Card>
      ) : null}

      <TextField
        label="Nama tempat"
        value={name}
        onChangeText={(t) => {
          setName(t);
          clear('name');
        }}
        placeholder="Contoh: Kos, Rumah, Kampus"
        maxLength={80}
        error={errors.name}
        hint={`${name.trim().length}/80 karakter`}
      />

      <Pressable
        onPress={() => setManualOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: manualOpen }}
        style={styles.foldHeader}
      >
        <Text style={styles.foldTitle}>Isi koordinat manual</Text>
        <Ionicons name={manualOpen ? 'chevron-up-outline' : 'chevron-down-outline'} size={20} color={colors.primary} />
      </Pressable>
      {manualOpen ? (
        <View testID="manual-coordinates">
          <TextField
            label="Latitude"
            value={latitude}
            onChangeText={(t) => {
              setLatitude(t);
              clear('latitude');
              clear('location');
            }}
            placeholder="Latitude"
            keyboardType="numbers-and-punctuation"
            error={errors.latitude}
            hint="Antara -90 dan 90"
          />
          <TextField
            label="Longitude"
            value={longitude}
            onChangeText={(t) => {
              setLongitude(t);
              clear('longitude');
              clear('location');
            }}
            placeholder="Longitude"
            keyboardType="numbers-and-punctuation"
            error={errors.longitude}
            hint="Antara -180 dan 180"
          />
        </View>
      ) : null}

      {place ? (
        <PrimaryButton title="Hapus Tempat" icon="trash-outline" variant="danger" onPress={remove} loading={deleting} style={styles.delete} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: {
    ...type.label,
    marginBottom: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  action: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  notice: {
    ...type.small,
    marginBottom: spacing.md,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.danger,
    marginBottom: spacing.md,
  },
  selected: {
    marginBottom: spacing.lg,
  },
  selectedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  selectedText: {
    flex: 1,
  },
  address: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.text,
  },
  foldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginBottom: spacing.sm,
  },
  foldTitle: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.primary,
  },
  delete: {
    marginTop: spacing.xl,
  },
});
