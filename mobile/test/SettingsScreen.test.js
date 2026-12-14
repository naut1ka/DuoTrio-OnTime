import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import SettingsScreen from '../src/screens/profile/SettingsScreen';
import { lastUrl, mockFetch } from './helpers/fetchMock';

const KEY = 'ontime.integrationUrl';
const LABEL = 'https://contoh.trycloudflare.com/api';

async function renderSettings() {
  await render(<SettingsScreen />);
  return screen.findByDisplayValue(/https:\/\//);
}

async function press(name) {
  await fireEvent.press(screen.getByRole('button', { name }));
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('menampilkan URL default dari .env saat belum ada yang tersimpan', async () => {
  await renderSettings();
  expect(screen.getByDisplayValue('https://integrasi.test/api')).toBeOnTheScreen();
  expect(screen.getByText('Default dari .env')).toBeOnTheScreen();
});

it('Tes koneksi: menormalisasi input lalu GET <url>/health dan menampilkan ok', async () => {
  const fetchFn = mockFetch([['/health', { status: 200, body: { service: 'ontime-integration', status: 'ok' } }]]);
  await renderSettings();
  await fireEvent.changeText(screen.getByPlaceholderText(LABEL), 'https://baru.trycloudflare.com/api/health');
  await press('Tes koneksi');
  expect(await screen.findByText('OK, terhubung ke https://baru.trycloudflare.com/api/health')).toBeOnTheScreen();
  expect(lastUrl(fetchFn, '/health')).toBe('https://baru.trycloudflare.com/api/health');
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
});

it('Tes koneksi: menampilkan gagal saat server tidak bisa dihubungi', async () => {
  mockFetch([]);
  await renderSettings();
  await fireEvent.changeText(screen.getByPlaceholderText(LABEL), 'https://mati.trycloudflare.com');
  await press('Tes koneksi');
  expect(await screen.findByText('Gagal: Layanan integrasi tidak bisa dihubungi. Cek URL di Profil → Pengaturan.')).toBeOnTheScreen();
});

it('Simpan: menyimpan URL yang sudah dinormalisasi', async () => {
  await renderSettings();
  await fireEvent.changeText(screen.getByPlaceholderText(LABEL), '  https://baru.trycloudflare.com/  ');
  await press('Simpan');
  expect(await screen.findByText('URL layanan integrasi tersimpan.')).toBeOnTheScreen();
  expect(await AsyncStorage.getItem(KEY)).toBe('https://baru.trycloudflare.com/api');
  expect(screen.getByDisplayValue('https://baru.trycloudflare.com/api')).toBeOnTheScreen();
  expect(screen.getByText('Dari Pengaturan')).toBeOnTheScreen();
});

it.each([
  ['http://baru.trycloudflare.com/api', 'URL harus diawali https://'],
  ['https://10.0.2.2:5001/api', 'Alamat localhost atau IP jaringan lokal tidak bisa dipakai. Gunakan URL publik https.'],
])('Simpan menolak %s', async (input, message) => {
  const fetchFn = mockFetch([]);
  await renderSettings();
  await fireEvent.changeText(screen.getByPlaceholderText(LABEL), input);
  await press('Simpan');
  expect(screen.getByText(message)).toBeOnTheScreen();
  await press('Tes koneksi');
  expect(fetchFn).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
});

it('memuat URL tersimpan, dan Kembalikan default menghapusnya', async () => {
  await AsyncStorage.setItem(KEY, 'https://lama.trycloudflare.com/api');
  await renderSettings();
  expect(screen.getByDisplayValue('https://lama.trycloudflare.com/api')).toBeOnTheScreen();
  await press('Kembalikan default');
  expect(await screen.findByText('Kembali memakai URL default dari .env.')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('https://integrasi.test/api')).toBeOnTheScreen();
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
});
