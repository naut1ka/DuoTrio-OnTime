import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, spacing } from '../theme';

export default function Chip({ label, selected = false, onPress, icon, tone = 'primary', style, disabled, accessibilityLabel }) {
  const info = tone === 'info';
  const content = (
    <View style={styles.row}>
      {icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={selected ? colors.onPrimary : info ? colors.info : colors.textSecondary}
          style={styles.icon}
        />
      ) : null}
      <Text
        style={[
          styles.text,
          info && styles.textInfo,
          selected && styles.textSelected,
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );

  const base = [styles.chip, info && styles.chipInfo, selected && styles.chipSelected, style];

  if (!onPress) return <View style={base}>{content}</View>;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [...base, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm,
    minHeight: 38,
    justifyContent: 'center',
  },
  chipInfo: {
    backgroundColor: colors.infoBg,
    borderColor: colors.infoBg,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    flexShrink: 0,
    marginRight: spacing.xs + 2,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.display,
    fontSize: 15,
    color: colors.text,
  },
  textInfo: {
    color: colors.info,
  },
  textSelected: {
    color: colors.onPrimary,
  },
});
