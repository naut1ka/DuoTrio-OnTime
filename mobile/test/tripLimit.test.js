import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import ApiService from '../src/services/ApiService';
import OverdueTripPrompt from '../src/components/OverdueTripPrompt';
import OverdueTripBanner from '../src/components/OverdueTripBanner';
import OverdueTripGate from '../src/components/OverdueTripGate';
import {
  MAX_TRIP_MINUTES,
  expectedMinutesFrom,
  isTripOverdue,
  resolveArrivalTime,
  tripDeadline,
  tripLimitMinutes,
} from '../src/utils/tripLimit';
import { wibToDate } from '../src/utils/time';
import { mockFetch } from './helpers/fetchMock';

const MIN = 60000;
const START = wibToDate(2026, 12, 12, 7, 0).getTime();
const trip = { id: 7, startedAt: START, origin: [-6.88, 107.62], destination: [-6.89, 107.61], vehicle: 'motorcycle', expectedMinutes: 30 };

function finishCalls(fetchFn) {
  return fetchFn.mock.calls.filter(([url]) => url.includes('/finish'));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('batas wajar perjalanan', () => {
  it.each([
    [10, 70],
    [30, 90],
    [45, 135],
    [60, 180],
    [90, 240],
    [200, 240],
    [null, MAX_TRIP_MINUTES],
    [0, MAX_TRIP_MINUTES],
  ])('prediksi %s menit → batas %s menit', (expected, limit) => {
    expect(tripLimitMinutes(expected)).toBe(limit);
  });

  it('lewat batas dianggap lupa diakhiri', () => {
    expect(tripDeadline(trip)).toBe(START + 90 * MIN);
    expect(isTripOverdue(trip, START + 90 * MIN)).toBe(false);
    expect(isTripOverdue(trip, START + 91 * MIN)).toBe(true);
    expect(isTripOverdue(null)).toBe(false);
  });

  it('prediksi durasi diambil dari latestSafe, atau slot terakhir', () => {
    expect(expectedMinutesFrom({ latestSafe: { durationMinutes: 25 }, slots: [] })).toBe(25);
    expect(expectedMinutesFrom({ latestSafe: null, slots: [{ durationMinutes: 40 }, { durationMinutes: 35 }] })).toBe(35);
    expect(expectedMinutesFrom(null)).toBeNull();
  });
});

describe('jam tiba sebenarnya', () => {
  const now = START + 5 * 60 * MIN;

  it('diterima bila di antara jam mulai dan sekarang', () => {
    expect(resolveArrivalTime('07:40', START, now).date.getTime()).toBe(START + 40 * MIN);
    expect(resolveArrivalTime('07:00', START + 30 * 1000, now).date.getTime()).toBe(START);
  });

  it.each(['06:59', '12:01', '23:00'])('%s ditolak', (text) => {
    expect(resolveArrivalTime(text, START, now)).toEqual({
      date: null,
      error: 'Jam tiba harus di antara jam mulai (07.00) dan sekarang (12.00).',
    });
  });

  it('format salah ditolak', () => {
    expect(resolveArrivalTime('7.40', START, now).error).toBe('Format jam HH:MM, contoh 07:30.');
  });

  it('melewati tengah malam memakai tanggal yang benar', () => {
    const lateStart = wibToDate(2026, 12, 11, 23, 0).getTime();
    const later = wibToDate(2026, 12, 12, 4, 0).getTime();
    expect(resolveArrivalTime('23:30', lateStart, later).date.getTime()).toBe(lateStart + 30 * MIN);
    expect(resolveArrivalTime('00:15', lateStart, later).date.getTime()).toBe(lateStart + 75 * MIN);
  });
});

describe('ApiService.resolveOverdueTrip: durasi lewat batas tidak dikirim otomatis', () => {
  beforeEach(async () => {
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(trip));
  });

  it('Batalkan: tidak memanggil /finish, hanya menghapus di perangkat', async () => {
    const fetchFn = mockFetch([['/finish', { status: 200, body: { durationSeconds: 1 } }]]);
    const result = await ApiService.resolveOverdueTrip(trip, { now: START + 5 * 60 * MIN });
    expect(result).toEqual({ sent: false, durationSeconds: null });
    expect(finishCalls(fetchFn)).toHaveLength(0);
    expect(await ApiService.getActiveTrip()).toBeNull();
    expect(JSON.parse(await AsyncStorage.getItem('ontime.discardedTrips'))).toEqual([7]);
  });

  it('jam tiba jauh sebelum sekarang: tidak dikirim, durasi sebenarnya dilaporkan', async () => {
    const fetchFn = mockFetch([['/finish', { status: 200, body: { durationSeconds: 1 } }]]);
    const result = await ApiService.resolveOverdueTrip(trip, { arrivedAt: START + 40 * MIN, now: START + 5 * 60 * MIN });
    expect(result).toEqual({ sent: false, durationSeconds: 40 * 60 });
    expect(finishCalls(fetchFn)).toHaveLength(0);
  });

  it('jam tiba = baru saja (≤5 menit): dikonfirmasi pengguna, dikirim lewat /finish', async () => {
    const fetchFn = mockFetch([['/finish', { status: 200, body: { durationSeconds: 3 * 3600 } }]]);
    const now = START + 3 * 60 * MIN;
    const result = await ApiService.resolveOverdueTrip(trip, { arrivedAt: now - 2 * MIN, now });
    expect(result).toEqual({ sent: true, durationSeconds: 3 * 3600 });
    expect(finishCalls(fetchFn)).toHaveLength(1);
    expect(await AsyncStorage.getItem('ontime.discardedTrips')).toBeNull();
  });

  it('mulai perjalanan baru saat server masih mencatat perjalanan yang dibatalkan: minta konfirmasi dulu', async () => {
    await AsyncStorage.setItem('ontime.discardedTrips', JSON.stringify([7]));
    const fetchFn = mockFetch([
      ['/trips/start', { status: 409, body: { error: 'A trip is active', id: 7 } }],
      ['/finish', { status: 200, body: { durationSeconds: 1 } }],
    ]);
    await expect(ApiService.startTrip({ origin: trip.origin, destination: trip.destination, vehicle: 'car' })).rejects.toMatchObject({
      kind: 'stale_trip',
      data: { id: 7 },
    });
    expect(finishCalls(fetchFn)).toHaveLength(0);

    await ApiService.closeStaleTrip(7);
    expect(finishCalls(fetchFn)).toHaveLength(1);
    expect(await AsyncStorage.getItem('ontime.discardedTrips')).toBeNull();
  });

  it('startTrip menyimpan prediksi durasi untuk menghitung batas', async () => {
    mockFetch([['/trips/start', { status: 201, body: { id: 8 } }]]);
    await ApiService.startTrip({ origin: trip.origin, destination: trip.destination, vehicle: 'car', expectedMinutes: 25 });
    expect(await ApiService.getActiveTrip()).toMatchObject({ id: 8, expectedMinutes: 25 });
  });
});

