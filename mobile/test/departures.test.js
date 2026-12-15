import { estimateNote, planDepartures, sourceChipLabel } from '../src/utils/departures';
import { mapPrediction } from '../src/services/mappers';
import { formatClock } from '../src/utils/time';

const TARGET = '2026-12-14T07:00:00+07:00';
const NOW = Date.parse('2026-12-14T03:30:00+07:00');

function backendSlots({ target = TARGET, duration = 5, source = 'osrm', durations = {} } = {}) {
  const end = Date.parse(target);
  const slots = [];
  for (let offset = 180; offset >= 0; offset -= 15) {
    const time = end - offset * 60000;
    const departure = new Date(time).toISOString();
    const clock = formatClock(departure);
    const minutes = durations[clock] ?? duration;
    slots.push({ departure, durationMinutes: minutes, source, confidence: 'low', weatherAvailable: true, meetsTarget: time + (minutes + 5) * 60000 <= end });
  }
  return { targetArrival: target, bufferMinutes: 5, slots, latestSafe: slots.filter((s) => s.meetsTarget).pop(), fastest: slots[0] };
}

const clocks = (prediction) => prediction.slots.map((s) => formatClock(s.departure));

describe('slot keberangkatan di sekitar target', () => {
  it('target 07.00, durasi 5 + cadangan 5: paling lambat 06.50, bukan mulai 04.00', () => {
    const result = planDepartures(backendSlots(), { now: NOW });
    expect(formatClock(result.latestSafe.departure)).toBe('06.50');
    expect(clocks(result)).toEqual(['06.35', '06.40', '06.45', '06.50', '06.55']);
    expect(result.slots[result.slots.length - 1].meetsTarget).toBe(false);
    expect(result.slots.slice(0, 4).every((s) => s.meetsTarget)).toBe(true);
    expect(clocks(result)).not.toContain('04.00');
  });

  it('durasi tiap slot memakai durasi backend untuk jam itu (jam sibuk lebih lama)', () => {
    const result = planDepartures(backendSlots({ duration: 10, durations: { '06.45': 13, '06.30': 13 } }), { now: NOW });
    expect(formatClock(result.latestSafe.departure)).toBe('06.40');
    expect(result.latestSafe.durationMinutes).toBe(13);
    expect(result.slots.every((s) => Date.parse(s.departure) <= Date.parse(TARGET))).toBe(true);
    expect(result.slots.filter((s) => s.meetsTarget)).toHaveLength(4);
  });

  it('format jam tetap WIB dengan offset', () => {
    const result = planDepartures(backendSlots(), { now: NOW });
    expect(result.latestSafe.departure).toBe('2026-12-14T06:50:00+07:00');
  });

  it('tidak membuat slot sebelum sekarang', () => {
    const result = planDepartures(backendSlots(), { now: Date.parse('2026-12-14T06:42:00+07:00') });
    expect(clocks(result)).toEqual(['06.45', '06.50', '06.55']);
  });

  it('tercepat diambil dari slot yang memenuhi target', () => {
    const result = planDepartures(backendSlots({ duration: 8, durations: { '06.30': 6 } }), { now: NOW });
    expect(result.fastest.durationMinutes).toBe(6);
    expect(result.fastest.meetsTarget).toBe(true);
  });

  it('kalau tidak ada slot yang memenuhi, data backend tidak diubah', () => {
    const original = backendSlots({ duration: 400 });
    expect(planDepartures(original, { now: NOW })).toBe(original);
  });

  it('tanpa slot atau target, data dikembalikan apa adanya', () => {
    const empty = { targetArrival: TARGET, bufferMinutes: 5, slots: [], latestSafe: null, fastest: null };
    expect(planDepartures(empty, { now: NOW })).toBe(empty);
    expect(planDepartures(null)).toBeNull();
  });

  it('mapPrediction (Hasil/TripOptions) ikut memakai slot di sekitar target', () => {
    jest.useFakeTimers({ now: NOW });
    const mapped = mapPrediction(backendSlots());
    jest.useRealTimers();
    expect(formatClock(mapped.latestSafe.departure)).toBe('06.50');
  });
});

describe('label sumber durasi', () => {
  it('fallback rute: chip Tanpa data lalu lintas + penjelasan', () => {
    expect(sourceChipLabel('osrm')).toBe('Tanpa data lalu lintas');
    expect(estimateNote({ slots: [{ source: 'osrm' }] })).toBe('Durasi dihitung dari jarak rute; prediksi lalu lintas belum tersedia.');
  });

  it('riwayat pribadi/kolektif: tanpa chip dan tanpa penjelasan', () => {
    expect(sourceChipLabel('personal')).toBeNull();
    expect(sourceChipLabel('collective')).toBeNull();
    expect(estimateNote({ slots: [{ source: 'personal' }, { source: 'collective' }] })).toBeNull();
  });
});
