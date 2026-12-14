import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../src/screens/home/HomeScreen';
import ActiveTripScreen from '../src/screens/home/ActiveTripScreen';
import MyTripsScreen from '../src/screens/trips/MyTripsScreen';
import FavoritesScreen from '../src/screens/trips/FavoritesScreen';
import ReportScreen from '../src/screens/report/ReportScreen';
import PlanTripScreen from '../src/screens/plan/PlanTripScreen';
import PlaceSearchScreen from '../src/screens/plan/PlaceSearchScreen';
import TripOptionsScreen from '../src/screens/plan/TripOptionsScreen';
import { AuthProvider } from '../src/context/AuthContext';
import { places, predict, tripOptions } from './fixtures/responses';
import { mockFetch } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const KOS = { id: 1, name: 'Kos', location: [-6.8869, 107.6131] };
const PLAN = {
  id: 7,
  kind: 'routine',
  origin: KOS.location,
  originName: 'Kos',
  destination: [-6.8915, 107.6107],
  destinationName: 'Kampus Ganesha',
  vehicle: 'car',
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  arrivalTime: '23:59',
};
const TRIP = { id: 5, startedAt: Date.now() - 600000, origin: KOS.location, originName: 'Kos', destination: PLAN.destination, destinationName: 'Kampus Ganesha', vehicle: 'car', expectedMinutes: 20 };
const TARGET = '2099-01-01T08:00:00+07:00';

const navigation = () => ({ navigate: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(), setParams: jest.fn() });

function serverDown() {
  return mockFetch([]);
}

function refreshControl() {
  const queue = [screen.root];
  while (queue.length) {
    const node = queue.shift();
    if (node && node.props && node.props.refreshControl) return node.props.refreshControl;
    if (node && Array.isArray(node.children)) queue.push(...node.children.filter((c) => typeof c === 'object'));
  }
  throw new Error('RefreshControl tidak ditemukan');
}

async function expectError() {
  expect(await screen.findByRole('button', { name: 'Coba lagi' })).toBeOnTheScreen();
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
});

