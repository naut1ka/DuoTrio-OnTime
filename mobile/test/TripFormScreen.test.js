import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import TripFormScreen, { isKnownFavorite } from '../src/screens/trips/TripFormScreen';
import { nextOccurrence, todayInput } from '../src/utils/time';
import { chooseFavorite, chooseMode, mockAddress, mockGps, pickedFromMap, picker, typeManual } from './helpers/locationPicker';
import { mockFetch, requestBody } from './helpers/fetchMock';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(() => cb(), [cb]) };
});

const KOS = { id: 1, name: 'Kos', location: [-6.8869, 107.6131] };
const KAMPUS = { id: 2, name: 'Kampus ITB', location: [-6.8915, 107.6107] };

let fetchFn;
let navigation;

function element(params) {
  return <TripFormScreen navigation={navigation} route={{ name: 'TripForm', params }} />;
}

async function renderForm(params) {
  const view = await render(element(params));
  await screen.findByText('Tujuan');
  return view;
}

async function press(name) {
  await fireEvent.press(screen.getByRole('button', { name }));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  fetchFn = mockFetch([
    ['/favorites', (url, init) => (init.method === 'POST' ? { status: 201, body: { id: 3 } } : { status: 200, body: { items: [KOS, KAMPUS] } })],
    ['/plans', { status: 201, body: { id: 9 } }],
  ]);
});

