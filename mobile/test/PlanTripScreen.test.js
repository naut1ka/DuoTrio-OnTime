import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import PlanTripScreen from '../src/screens/plan/PlanTripScreen';
import { chooseFavorite, chooseMode, mockAddress, mockGeocodeOffline, mockGps, pickedFromMap, picker, typeManual } from './helpers/locationPicker';
import { mockFetch } from './helpers/fetchMock';

const favorites = {
  status: 200,
  body: {
    items: [
      { id: 1, name: 'Kos', location: [-6.8869, 107.6131] },
      { id: 2, name: 'Kampus ITB', location: [-6.8915, 107.6107] },
    ],
  },
};

const route = { name: 'PlanTrip', params: {} };
let navigation;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), setParams: jest.fn() };
  mockFetch([['/favorites', favorites]]);
});

function element(params = {}) {
  return <PlanTripScreen navigation={navigation} route={{ ...route, params }} />;
}

async function submit() {
  await fireEvent.press(screen.getByRole('button', { name: 'Pilih destinasi' }));
}

function sentParams() {
  const call = navigation.navigate.mock.calls.find(([name]) => name === 'PlaceSearch');
  expect(call).toBeDefined();
  return call[1];
}

describe('PlanTripScreen: titik awal memakai LocationPicker', () => {
  it('menampilkan chip favorit dan 3 cara lain, tanpa chip Favorit', async () => {
    await render(element());
    expect(await picker('start').findByRole('button', { name: 'Kos' })).toBeOnTheScreen();
    for (const name of ['Lokasi saat ini', 'Pilih di peta', 'Koordinat manual']) {
      expect(picker('start').getByRole('button', { name })).toBeOnTheScreen();
    }
    expect(picker('start').queryByRole('button', { name: 'Favorit' })).toBeNull();
    expect(picker('start').queryByRole('button', { name: 'Cari tempat wisata' })).toBeNull();
  });

  it('favorit: lokasi favorit dikirim sebagai origin', async () => {
    await render(element());
    await chooseFavorite('start', 'Kampus ITB');
    await submit();
    expect(sentParams()).toMatchObject({ origin: [-6.8915, 107.6107], originLabel: 'Kampus ITB' });
  });

  it('tanpa titik awal tidak bisa lanjut', async () => {
    await render(element());
    await screen.findByText('Kos');
    await submit();
    expect(screen.getByText('Pilih titik awal.')).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('lokasi saat ini: GPS diizinkan, dikirim sebagai origin', async () => {
    mockGps({ coords: { latitude: -6.9, longitude: 107.6 } });
    mockAddress({ street: 'Jl. Ganesha', district: 'Coblong', city: 'Bandung' });
    await render(element());
    await chooseMode('start', 'Lokasi saat ini');
    expect(await screen.findByDisplayValue('Jl. Ganesha, Coblong')).toBeOnTheScreen();
    expect(Location.reverseGeocodeAsync).toHaveBeenCalledWith({ latitude: -6.9, longitude: 107.6 });
    await submit();
    expect(sentParams()).toMatchObject({ origin: [-6.9, 107.6], originLabel: 'Jl. Ganesha, Coblong' });
  });

  it('lokasi saat ini: izin ditolak pindah ke Koordinat manual dengan pesan', async () => {
    mockGps({ status: 'denied' });
    await render(element());
    await chooseMode('start', 'Lokasi saat ini');
    expect(await screen.findByText('Izin lokasi ditolak. Isi lokasi secara manual.')).toBeOnTheScreen();
    expect(picker('start').getByRole('button', { name: 'Koordinat manual' })).toBeSelected();
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  });

  it('pilih di peta: membuka MapPicker lalu memakai titik yang dikirim balik', async () => {
    const view = await render(element());
    await chooseMode('start', 'Pilih di peta');
    await fireEvent.press(screen.getByRole('button', { name: 'Buka peta' }));
    expect(navigation.navigate).toHaveBeenCalledWith('MapPicker', { initial: undefined, returnTo: 'PlanTrip', target: 'start' });

    mockGeocodeOffline();
    await view.rerender(element(pickedFromMap('start', [-6.91, 107.61])));
    expect(await screen.findByDisplayValue('Titik di peta')).toBeOnTheScreen();
    expect(screen.getByText('Nama lokasi tidak ditemukan otomatis. Isi nama lokasi.')).toBeOnTheScreen();
    expect(navigation.setParams).toHaveBeenCalledWith({ pickedLocation: undefined });
    await submit();
    expect(sentParams()).toMatchObject({ origin: [-6.91, 107.61], originLabel: 'Titik di peta' });
  });

  it('titik dari peta untuk picker lain diabaikan', async () => {
    const view = await render(element());
    await view.rerender(element(pickedFromMap('destination', [-6.91, 107.61])));
    expect(screen.queryByText('Titik di peta')).not.toBeOnTheScreen();
    expect(navigation.setParams).not.toHaveBeenCalled();
  });

  it('koordinat manual yang valid dikirim sebagai origin', async () => {
    await render(element());
    mockAddress({ name: 'Taman Lansia', city: 'Bandung' });
    await typeManual('start', '-6.9219, 107.6072');
    expect(await screen.findByDisplayValue('Taman Lansia, Bandung')).toBeOnTheScreen();
    await submit();
    expect(sentParams()).toMatchObject({ origin: [-6.9219, 107.6072], originLabel: 'Taman Lansia, Bandung' });
  });

  it.each([
    ['95,107.6', 'Latitude harus di antara -90 dan 90.'],
    ['-6.9,181', 'Longitude harus di antara -180 dan 180.'],
  ])('koordinat manual %s ditolak', async (text, message) => {
    await render(element());
    await typeManual('start', text);
    await submit();
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('mengganti cara memilih menghapus titik awal lama', async () => {
    await render(element());
    await chooseFavorite('start', 'Kos');
    await chooseMode('start', 'Koordinat manual');
    await submit();
    expect(screen.getByText('Pilih titik awal.')).toBeOnTheScreen();
  });

  it('nama lokasi bisa diedit sebelum dipakai', async () => {
    mockAddress({ street: 'Jl. Ganesha', district: 'Coblong' });
    await render(element());
    await typeManual('start', '-6.8915,107.6107');
    const name = await screen.findByDisplayValue('Jl. Ganesha, Coblong');
    await fireEvent.changeText(name, 'Kampus Ganesha');
    await submit();
    expect(sentParams()).toMatchObject({ originLabel: 'Kampus Ganesha' });
  });

  it('dipakai sebelum nama ditemukan: tampil sebagai Lokasi (koordinat)', async () => {
    await render(element());
    await typeManual('start', '-6.89,107.61');
    await submit();
    expect(sentParams()).toMatchObject({ originLabel: 'Lokasi (-6.890, 107.610)' });
  });

  it('nama otomatis tidak menimpa nama yang sudah diketik pengguna', async () => {
    let resolveAddress;
    Location.reverseGeocodeAsync.mockImplementation(() => new Promise((r) => { resolveAddress = r; }));
    const view = await render(element());
    await view.rerender(element(pickedFromMap('start', [-6.91, 107.61])));
    await fireEvent.changeText(picker('start').getByPlaceholderText('Mencari nama lokasi…'), 'Rumah');
    resolveAddress([{ street: 'Jl. Lain', district: 'Sukajadi' }]);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByDisplayValue('Rumah')).toBeOnTheScreen();
    expect(screen.queryByDisplayValue('Jl. Lain, Sukajadi')).toBeNull();
  });
});
