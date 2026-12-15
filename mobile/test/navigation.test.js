import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import AppTabs from '../src/navigation/AppTabs';
import { AuthProvider } from '../src/context/AuthContext';
import { places, tripOptions } from './fixtures/responses';
import { mockFetch } from './helpers/fetchMock';

const KOS = { id: 1, name: 'Kos', location: [-6.8869, 107.6131] };

async function tap(name) {
  const found = await screen.findAllByRole('button', { name });
  await fireEvent.press(found[found.length - 1]);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  mockFetch([
    ['/favorites', { status: 200, body: { items: [KOS] } }],
    ['/plans', { status: 200, body: { items: [] } }],
    ['/places', places.normal],
    ['/trip-options', tripOptions.normal],
    ['/health', { status: 200, body: { status: 'ok' } }],
  ]);
});

async function renderApp() {
  await render(
    <AuthProvider>
      <NavigationContainer>
        <AppTabs />
      </NavigationContainer>
    </AuthProvider>,
  );
}

it('Beranda: Rencanakan → Pilih destinasi → Hasil (trip-options) → Jalan ke halte bisa dicapai', async () => {
  await renderApp();
  await tap('Jelajah Tempat');
  await tap('Kos');
  await tap('Pilih destinasi');
  await fireEvent.press(await screen.findByLabelText('Pilih Destinasi uji'));
  await fireEvent.press(await screen.findByLabelText('Pilih bus Rute uji'));
  expect(await screen.findByRole('button', { name: 'Hitung waktu jalan' })).toBeOnTheScreen();
});

it('Rute Saya: Tambah Rute → Cari tempat wisata → kembali ke form dengan tujuan terpilih', async () => {
  await renderApp();
  await fireEvent.press(await screen.findByText('Rute Saya'));
  await tap('Tambah Rute');
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Kos' }))[0]);
  await tap('Cari tempat wisata');
  await tap('Cari tempat wisata di sekitar asal');
  await fireEvent.press(await screen.findByLabelText('Pilih Destinasi uji'));
  expect(await screen.findByRole('button', { name: 'Simpan sebagai favorit (opsional)' })).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Destinasi uji')).toBeOnTheScreen();
});

it('Rute Saya: Tambah Rute → Pilih di peta → kembali ke form dengan titik peta', async () => {
  await renderApp();
  await fireEvent.press(await screen.findByText('Rute Saya'));
  await tap('Tambah Rute');
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Kos' }))[0]);
  await tap('Pilih di peta');
  await tap('Buka peta');
  const map = await screen.findByTestId('map-webview');
  expect(map.props.source.html).toContain('var start=[-6.8869,107.6131]');
  await fireEvent(map, 'message', { nativeEvent: { data: JSON.stringify({ type: 'pick', latitude: -6.9, longitude: 107.62 }) } });
  await tap('Pakai titik ini');
  expect(await screen.findByDisplayValue('Titik di peta')).toBeOnTheScreen();
  expect(screen.getByText('Koordinat -6.900, 107.620')).toBeOnTheScreen();
});

it('Profil: ikon gear Pengaturan membuka field URL layanan integrasi', async () => {
  await renderApp();
  await fireEvent.press(await screen.findByText('Profil'));
  await tap('Pengaturan');
  expect(await screen.findByDisplayValue('https://integrasi.test/api')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Tes koneksi' })).toBeOnTheScreen();
});

it('Rute Saya: Tambah Rute → Lihat opsi bus → opsi bus Bis.In (POST /trip-options)', async () => {
  await renderApp();
  await fireEvent.press(await screen.findByText('Rute Saya'));
  await tap('Tambah Rute');
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Kos' }))[0]);
  await tap('Koordinat manual');
  const inputs = screen.getAllByPlaceholderText('Latitude,longitude');
  await fireEvent.changeText(inputs[inputs.length - 1], '-6.9219,107.6072');
  await tap('Lihat opsi bus');
  expect(await screen.findByLabelText('Pilih bus Rute uji')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Pilih bus Rute uji'));
  expect(await screen.findByRole('button', { name: 'Hitung waktu jalan' })).toBeOnTheScreen();
});

it('Jelajah Tempat: Hasil → Simpan ke Rute Saya → form Tambah Rute sudah terisi', async () => {
  await renderApp();
  await tap('Jelajah Tempat');
  expect(await screen.findByText('Cari destinasi wisata dan opsi bus untuk perjalanan sekali jalan.')).toBeOnTheScreen();
  await tap('Kos');
  await tap('Pilih destinasi');
  await fireEvent.press(await screen.findByLabelText('Pilih Destinasi uji'));
  await tap('Simpan ke Rute Saya');
  expect(await screen.findByText('Asal, tujuan, mode perjalanan, dan jam tiba sudah terisi. Tinggal pilih hari.')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Destinasi uji')).toBeOnTheScreen();
});

it('tab Rute Saya menampilkan subjudul dan kelompok Rutin/Sekali jalan', async () => {
  await renderApp();
  await fireEvent.press(await screen.findByText('Rute Saya'));
  expect(await screen.findByText('Rute yang kamu simpan. Jam berangkatnya muncul di Beranda.')).toBeOnTheScreen();
});

it('Rute Saya mengelompokkan daftar jadi Rutin dan Sekali jalan', async () => {
  const KAMPUS = [-6.8915, 107.6107];
  mockFetch([
    ['/favorites', { status: 200, body: { items: [KOS] } }],
    ['/plans', { status: 200, body: { items: [
      { id: 1, kind: 'routine', origin: KOS.location, originName: 'Kos', destination: KAMPUS, destinationName: 'Kampus ITB', vehicle: 'motorcycle', weekdays: [1, 2, 3, 4, 5], arrivalTime: '07:00' },
      { id: 2, kind: 'once', origin: KOS.location, originName: 'Kos', destination: KAMPUS, destinationName: 'Stasiun', vehicle: 'car', targetArrival: '2099-01-01T08:00:00+07:00' },
    ] } }],
  ]);
  await renderApp();
  await fireEvent.press(await screen.findByText('Rute Saya'));
  expect(await screen.findByText('Rutin')).toBeOnTheScreen();
  expect(screen.getByText('Sekali jalan')).toBeOnTheScreen();
  expect(screen.getByText(/Kampus ITB/)).toBeOnTheScreen();
  expect(screen.getByText(/Stasiun/)).toBeOnTheScreen();
  expect(screen.queryByText('Belum ada rute rutin.')).toBeNull();
  expect(screen.queryByText('Belum ada rute sekali jalan.')).toBeNull();
  expect(screen.getByRole('button', { name: 'Tambah Rute' })).toBeOnTheScreen();
});