describe('TripFormScreen: Asal dan Tujuan memakai LocationPicker', () => {
  it('Asal: chip favorit + 3 cara ganti, Tujuan juga + Cari tempat wisata, tanpa chip Favorit', async () => {
    await renderForm();
    for (const name of ['Kos', 'Kampus ITB', 'Lokasi saat ini', 'Pilih di peta', 'Koordinat manual']) {
      expect(picker('origin').getByRole('button', { name })).toBeOnTheScreen();
      expect(picker('destination').getByRole('button', { name })).toBeOnTheScreen();
    }
    expect(picker('origin').queryByRole('button', { name: 'Favorit' })).toBeNull();
    expect(picker('destination').queryByRole('button', { name: 'Favorit' })).toBeNull();
    expect(picker('origin').queryByRole('button', { name: 'Cari tempat wisata' })).toBeNull();
    expect(picker('destination').getByRole('button', { name: 'Cari tempat wisata' })).toBeOnTheScreen();
  });

  it('favorit ke favorit tetap bisa disimpan', async () => {
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await chooseFavorite('destination', 'Kampus ITB');
    await press('Simpan Rute');
    expect(requestBody(fetchFn, '/plans')).toMatchObject({ origin: KOS.location, destination: KAMPUS.location });
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('Asal dari GPS, Tujuan dari koordinat manual', async () => {
    mockGps({ coords: { latitude: -6.88, longitude: 107.62 } });
    await renderForm();
    await chooseMode('origin', 'Lokasi saat ini');
    expect(await picker('origin').findByDisplayValue('Titik di peta')).toBeOnTheScreen();
    mockAddress({ street: 'Jl. Ganesha', district: 'Coblong' });
    await typeManual('destination', '-6.9219,107.6072');
    expect(await picker('destination').findByDisplayValue('Jl. Ganesha, Coblong')).toBeOnTheScreen();
    await press('Simpan Rute');
    const body = requestBody(fetchFn, '/plans');
    expect(body).toMatchObject({
      origin: [-6.88, 107.62],
      destination: [-6.9219, 107.6072],
      destinationName: 'Jl. Ganesha, Coblong',
    });
    expect(body).not.toHaveProperty('originName');
  });

  it('GPS Asal ditolak pindah ke Koordinat manual', async () => {
    mockGps({ status: 'denied' });
    await renderForm();
    await chooseMode('origin', 'Lokasi saat ini');
    expect(await screen.findByText('Izin lokasi ditolak. Isi lokasi secara manual.')).toBeOnTheScreen();
    expect(picker('origin').getByRole('button', { name: 'Koordinat manual' })).toBeSelected();
  });

  it('koordinat manual di luar rentang ditolak dan tidak menyimpan', async () => {
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await typeManual('destination', '95,107.6');
    await press('Simpan Rute');
    expect(screen.getByText('Latitude harus di antara -90 dan 90.')).toBeOnTheScreen();
    expect(screen.getByText('Pilih tempat tujuan.')).toBeOnTheScreen();
    expect(requestBody(fetchFn, '/plans')).toBeNull();
  });

  it('Asal dan Tujuan masing-masing menerima titik peta miliknya', async () => {
    const view = await renderForm();
    await chooseMode('destination', 'Pilih di peta');
    await press('Buka peta');
    expect(navigation.navigate).toHaveBeenCalledWith('MapPicker', { initial: undefined, returnTo: 'TripForm', target: 'destination' });

    await view.rerender(element(pickedFromMap('origin', [-6.88, 107.62])));
    await view.rerender(element(pickedFromMap('destination', [-6.9, 107.6])));
    expect(picker('origin').getByText('Koordinat -6.880, 107.620')).toBeOnTheScreen();
    expect(picker('destination').getByText('Koordinat -6.900, 107.600')).toBeOnTheScreen();
    await press('Simpan Rute');
    expect(requestBody(fetchFn, '/plans')).toMatchObject({ origin: [-6.88, 107.62], destination: [-6.9, 107.6] });
  });

  it('Cari tempat wisata: perlu asal dulu, lalu membuka PlaceSearch di sekitar asal', async () => {
    await renderForm();
    await chooseMode('destination', 'Cari tempat wisata');
    await press('Cari tempat wisata di sekitar asal');
    expect(screen.getByText('Pilih asal dulu, tempat wisata dicari di sekitar asal.')).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();

    await chooseFavorite('origin', 'Kos');
    await press('Cari tempat wisata di sekitar asal');
    expect(navigation.navigate).toHaveBeenCalledWith('PlaceSearch', {
      origin: KOS.location,
      originLabel: 'Kos',
      returnTo: 'TripForm',
      returnTarget: 'destination',
    });
  });

  it('tempat wisata terpilih bisa disimpan sebagai favorit (opsional)', async () => {
    const view = await renderForm();
    await chooseFavorite('origin', 'Kos');
    await view.rerender(
      element({ pickedLocation: { target: 'destination', name: 'Destinasi uji', location: [-6.9219415, 107.6074435], source: 'places' } }),
    );
    expect(picker('destination').getByRole('button', { name: 'Cari tempat wisata' })).toBeSelected();
    expect(screen.getByDisplayValue('Destinasi uji')).toBeOnTheScreen();
    await press('Simpan sebagai favorit (opsional)');
    expect(await screen.findByText('Tersimpan sebagai favorit')).toBeOnTheScreen();
    expect(requestBody(fetchFn, '/favorites')).toEqual({ name: 'Destinasi uji', location: [-6.9219415, 107.6074435] });
    await press('Simpan Rute');
    expect(requestBody(fetchFn, '/plans')).toMatchObject({ destination: [-6.9219415, 107.6074435] });
  });

  it('tujuan yang sama dengan asal ditolak', async () => {
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await typeManual('destination', '-6.8869,107.6131');
    await press('Simpan Rute');
    expect(screen.getByText('Tujuan harus berbeda dari asal.')).toBeOnTheScreen();
    expect(requestBody(fetchFn, '/plans')).toBeNull();
  });

  it('ubah perjalanan: asal dan tujuan lama terisi dari favorit', async () => {
    const plan = { id: 4, kind: 'routine', origin: KOS.location, destination: [-6.95, 107.65], vehicle: 'car', weekdays: [1], arrivalTime: '08:00' };
    await renderForm({ plan });
    expect(picker('origin').getByRole('button', { name: 'Kos' })).toBeSelected();
    expect(picker('destination').getByRole('button', { name: 'Lokasi (-6.950, 107.650)' })).toBeSelected();
  });
});

describe('TripFormScreen: tombol Lihat opsi bus', () => {
  it('belum muncul sebelum tujuan dipilih', async () => {
    await renderForm();
    expect(screen.queryByRole('button', { name: 'Lihat opsi bus' })).toBeNull();
  });

  it('sekali jalan: membuka TripOptions dengan asal, tujuan, mode, dan target tiba yang sama', async () => {
    await renderForm();
    await fireEvent.press(screen.getByRole('tab', { name: 'Sekali jalan' }));
    await chooseFavorite('origin', 'Kos');
    await chooseFavorite('destination', 'Kampus ITB');
    await fireEvent.press(screen.getByRole('tab', { name: 'Mobil' }));
    const date = todayInput(1);
    await fireEvent.changeText(screen.getByPlaceholderText('2026-11-24'), date);
    await fireEvent.changeText(screen.getByPlaceholderText('07:00'), '08:30');
    await press('Lihat opsi bus');
    expect(navigation.navigate).toHaveBeenCalledWith('TripOptions', {
      origin: KOS.location,
      originLabel: 'Kos',
      vehicle: 'car',
      targetArrival: `${date}T08:30:00+07:00`,
      fromTripForm: true,
      destination: { id: 2, name: 'Kampus ITB', location: KAMPUS.location },
    });
    expect(requestBody(fetchFn, '/plans')).toBeNull();
  });

  it('rutin: target tiba = jadwal berikutnya dalam 7 hari', async () => {
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await typeManual('destination', '-6.9219,107.6072');
    await press('Lihat opsi bus');
    const expected = nextOccurrence({ kind: 'routine', weekdays: [1, 2, 3, 4, 5], arrivalTime: '07:00' }).iso;
    expect(navigation.navigate).toHaveBeenCalledWith('TripOptions', expect.objectContaining({
      origin: KOS.location,
      vehicle: 'motorcycle',
      targetArrival: expected,
      destination: { id: 'tujuan', name: 'Lokasi (-6.922, 107.607)', location: [-6.9219, 107.6072] },
    }));
  });

  it('isian belum valid: tidak membuka TripOptions', async () => {
    await renderForm();
    await chooseFavorite('destination', 'Kampus ITB');
    await press('Lihat opsi bus');
    expect(screen.getByText('Pilih tempat asal.')).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe('TripFormScreen: label lokasi, kirim dobel, dan perjalanan identik', () => {
  it('ubah perjalanan: label tersimpan ditampilkan', async () => {
    const plan = { id: 4, kind: 'routine', origin: [-6.95, 107.65], originName: 'Rumah Nenek', destination: KAMPUS.location, vehicle: 'car', weekdays: [1], arrivalTime: '08:00' };
    await renderForm({ plan });
    expect(picker('origin').getByRole('button', { name: 'Rumah Nenek' })).toBeSelected();
  });

  it('Simpan Perjalanan ditekan dua kali hanya mengirim satu POST dan tombolnya disabled', async () => {
    let release;
    fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [KOS, KAMPUS] } }],
      ['/plans', (url, init) => (init.method === 'POST' ? new Promise((r) => { release = () => r({ status: 201, body: { id: 9 } }); }) : { status: 200, body: { items: [] } })],
    ]);
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await chooseFavorite('destination', 'Kampus ITB');
    const button = screen.getByRole('button', { name: 'Simpan Rute' });
    const first = fireEvent.press(button);
    await new Promise((r) => setTimeout(r, 0));
    const second = fireEvent.press(button);
    await new Promise((r) => setTimeout(r, 0));
    await waitFor(() => expect(release).toBeDefined());
    expect(fetchFn.mock.calls.filter(([url, init]) => url.includes('/plans') && init.method === 'POST')).toHaveLength(1);
    expect(button).toBeDisabled();
    expect(button.props.accessibilityState).toMatchObject({ busy: true });
    release();
    await Promise.all([first, second]);
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(1));
    expect(fetchFn.mock.calls.filter(([url, init]) => url.includes('/plans') && init.method === 'POST')).toHaveLength(1);
  });

  it('perjalanan identik yang sudah ada tidak disimpan lagi', async () => {
    const existing = { id: 1, kind: 'routine', origin: KOS.location, destination: KAMPUS.location, vehicle: 'motorcycle', weekdays: [5, 4, 3, 2, 1], arrivalTime: '07:00' };
    fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [KOS, KAMPUS] } }],
      ['/plans', (url, init) => (init.method === 'POST' ? { status: 201, body: { id: 9 } } : { status: 200, body: { items: [existing] } })],
    ]);
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await chooseFavorite('destination', 'Kampus ITB');
    await press('Simpan Rute');
    expect(await screen.findByText('Rute ini sudah ada.')).toBeOnTheScreen();
    expect(requestBody(fetchFn, '/plans')).toBeNull();
    expect(navigation.goBack).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('tab', { name: 'Mobil' }));
    await press('Simpan Rute');
    expect(requestBody(fetchFn, '/plans')).toMatchObject({ vehicle: 'car' });
  });

  it('mengubah perjalanan itu sendiri tanpa perubahan tidak dianggap duplikat', async () => {
    const plan = { id: 1, kind: 'routine', origin: KOS.location, destination: KAMPUS.location, vehicle: 'motorcycle', weekdays: [1, 2, 3, 4, 5], arrivalTime: '07:00' };
    fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [KOS, KAMPUS] } }],
      ['/plans', (url, init) => (init.method === 'PUT' ? { status: 204 } : { status: 200, body: { items: [plan] } })],
    ]);
    await renderForm({ plan });
    await press('Simpan Perubahan');
    await new Promise((r) => setTimeout(r, 0));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});


