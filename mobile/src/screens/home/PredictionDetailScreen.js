import { StyleSheet, Text, View } from 'react-native';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import Chip from '../../components/Chip';
import EmptyState from '../../components/EmptyState';
import NoticeBanner from '../../components/NoticeBanner';
import { addMinutes, formatClock, formatDate } from '../../utils/time';
import { estimateNote, sourceChipLabel } from '../../utils/departures';
import { colors, fonts, radius, spacing } from '../../theme';

const CONFIDENCE_LABEL = { high: 'Tinggi', medium: 'Sedang', low: 'Rendah' };
const SOURCE_LABEL = { personal: 'Riwayatmu', collective: 'Riwayat pengguna' };

export default function PredictionDetailScreen({ navigation, route }) {
  const params = route.params || {};
  const prediction = params.prediction;
  const slots = prediction && Array.isArray(prediction.slots) ? prediction.slots : [];
  const latest = prediction ? prediction.latestSafe : null;
  const fastest = prediction ? prediction.fastest : null;

  if (!prediction || slots.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon="time-outline"
          title="Belum ada slot keberangkatan"
          message="Prediksi belum tersedia untuk rencana ini."
          actionLabel="Kembali ke Beranda"
          onAction={() => navigation.goBack()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.summary}>
        <Text style={styles.route}>
          {params.originName || 'Asal'} <Text style={styles.arrow}>→</Text> {params.destinationName || 'Tujuan'}
        </Text>
        <Text style={styles.target}>
          Target tiba {formatClock(prediction.targetArrival)} · {formatDate(prediction.targetArrival)}
        </Text>
        <Text style={styles.buffer}>Cadangan waktu {prediction.bufferMinutes ?? 5} menit sudah diperhitungkan.</Text>
      </View>

      {estimateNote(prediction) ? (
        <NoticeBanner icon="information-circle-outline" message={estimateNote(prediction)} />
      ) : null}

      <View style={styles.headerRow}>
        <Text style={[styles.headerCell, styles.colDepart]}>Berangkat</Text>
        <Text style={[styles.headerCell, styles.colArrive]}>Tiba</Text>
        <Text style={[styles.headerCell, styles.colDuration]}>Durasi</Text>
      </View>

      {slots.map((slot) => {
        const isLatest = latest && latest.departure === slot.departure;
        const isFastest = fastest && fastest.departure === slot.departure;
        const late = slot.meetsTarget === false;
        return (
          <Card
            key={slot.departure}
            style={[
              styles.slot,
              isLatest && styles.slotLatest,
              isFastest && !isLatest && styles.slotFastest,
              late && styles.slotLate,
            ]}
          >
            <View style={styles.row}>
              <Text style={[styles.clock, styles.colDepart]}>{formatClock(slot.departure)}</Text>
              <Text style={[styles.cell, styles.colArrive]}>
                {formatClock(addMinutes(slot.departure, slot.durationMinutes))}
              </Text>
              <Text style={[styles.cell, styles.colDuration]}>{slot.durationMinutes} mnt</Text>
            </View>
            <View style={styles.tags}>
              {isLatest ? <Chip selected label="Paling lambat" icon="checkmark-circle-outline" /> : null}
              {isFastest ? <Chip tone="info" label="Tercepat" icon="flash-outline" /> : null}
              {late ? <Chip label="Lewat target" icon="close-circle-outline" style={styles.lateChip} /> : null}
              <Chip label={`Keyakinan ${CONFIDENCE_LABEL[slot.confidence] || '-'}`} />
              {sourceChipLabel(slot.source) ? (
                <Chip tone="info" icon="analytics-outline" label={sourceChipLabel(slot.source)} />
              ) : null}
              {SOURCE_LABEL[slot.source] || slot.weatherAvailable === false ? (
                <Text style={styles.source}>
                  {[SOURCE_LABEL[slot.source], slot.weatherAvailable === false ? 'tanpa data cuaca' : null].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    marginBottom: spacing.lg,
  },
  route: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  arrow: {
    color: colors.primary,
  },
  target: {
    marginTop: spacing.xs,
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.textSecondary,
  },
  buffer: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.textSecondary,
  },
  headerRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  headerCell: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  colDepart: {
    flex: 1.2,
  },
  colArrive: {
    flex: 1,
  },
  colDuration: {
    flex: 1,
    textAlign: 'right',
  },
  slot: {
    marginBottom: spacing.md,
  },
  slotLatest: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  slotFastest: {
    borderColor: colors.info,
    borderWidth: 2,
  },
  slotLate: {
    opacity: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  clock: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  cell: {
    fontFamily: fonts.sansBold,
    fontSize: 18,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  lateChip: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBg,
    borderRadius: radius.pill,
  },
  source: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
});