describe('server mati: tidak ada data yang tampil', () => {
  it('Beranda: error + Coba lagi, tanpa rute, prediksi, atau perjalanan aktif tersimpan', async () => {
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(TRIP));
    serverDown();
    await render(<HomeScreen navigation={navigation()} />);
    await expectError();
    expect(screen.queryByText(/Kampus Ganesha/)).toBeNull();
    expect(screen.queryByText('Perjalanan sedang berlangsung')).toBeNull();
    expect(screen.queryByText('Berangkat paling lambat')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mulai Perjalanan' })).toBeNull();
  });

  it('Beranda: data lama hilang saat refresh gagal', async () => {
    mockFetch([
      ['/plans', { status: 200, body: { items: [PLAN] } }],
      ['/favorites', { status: 200, body: { items: [KOS] } }],
      ['/predict', predict.normal],
    ]);
    await render(<HomeScreen navigation={navigation()} />);
    expect(await screen.findByText(/Kampus Ganesha/)).toBeOnTheScreen();
    serverDown();
    await act(async () => {
      await refreshControl().props.onRefresh();
    });
    await expectError();
    expect(screen.queryByText(/Kampus Ganesha/)).toBeNull();
  });

  it('Rute Rutin: error + Coba lagi, dan rute hilang saat refresh gagal', async () => {
    mockFetch([
      ['/plans', { status: 200, body: { items: [PLAN] } }],
      ['/favorites', { status: 200, body: { items: [KOS] } }],
    ]);
    await render(<MyTripsScreen navigation={navigation()} />);
    expect(await screen.findByText(/Kampus Ganesha/)).toBeOnTheScreen();
    serverDown();
    await act(async () => {
      await refreshControl().props.onRefresh();
    });
    await expectError();
    expect(screen.queryByText(/Kampus Ganesha/)).toBeNull();
  });

  it('Tempat Favorit: error + Coba lagi, tanpa item', async () => {
    mockFetch([['/favorites', { status: 200, body: { items: [KOS] } }]]);
    await render(<FavoritesScreen navigation={navigation()} />);
    expect(await screen.findByText('Kos')).toBeOnTheScreen();
    serverDown();
    await act(async () => {
      await refreshControl().props.onRefresh();
    });
    await expectError();
    expect(screen.queryByText('Kos')).toBeNull();
  });

  it('Lapor: error + Coba lagi, tanpa favorit', async () => {
    serverDown();
    await render(<ReportScreen navigation={navigation()} route={{ name: 'Report', params: {} }} />);
    await expectError();
    expect(screen.queryByText('Kos')).toBeNull();
    expect(screen.queryByText(/laporan aktif/)).toBeNull();
  });

  it('Perjalanan Aktif: id tersimpan tidak ditampilkan kalau server gagal', async () => {
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(TRIP));
    serverDown();
    await render(<ActiveTripScreen navigation={navigation()} />);
    await expectError();
    expect(screen.queryByText(/Kampus Ganesha/)).toBeNull();
    expect(screen.queryByText('Sudah di jalan selama')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sampai' })).toBeNull();
  });

  it('Perjalanan Aktif: tampil kalau server menjawab, lalu Coba lagi bekerja setelah gagal', async () => {
    await AsyncStorage.setItem('ontime.activeTrip', JSON.stringify(TRIP));
    serverDown();
    await render(<ActiveTripScreen navigation={navigation()} />);
    await expectError();
    mockFetch([['/favorites', { status: 200, body: { items: [KOS] } }]]);
    await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Sudah di jalan selama')).toBeOnTheScreen();
    expect(screen.getByText(/Kampus Ganesha/)).toBeOnTheScreen();
  });

  it('Jelajah Tempat: favorit tidak tampil, hanya error', async () => {
    serverDown();
    await render(<PlanTripScreen navigation={navigation()} route={{ name: 'PlanTrip', params: {} }} />);
    await expectError();
    expect(screen.queryByText('Kos')).toBeNull();
  });

  it('Pilih Destinasi: error + Coba lagi, tanpa destinasi', async () => {
    serverDown();
    await render(<PlaceSearchScreen navigation={navigation()} route={{ params: { origin: KOS.location, originLabel: 'Kos', vehicle: 'car', targetArrival: TARGET } }} />);
    await expectError();
    expect(screen.queryByLabelText(/^Pilih /)).toBeNull();
  });

  it('Hasil: error + Coba lagi, tanpa prediksi atau opsi bus', async () => {
    serverDown();
    await render(
      <TripOptionsScreen
        navigation={navigation()}
        route={{ params: { origin: KOS.location, originLabel: 'Kos', vehicle: 'car', targetArrival: TARGET, destination: { id: 'd', name: 'Destinasi uji', location: [-6.92, 107.6] } } }}
      />,
    );
    await expectError();
    expect(screen.queryByText('Berangkat paling lambat')).toBeNull();
    expect(screen.queryByText('Alternatif bus')).toBeNull();
  });

  it('Hasil: respons lama tidak dipakai lagi saat server mati', async () => {
    const params = { origin: KOS.location, originLabel: 'Kos', vehicle: 'car', targetArrival: TARGET, destination: { id: 'd', name: 'Destinasi uji', location: [-6.92, 107.6] } };
    mockFetch([['/trip-options', tripOptions.normal], ['/places', places.normal]]);
    const first = await render(<TripOptionsScreen navigation={navigation()} route={{ params }} />);
    expect(await screen.findByText('Alternatif bus')).toBeOnTheScreen();
    await first.unmount();
    serverDown();
    await render(<TripOptionsScreen navigation={navigation()} route={{ params }} />);
    await expectError();
    expect(screen.queryByText('Alternatif bus')).toBeNull();
  });
});

describe('cache lama dibersihkan saat aplikasi dibuka', () => {
  it('menghapus key ontime.cache.* tapi token dan URL integrasi tetap', async () => {
    await AsyncStorage.setItem('ontime.cache.favorites:{}', JSON.stringify({ savedAt: Date.now(), data: [KOS] }));
    await AsyncStorage.setItem('ontime.cache.trip-options:{}', JSON.stringify({ savedAt: Date.now(), data: {} }));
    await AsyncStorage.setItem('ontime.integrationUrl', 'https://contoh.trycloudflare.com/api');
    await render(<AuthProvider><></></AuthProvider>);
    await waitFor(async () => {
      const keys = await AsyncStorage.getAllKeys();
      expect(keys.filter((k) => k.startsWith('ontime.cache.'))).toEqual([]);
    });
    expect(await AsyncStorage.getItem('ontime.token')).toBe('token-uji');
    expect(await AsyncStorage.getItem('ontime.integrationUrl')).toBe('https://contoh.trycloudflare.com/api');
  });
});