describe('TripFormScreen: diisi dari Jelajah Tempat', () => {
  const PREFILL = {
    origin: { name: 'Jl. Ganesha, Coblong', location: [-6.89, 107.61] },
    destination: { name: 'Destinasi uji', location: [-6.9219, 107.6072] },
    vehicle: 'car',
  };

  it('asal, tujuan, nama, dan kendaraan terisi; hari dan jam tiba dipilih pengguna', async () => {
    await renderForm({ prefill: PREFILL });
    expect(screen.getByText('Asal, tujuan, dan mode perjalanan sudah terisi. Tinggal pilih hari dan jam tiba.')).toBeOnTheScreen();
    expect(await picker('origin').findByDisplayValue('Jl. Ganesha, Coblong')).toBeOnTheScreen();
    expect(picker('destination').getByDisplayValue('Destinasi uji')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Mobil' })).toBeSelected();
    expect(screen.getByPlaceholderText('07:00').props.value).toBe('');

    await press('Simpan Rute');
    expect(requestBody(fetchFn, '/plans')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Sen' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Rab' }));
    await fireEvent.changeText(screen.getByPlaceholderText('07:00'), '08:15');
    await press('Simpan Rute');
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(requestBody(fetchFn, '/plans')).toEqual({
      kind: 'routine',
      origin: PREFILL.origin.location,
      destination: PREFILL.destination.location,
      vehicle: 'car',
      originName: 'Jl. Ganesha, Coblong',
      destinationName: 'Destinasi uji',
      weekdays: [1, 3],
      arrivalTime: '08:15',
    });
  });

  it('titik yang sama dengan favorit dipilih sebagai favorit', async () => {
    await renderForm({ prefill: { ...PREFILL, origin: { name: 'Kos', location: KOS.location } } });
    expect(picker('origin').getByRole('button', { name: 'Kos' })).toBeSelected();
  });

  it('dari mode jalan kaki: mode, asal, tujuan, dan jam tiba terbawa lalu tersimpan sebagai walk', async () => {
    await renderForm({ prefill: { ...PREFILL, vehicle: 'walk', targetArrival: '2099-01-01T08:15:00+07:00' } });
    expect(screen.getByText('Asal, tujuan, mode perjalanan, dan jam tiba sudah terisi. Tinggal pilih hari.')).toBeOnTheScreen();
    expect(screen.queryByText(/hanya untuk motor atau mobil/)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Jalan kaki' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Motor' })).not.toBeSelected();
    expect(screen.getByPlaceholderText('07:00').props.value).toBe('08:15');

    await fireEvent.press(screen.getByRole('button', { name: 'Sen' }));
    await press('Simpan Rute');
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(requestBody(fetchFn, '/plans')).toMatchObject({
      kind: 'routine',
      origin: PREFILL.origin.location,
      destination: PREFILL.destination.location,
      vehicle: 'walk',
      weekdays: [1],
      arrivalTime: '08:15',
    });
  });

  it('Rutin dan Sekali jalan sama-sama punya Motor / Mobil / Jalan kaki; sekali jalan bisa disimpan sebagai walk', async () => {
    fetchFn = mockFetch([
      ['/favorites', { status: 200, body: { items: [KOS, KAMPUS] } }],
      ['/plans', (url, init) => (init.method === 'POST' ? { status: 201, body: { id: 9 } } : { status: 200, body: { items: [] } })],
    ]);
    await renderForm({ prefill: { ...PREFILL, targetArrival: '2099-01-01T08:15:00+07:00' } });
    expect(screen.getAllByRole('tab', { name: /^(Motor|Mobil|Jalan kaki)$/ })).toHaveLength(3);
    await fireEvent.press(screen.getByRole('tab', { name: 'Sekali jalan' }));
    expect(screen.getAllByRole('tab', { name: /^(Motor|Mobil|Jalan kaki)$/ })).toHaveLength(3);
    await fireEvent.press(screen.getByRole('tab', { name: 'Jalan kaki' }));
    expect(screen.getByRole('tab', { name: 'Jalan kaki' })).toBeSelected();
  });
});

