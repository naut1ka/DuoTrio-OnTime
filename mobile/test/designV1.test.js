import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import PredictionDetailScreen from '../src/screens/home/PredictionDetailScreen';
import EditPlaceScreen from '../src/screens/trips/EditPlaceScreen';
import TripFormScreen from '../src/screens/trips/TripFormScreen';
import ProfileScreen from '../src/screens/profile/ProfileScreen';
import IntroSplash, { INTRO_TOTAL_MS } from '../src/components/IntroSplash';
import { AuthProvider } from '../src/context/AuthContext';
import { colors, fonts, palette, type } from '../src/theme';
import { mockAddress, mockGps, picker } from './helpers/locationPicker';
import { mockFetch, requestBody } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const KOS = { id: 1, name: 'Kos', location: [-6.8869, 107.6131] };
const PARKIR = { id: 2, name: 'Parkir Sipil', location: [-6.8935, 107.6105] };

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
});

describe('token sistem desain v1', () => {
  it('palet sesuai v1 dan dipakai warna semantik', () => {
    expect(palette).toEqual({
      ink: '#2E2116',
      brown: '#7A4A26',
      gold: '#C9A46A',
      sand: '#E3CFA6',
      parchment: '#F3E9D6',
      paper: '#FBF6EC',
      rust: '#8C2F14',
      sea: '#36566A',
    });
    expect(colors.text).toBe(palette.ink);
    expect(colors.primary).toBe(palette.brown);
    expect(colors.background).toBe(palette.parchment);
    expect(colors.surface).toBe(palette.paper);
    expect(colors.danger).toBe(palette.rust);
    expect(colors.info).toBe(palette.sea);
  });

  it('IM Fell English SC untuk nama dan label', () => {
    expect(fonts.display).toBe('IMFellEnglishSC_400Regular');
    expect(type.label.fontFamily).toBe(fonts.display);
    expect(type.name.fontFamily).toBe(fonts.display);
    expect(type.bigClock.fontFamily).toBe(fonts.serif);
  });
});

describe('Detail Prediksi: sumber durasi', () => {
  const base = { departure: '2099-01-01T06:50:00+07:00', durationMinutes: 5, confidence: 'low', weatherAvailable: true, meetsTarget: true };

  function renderDetail(source) {
    const slot = { ...base, source };
    return render(
      <PredictionDetailScreen
        navigation={{ goBack: jest.fn() }}
        route={{ params: { prediction: { targetArrival: '2099-01-01T07:00:00+07:00', bufferMinutes: 5, slots: [slot], latestSafe: slot, fastest: slot } } }}
      />,
    );
  }

  it('fallback rute: chip "Tanpa data lalu lintas" dan penjelasan di atas daftar', async () => {
    await renderDetail('osrm');
    expect(screen.getByText('Tanpa data lalu lintas')).toBeOnTheScreen();
    expect(screen.getByText('Durasi dihitung dari jarak rute; prediksi lalu lintas belum tersedia.')).toBeOnTheScreen();
    expect(screen.queryByText(/Estimasi rute/)).toBeNull();
  });

  it('riwayat pribadi: tanpa chip dan tanpa penjelasan', async () => {
    await renderDetail('personal');
    expect(screen.queryByText('Tanpa data lalu lintas')).toBeNull();
    expect(screen.queryByText(/prediksi lalu lintas belum tersedia/)).toBeNull();
    expect(screen.getByText('Riwayatmu')).toBeOnTheScreen();
  });
});

describe('Tambah Tempat: peta sebagai cara utama', () => {
  async function renderPlace(params = {}) {
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    const view = await render(<EditPlaceScreen navigation={navigation} route={{ name: 'EditPlace', params }} />);
    return { navigation, view };
  }

  it('tombol Pilih di peta dan Lokasi saat ini ada di atas field, tanpa tip Google Maps', async () => {
    const { navigation } = await renderPlace();
    await screen.findByRole('button', { name: 'Pilih di peta' });
    expect(screen.getByRole('button', { name: 'Lokasi saat ini' })).toBeOnTheScreen();
    expect(screen.queryByText(/Google Maps/)).toBeNull();
    expect(screen.queryByPlaceholderText('Latitude')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Pilih di peta' }));
    expect(navigation.navigate).toHaveBeenCalledWith('MapPicker', { initial: null, returnTo: 'EditPlace', target: 'place' });
  });

  it('titik dari peta mengisi lat/lng dan menampilkan alamat, lalu tersimpan', async () => {
    mockAddress({ street: 'Jl. Ganesha', district: 'Coblong' });
    const fetchFn = mockFetch([['/favorites', { status: 201, body: { id: 9 } }]]);
    const { navigation } = await renderPlace({ pickedLocation: { target: 'place', name: 'Titik di peta', location: [-6.8915, 107.6107], source: 'map' } });
    expect(await screen.findByText('Jl. Ganesha, Coblong')).toBeOnTheScreen();
    expect(screen.getByText(/^-6\.89\d, 107\.611$/)).toBeOnTheScreen();
    expect(navigation.setParams).toHaveBeenCalledWith({ pickedLocation: undefined });
    await fireEvent.press(screen.getByRole('button', { name: 'Isi koordinat manual' }));
    expect(screen.getByPlaceholderText('Latitude').props.value).toBe('-6.8915');
    expect(screen.getByPlaceholderText('Longitude').props.value).toBe('107.6107');
    await fireEvent.changeText(screen.getByPlaceholderText('Contoh: Kos, Rumah, Kampus'), 'Kampus');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Tempat' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(requestBody(fetchFn, '/favorites')).toEqual({ name: 'Kampus', location: [-6.8915, 107.6107] });
  });

  it('Lokasi saat ini mengisi koordinat; offline geocode tetap menampilkan koordinat', async () => {
    mockGps({ coords: { latitude: -6.88, longitude: 107.62 } });
    Location.reverseGeocodeAsync.mockRejectedValue(new Error('offline'));
    await renderPlace();
    await fireEvent.press(await screen.findByRole('button', { name: 'Lokasi saat ini' }));
    expect(await screen.findByText('Alamat tidak ditemukan')).toBeOnTheScreen();
    expect(screen.getByText('-6.880, 107.620')).toBeOnTheScreen();
  });

  it('isian manual ada di bagian lipat dengan placeholder Latitude/Longitude', async () => {
    await renderPlace();
    await fireEvent.press(await screen.findByRole('button', { name: 'Isi koordinat manual' }));
    const manual = within(screen.getByTestId('manual-coordinates'));
    expect(manual.getByPlaceholderText('Latitude')).toBeOnTheScreen();
    expect(manual.getByPlaceholderText('Longitude')).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText(/^-?\d/)).toBeNull();
  });

  it('simpan tanpa lokasi: diminta memilih lokasi', async () => {
    mockFetch([]);
    await renderPlace();
    await fireEvent.changeText(await screen.findByPlaceholderText('Contoh: Kos, Rumah, Kampus'), 'Kos');
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan Tempat' }));
    expect(screen.getByText('Pilih lokasi di peta, pakai lokasi saat ini, atau isi koordinat manual.')).toBeOnTheScreen();
  });
});

