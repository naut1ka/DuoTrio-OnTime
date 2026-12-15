import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Chip from './Chip';
import { REPORT_KIND_ICON, REPORT_KIND_TITLE, reportDetail, reportSummary } from '../utils/reports';
import { colors, fonts, radius, spacing } from '../theme';

export const REPORTS_FAILED = 'Laporan sekitar tidak bisa dimuat';

export function reportWarningText(nearby, names) {
  if (!nearby || nearby.status !== 'ready') return null;
  return reportSummary(nearby.reports, names);
}

export default function ReportWarning({ nearby, originName, destinationName, style }) {
  const [open, setOpen] = useState(false);
  if (!nearby) return null;
  const names = { originName, destinationName };

  if (nearby.status === 'error') {
    return (
      <View style={[styles.failed, style]} testID="report-warning-failed">
        <Ionicons name="cloud-offline-outline" size={16} color={colors.textSecondary} />
        <Text style={styles.failedText}>{REPORTS_FAILED}</Text>
        <Chip label="Coba lagi" icon="refresh-outline" onPress={nearby.reload} accessibilityLabel="Coba lagi memuat laporan sekitar" />
      </View>
    );
  }

  const summary = reportWarningText(nearby, names);
  if (!summary) return null;

  return (
    <Pressable
      onPress={() => setOpen((v) => !v)}
      accessibilityRole="button"
      accessibilityLabel={summary}
      accessibilityState={{ expanded: open }}
      testID="report-warning"
      style={({ pressed }) => [styles.card, pressed && styles.pressed, style]}
    >
      <View style={styles.row}>
        <Ionicons name="warning-outline" size={22} color={colors.danger} style={styles.icon} />
        <Text style={styles.summary}>{summary}</Text>
      </View>
      {open ? (
        <View style={styles.list}>
          {nearby.reports.map((r) => (
            <View key={String(r.id)} style={styles.item}>
              <Ionicons name={REPORT_KIND_ICON[r.kind] || 'alert-circle-outline'} size={18} color={colors.danger} style={styles.icon} />
              <View style={styles.flex}>
                <Text style={styles.itemTitle}>{REPORT_KIND_TITLE[r.kind] || 'Gangguan jalan'}</Text>
                <Text style={styles.itemText}>{reportDetail(r, names)}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.toggle}>
        <Text style={styles.toggleText}>
          {open ? 'Sembunyikan daftar laporan' : `Lihat ${nearby.reports.length} laporan`}
        </Text>
        <Ionicons name={open ? 'chevron-up-outline' : 'chevron-down-outline'} size={16} color={colors.danger} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.danger,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.dangerPressed,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  icon: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  flex: {
    flex: 1,
  },
  summary: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.danger,
  },
  list: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  itemTitle: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.danger,
  },
  itemText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.text,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  toggleText: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: colors.danger,
  },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  failedText: {
    flexShrink: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
});
