import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from './PrimaryButton';
import { colors, fonts, radius, spacing } from '../theme';

export default function NoticeBanner({ icon = 'information-circle-outline', title, message, actionLabel, onAction, actionDisabled, style }) {
  return (
    <View style={[styles.banner, style]} accessibilityRole="alert">
      <View style={styles.row}>
        <Ionicons name={icon} size={20} color={colors.info} style={styles.icon} />
        <View style={styles.textWrap}>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}
        </View>
      </View>
      {actionLabel && onAction ? (
        <PrimaryButton
          title={actionLabel}
          icon="refresh-outline"
          variant="secondary"
          compact
          onPress={onAction}
          disabled={actionDisabled}
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.infoBg,
    borderRadius: radius.button,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  icon: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.info,
  },
  message: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.info,
  },
  button: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
  },
});
