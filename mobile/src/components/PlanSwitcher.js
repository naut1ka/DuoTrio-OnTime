import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from './PrimaryButton';
import { formatClock, formatDate, nextOccurrence } from '../utils/time';
import { vehicleLabel } from '../utils/places';
import { colors, fonts, radius, spacing } from '../theme';

function Option({ title, subtitle, selected, disabled, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, disabled && styles.optionDisabled, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.primary : colors.textSecondary} />
      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.optionSub}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

export default function PlanSwitcher({ visible, plans, selectedId, nameOf, onSelect, onClose }) {
  const now = new Date();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID="plan-switcher">
          <Text style={styles.title}>Pilih rute rutin di Beranda</Text>
          <ScrollView style={styles.list}>
            <Option
              title="Otomatis (terdekat)"
              subtitle="Selalu tampilkan rute dengan jadwal tiba paling dekat."
              selected={selectedId == null}
              onPress={() => onSelect(null)}
            />
            {plans.map((plan) => {
              const occurrence = nextOccurrence(plan, now);
              const subtitle = occurrence
                ? `${vehicleLabel(plan.vehicle)} · Tiba ${formatDate(occurrence.date)}, ${formatClock(occurrence.date)}`
                : 'Tidak ada jadwal dalam 7 hari ke depan.';
              return (
                <Option
                  key={plan.id}
                  title={`${nameOf(plan.origin, plan.originName)} → ${nameOf(plan.destination, plan.destinationName)}`}
                  subtitle={subtitle}
                  selected={selectedId != null && String(selectedId) === String(plan.id)}
                  disabled={!occurrence}
                  onPress={() => onSelect(plan.id)}
                />
              );
            })}
          </ScrollView>
          <PrimaryButton title="Tutup" variant="secondary" compact onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(46, 33, 22, 0.55)',
  },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.text,
    marginBottom: spacing.md,
  },
  list: {
    marginBottom: spacing.md,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.button,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  optionSelected: {
    borderColor: colors.primary,
  },
  optionDisabled: {
    opacity: 0.5,
  },
  optionText: {
    flex: 1,
    marginLeft: spacing.md,
  },
  optionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.text,
  },
  optionSub: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
});