describe('Tambah/Ubah Rute Rutin: susunan Asal dan Tujuan', () => {
  async function renderForm(favorites, params) {
    mockFetch([['/favorites', { status: 200, body: { items: favorites } }]]);
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    await render(<TripFormScreen navigation={navigation} route={{ name: 'TripForm', params }} />);
    return screen.findByText('Tujuan');
  }

  it('urutan: judul, kartu Lokasi dipilih, chip favorit, lalu Ganti dengan', async () => {
    await renderForm([KOS, PARKIR]);
    await fireEvent.press(picker('origin').getByRole('button', { name: 'Parkir Sipil' }));
    const origin = screen.getByTestId('location-picker-origin');
    const texts = [];
    const walk = (node) => {
      if (typeof node === 'string') texts.push(node);
      else if (node && Array.isArray(node.children)) node.children.forEach(walk);
    };
    walk(origin);
    const joined = texts.join('|');
    const order = ['Asal', 'Lokasi dipilih: ', 'Kos', 'Ganti dengan:', 'Lokasi saat ini', 'Pilih di peta', 'Koordinat manual'].map((t) => joined.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(picker('origin').getByText('Lokasi dipilih: Parkir Sipil')).toBeOnTheScreen();
    expect(picker('origin').queryByRole('button', { name: 'Favorit' })).toBeNull();
  });

  it('pesan "Belum ada tempat favorit" tidak muncul kalau ada favorit', async () => {
    await renderForm([KOS]);
    expect(screen.queryByText(/Belum ada tempat favorit/)).toBeNull();
  });

  it('ubah rute tanpa favorit: lokasi rute tampil sebagai chip, pesan kosong tidak muncul', async () => {
    const plan = { id: 4, kind: 'routine', origin: [-6.95, 107.65], originName: 'Rumah Nenek', destination: [-6.9, 107.6], destinationName: 'Pasar', vehicle: 'car', weekdays: [1], arrivalTime: '08:00' };
    await renderForm([], { plan });
    expect(picker('origin').getByRole('button', { name: 'Rumah Nenek' })).toBeOnTheScreen();
    expect(screen.queryByText(/Belum ada tempat favorit/)).toBeNull();
  });

  it('tanpa favorit sama sekali: pesan kosong muncul', async () => {
    await renderForm([]);
    expect(screen.getAllByText(/Belum ada tempat favorit/).length).toBeGreaterThan(0);
  });
});

describe('Profil: gear Pengaturan', () => {
  it('ikon garis biasa di header membuka Pengaturan', async () => {
    mockFetch([['/health', { status: 200, body: { status: 'ok' } }]]);
    const navigation = { navigate: jest.fn() };
    await render(<AuthProvider><ProfileScreen navigation={navigation} /></AuthProvider>);
    const gear = await screen.findByRole('button', { name: 'Buka Pengaturan' });
    const style = [].concat(gear.props.style || []).filter(Boolean).reduce((all, s) => ({ ...all, ...s }), {});
    expect(style.backgroundColor).toBeUndefined();
    expect(style.borderRadius).toBeUndefined();
    await fireEvent.press(gear);
    expect(navigation.navigate).toHaveBeenCalledWith('Settings');
  });
});

describe('intro jam saku', () => {
  afterEach(() => jest.useRealTimers());

  it('jarum berputar lalu teks muncul, selesai sekitar 1,5 detik', async () => {
    jest.useFakeTimers();
    const onDone = jest.fn();
    const onReady = jest.fn();
    await render(<IntroSplash onDone={onDone} onReady={onReady} />);
    expect(screen.getByText('OnTime')).toBeOnTheScreen();
    expect(screen.getByText('Tahu kapan harus berangkat.')).toBeOnTheScreen();
    fireEvent(screen.getByTestId('intro-splash'), 'layout', { nativeEvent: { layout: {} } });
    expect(onReady).toHaveBeenCalled();
    expect(INTRO_TOTAL_MS).toBeGreaterThanOrEqual(1200);
    expect(INTRO_TOTAL_MS).toBeLessThanOrEqual(1800);
    await act(async () => {
      jest.advanceTimersByTime(INTRO_TOTAL_MS + 200);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
