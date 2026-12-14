import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import MyTripsScreen from '../src/screens/trips/MyTripsScreen';
import ApiService from '../src/services/ApiService';
import { cachedPlaceName, coordKey, resetPlaceNameLookups } from '../src/services/placeLabels';
import { mockFetch } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const ROUTINE = { kind: 'routine', vehicle: 'car', weekdays: [1], arrivalTime: '07:00' };

function backendWithoutLabels() {
  const saved = [];
  const fetchFn = mockFetch([
    ['/plans', (url, init) => {
      const method = init.method || 'GET';
      if (method === 'POST') {
        const { originName, destinationName, ...rest } = JSON.parse(init.body);
        const plan = { ...rest, id: 9 };
        saved.push(plan);
        return { status: 201, body: plan };
      }
      if (method === 'DELETE') {
        saved.length = 0;
        return { status: 204 };
      }
      return { status: 200, body: { items: saved } };
    }],
    ['/favorites', { status: 200, body: { items: [] } }],
  ]);
  return { fetchFn, saved };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  resetPlaceNameLookups();
});

describe('label perjalanan baru', () => {
  it('disimpan lokal per id + koordinat kalau backend tidak menyimpan label', async () => {
    backendWithoutLabels();
    await ApiService.addPlan({ ...ROUTINE, origin: [-6.95, 107.65], destination: [-6.8915, 107.6107], originName: 'Kos', destinationName: 'Jl. Ganesha, Coblong' });
    expect(await AsyncStorage.getItem('ontime.planLabel.9.-6.9500,107.6500')).toBe('Kos');
    expect(await AsyncStorage.getItem('ontime.planLabel.9.-6.8915,107.6107')).toBe('Jl. Ganesha, Coblong');
    const [plan] = await ApiService.getPlans();
    expect(plan).toMatchObject({ id: 9, originName: 'Kos', destinationName: 'Jl. Ganesha, Coblong' });
  });

  it('label dari backend diutamakan, label lokal hanya pengisi', async () => {
    await AsyncStorage.setItem('ontime.planLabel.3.-6.9500,107.6500', 'Label lama');
    mockFetch([['/plans', { status: 200, body: { items: [{ ...ROUTINE, id: 3, origin: [-6.95, 107.65], originName: 'Rumah', destination: [-6.89, 107.61] }] } }]]);
    const [plan] = await ApiService.getPlans();
    expect(plan.originName).toBe('Rumah');
    expect(plan.destinationName).toBeUndefined();
  });

  it('label lokal tidak dipakai kalau koordinat perjalanan sudah berubah', async () => {
    await AsyncStorage.setItem('ontime.planLabel.3.-6.9500,107.6500', 'Kos');
    mockFetch([['/plans', { status: 200, body: { items: [{ ...ROUTINE, id: 3, origin: [-6.9, 107.6], destination: [-6.89, 107.61] }] } }]]);
    const [plan] = await ApiService.getPlans();
    expect(plan.originName).toBeUndefined();
  });

  it('nama pengganti "Titik di peta" dan "Lokasi (…)" tidak dianggap label', async () => {
    backendWithoutLabels();
    await ApiService.addPlan({ ...ROUTINE, origin: [-6.95, 107.65], destination: [-6.89, 107.61], originName: 'Titik di peta', destinationName: 'Lokasi (-6.890, 107.610)' });
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.filter((k) => k.startsWith('ontime.planLabel.'))).toEqual([]);
  });

  it('hapus perjalanan ikut menghapus label lokalnya', async () => {
    backendWithoutLabels();
    await ApiService.addPlan({ ...ROUTINE, origin: [-6.95, 107.65], destination: [-6.89, 107.61], originName: 'Kos', destinationName: 'Kampus' });
    await ApiService.deletePlan(9);
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.filter((k) => k.startsWith('ontime.planLabel.'))).toEqual([]);
  });
});

