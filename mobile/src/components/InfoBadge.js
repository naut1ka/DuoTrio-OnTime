import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, spacing } from '../theme';

export default function InfoBadge({ label, icon, tone = 'neutral', style, testID }) {
  const info = tone === 'info';
  return (
    <View style={[styles.badge, info ? styles.badgeInfo : styles.badgeNeutral, style]} testID={testID}>
      {icon ? (
        <View style={styles.icon} testID={testID ? `${testID}-icon` : undefined}>
          <Ionicons name={icon} size={16} color={info ? colors.info : colors.textSecondary} />
        </View>
      ) : null}
      <Text style={[styles.text, info ? styles.textInfo : styles.textNeutral]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: radius.button,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  badgeInfo: {
    backgroundColor: colors.infoBg,
    borderColor: colors.infoBg,
  },
  badgeNeutral: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  icon: {
    flexShrink: 0,
    marginRight: spacing.sm,
    marginTop: 2,
  },
  text: {
    flex: 1,
    flexShrink: 1,
    flexWrap: 'wrap',
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 20,
  },
  textInfo: {
    color: colors.info,
  },
  textNeutral: {
    color: colors.text,
  },
});
