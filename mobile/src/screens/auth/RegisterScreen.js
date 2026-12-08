import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Screen from '../../components/Screen';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import { ErrorBanner } from '../../components/ErrorState';
import { useAuth } from '../../context/AuthContext';
import ApiService, { ApiError, errorMessage } from '../../services/ApiService';
import { hasErrors, validateRegister } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

export default function RegisterScreen({ navigation }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const clear = (field) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    const found = validateRegister({ email, password, confirm });
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setSubmitting(true);
    try {
      await ApiService.register(email.trim(), password);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setErrors((e) => ({ ...e, email: 'Email sudah terdaftar' }));
        setFormError('Email sudah terdaftar');
      } else if (error instanceof ApiError && error.status === 400) {
        setFormError('Email harus mengandung @ dan password minimal 8 karakter.');
      } else {
        setFormError(errorMessage(error));
      }
      setSubmitting(false);
      return;
    }
    try {
      await signIn(email.trim(), password);
    } catch (error) {
      setSubmitting(false);
      setFormError(`Akun berhasil dibuat, tetapi gagal masuk otomatis. ${errorMessage(error)}`);
    }
  };

  return (
    <Screen title="Buat akun" subtitle="Simpan rencana perjalananmu dan dapatkan jam berangkat yang aman.">
      <ErrorBanner message={formError} />
      <TextField
        label="Email"
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          clear('email');
        }}
        placeholder="nama@contoh.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        error={errors.email}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={(t) => {
          setPassword(t);
          clear('password');
        }}
        placeholder="Minimal 8 karakter"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        error={errors.password}
      />
      <TextField
        label="Konfirmasi password"
        value={confirm}
        onChangeText={(t) => {
          setConfirm(t);
          clear('confirm');
        }}
        placeholder="Ulangi password"
        secureTextEntry
        autoCapitalize="none"
        error={errors.confirm}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <PrimaryButton title="Daftar" onPress={submit} loading={submitting} style={styles.button} />
      <Pressable onPress={() => navigation.goBack()} style={styles.link} accessibilityRole="link">
        <Text style={styles.linkText}>
          Sudah punya akun? <Text style={styles.linkStrong}>Masuk</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: spacing.sm,
  },
  link: {
    marginTop: spacing.xl,
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  linkText: {
    fontFamily: fonts.sans,
    fontSize: 17,
    color: colors.textSecondary,
  },
  linkStrong: {
    fontFamily: fonts.sansBold,
    color: colors.primary,
  },
});