describe('nama untuk data lama dari reverse geocode', () => {
  it('kunci cache memakai koordinat dibulatkan 4 desimal', () => {
    expect(coordKey([-6.891512, 107.610749])).toBe('-6.8915,107.6107');
  });

  it('memanggil reverse geocode sekali lalu memakai cache AsyncStorage', async () => {
    Location.reverseGeocodeAsync.mockResolvedValue([{ street: 'Jl. Ganesha', district: 'Coblong' }]);
    await expect(cachedPlaceName([-6.89151, 107.61072])).resolves.toBe('Jl. Ganesha, Coblong');
    expect(await AsyncStorage.getItem('ontime.geocode.-6.8915,107.6107')).toBe('Jl. Ganesha, Coblong');
    resetPlaceNameLookups();
    await expect(cachedPlaceName([-6.89149, 107.61068])).resolves.toBe('Jl. Ganesha, Coblong');
    expect(Location.reverseGeocodeAsync).toHaveBeenCalledTimes(1);
  });

  it('gagal/offline tidak disimpan ke cache', async () => {
    Location.reverseGeocodeAsync.mockRejectedValue(new Error('offline'));
    await expect(cachedPlaceName([-6.89, 107.61])).resolves.toBeNull();
    expect(await AsyncStorage.getItem('ontime.geocode.-6.8900,107.6100')).toBeNull();
  });

  it('kartu Perjalanan menampilkan nama alamat untuk data lama, sekali panggil per koordinat', async () => {
    Location.reverseGeocodeAsync.mockImplementation(async ({ latitude }) => (
      latitude === -6.8901 ? [{ street: 'Jl. Ganesha', district: 'Coblong' }] : [{ name: 'Taman Lansia', city: 'Bandung' }]
    ));
    mockFetch([
      ['/plans', {
        status: 200,
        body: {
          items: [
            { ...ROUTINE, id: 1, origin: [-6.8901, 107.6102], originName: 'Lokasi (-6.890, 107.610)', destination: [-6.95, 107.65] },
            { ...ROUTINE, id: 2, origin: [-6.8901, 107.6102], destination: [-6.95, 107.65], weekdays: [2] },
          ],
        },
      }],
      ['/favorites', { status: 200, body: { items: [] } }],
    ]);
    await render(<MyTripsScreen navigation={{ navigate: jest.fn() }} />);
    await waitFor(() => expect(screen.getAllByText(/Jl\. Ganesha, Coblong/)).toHaveLength(2));
    expect(screen.getAllByText(/Taman Lansia, Bandung/)).toHaveLength(2);
    expect(screen.queryByText(/Lokasi \(/)).toBeNull();
    expect(Location.reverseGeocodeAsync).toHaveBeenCalledTimes(2);
  });

  it('kartu memakai cache tanpa memanggil reverse geocode lagi', async () => {
    await AsyncStorage.setItem('ontime.geocode.-6.8901,107.6102', 'Jl. Ganesha, Coblong');
    await AsyncStorage.setItem('ontime.geocode.-6.9500,107.6500', 'Taman Lansia, Bandung');
    mockFetch([
      ['/plans', { status: 200, body: { items: [{ ...ROUTINE, id: 1, origin: [-6.8901, 107.6102], destination: [-6.95, 107.65] }] } }],
      ['/favorites', { status: 200, body: { items: [] } }],
    ]);
    await render(<MyTripsScreen navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText(/Jl\. Ganesha, Coblong/)).toBeOnTheScreen();
    expect(Location.reverseGeocodeAsync).not.toHaveBeenCalled();
  });

  it('kalau offline kartu tetap tampil sebagai Lokasi (lat, lon)', async () => {
    Location.reverseGeocodeAsync.mockRejectedValue(new Error('offline'));
    mockFetch([
      ['/plans', { status: 200, body: { items: [{ ...ROUTINE, id: 1, origin: [-6.8901, 107.6102], destination: [-6.95, 107.65] }] } }],
      ['/favorites', { status: 200, body: { items: [] } }],
    ]);
    await render(<MyTripsScreen navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText(/Lokasi \(-6\.890, 107\.610\)/)).toBeOnTheScreen();
    await waitFor(() => expect(Location.reverseGeocodeAsync).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/Lokasi \(-6\.950, 107\.650\)/)).toBeOnTheScreen();
  });
});
