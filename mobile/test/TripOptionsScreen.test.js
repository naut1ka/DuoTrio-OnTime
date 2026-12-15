import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import TripOptionsScreen from '../src/screens/plan/TripOptionsScreen';
import { predict, tripOptions } from './fixtures/responses';
import { lastUrl, mockFetch, requestBody } from './helpers/fetchMock';

const ORIGIN_A = [-6.9013, 107.6582];
const ORIGIN_B = [-6.8915, 107.6107];
const destination = { id: 'demo', name: 'Destinasi uji', location: [-6.9219415, 107.6074435] };

function element(origin, originLabel) {
  return (
    <TripOptionsScreen
      navigation={{ navigate: jest.fn() }}
      route={{ params: { origin, originLabel, vehicle: 'motorcycle', targetArrival: '2099-01-01T08:00:00+07:00', destination } }}
    />
  );
}

function optionsFor(routeName) {
  const body = tripOptions.normal.body;
  return { status: 200, body: { ...body, busOptions: [{ ...body.busOptions[0], routeName }] } };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('POST /trip-options memakai origin, dan opsi lama hilang saat origin berubah', async () => {
  const fetchFn = mockFetch([
    ['/trip-options', (url, init) => (JSON.parse(init.body).origin[0] === ORIGIN_A[0] ? optionsFor('Rute dari A') : optionsFor('Rute dari B'))],
  ]);
  const view = await render(element(ORIGIN_A, 'Titik A'));
  expect(await screen.findByText('Rute dari A')).toBeOnTheScreen();
  expect(requestBody(fetchFn, '/trip-options')).toMatchObject({ origin: ORIGIN_A, destination: destination.location });

  await view.rerender(element(ORIGIN_B, 'Titik B'));
  expect(screen.queryByText('Rute dari A')).not.toBeOnTheScreen();
  expect(await screen.findByText('Rute dari B')).toBeOnTheScreen();
  expect(requestBody(fetchFn, '/trip-options')).toMatchObject({ origin: ORIGIN_B });
});

describe('TripOptionsScreen: pesan error dan data yang masih tersedia', () => {
  const UNREACHABLE = 'Layanan integrasi tidak bisa dihubungi. Cek URL di Profil → Pengaturan.';

  beforeEach(async () => {
    await AsyncStorage.setItem('ontime.token', 'rahasia-token');
    console.info.mockClear();
  });

  it('integrasi tidak bisa dihubungi: pesan mengarah ke Pengaturan', async () => {
    const fetchFn = mockFetch([]);
    await render(element(ORIGIN_A, 'Kos'));
    expect(await screen.findByText(UNREACHABLE)).toBeOnTheScreen();
    expect(fetchFn.mock.calls.some(([url]) => url.includes('/predict'))).toBe(false);
  });

  it('integrasi 404: pesan yang sama', async () => {
    mockFetch([['/trip-options', { status: 404, body: { message: 'not found' } }]]);
    await render(element(ORIGIN_A, 'Kos'));
    expect(await screen.findByText(UNREACHABLE)).toBeOnTheScreen();
  });

  it('503: prediksi langsung dari core tetap ditampilkan', async () => {
    const fetchFn = mockFetch([
      ['/trip-options', tripOptions.coreDown],
      ['/predict', predict.normal],
    ]);
    await render(element(ORIGIN_A, 'Kos'));
    expect(await screen.findByText('Sebagian layanan sedang tidak tersedia')).toBeOnTheScreen();
    expect(screen.getByText('06.45 WIB')).toBeOnTheScreen();
    expect(screen.queryByText('Data rute dan destinasi sedang tidak tersedia. Coba lagi nanti.')).not.toBeOnTheScreen();
    expect(requestBody(fetchFn, '/predict')).toMatchObject({ origin: ORIGIN_A, destination: destination.location, vehicle: 'motorcycle' });
    expect(lastUrl(fetchFn, '/predict')).toBe('https://core.test/api/predict');
  });

  it('503 dan core juga gagal: hanya pesan error + Coba lagi', async () => {
    mockFetch([
      ['/trip-options', tripOptions.coreDown],
      ['/predict', { status: 503, body: { error: 'down' } }],
    ]);
    await render(element(ORIGIN_A, 'Kos'));
    expect(await screen.findByText('Data rute dan destinasi sedang tidak tersedia. Coba lagi nanti.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeOnTheScreen();
    expect(screen.queryByText('06.45 WIB')).not.toBeOnTheScreen();
  });

  it('sources.bisin unavailable: prediksi tetap tampil dengan catatan', async () => {
    mockFetch([['/trip-options', { status: 200, body: { ...tripOptions.withPrediction.body, busOptions: [], sources: { bisin: 'unavailable', eta: 'unavailable' } } }]]);
    await render(element(ORIGIN_A, 'Kos'));
    expect(await screen.findByText('Data bus sementara tidak tersedia')).toBeOnTheScreen();
    expect(screen.getByText('06.45 WIB')).toBeOnTheScreen();
  });

  it('sources.eta unavailable: rute bus tetap tampil tanpa ETA', async () => {
    mockFetch([['/trip-options', tripOptions.etaDenied]]);
    await render(element(ORIGIN_A, 'Kos'));
    expect(await screen.findByText('Rute uji')).toBeOnTheScreen();
    expect(screen.getByText('Estimasi kedatangan bus sedang tidak tersedia. Rute dan halte tetap ditampilkan.')).toBeOnTheScreen();
  });

  it('status HTTP dan URL dicatat ke console tanpa token', async () => {
    mockFetch([['/trip-options', tripOptions.coreDown], ['/predict', predict.normal]]);
    await render(element(ORIGIN_A, 'Kos'));
    await screen.findByText('Sebagian layanan sedang tidak tersedia');
    const lines = console.info.mock.calls.map(([line]) => line);
    expect(lines).toContain('[OnTime] integration POST https://integrasi.test/api/trip-options → 503');
    expect(lines).toContain('[OnTime] core POST https://core.test/api/predict → 200');
    expect(lines.join('\n')).not.toContain('rahasia-token');
  });

  it('gagal jaringan juga dicatat', async () => {
    mockFetch([]);
    await render(element(ORIGIN_A, 'Kos'));
    await screen.findByText(UNREACHABLE);
    expect(console.info).toHaveBeenCalledWith('[OnTime] integration POST https://integrasi.test/api/trip-options → network error');
  });

  it('judul memakai label lokasi', async () => {
    mockFetch([['/trip-options', tripOptions.normal]]);
    await render(element(ORIGIN_A, 'Jl. Ganesha, Coblong'));
    expect(await screen.findByText(/Jl\. Ganesha, Coblong/)).toBeOnTheScreen();
    expect(screen.getByText(/Destinasi uji/)).toBeOnTheScreen();
  });
});

describe('Simpan jadi rute rutin', () => {
  it('membuka form Tambah Rute Rutin dengan asal, tujuan, nama, dan kendaraan', async () => {
    mockFetch([['/trip-options', tripOptions.normal]]);
    const navigation = { navigate: jest.fn() };
    await render(
      <TripOptionsScreen
        navigation={navigation}
        route={{ params: { origin: ORIGIN_A, originLabel: 'Kos', vehicle: 'car', targetArrival: '2099-01-01T08:00:00+07:00', destination } }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan jadi rute rutin' }));
    expect(navigation.navigate).toHaveBeenCalledWith('TripForm', {
      prefill: {
        origin: { name: 'Kos', location: ORIGIN_A },
        destination: { name: 'Destinasi uji', location: destination.location },
        vehicle: 'car',
        targetArrival: '2099-01-01T08:00:00+07:00',
      },
    });
  });

  it('tidak ditampilkan kalau Hasil dibuka dari form rute rutin', async () => {
    mockFetch([['/trip-options', tripOptions.normal]]);
    await render(
      <TripOptionsScreen
        navigation={{ navigate: jest.fn() }}
        route={{ params: { origin: ORIGIN_A, originLabel: 'Kos', vehicle: 'car', targetArrival: '2099-01-01T08:00:00+07:00', destination, fromTripForm: true } }}
      />,
    );
    expect(await screen.findByText('Destinasi uji', { exact: false })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Simpan jadi rute rutin' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mulai Perjalanan' })).toBeNull();
  });
});
