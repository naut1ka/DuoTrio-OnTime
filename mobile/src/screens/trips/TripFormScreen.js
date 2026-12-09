import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import SegmentedControl from '../../components/SegmentedControl';
import EmptyState from '../../components/EmptyState';
import ErrorState, { ErrorBanner } from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import ApiService, { errorMessage } from '../../services/ApiService';
import { WEEKDAYS, combineWib, splitIsoToInputs, todayInput } from '../../utils/time';
import { VEHICLES, findFavorite, formatCoord } from '../../utils/places';
import { hasErrors, validateTrip } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

const FIELD_LABELS = {
  origin: 'Asal',
  destination: 'Tujuan',
  vehicle: 'Kendaraan',
  weekdays: 'Hari',
  date: 'Tanggal',
  time: 'Jam tiba',
};

function initialForm(plan) {
  if (!plan) {
    return { kind: 'routine', originId: null, destinationId: null, vehicle: 'motorcycle', weekdays: [1, 2, 3, 4, 5], date: todayInput(1), time: '07:00' };
  }
  const base = { kind: plan.kind === 'once' ? 'once' : 'routine', originId: null, destinationId: null, vehicle: plan.vehicle || 'motorcycle' };
  if (base.kind === 'routine') {
    return { ...base, weekdays: Array.isArray(plan.weekdays) ? plan.weekdays : [], date: todayInput(1), time: plan.arrivalTime || '' };
  }
  const { date, time } = splitIsoToInputs(plan.targetArrival);
  return { ...base, weekdays: [1, 2, 3, 4, 5], date, time };
}

function buildOptions(favorites, plan) {
  const options = favorites.map((f) => ({ id: f.id, name: f.name, location: f.location }));
  if (plan) {
    if (!findFavorite(favorites, plan.origin)) {
      options.push({ id: '__origin', name: `Asal tersimpan (${formatCoord(plan.origin)})`, location: plan.origin });
    }
    if (!findFavorite(favorites, plan.destination)) {
      options.push({ id: '__destination', name: `Tujuan tersimpan (${formatCoord(plan.destination)})`, location: plan.destination });
    }
  }
  return options;
}

export default function TripFormScreen({ navigation, route }) {
  const plan = route.params ? route.params.plan : null;
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [form, setForm] = useState(() => initialForm(plan));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const options = useMemo(() => buildOptions(favorites, plan), [favorites, plan]);

  const load = useCallback(async () => {
    setStatus((s) => (s === 'ready' ? s : 'loading'));
    try {
      const items = await ApiService.getFavorites();
      setFavorites(items);
      setLoadError(null);
      setStatus('ready');
    } catch (e) {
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
      const o = opts.find((x) => x.id === '__origin') || findFavorite(favorites, plan.origin);
      const d = opts.find((x) => x.id === '__destination') || findFavorite(favorites, plan.destination);
      setForm((f) => ({ ...f, originId: o ? o.id : null, destinationId: d ? d.id : null }));
    }
  }

  const update = (patch, field) => {
    setForm((f) => ({ ...f, ...patch }));
    if (field && errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const toggleDay = (day) => {
    const next = form.weekdays.includes(day)
      ? form.weekdays.filter((d) => d !== day)
      : [...form.weekdays, day].sort((a, b) => a - b);
    update({ weekdays: next }, 'weekdays');
  };

  const submit = async () => {
    const found = validateTrip(form);
    const clean = Object.fromEntries(Object.entries(found).filter(([, v]) => v));
    setErrors(clean);
    setSubmitError(null);
    if (hasErrors(clean)) return;
    const origin = options.find((o) => o.id === form.originId);
    const destination = options.find((o) => o.id === form.destinationId);
    const payload = {
      kind: form.kind,
      origin: origin.location,
      destination: destination.location,
      vehicle: form.vehicle,
    };
    if (form.kind === 'routine') {
      payload.weekdays = form.weekdays;
      payload.arrivalTime = form.time.trim();
    } else {
      payload.targetArrival = combineWib(form.date, form.time).iso;
    }
    setSaving(true);
    try {
      if (plan) await ApiService.updatePlan(plan.id, payload);
      else await ApiService.addPlan(payload);
      navigation.goBack();
    } catch (e) {
      setSubmitError(errorMessage(e));
      setSaving(false);
    }
  };

  if (status === 'loading') return <Screen><LoadingState message="Memuat tempat favorit…" /></Screen>;
  if (status === 'error') return <Screen><ErrorState message={loadError} onRetry={load} /></Screen>;

  if (favorites.length === 0 && !plan) {
    return (
      <Screen>
        <EmptyState
          icon="star-outline"
          title="Belum ada tempat favorit"
          message="Simpan minimal dua tempat, misalnya kos dan kampus, untuk dipilih sebagai asal dan tujuan."
          actionLabel="Tambah Tempat Favorit"
          onAction={() => navigation.navigate('Favorites')}
        />
      </Screen>
    );
  }

  const errorFields = Object.keys(errors).filter((k) => errors[k]);

  return (
    <Screen
      footer={<PrimaryButton title={plan ? 'Simpan Perubahan' : 'Simpan Perjalanan'} onPress={submit} loading={saving} />}
    >
      {errorFields.length ? (
        <ErrorBanner message={`Periksa kembali: ${errorFields.map((k) => FIELD_LABELS[k] || k).join(', ')}.`} />
      ) : null}
      <ErrorBanner message={submitError} />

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

      <PlacePicker
        label="Asal"
        options={options}
        selectedId={form.originId}
        onSelect={(id) => update({ originId: id }, 'origin')}
        error={errors.origin}
      />
      <PlacePicker
        label="Tujuan"
        options={options}
        selectedId={form.destinationId}
        onSelect={(id) => update({ destinationId: id }, 'destination')}
        error={errors.destination}
      />
      {favorites.length < 2 ? (
        <Card style={styles.hintCard} onPress={() => navigation.navigate('Favorites')}>
          <Text style={styles.hintText}>Perlu tempat lain? Ketuk untuk menambah tempat favorit.</Text>
        </Card>
      ) : null}

      <Text style={styles.label}>Kendaraan</Text>
      <View style={styles.chipRow}>
        {VEHICLES.map((v) => (
          <Chip
            key={v.value}
            label={v.label}
            icon={v.icon}
            selected={form.vehicle === v.value}
            onPress={() => update({ vehicle: v.value }, 'vehicle')}
          />
        ))}
      </View>
      {errors.vehicle ? <Text style={styles.error}>{errors.vehicle}</Text> : null}

      {form.kind === 'routine' ? (
        <>
          <Text style={styles.label}>Hari</Text>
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
    </Screen>
  );
}

function PlacePicker({ label, options, selectedId, onSelect, error }) {
  return (
    <View style={styles.block}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((o) => (
          <Chip key={String(o.id)} label={o.name} icon="location-outline" selected={selectedId === o.id} onPress={() => onSelect(o.id)} />
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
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
    marginBottom: spacing.lg,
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
});
