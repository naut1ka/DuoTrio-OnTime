import { Alert, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import HomeScreen from '../src/screens/home/HomeScreen';
import TripOptionsScreen from '../src/screens/plan/TripOptionsScreen';
import TripFormScreen from '../src/screens/trips/TripFormScreen';
import { REPORTS_FAILED } from '../src/components/ReportWarning';
import { isActiveReport, mergeReports, reportSummary } from '../src/utils/reports';
import { predict, tripOptions } from './fixtures/responses';
import { chooseFavorite } from './helpers/locationPicker';
import { mockFetch, requestBody } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const RUMAH = [-6.95, 107.65];
const KAMPUS = [-6.8915, 107.6107];
const PLAN = { id: 1, kind: 'once', origin: RUMAH, originName: 'Rumah', destination: KAMPUS, destinationName: 'Kampus ITB', vehicle: 'car', targetArrival: new Date(Date.now() + 2 * HOUR).toISOString() };

function report(id, kind, location, minutesAgo) {
  return { id, kind, lat: location[0], lon: location[1], expires: Math.floor((Date.now() - minutesAgo * MIN + 2 * HOUR) / 1000) };
}

function conditionsAt(byLat) {
  return (url) => {
    const lat = Number(new URL(url).searchParams.get('lat'));
    const found = Object.entries(byLat).find(([key]) => Math.abs(Number(key) - lat) < 1e-6);
    return { status: 200, body: { items: found ? found[1] : [] } };
  };
}

let navigation;
let fetchFn;

function refreshControl() {
  const queue = [screen.root];
  while (queue.length) {
    const node = queue.shift();
    if (node && node.props && node.props.refreshControl) return node.props.refreshControl;
    if (node && Array.isArray(node.children)) queue.push(...node.children.filter((c) => typeof c === 'object'));
  }
  throw new Error('RefreshControl tidak ditemukan');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  jest.restoreAllMocks();
  navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('aturan laporan aktif', () => {
  it('memakai expires dari backend: dibuat = expires - 2 jam', () => {
    const now = Date.now();
    expect(isActiveReport(report(1, 'traffic', KAMPUS, 15), now)).toBe(true);
    expect(isActiveReport(report(2, 'traffic', KAMPUS, 121), now)).toBe(false);
  });

  it('kalau ada created_at, laporan lebih dari 2 jam diabaikan walau expires belum lewat', () => {
    const now = Date.now();
    const old = { id: 3, kind: 'flood', created_at: new Date(now - 2 * HOUR - MIN).toISOString(), expires: Math.floor((now + HOUR) / 1000) };
    const fresh = { id: 4, kind: 'flood', created_at: new Date(now - 30 * MIN).toISOString() };
    expect(isActiveReport(old, now)).toBe(false);
    expect(isActiveReport(fresh, now)).toBe(true);
    expect(isActiveReport({ id: 5, kind: 'flood' }, now)).toBe(false);
  });

  it('gabung asal dan tujuan, dedup per id, buang yang di luar 1 km', () => {
    const shared = report(7, 'traffic', [-6.895, 107.615], 5);
    const far = report(8, 'traffic', [-6.93, 107.6107], 5);
    const merged = mergeReports([
      { side: 'origin', point: [-6.9, 107.62], items: [shared] },
      { side: 'destination', point: KAMPUS, items: [shared, far] },
    ]);
    expect(merged.map((r) => r.id)).toEqual([7]);
    expect(Object.keys(merged[0].near).sort()).toEqual(['destination', 'origin']);
  });

  it('kalimat menyebut jenis, titik, jumlah, dan waktu terakhir', () => {
    const now = Date.now();
    const items = mergeReports([
      { side: 'origin', point: RUMAH, items: [report(1, 'flood', RUMAH, 40)] },
      { side: 'destination', point: KAMPUS, items: [report(2, 'traffic', KAMPUS, 15)] },
    ]);
    expect(reportSummary(items, { originName: 'Rumah', destinationName: 'Kampus ITB' }, now)).toBe(
      'Potensi macet dan banjir di sekitar asal Rumah dan tujuan Kampus ITB (2 laporan, terakhir 15 menit lalu). Sebaiknya berangkat lebih awal.',
    );
  });
});

describe('Beranda: peringatan laporan di kartu rute', () => {
  function setup(conditions) {
    fetchFn = mockFetch([
      ['/plans', { status: 200, body: { items: [PLAN] } }],
      ['/favorites', { status: 200, body: { items: [] } }],
      ['/predict', predict.normal],
      ['/trips/start', { status: 201, body: { id: 77 } }],
      ...(conditions ? [['/conditions', conditions]] : []),
    ]);
  }

  async function renderHome() {
    await render(<HomeScreen navigation={navigation} />);
    await screen.findByRole('button', { name: 'Ganti' });
  }

  it('ada laporan di tujuan: peringatan muncul dengan nama tempat yang benar dan bisa dibuka', async () => {
    setup(conditionsAt({ [KAMPUS[0]]: [report(1, 'traffic', KAMPUS, 15), report(2, 'traffic', [-6.892, 107.611], 20)] }));
    await renderHome();
    const warning = await screen.findByTestId('report-warning');
    expect(
      within(warning).getByText('Potensi macet di sekitar tujuan Kampus ITB (2 laporan, terakhir 15 menit lalu). Sebaiknya berangkat lebih awal.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/asal Rumah/)).toBeNull();
    await fireEvent.press(warning);
    expect(within(warning).getAllByText('Macet parah')).toHaveLength(2);
    expect(within(warning).getAllByText(/dari tujuan Kampus ITB · dilaporkan/)).toHaveLength(2);
  });

  it('Mulai Perjalanan saat ada laporan: Alert konfirmasi, Batal tidak memulai, Tetap mulai memulai', async () => {
    setup(conditionsAt({ [RUMAH[0]]: [report(3, 'flood', RUMAH, 10)] }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderHome();
    await screen.findByTestId('report-warning');
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai Perjalanan' }));
    expect(alert).toHaveBeenCalledWith(
      'Ada laporan di sekitar rute',
      expect.stringContaining('banjir di sekitar asal Rumah'),
      [expect.objectContaining({ text: 'Batal', style: 'cancel' }), expect.objectContaining({ text: 'Tetap mulai' })],
    );
    expect(requestBody(fetchFn, '/trips/start')).toBeNull();
    const buttons = alert.mock.calls[0][2];
    await buttons[1].onPress();
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('ActiveTrip'));
    expect(requestBody(fetchFn, '/trips/start')).toMatchObject({ origin: RUMAH, destination: KAMPUS });
  });

  it('tidak ada laporan: tidak ada peringatan dan Mulai langsung jalan', async () => {
    setup(conditionsAt({}));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderHome();
    await waitFor(() => expect(fetchFn.mock.calls.filter(([u]) => u.includes('/conditions'))).toHaveLength(2));
    expect(screen.queryByTestId('report-warning')).toBeNull();
    expect(screen.queryByText(REPORTS_FAILED)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai Perjalanan' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('ActiveTrip'));
    expect(alert).not.toHaveBeenCalledWith('Ada laporan di sekitar rute', expect.anything(), expect.anything());
  });

  it('laporan lebih dari 2 jam diabaikan', async () => {
    setup(conditionsAt({ [KAMPUS[0]]: [report(4, 'traffic', KAMPUS, 125)] }));
    await renderHome();
    await waitFor(() => expect(fetchFn.mock.calls.filter(([u]) => u.includes('/conditions'))).toHaveLength(2));
    expect(screen.queryByTestId('report-warning')).toBeNull();
  });

  it('request laporan gagal: pesan kecil + Coba lagi, tanpa peringatan, fitur lain tetap jalan', async () => {
    let down = true;
    setup((url) => (down ? { status: 503, body: { error: 'down' } } : conditionsAt({ [KAMPUS[0]]: [report(5, 'traffic', KAMPUS, 5)] })(url)));
    await renderHome();
    expect(await screen.findByText(REPORTS_FAILED)).toBeOnTheScreen();
    expect(screen.queryByTestId('report-warning')).toBeNull();
    expect(screen.queryByText(/Potensi/)).toBeNull();
    expect(screen.getByText('Berangkat paling lambat')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Mulai Perjalanan' })).toBeEnabled();
    down = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi memuat laporan sekitar' }));
    expect(await screen.findByTestId('report-warning')).toBeOnTheScreen();
    expect(screen.queryByText(REPORTS_FAILED)).toBeNull();
  });

  it('laporan yang tadinya ada tidak tampil lagi kalau muat ulang gagal', async () => {
    let down = false;
    setup((url) => (down ? { status: 503, body: { error: 'down' } } : conditionsAt({ [KAMPUS[0]]: [report(6, 'traffic', KAMPUS, 5)] })(url)));
    await renderHome();
    await screen.findByTestId('report-warning');
    down = true;
    await act(async () => {
      await refreshControl().props.onRefresh();
    });
    expect(await screen.findByText(REPORTS_FAILED)).toBeOnTheScreen();
    expect(screen.queryByTestId('report-warning')).toBeNull();
  });
});

describe('Hasil Jelajah Tempat: peringatan di atas Mulai Perjalanan', () => {
  const destination = { id: 'demo', name: 'Destinasi uji', location: [-6.9219415, 107.6074435] };
  const KOS = [-6.8869, 107.6131];

  it('menyebut tujuan dengan nama tempat dan Mulai meminta konfirmasi', async () => {
    mockFetch([
      ['/trip-options', tripOptions.normal],
      ['/conditions', conditionsAt({ [destination.location[0]]: [report(9, 'flood', destination.location, 30)] })],
    ]);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(
      <TripOptionsScreen
        navigation={navigation}
        route={{ params: { origin: KOS, originLabel: 'Kos', vehicle: 'motorcycle', targetArrival: '2099-01-01T08:00:00+07:00', destination } }}
      />,
    );
    const warning = await screen.findByTestId('report-warning');
    expect(
      within(warning).getByText('Potensi banjir di sekitar tujuan Destinasi uji (1 laporan, terakhir 30 menit lalu). Sebaiknya berangkat lebih awal.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai Perjalanan' }));
    expect(alert).toHaveBeenCalledWith('Ada laporan di sekitar rute', expect.stringContaining('Destinasi uji'), expect.any(Array));
  });

  it('server laporan gagal: baris error, bukan peringatan', async () => {
    mockFetch([
      ['/trip-options', tripOptions.normal],
      ['/conditions', { status: 500, body: { error: 'x' } }],
    ]);
    await render(
      <TripOptionsScreen
        navigation={navigation}
        route={{ params: { origin: KOS, originLabel: 'Kos', vehicle: 'car', targetArrival: '2099-01-01T08:00:00+07:00', destination } }}
      />,
    );
    expect(await screen.findByText(REPORTS_FAILED)).toBeOnTheScreen();
    expect(screen.queryByTestId('report-warning')).toBeNull();
  });
});

describe('Form rute rutin: peringatan setelah asal dan tujuan dipilih', () => {
  const KOS = { id: 1, name: 'Kos', location: [-6.8869, 107.6131] };
  const KAMPUS_FAV = { id: 2, name: 'Kampus ITB', location: KAMPUS };

  it('belum memanggil laporan sebelum keduanya dipilih, lalu menyebut titik yang benar', async () => {
    const southOfKampus = [-6.8995, 107.6107];
    fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [KOS, KAMPUS_FAV] } }],
      ['/conditions', { status: 200, body: { items: [report(11, 'traffic', southOfKampus, 15)] } }],
    ]);
    await render(<TripFormScreen navigation={navigation} route={{ name: 'TripForm', params: undefined }} />);
    await screen.findByText('Tujuan');
    await chooseFavorite('origin', 'Kos');
    expect(fetchFn.mock.calls.filter(([u]) => u.includes('/conditions'))).toHaveLength(0);
    expect(screen.queryByTestId('report-warning')).toBeNull();
    await chooseFavorite('destination', 'Kampus ITB');
    const warning = await screen.findByTestId('report-warning');
    expect(
      within(warning).getByText('Potensi macet di sekitar tujuan Kampus ITB (1 laporan, terakhir 15 menit lalu). Sebaiknya berangkat lebih awal.'),
    ).toBeOnTheScreen();
  });
});
