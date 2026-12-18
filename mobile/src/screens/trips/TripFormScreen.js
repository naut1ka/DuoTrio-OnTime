import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import { SectionTitle } from '../../components/Screen';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import SegmentedControl from '../../components/SegmentedControl';
import ErrorState, { ErrorBanner } from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import LocationPicker, { locationLabel } from '../../components/LocationPicker';
import useSingleFlight from '../../hooks/useSingleFlight';
import useNearbyReports from '../../hooks/useNearbyReports';
import ReportWarning from '../../components/ReportWarning';
import ApiService, { errorMessage } from '../../services/ApiService';
import { WEEKDAYS, combineWib, nextOccurrence, splitIsoToInputs, todayInput } from '../../utils/time';
import { TRAVEL_MODES, distanceMeters, findFavorite, formatCoord, samePoint } from '../../utils/places';
import { hasErrors, validateTrip } from '../../utils/validation';
import { findDuplicatePlan } from '../../utils/plans';
import { meaningfulName } from '../../utils/geocode';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing } from '../../theme';

const FIELD_LABELS = {
  origin: 'Asal',
  destination: 'Tujuan',
  vehicle: 'Mode perjalanan',
  weekdays: 'Hari',
  date: 'Tanggal',
  time: 'Jam tiba',
};

function initialForm(plan, prefill) {
  if (!plan && prefill) {
    const vehicle = TRAVEL_MODES.some((v) => v.value === prefill.vehicle) ? prefill.vehicle : 'motorcycle';
    const arrival = splitIsoToInputs(prefill.targetArrival);
    return { kind: 'routine', vehicle, weekdays: [], date: arrival.date || todayInput(1), time: arrival.time };
  }
  if (!plan) {
    return { kind: 'routine', vehicle: 'motorcycle', weekdays: [1, 2, 3, 4, 5], date: todayInput(1), time: '07:00' };
  }
  const base = { kind: plan.kind === 'once' ? 'once' : 'routine', vehicle: plan.vehicle || 'motorcycle' };
  if (base.kind === 'routine') {
    return { ...base, weekdays: Array.isArray(plan.weekdays) ? plan.weekdays : [], date: todayInput(1), time: plan.arrivalTime || '' };
  }
  const { date, time } = splitIsoToInputs(plan.targetArrival);
  return { ...base, weekdays: [1, 2, 3, 4, 5], date, time };
}

export const FAVORITE_MATCH_METERS = 30;

export function isKnownFavorite(value, favorites) {
  if (!value || !Array.isArray(value.location)) return false;
  if (value.source === 'favorite' && favorites.some((f) => String(f.id) === String(value.id))) return true;
  return favorites.some((f) => {
    const d = distanceMeters(f.location, value.location);
    return d != null && d <= FAVORITE_MATCH_METERS;
  });
}

function buildOptions(favorites, plan) {
  const options = favorites.map((f) => ({ id: f.id, name: f.name, location: f.location }));
  if (plan) {
    if (!findFavorite(favorites, plan.origin)) {
      options.push({ id: '__origin', name: plan.originName || `Lokasi (${formatCoord(plan.origin)})`, location: plan.origin });
    }
    if (!findFavorite(favorites, plan.destination)) {
      options.push({ id: '__destination', name: plan.destinationName || `Lokasi (${formatCoord(plan.destination)})`, location: plan.destination });
    }
  }
  return options;
}

function prefillValue(favorites, place, source) {
  if (!place || !Array.isArray(place.location)) return null;
  const fav = findFavorite(favorites, place.location);
  if (fav) return favoriteValue(fav);
  const name = meaningfulName(place.name);
  return { source, name: name || '', location: place.location, labelStatus: name ? 'edited' : 'failed' };
}

function favoriteValue(option) {
  return option ? { source: 'favorite', id: option.id, name: option.name, location: option.location } : null;
}

