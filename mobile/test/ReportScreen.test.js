import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import ReportScreen from '../src/screens/report/ReportScreen';
import { chooseFavorite, chooseMode, mockAddress, mockGps, pickedFromMap, picker, typeManual } from './helpers/locationPicker';
import { lastUrl, mockFetch, requestBody } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const KOS = { id: 1, name: 'Kos', location: [-6.8869, 107.6131] };
const KAMPUS = { id: 2, name: 'Kampus ITB', location: [-6.8915, 107.6107] };

let fetchFn;
let navigation;

function element(params = {}) {
  return <ReportScreen navigation={navigation} route={{ name: 'Report', params }} />;
}

function setup(favorites) {
  fetchFn = mockFetch([
    ['/favorites', { status: 200, body: { items: favorites } }],
    ['/conditions', (url, init) => (init.method === 'POST' ? { status: 201, body: {} } : { status: 200, body: { items: [] } })],
  ]);
}

async function report() {
  await fireEvent.press(screen.getByRole('button', { name: 'Laporkan Macet parah' }));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), setParams: jest.fn() };
});

describe('ReportScreen: Lokasi kejadian memakai LocationPicker', () => {
  it('menampilkan 4 opsi dan favorit pertama terpilih otomatis', async () => {
    setup([KOS, KAMPUS]);
    await render(element());
    expect(await picker('report').findByRole('button', { name: 'Kos' })).toBeSelected();
    for (const name of ['Lokasi saat ini', 'Pilih di peta', 'Koordinat manual']) {
      expect(picker('report').getByRole('button', { name })).toBeOnTheScreen();
    }
    expect(picker('report').getByText('Lokasi dipilih: Kos')).toBeOnTheScreen();
    expect(picker('report').queryByRole('button', { name: 'Favorit' })).toBeNull();
  });

  it('favorit lain: laporan dikirim ke lokasi itu', async () => {
    setup([KOS, KAMPUS]);
    await render(element());
    await chooseFavorite('report', 'Kampus ITB');
    await report();
    expect(requestBody(fetchFn, '/conditions')).toEqual({ kind: 'traffic', location: KAMPUS.location });
    expect(await screen.findByText(/di Kampus ITB terkirim/)).toBeOnTheScreen();
  });

  it('lokasi saat ini: laporan memakai GPS dan cek laporan sekitar ikut pindah', async () => {
    setup([KOS]);
    mockGps({ coords: { latitude: -6.9, longitude: 107.6 } });
    mockAddress({ street: 'Jl. Dago', district: 'Coblong' });
    await render(element());
    await screen.findByText('Kos');
    await chooseMode('report', 'Lokasi saat ini');
    await screen.findByDisplayValue('Jl. Dago, Coblong');
    expect(lastUrl(fetchFn, '/conditions')).toContain('lat=-6.9&lon=107.6');
    await report();
    expect(requestBody(fetchFn, '/conditions')).toEqual({ kind: 'traffic', location: [-6.9, 107.6] });
    expect(await screen.findByText(/di Jl\. Dago, Coblong terkirim/)).toBeOnTheScreen();
  });

  it('tanpa favorit tetap bisa lapor lewat koordinat manual', async () => {
    setup([]);
    await render(element());
    expect(await screen.findByText('Belum ada tempat favorit. Ketuk untuk menambah, atau pilih cara lain.')).toBeOnTheScreen();
    await typeManual('report', '-6.95,107.65');
    await report();
    expect(requestBody(fetchFn, '/conditions')).toEqual({ kind: 'traffic', location: [-6.95, 107.65] });
  });

  it('titik dari peta dipakai sebagai lokasi kejadian', async () => {
    setup([KOS]);
    const view = await render(element());
    await screen.findByText('Kos');
    await view.rerender(element(pickedFromMap('report', [-6.91, 107.61])));
    expect(picker('report').getByRole('button', { name: 'Pilih di peta' })).toBeSelected();
    await report();
    expect(requestBody(fetchFn, '/conditions')).toEqual({ kind: 'traffic', location: [-6.91, 107.61] });
  });

  it('belum ada lokasi: tidak mengirim dan menampilkan pesan', async () => {
    setup([]);
    await render(element());
    await screen.findByText('Belum ada tempat favorit. Ketuk untuk menambah, atau pilih cara lain.');
    await report();
    expect(screen.getByText('Pilih lokasi kejadian dulu.')).toBeOnTheScreen();
    expect(requestBody(fetchFn, '/conditions')).toBeNull();
  });

  it('tombol lapor tidak mengirim dobel saat ditekan berkali-kali', async () => {
    setup([KOS]);
    let release;
    fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [KOS] } }],
      ['/conditions', (url, init) => (init.method === 'POST' ? new Promise((r) => { release = () => r({ status: 201, body: {} }); }) : { status: 200, body: { items: [] } })],
    ]);
    await render(element());
    await screen.findByText('Kos');
    const button = screen.getByRole('button', { name: 'Laporkan Macet parah' });
    const first = fireEvent.press(button);
    await new Promise((r) => setTimeout(r, 0));
    const second = fireEvent.press(button);
    await new Promise((r) => setTimeout(r, 0));
    await waitFor(() => expect(release).toBeDefined());
    expect(fetchFn.mock.calls.filter(([url, init]) => url.includes('/conditions') && init.method === 'POST')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Laporkan Banjir/genangan' })).toBeDisabled();
    release();
    await Promise.all([first, second]);
    expect(await screen.findByText(/di Kos terkirim/)).toBeOnTheScreen();
    expect(fetchFn.mock.calls.filter(([url, init]) => url.includes('/conditions') && init.method === 'POST')).toHaveLength(1);
  });
});
