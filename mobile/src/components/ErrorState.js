import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from './PrimaryButton';
import { colors, fonts, radius, spacing } from '../theme';

export default function ErrorState({ message, onRetry, retryLabel = 'Coba lagi', retryDisabled = false, style }) {
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.box}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
        <Text style={styles.title}>Ada yang tidak beres</Text>
        <Text style={styles.message}>{message || 'Terjadi kesalahan yang tidak terduga.'}</Text>
      </View>
      {onRetry ? (
        <PrimaryButton title={retryLabel} icon="refresh-outline" onPress={onRetry} disabled={retryDisabled} style={styles.button} />
      ) : null}
    </View>
  );
}

export function ErrorBanner({ message, style }) {
  if (!message) return null;
  return (
    <View style={[styles.banner, style]} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={20} color={colors.danger} style={styles.bannerIcon} />
      <Text style={styles.bannerText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  box: {
    alignItems: 'center',
    backgroundColor: colors.dangerBg,
    borderRadius: radius.card,
    padding: spacing.xl,
  },
  title: {
    marginTop: spacing.sm,
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.danger,
  },
  message: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.danger,
    textAlign: 'center',
  },
  button: {
    marginTop: spacing.lg,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.dangerBg,
    borderRadius: radius.button,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  bannerIcon: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  bannerText: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.danger,
  },
});
