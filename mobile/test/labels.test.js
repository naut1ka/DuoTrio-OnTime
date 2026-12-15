import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import MyTripsScreen from '../src/screens/trips/MyTripsScreen';
import ActiveTripScreen from '../src/screens/home/ActiveTripScreen';
import EditPlaceScreen from '../src/screens/trips/EditPlaceScreen';
import useSingleFlight from '../src/hooks/useSingleFlight';
import { addressLabel, reverseGeocodeLabel } from '../src/utils/geocode';
import { placeName } from '../src/utils/places';
import { findDuplicatePlan } from '../src/utils/plans';
import { resetPlaceNameLookups } from '../src/services/placeLabels';
import { mockFetch } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  resetPlaceNameLookups();
});

describe('label dari reverse geocode', () => {
  it.each([
    [{ street: 'Jl. Ganesha', district: 'Coblong', city: 'Bandung' }, 'Jl. Ganesha, Coblong'],
    [{ street: null, name: 'Taman Lansia', district: null, city: 'Bandung' }, 'Taman Lansia, Bandung'],
    [{ street: 'Jl. Dago', city: 'Bandung', subregion: 'Kota Bandung' }, 'Jl. Dago, Bandung'],
    [{ name: 'Bandung', city: 'Bandung' }, 'Bandung'],
    [{ street: '', name: '', district: '', city: '' }, null],
  ])('%j → %s', (address, label) => {
    expect(addressLabel(address)).toBe(label);
  });

  it('memakai hasil pertama yang punya label, null bila gagal', async () => {
    Location.reverseGeocodeAsync.mockResolvedValue([{ street: '' }, { street: 'Jl. Ganesha', district: 'Coblong' }]);
    await expect(reverseGeocodeLabel([-6.89, 107.61])).resolves.toBe('Jl. Ganesha, Coblong');
    Location.reverseGeocodeAsync.mockRejectedValue(new Error('offline'));
    await expect(reverseGeocodeLabel([-6.89, 107.61])).resolves.toBeNull();
  });

  it('data lama tanpa label tampil sebagai Lokasi (koordinat)', () => {
    expect(placeName([], [-6.8901, 107.6102])).toBe('Lokasi (-6.890, 107.610)');
    expect(placeName([], [-6.89, 107.61], 'Jl. Ganesha, Coblong')).toBe('Jl. Ganesha, Coblong');
    expect(placeName([{ id: 1, name: 'Kos', location: [-6.89, 107.61] }], [-6.89, 107.61])).toBe('Kos');
  });
});

describe('kartu Perjalanan', () => {
  it('menampilkan label tersimpan, dan Lokasi (…) untuk data lama', async () => {
    mockFetch([
      ['/plans', {
        status: 200,
        body: {
          items: [
            { id: 1, kind: 'routine', origin: [-6.95, 107.65], originName: 'Jl. Ganesha, Coblong', destination: [-6.89, 107.61], destinationName: 'Taman Lansia, Bandung', vehicle: 'car', weekdays: [1], arrivalTime: '07:00' },
            { id: 2, kind: 'routine', origin: [-6.8901, 107.6102], destination: [-6.95, 107.65], vehicle: 'car', weekdays: [2], arrivalTime: '08:00' },
          ],
        },
      }],
      ['/favorites', { status: 200, body: { items: [] } }],
    ]);
    await render(<MyTripsScreen navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText(/Jl\. Ganesha, Coblong/)).toBeOnTheScreen();
    expect(screen.getByText(/Taman Lansia, Bandung/)).toBeOnTheScreen();
    expect(screen.getByText(/Lokasi \(-6\.890, 107\.610\)/)).toBeOnTheScreen();
  });
});

