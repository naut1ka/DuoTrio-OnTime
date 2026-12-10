import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Screen from '../../components/Screen';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import { ErrorBanner } from '../../components/ErrorState';
import { useAuth } from '../../context/AuthContext';
import { ApiError, errorMessage } from '../../services/ApiService';
import { hasErrors, validateLogin } from '../../utils/validation';
import { colors, fonts, spacing } from '../../theme';

export default function LoginScreen({ navigation }) {
  const { signIn, sessionExpired } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  const submit = async () => {
    if (busy.current) return;
    const found = validateLogin({ email, password });
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    busy.current = true;
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (error) {
      busy.current = false;
      if (error instanceof ApiError && error.status === 401) setFormError('Email atau password salah');
      else if (error instanceof ApiError && error.status === 400) setFormError('Email atau password belum valid.');
      else setFormError(errorMessage(error));
      setSubmitting(false);
    }
  };

  return (
    <Screen topInset>
      <View style={styles.brand}>
        <Text style={styles.logo}>OnTime</Text>
        <Text style={styles.tagline}>Tahu kapan harus berangkat, tiba tepat waktu.</Text>
      </View>

      <Text style={styles.heading}>Masuk</Text>
      {sessionExpired ? <ErrorBanner message="Sesi berakhir. Silakan masuk kembali." /> : null}
      <ErrorBanner message={formError} />

      <TextField
        label="Email"
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          if (errors.email) setErrors((e) => ({ ...e, email: undefined }));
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
          if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
        }}
        placeholder="Password"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="password"
        error={errors.password}
        returnKeyType="go"
        onSubmitEditing={submit}
      />

      <PrimaryButton title="Masuk" onPress={submit} loading={submitting} style={styles.button} />

      <Pressable onPress={() => navigation.navigate('Register')} style={styles.link} accessibilityRole="link">
        <Text style={styles.linkText}>
          Belum punya akun? <Text style={styles.linkStrong}>Daftar</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: {
    marginTop: spacing.xxl,
    marginBottom: spacing.xxl,
  },
  logo: {
    fontFamily: fonts.serif,
    fontSize: 44,
    color: colors.primary,
  },
  tagline: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 18,
    color: colors.textSecondary,
  },
  heading: {
    fontFamily: fonts.serif,
    fontSize: 26,
    color: colors.text,
    marginBottom: spacing.lg,
  },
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