describe('Tombol Simpan sebagai favorit hanya untuk tempat baru', () => {
  const SAVE = 'Simpan sebagai favorit (opsional)';

  it('pilih chip favorit: tombol tidak muncul, diganti teks Sudah ada di favorit', async () => {
    await renderForm();
    await chooseFavorite('origin', 'Kos');
    await chooseFavorite('destination', 'Kampus ITB');
    expect(screen.queryByRole('button', { name: SAVE })).toBeNull();
    expect(within(screen.getByTestId('already-favorite')).getByText('Sudah ada di favorit')).toBeOnTheScreen();
  });

  it('pilih dari peta tepat di titik favorit: tombol tidak muncul', async () => {
    const view = await renderForm();
    await chooseFavorite('origin', 'Kos');
    await view.rerender(element(pickedFromMap('destination', KAMPUS.location)));
    await waitFor(() => expect(screen.getByText('Sudah ada di favorit')).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: SAVE })).toBeNull();
  });

  it('pilih dari peta sekitar 11 m dari favorit: tombol tidak muncul', async () => {
    const view = await renderForm();
    await chooseFavorite('origin', 'Kos');
    await view.rerender(element(pickedFromMap('destination', [-6.8916, 107.6107])));
    await waitFor(() => expect(screen.getByText('Sudah ada di favorit')).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: SAVE })).toBeNull();
  });

  it('titik baru lebih dari 30 m dari semua favorit: tombol muncul', async () => {
    const view = await renderForm();
    await chooseFavorite('origin', 'Kos');
    await view.rerender(element(pickedFromMap('destination', [-6.8919, 107.6107])));
    expect(await screen.findByRole('button', { name: SAVE })).toBeOnTheScreen();
    expect(screen.queryByText('Sudah ada di favorit')).toBeNull();
  });

  it('batas 30 m memakai fungsi jarak di utils', () => {
    expect(isKnownFavorite({ source: 'map', location: [-6.8917, 107.6107] }, [KAMPUS])).toBe(true);
    expect(isKnownFavorite({ source: 'map', location: [-6.8919, 107.6107] }, [KAMPUS])).toBe(false);
    expect(isKnownFavorite({ source: 'favorite', id: '__destination', location: [-6.95, 107.65] }, [KAMPUS])).toBe(false);
    expect(isKnownFavorite(null, [KAMPUS])).toBe(false);
  });

  it('favorit gagal dimuat: tombol simpan tidak ditampilkan', async () => {
    mockFetch([['/favorites', { status: 503, body: { error: 'down' } }]]);
    await render(element());
    expect(await screen.findByRole('button', { name: 'Coba lagi' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: SAVE })).toBeNull();
  });
});