describe('pertanyaan "Sudah sampai?"', () => {
  it('menampilkan lama perjalanan dan dua pilihan', async () => {
    await render(<OverdueTripPrompt trip={trip} now={START + 3 * 60 * MIN + 10 * MIN} />);
    expect(screen.getByText('Perjalanan ini sudah berjalan 3 jam. Sudah sampai?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sudah sampai jam…' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Batalkan, jangan simpan' })).toBeOnTheScreen();
  });

  it('jam tiba di luar rentang ditolak tanpa request', async () => {
    jest.useFakeTimers({ now: START + 5 * 60 * MIN, doNotFake: ['setImmediate', 'nextTick'] });
    const fetchFn = mockFetch([]);
    const onResolved = jest.fn();
    await render(<OverdueTripPrompt trip={trip} now={START + 5 * 60 * MIN} onResolved={onResolved} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sudah sampai jam…' }));
    await fireEvent.changeText(screen.getByPlaceholderText('12:00'), '06:30');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan jam tiba' }));
    expect(screen.getByText('Jam tiba harus di antara jam mulai (07.00) dan sekarang (12.00).')).toBeOnTheScreen();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(onResolved).not.toHaveBeenCalled();
  });

  it('jam tiba valid tapi lampau: perjalanan ditutup di perangkat tanpa dikirim', async () => {
    jest.useFakeTimers({ now: START + 5 * 60 * MIN, doNotFake: ['setImmediate', 'nextTick'] });
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(trip));
    const fetchFn = mockFetch([]);
    const onResolved = jest.fn();
    await render(<OverdueTripPrompt trip={trip} now={START + 5 * 60 * MIN} onResolved={onResolved} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sudah sampai jam…' }));
    await fireEvent.changeText(screen.getByPlaceholderText('12:00'), '07:35');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan jam tiba' }));
    expect(onResolved).toHaveBeenCalledWith({ sent: false, durationSeconds: 35 * 60 });
    expect(Alert.alert).toHaveBeenCalledWith('Perjalanan', expect.stringContaining('Durasi sebenarnya 35 menit'));
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('banner dan pertanyaan saat aplikasi dibuka', () => {
  it('banner muncul hanya setelah lewat batas', async () => {
    jest.useFakeTimers({ now: START + 60 * MIN, doNotFake: ['setImmediate', 'nextTick'] });
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(trip));
    mockFetch([['/favorites', { status: 200, body: { items: [] } }]]);
    await render(<OverdueTripBanner />);
    await act(async () => {});
    expect(screen.queryByText(/Sudah sampai\?/)).not.toBeOnTheScreen();

    await act(async () => {
      jest.setSystemTime(START + 91 * MIN);
      jest.advanceTimersByTime(30000);
    });
    expect(screen.getByText('Perjalanan ini sudah berjalan 1 jam. Sudah sampai?')).toBeOnTheScreen();
  });

  it('dibuka lagi setelah lewat batas: langsung ditanya; Batalkan menutup pertanyaan dan banner', async () => {
    jest.useFakeTimers({ now: START + 6 * 60 * MIN, doNotFake: ['setImmediate', 'nextTick'] });
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(trip));
    const fetchFn = mockFetch([['/favorites', { status: 200, body: { items: [] } }]]);
    await render(
      <OverdueTripGate>
        <OverdueTripBanner />
      </OverdueTripGate>,
    );
    await act(async () => {});
    const buttons = screen.getAllByRole('button', { name: 'Batalkan, jangan simpan' });
    expect(buttons.length).toBe(2);
    await fireEvent.press(buttons[buttons.length - 1]);
    await act(async () => {});
    expect(screen.queryByText(/Sudah sampai\?/)).not.toBeOnTheScreen();
    expect(fetchFn.mock.calls.some(([url]) => url.includes('/finish'))).toBe(false);
    expect(await ApiService.getActiveTrip()).toBeNull();
  });

  it('server mati: perjalanan tersimpan tidak ditampilkan sama sekali', async () => {
    jest.useFakeTimers({ now: START + 6 * 60 * MIN, doNotFake: ['setImmediate', 'nextTick'] });
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(trip));
    mockFetch([]);
    await render(
      <OverdueTripGate>
        <OverdueTripBanner />
      </OverdueTripGate>,
    );
    await act(async () => {});
    expect(screen.queryByText(/Sudah sampai\?/)).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Batalkan, jangan simpan' })).toBeNull();
  });

  it('perjalanan masih dalam batas: tidak ditanya', async () => {
    jest.useFakeTimers({ now: START + 30 * MIN, doNotFake: ['setImmediate', 'nextTick'] });
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(trip));
    await render(<OverdueTripGate><></></OverdueTripGate>);
    await act(async () => {});
    expect(screen.queryByText(/Sudah sampai\?/)).not.toBeOnTheScreen();
  });
});
