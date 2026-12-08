import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Screen from '../../components/Screen';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import Chip from '../../components/Chip';
import { ErrorBanner } from '../../components/ErrorState';
import ApiService, { errorMessage } from '../../services/ApiService';
import { hasErrors, validatePlace } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

const EXAMPLES = [
  { name: 'Kampus ITB', latitude: '-6.8915', longitude: '107.6107' },
];

export default function EditPlaceScreen({ navigation, route }) {
  const place = route.params ? route.params.place : null;
  const [name, setName] = useState(place ? place.name : '');
  const [latitude, setLatitude] = useState(place ? String(place.location[0]) : '');
  const [longitude, setLongitude] = useState(place ? String(place.location[1]) : '');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const clear = (field) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const fillExample = (ex) => {
    setName(ex.name);
    setLatitude(ex.latitude);
    setLongitude(ex.longitude);
    setErrors({});
  };

  const save = async () => {
    const { errors: found, value } = validatePlace({ name, latitude, longitude });
    setErrors(found);
    setSubmitError(null);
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
        onPress: async () => {
          setDeleting(true);
          try {
            await ApiService.deleteFavorite(place.id);
            navigation.goBack();
          } catch (e) {
            setSubmitError(errorMessage(e));
            setDeleting(false);
          }
        },
      },
    ]);
  };

  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <Screen footer={<PrimaryButton title={place ? 'Simpan Perubahan' : 'Simpan Tempat'} onPress={save} loading={saving} />}>
      {errorCount ? <ErrorBanner message="Periksa kembali isian yang ditandai." /> : null}
      <ErrorBanner message={submitError} />

      {!place ? (
        <View style={styles.examples}>
          <Text style={styles.label}>Isi cepat</Text>
          <View style={styles.row}>
            {EXAMPLES.map((ex) => (
              <Chip key={ex.name} label={ex.name} icon="school-outline" tone="info" onPress={() => fillExample(ex)} />
            ))}
          </View>
        </View>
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
      <TextField
        label="Latitude"
        value={latitude}
        onChangeText={(t) => {
          setLatitude(t);
          clear('latitude');
        }}
        placeholder="-6.8915"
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
        }}
        placeholder="107.6107"
        keyboardType="numbers-and-punctuation"
        error={errors.longitude}
        hint="Antara -180 dan 180"
      />
      <Text style={styles.tip}>
        Tip: buka Google Maps, tekan lama pada lokasi, lalu salin angka koordinat yang muncul.
      </Text>

      {place ? (
        <PrimaryButton title="Hapus Tempat" icon="trash-outline" variant="danger" onPress={remove} loading={deleting} style={styles.delete} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  examples: {
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tip: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
  },
  delete: {
    marginTop: spacing.xl,
  },
});