export default function TripFormScreen({ navigation, route }) {
  const plan = route.params ? route.params.plan : null;
  const prefill = !plan && route.params ? route.params.prefill : null;
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [form, setForm] = useState(() => initialForm(plan, prefill));
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const bothChosen = Boolean(origin && destination);
  const nearby = useNearbyReports(bothChosen ? origin.location : null, bothChosen ? destination.location : null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [initialized, setInitialized] = useState(false);
  const [favSave, setFavSave] = useState({ status: 'idle', error: null });
  const [runSave, saving] = useSingleFlight();
  const [runFavorite, savingFavorite] = useSingleFlight();

  const options = useMemo(() => buildOptions(favorites, plan), [favorites, plan]);

  const load = useCallback(async () => {
    setStatus((s) => (s === 'ready' ? s : 'loading'));
    try {
      const items = await ApiService.getFavorites();
      setFavorites(items);
      setLoadError(null);
      setStatus('ready');
    } catch (e) {
      setFavorites([]);
      setLoadError(errorMessage(e));
      setStatus('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (status === 'ready' && !initialized) {
    setInitialized(true);
    if (plan) {
      const opts = buildOptions(favorites, plan);
      setOrigin(favoriteValue(opts.find((x) => x.id === '__origin') || findFavorite(favorites, plan.origin)));
      setDestination(favoriteValue(opts.find((x) => x.id === '__destination') || findFavorite(favorites, plan.destination)));
    } else if (prefill) {
      setOrigin(prefillValue(favorites, prefill.origin, 'map'));
      setDestination(prefillValue(favorites, prefill.destination, 'places'));
    }
  }

  const clearError = (field) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));

  const update = (patch, field) => {
    setForm((f) => ({ ...f, ...patch }));
    if (field) clearError(field);
  };

  const changeOrigin = (value) => {
    setOrigin(value);
    clearError('origin');
  };

  const changeDestination = (value) => {
    setDestination(value);
    if (!value || !destination || !samePoint(value.location, destination.location)) setFavSave({ status: 'idle', error: null });
    clearError('destination');
  };

  const toggleDay = (day) => {
    const next = form.weekdays.includes(day)
      ? form.weekdays.filter((d) => d !== day)
      : [...form.weekdays, day].sort((a, b) => a - b);
    update({ weekdays: next }, 'weekdays');
  };

  const openSearch = () => {
    if (!origin) {
      setErrors((e) => ({ ...e, destination: 'Pilih asal dulu, tempat wisata dicari di sekitar asal.' }));
      return;
    }
    navigation.navigate('PlaceSearch', {
      origin: origin.location,
      originLabel: locationLabel(origin),
      returnTo: route.name,
      returnTarget: 'destination',
    });
  };

  const saveFavorite = () =>
    runFavorite(async () => {
      const name = String(destination.name || '').trim();
      if (!name || name.length > 80) {
        setFavSave({ status: 'idle', error: 'Isi Nama lokasi dulu, maksimal 80 karakter.' });
        return;
      }
      setFavSave({ status: 'idle', error: null });
      try {
        await ApiService.addFavorite({ name, location: destination.location });
        setFavSave({ status: 'saved', error: null });
      } catch (e) {
        setFavSave({ status: 'idle', error: errorMessage(e) });
      }
    });

  const validate = () => {
    const found = validateTrip({ ...form, originId: origin ? 'origin' : null, destinationId: destination ? 'destination' : null });
    if (!found.destination && origin && destination && samePoint(origin.location, destination.location)) {
      found.destination = 'Tujuan harus berbeda dari asal.';
    }
    const clean = Object.fromEntries(Object.entries(found).filter(([, v]) => v));
    setErrors(clean);
    return clean;
  };

  const submit = () =>
    runSave(async () => {
      setSubmitError(null);
      if (hasErrors(validate())) return;
      const payload = {
        kind: form.kind,
        origin: origin.location,
        destination: destination.location,
        vehicle: form.vehicle,
      };
      const originName = meaningfulName(origin.name);
      const destinationName = meaningfulName(destination.name);
      if (originName) payload.originName = originName;
      if (destinationName) payload.destinationName = destinationName;
      if (form.kind === 'routine') {
        payload.weekdays = form.weekdays;
        payload.arrivalTime = form.time.trim();
      } else {
        payload.targetArrival = combineWib(form.date, form.time).iso;
      }
      try {
        const existing = await ApiService.getPlans().catch(() => []);
        if (findDuplicatePlan(existing, payload, plan ? plan.id : null)) {
          setSubmitError('Rute ini sudah ada.');
          return;
        }
        if (plan) await ApiService.updatePlan(plan.id, payload);
        else await ApiService.addPlan(payload);
        navigation.goBack();
      } catch (e) {
        setSubmitError(errorMessage(e));
      }
    });

  const showBusOptions = () => {
    setSubmitError(null);
    if (hasErrors(validate())) return;
    const occurrence = form.kind === 'routine'
      ? nextOccurrence({ kind: 'routine', weekdays: form.weekdays, arrivalTime: form.time.trim() })
      : nextOccurrence({ kind: 'once', targetArrival: combineWib(form.date, form.time).iso });
    if (!occurrence) {
      setErrors((e) => ({ ...e, time: 'Belum ada jadwal tiba dalam 7 hari ke depan.' }));
      return;
    }
    navigation.navigate('TripOptions', {
      origin: origin.location,
      originLabel: locationLabel(origin),
      vehicle: form.vehicle,
      targetArrival: occurrence.iso,
      fromTripForm: true,
      destination: { id: destination.id ?? 'tujuan', name: locationLabel(destination), location: destination.location },
    });
  };

  if (status === 'loading') return <Screen><LoadingState message="Memuat tempat favorit…" /></Screen>;
  if (status === 'error') return <Screen><ErrorState message={loadError} onRetry={load} /></Screen>;

  const errorFields = Object.keys(errors).filter((k) => errors[k]);
  const emptyFavorites = favorites.length === 0 ? (
    <Card style={styles.hintCard} onPress={() => navigation.navigate('Favorites')}>
      <Text style={styles.hintText}>Belum ada tempat favorit. Ketuk untuk menambah, atau pilih cara lain.</Text>
    </Card>
  ) : null;

  const placesMode = {
    value: 'places',
    label: 'Cari tempat wisata',
    icon: 'search-outline',
    render: () => (
      <PrimaryButton
        title={destination && destination.source === 'places' ? 'Cari tempat lain' : 'Cari tempat wisata di sekitar asal'}
        icon="search-outline"
        variant="secondary"
        compact
        onPress={openSearch}
      />
    ),
  };

  const alreadyFavorite = isKnownFavorite(destination, favorites);
  const saveFavoriteFooter = favSave.status === 'saved' ? (
    <Text style={styles.savedText}>Tersimpan sebagai favorit</Text>
  ) : status !== 'ready' ? null : alreadyFavorite ? (
    <View style={styles.knownFavorite} testID="already-favorite">
      <Ionicons name="star" size={16} color={colors.accent} />
      <Text style={styles.knownFavoriteText}>Sudah ada di favorit</Text>
    </View>
  ) : (
    <>
      {favSave.error ? <Text style={styles.error}>{favSave.error}</Text> : null}
      <PrimaryButton
        title="Simpan sebagai favorit (opsional)"
        icon="star-outline"
        variant="secondary"
        compact
        onPress={saveFavorite}
        loading={savingFavorite}
        style={styles.fieldTop}
      />
    </>
  );

  return (
    <Screen
      footer={<PrimaryButton title={plan ? 'Simpan Perubahan' : 'Simpan Rute'} onPress={submit} loading={saving} />}
    >
      {errorFields.length ? (
        <ErrorBanner message={`Periksa kembali: ${errorFields.map((k) => FIELD_LABELS[k] || k).join(', ')}.`} />
      ) : null}
      <ErrorBanner message={submitError} />
      {prefill ? (
        <Text style={styles.prefillNote}>
          {form.time
            ? 'Asal, tujuan, mode perjalanan, dan jam tiba sudah terisi. Tinggal pilih hari.'
            : 'Asal, tujuan, dan mode perjalanan sudah terisi. Tinggal pilih hari dan jam tiba.'}
        </Text>
      ) : null}

      <SegmentedControl
        options={[
          { value: 'routine', label: 'Rutin' },
          { value: 'once', label: 'Sekali jalan' },
        ]}
        value={form.kind}
        onChange={(kind) => {
          update({ kind });
          setErrors({});
        }}
        style={styles.block}
      />

      <LocationPicker
        id="origin"
        label="Asal"
        value={origin}
        onChange={changeOrigin}
        favorites={options}
        favoritesState={emptyFavorites}
        navigation={navigation}
        route={route}
        error={errors.origin}
      />
      <LocationPicker
        id="destination"
        label="Tujuan"
        value={destination}
        onChange={changeDestination}
        favorites={options}
        favoritesState={emptyFavorites}
        extraModes={[placesMode]}
        mapCenter={origin ? origin.location : undefined}
        navigation={navigation}
        route={route}
        error={errors.destination}
        footer={saveFavoriteFooter}
      />
      {bothChosen ? (
        <ReportWarning
          nearby={nearby}
          originName={locationLabel(origin)}
          destinationName={locationLabel(destination)}
          style={styles.reportWarning}
        />
      ) : null}

      <SectionTitle style={styles.modeTitle}>Mode perjalanan</SectionTitle>
      <SegmentedControl options={TRAVEL_MODES} value={form.vehicle} onChange={(vehicle) => update({ vehicle }, 'vehicle')} />
      {errors.vehicle ? <Text style={styles.error}>{errors.vehicle}</Text> : null}

      {form.kind === 'routine' ? (
        <>
          <Text style={[styles.label, styles.fieldTop]}>Hari</Text>
          <View style={styles.chipRow}>
            {WEEKDAYS.map((d) => (
              <Chip key={d.value} label={d.short} selected={form.weekdays.includes(d.value)} onPress={() => toggleDay(d.value)} />
            ))}
          </View>
          {errors.weekdays ? <Text style={styles.error}>{errors.weekdays}</Text> : null}
          <TextField
            label="Jam tiba (WIB)"
            value={form.time}
            onChangeText={(t) => update({ time: t }, 'time')}
            placeholder="07:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={errors.time}
            hint="Format 24 jam HH:MM"
            style={styles.fieldTop}
          />
        </>
      ) : (
        <>
          <TextField
            label="Tanggal"
            value={form.date}
            onChangeText={(t) => update({ date: t }, 'date')}
            placeholder="2026-11-24"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            error={errors.date}
            hint="Format YYYY-MM-DD, maksimal 7 hari dari sekarang"
            style={styles.fieldTop}
          />
          <TextField
            label="Jam tiba (WIB)"
            value={form.time}
            onChangeText={(t) => update({ time: t }, 'time')}
            placeholder="07:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={errors.time}
            hint="Format 24 jam HH:MM"
          />
        </>
      )}

      {destination ? (
        <PrimaryButton
          title="Lihat opsi bus"
          icon="bus-outline"
          variant="secondary"
          onPress={showBusOptions}
          style={styles.busButton}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  prefillNote: {
    marginBottom: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.textSecondary,
  },
  block: {
    marginBottom: spacing.lg,
  },
  modeTitle: {
    marginTop: 0,
  },
  reportWarning: {
    marginTop: 0,
    marginBottom: spacing.lg,
  },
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
  error: {
    marginTop: spacing.xs,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.danger,
  },
  hintCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  hintText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primary,
  },
  fieldTop: {
    marginTop: spacing.lg,
  },
  knownFavorite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  knownFavoriteText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
  savedText: {
    marginTop: spacing.md,
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.primary,
  },
  busButton: {
    marginTop: spacing.lg,
  },
});