describe('tombol submit tidak terkirim dobel', () => {
  it('useSingleFlight mengabaikan panggilan kedua selama yang pertama berjalan', async () => {
    const { result } = await renderHook(() => useSingleFlight());
    let release;
    const task = jest.fn(() => new Promise((r) => { release = r; }));
    let first;
    let second;
    await act(async () => {
      first = result.current[0](task);
      second = result.current[0](task);
    });
    expect(task).toHaveBeenCalledTimes(1);
    expect(result.current[1]).toBe(true);
    await act(async () => {
      release('ok');
      await first;
    });
    await expect(second).resolves.toBeUndefined();
    expect(result.current[1]).toBe(false);
  });

  it('Sampai (selesai perjalanan) hanya memanggil /finish sekali', async () => {
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify({ id: 5, startedAt: Date.now() - 600000, origin: [-6.88, 107.62], destination: [-6.89, 107.61], vehicle: 'car', expectedMinutes: 20 }));
    let release;
    const fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [] } }],
      ['/finish', () => new Promise((r) => { release = () => r({ status: 200, body: { durationSeconds: 600 } }); })],
    ]);
    await render(<ActiveTripScreen navigation={{ popToTop: jest.fn() }} />);
    const button = await screen.findByRole('button', { name: 'Sampai' });
    const first = fireEvent.press(button);
    await tick();
    const second = fireEvent.press(button);
    await tick();
    await waitFor(() => expect(release).toBeDefined());
    expect(button).toBeDisabled();
    release();
    await Promise.all([first, second]);
    expect(fetchFn.mock.calls.filter(([url]) => url.includes('/finish'))).toHaveLength(1);
  });

  it('Simpan Tempat (tambah favorit) hanya mengirim satu POST', async () => {
    let release;
    const fetchFn = mockFetch([['/favorites', () => new Promise((r) => { release = () => r({ status: 201, body: { id: 3 } }); })]]);
    const navigation = { goBack: jest.fn() };
    await render(<EditPlaceScreen navigation={navigation} route={{ params: {} }} />);
    await fireEvent.changeText(screen.getByPlaceholderText('Contoh: Kos, Rumah, Kampus'), 'Kos');
    await fireEvent.press(screen.getByRole('button', { name: 'Isi koordinat manual' }));
    await fireEvent.changeText(screen.getByPlaceholderText('Latitude'), '-6.89');
    await fireEvent.changeText(screen.getByPlaceholderText('Longitude'), '107.61');
    const button = screen.getByRole('button', { name: 'Simpan Tempat' });
    const first = fireEvent.press(button);
    await tick();
    const second = fireEvent.press(button);
    await tick();
    await waitFor(() => expect(release).toBeDefined());
    expect(button).toBeDisabled();
    release();
    await Promise.all([first, second]);
    expect(fetchFn.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('cek perjalanan identik', () => {
  const base = { kind: 'routine', origin: [-6.88, 107.62], destination: [-6.89, 107.61], vehicle: 'car', weekdays: [1, 3], arrivalTime: '07:00' };

  it('identik bila asal, tujuan, mode, hari, dan jam sama', () => {
    expect(findDuplicatePlan([{ ...base, id: 1, weekdays: [3, 1] }], base)).toMatchObject({ id: 1 });
  });

  it.each([
    ['mode', { vehicle: 'motorcycle' }],
    ['hari', { weekdays: [1] }],
    ['jam', { arrivalTime: '07:30' }],
    ['tujuan', { destination: [-6.9, 107.61] }],
  ])('beda %s tidak dianggap identik', (_, change) => {
    expect(findDuplicatePlan([{ ...base, id: 1 }], { ...base, ...change })).toBeNull();
  });

  it('sekali jalan dibandingkan dari waktu tibanya', () => {
    const once = { kind: 'once', origin: base.origin, destination: base.destination, vehicle: 'car', targetArrival: '2026-12-13T07:00:00+07:00' };
    expect(findDuplicatePlan([{ ...once, id: 2, targetArrival: '2026-12-13T00:00:00Z' }], once)).toMatchObject({ id: 2 });
    expect(findDuplicatePlan([{ ...once, id: 2 }], once, 2)).toBeNull();
  });
});
