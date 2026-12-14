import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import HomeScreen from '../src/screens/home/HomeScreen';
import ApiService from '../src/services/ApiService';
import { chooseHomePlan } from '../src/utils/plans';
import { predict } from './fixtures/responses';
import { mockFetch, requestBody } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const HOUR = 60 * 60 * 1000;
const at = (ms) => new Date(Date.now() + ms).toISOString();

const NEAR = { id: 1, kind: 'once', origin: [-6.95, 107.65], originName: 'Rumah', destination: [-6.8915, 107.6107], destinationName: 'Kampus', vehicle: 'car', targetArrival: at(2 * HOUR) };
const LATER = { id: 2, kind: 'once', origin: [-6.89, 107.62], originName: 'Kos', destination: [-6.9, 107.61], destinationName: 'Taman Lansia', vehicle: 'motorcycle', targetArrival: at(48 * HOUR) };
const FAR = { id: 3, kind: 'once', origin: [-6.88, 107.63], originName: 'Kantor', destination: [-6.91, 107.6], destinationName: 'Stasiun', vehicle: 'car', targetArrival: at(10 * 24 * HOUR) };

let fetchFn;
let navigation;

function setup(plans = [NEAR, LATER, FAR]) {
  fetchFn = mockFetch([
    ['/plans', { status: 200, body: { items: plans } }],
    ['/favorites', { status: 200, body: { items: [] } }],
    ['/predict', predict.normal],
    ['/trips/start', { status: 201, body: { id: 77 } }],
  ]);
}

async function renderHome() {
  navigation = { navigate: jest.fn() };
  await render(<HomeScreen navigation={navigation} />);
  await screen.findByRole('button', { name: 'Ganti' });
}

function predictedDestination() {
  return requestBody(fetchFn, '/predict').destination;
}

async function choose(name) {
  await fireEvent.press(screen.getByRole('button', { name: 'Ganti' }));
  await fireEvent.press(within(screen.getByTestId('plan-switcher')).getByRole('radio', { name }));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('Beranda: ganti perjalanan yang tampil', () => {
  it('awalnya otomatis memilih perjalanan terdekat', async () => {
    setup();
    await renderHome();
    expect(screen.getByText('Terdekat')).toBeOnTheScreen();
    expect(screen.getByText(/Rumah/)).toBeOnTheScreen();
    await waitFor(() => expect(predictedDestination()).toEqual(NEAR.destination));
  });

  it('Ganti membuka daftar perjalanan, pilihan disimpan dan dipakai tombol Mulai', async () => {
    setup();
    await renderHome();
    await choose('Kos → Taman Lansia');
    expect(await AsyncStorage.getItem('ontime.homePlan')).toBe('2');
    expect(await screen.findByText('Pilihanmu')).toBeOnTheScreen();
    expect(screen.getByText(/Kos/)).toBeOnTheScreen();
    await waitFor(() => expect(predictedDestination()).toEqual(LATER.destination));
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai Perjalanan' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('ActiveTrip'));
    expect(requestBody(fetchFn, '/trips/start')).toEqual({ origin: LATER.origin, destination: LATER.destination, vehicle: 'motorcycle' });
  });

  it('pilihan tersimpan tetap dipakai saat Beranda dibuka lagi', async () => {
    await AsyncStorage.setItem('ontime.homePlan', '2');
    setup();
    await renderHome();
    expect(screen.getByText('Pilihanmu')).toBeOnTheScreen();
    expect(screen.getByText(/Kos/)).toBeOnTheScreen();
    expect(screen.queryByText(/Rumah/)).toBeNull();
    await waitFor(() => expect(predictedDestination()).toEqual(LATER.destination));
  });

  it('"Otomatis (terdekat)" menghapus pilihan dan kembali ke yang terdekat', async () => {
    await AsyncStorage.setItem('ontime.homePlan', '2');
    setup();
    await renderHome();
    await choose('Otomatis (terdekat)');
    expect(await AsyncStorage.getItem('ontime.homePlan')).toBeNull();
    expect(await screen.findByText(/Rumah/)).toBeOnTheScreen();
    await waitFor(() => expect(predictedDestination()).toEqual(NEAR.destination));
  });

  it('pilihan untuk perjalanan yang sudah dihapus dibuang', async () => {
    await AsyncStorage.setItem('ontime.homePlan', '2');
    setup([NEAR, FAR]);
    await renderHome();
    expect(screen.getByText('Terdekat')).toBeOnTheScreen();
    expect(screen.getByText(/Rumah/)).toBeOnTheScreen();
    expect(await AsyncStorage.getItem('ontime.homePlan')).toBeNull();
  });

  it('menghapus perjalanan yang dipilih ikut menghapus pilihan Beranda', async () => {
    await AsyncStorage.setItem('ontime.homePlan', '2');
    mockFetch([['/plans/1', { status: 204 }], ['/plans/2', { status: 204 }]]);
    await ApiService.deletePlan(1);
    expect(await AsyncStorage.getItem('ontime.homePlan')).toBe('2');
    await ApiService.deletePlan(2);
    expect(await AsyncStorage.getItem('ontime.homePlan')).toBeNull();
  });

  it('perjalanan tanpa jadwal dalam 7 hari tidak bisa dipilih', async () => {
    setup();
    await renderHome();
    await fireEvent.press(screen.getByRole('button', { name: 'Ganti' }));
    const list = within(screen.getByTestId('plan-switcher'));
    expect(list.getByRole('radio', { name: 'Kantor → Stasiun' })).toBeDisabled();
    expect(list.getByText('Tidak ada jadwal dalam 7 hari ke depan.')).toBeOnTheScreen();
    expect(list.getByRole('radio', { name: 'Otomatis (terdekat)' })).toBeSelected();
  });
});

describe('chooseHomePlan', () => {
  const now = new Date();

  it('otomatis tanpa pilihan', () => {
    expect(chooseHomePlan([NEAR, LATER], null, now)).toMatchObject({ mode: 'auto', missing: false, next: { plan: NEAR } });
  });

  it('memakai pilihan yang masih ada', () => {
    expect(chooseHomePlan([NEAR, LATER], '2', now)).toMatchObject({ mode: 'manual', next: { plan: LATER } });
  });

  it('pilihan yang hilang ditandai missing', () => {
    expect(chooseHomePlan([NEAR], '2', now)).toMatchObject({ mode: 'auto', missing: true, next: { plan: NEAR } });
  });

  it('pilihan tanpa jadwal minggu ini tetap disimpan tapi Beranda menampilkan yang terdekat', () => {
    expect(chooseHomePlan([NEAR, FAR], '3', now)).toMatchObject({ mode: 'unavailable', missing: false, next: { plan: NEAR } });
  });
});
