import AsyncStorage from '@react-native-async-storage/async-storage';
import * as integrationUrl from '../src/services/integrationUrl';
import {
  defaultIntegrationUrl,
  getIntegrationBaseUrl,
  normalizeIntegrationUrl,
  resetIntegrationUrl,
  saveIntegrationUrl,
} from '../src/services/integrationUrl';
import ApiService from '../src/services/ApiService';
import { lastUrl, mockFetch } from './helpers/fetchMock';

const KEY = 'ontime.integrationUrl';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('normalizeIntegrationUrl', () => {
  it.each([
    ['https://abc.trycloudflare.com/api', 'https://abc.trycloudflare.com/api'],
    ['  https://abc.trycloudflare.com/api/  ', 'https://abc.trycloudflare.com/api'],
    ['https://abc.trycloudflare.com/api/health', 'https://abc.trycloudflare.com/api'],
    ['https://abc.trycloudflare.com/api/health/', 'https://abc.trycloudflare.com/api'],
    ['https://abc.trycloudflare.com', 'https://abc.trycloudflare.com/api'],
    ['https://abc.trycloudflare.com/', 'https://abc.trycloudflare.com/api'],
    ['https://abc.trycloudflare.com/health', 'https://abc.trycloudflare.com/api'],
    ['https://ABC.Example.com:8443/integrasi', 'https://abc.example.com:8443/integrasi/api'],
    ['HTTPS://abc.example.com/API', 'https://abc.example.com/API'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeIntegrationUrl(input)).toEqual({ url: expected, error: null });
  });

  it.each([
    ['', 'URL layanan integrasi wajib diisi.'],
    ['   ', 'URL layanan integrasi wajib diisi.'],
    ['http://abc.example.com/api', 'URL harus diawali https://'],
    ['abc.example.com/api', 'URL harus diawali https://'],
    ['https://abc.example.com/api?x=1', 'Format URL tidak valid, contoh https://contoh.trycloudflare.com/api'],
  ])('menolak %j', (input, message) => {
    expect(normalizeIntegrationUrl(input)).toEqual({ url: null, error: message });
  });

  it.each([
    'https://localhost/api',
    'https://localhost:5001/api',
    'https://127.0.0.1:5001/api',
    'https://10.0.2.2:5001/api',
    'https://192.168.1.20/api',
    'https://172.20.0.5/api',
    'https://10.1.2.3/api',
    'https://[::1]/api',
    'https://laptop.local/api',
  ])('menolak alamat lokal %s', (input) => {
    const result = normalizeIntegrationUrl(input);
    expect(result.url).toBeNull();
    expect(result.error).toMatch(/localhost atau IP jaringan lokal/);
  });

  it('IP publik tetap boleh', () => {
    expect(normalizeIntegrationUrl('https://8.8.8.8/api').url).toBe('https://8.8.8.8/api');
  });
});

describe('penyimpanan dan fallback', () => {
  it('tanpa URL tersimpan, memakai EXPO_PUBLIC_INTEGRATION_BASE_URL', async () => {
    expect(await getIntegrationBaseUrl()).toBe('https://integrasi.test/api');
  });

  it('Simpan menyimpan URL yang sudah dinormalisasi ke AsyncStorage', async () => {
    const result = await saveIntegrationUrl(' https://baru.trycloudflare.com/api/health/ ');
    expect(result).toEqual({ url: 'https://baru.trycloudflare.com/api', error: null });
    expect(await AsyncStorage.getItem(KEY)).toBe('https://baru.trycloudflare.com/api');
    expect(await getIntegrationBaseUrl()).toBe('https://baru.trycloudflare.com/api');
  });

  it('URL tidak valid tidak disimpan', async () => {
    const result = await saveIntegrationUrl('http://192.168.1.2:5001');
    expect(result.url).toBeNull();
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });

  it('Kembalikan default menghapus URL tersimpan', async () => {
    await saveIntegrationUrl('https://baru.trycloudflare.com');
    expect(await resetIntegrationUrl()).toBe('https://integrasi.test/api');
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    expect(await getIntegrationBaseUrl()).toBe('https://integrasi.test/api');
  });

  it('default dari .env yang berakhiran /health ikut dinormalisasi', () => {
    expect(defaultIntegrationUrl('https://lama.trycloudflare.com/api/health')).toBe('https://lama.trycloudflare.com/api');
    expect(defaultIntegrationUrl('')).toBe('');
  });

  it('default .env kosong dan belum ada URL tersimpan → pesan mengarah ke Pengaturan', async () => {
    const spy = jest.spyOn(integrationUrl, 'getIntegrationBaseUrl').mockResolvedValue('');
    const fetchFn = mockFetch([]);
    await expect(ApiService.searchPlaces({ lat: -6.8915, lon: 107.6107 })).rejects.toMatchObject({
      message: 'Layanan integrasi belum diatur. Isi URL-nya di Profil → Pengaturan.',
    });
    expect(fetchFn).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('ApiService memakai URL integrasi yang aktif', () => {
  it('GET /places memakai URL tersimpan, core tidak berubah', async () => {
    await saveIntegrationUrl('https://baru.trycloudflare.com/api');
    const fetchFn = mockFetch([
      ['/places', { status: 200, body: { items: [], meta: {} } }],
      ['/health', { status: 200, body: { status: 'ok' } }],
    ]);
    await ApiService.searchPlaces({ lat: -6.8915, lon: 107.6107 });
    expect(lastUrl(fetchFn, '/places')).toBe('https://baru.trycloudflare.com/api/places?lat=-6.8915&lon=107.6107&radius=800&limit=5');
    await ApiService.health();
    expect(lastUrl(fetchFn, '/health')).toBe('https://core.test/api/health');
  });

  it('Tes koneksi memanggil <url>/health', async () => {
    const fetchFn = mockFetch([['/health', { status: 200, body: { service: 'ontime-integration', status: 'ok' } }]]);
    await expect(ApiService.testIntegration('https://cek.trycloudflare.com/api')).resolves.toEqual({ ok: true, service: 'ontime-integration' });
    expect(lastUrl(fetchFn, '/health')).toBe('https://cek.trycloudflare.com/api/health');
  });

  it('404 dari integrasi menyarankan cek URL di Pengaturan', async () => {
    mockFetch([['/places', { status: 404, body: { message: 'not found' } }]]);
    await expect(ApiService.searchPlaces({ lat: -6.8915, lon: 107.6107 })).rejects.toMatchObject({
      status: 404,
      message: 'Layanan integrasi tidak bisa dihubungi. Cek URL di Profil → Pengaturan.',
    });
  });

  it('gagal jaringan ke integrasi menyarankan cek URL di Pengaturan', async () => {
    mockFetch([]);
    await expect(ApiService.searchPlaces({ lat: -6.8915, lon: 107.6107 })).rejects.toMatchObject({
      kind: 'network',
      message: 'Layanan integrasi tidak bisa dihubungi. Cek URL di Profil → Pengaturan.',
    });
  });

  it('gagal jaringan ke core tidak menyebut Pengaturan', async () => {
    mockFetch([]);
    const error = await ApiService.health().catch((e) => e);
    expect(error.kind).toBe('network');
    expect(error.message).not.toContain('Pengaturan');
  });
});
