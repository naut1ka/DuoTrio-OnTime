import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import PlanTripScreen from '../src/screens/plan/PlanTripScreen';
import { places } from './fixtures/responses';
import { lastUrl, mockFetch } from './helpers/fetchMock';

jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));

const favorites = {
  status: 200,
  body: {
    items: [
      { id: 1, name: 'Kos', location: [-6.8869, 107.6131] },
      { id: 2, name: 'Kampus ITB', location: [-6.8915, 107.6107] },
    ],
  },
};

const MANUAL_PLACEHOLDER = '-6.8915,107.6107';

let navigation;
let fetchFn;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  navigation = { navigate: jest.fn() };
  fetchFn = mockFetch([
    ['/favorites', favorites],
    ['/places', places.normal],
  ]);
});

async function renderScreen() {
  await render(<PlanTripScreen navigation={navigation} />);
}

async function submit() {
  await fireEvent.press(screen.getByRole('button', { name: 'Pilih destinasi' }));
}

function sentOrigin() {
  expect(navigation.navigate).toHaveBeenCalledWith('PlaceSearch', expect.any(Object));
  return navigation.navigate.mock.calls[0][1];
}

describe('PlanTripScreen: pemilih titik awal', () => {
  it('menampilkan tiga opsi dengan Favorit sebagai default', async () => {
    await renderScreen();
    expect(screen.getByRole('tab', { name: 'Favorit' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Lokasi saat ini' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Manual' })).toBeOnTheScreen();
  });

  it('favorit: lokasi favorit yang dipilih dikirim sebagai origin', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByText('Kampus ITB'));
    await submit();
    expect(sentOrigin()).toMatchObject({ origin: [-6.8915, 107.6107], originLabel: 'Kampus ITB' });
  });

  it('favorit: tanpa pilihan tidak bisa lanjut', async () => {
    await renderScreen();
    await screen.findByText('Kos');
    await submit();
    expect(screen.getByText('Pilih tempat favorit.')).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('GPS: izin diberikan, lokasi saat ini dikirim sebagai origin', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(true);
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    Location.getLastKnownPositionAsync.mockResolvedValue({ coords: { latitude: -6.9, longitude: 107.6 } });
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Lokasi saat ini' }));
    expect(await screen.findByText('Lokasi saat ini: -6.900, 107.600')).toBeOnTheScreen();
    await submit();
    expect(sentOrigin()).toMatchObject({ origin: [-6.9, 107.6], originLabel: 'Lokasi saat ini' });
  });

  it('GPS: izin ditolak menampilkan pesan dan pindah ke input manual', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(true);
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Lokasi saat ini' }));
    expect(await screen.findByText('Izin lokasi ditolak. Isi titik awal secara manual.')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Manual' })).toBeSelected();
    expect(screen.getByPlaceholderText(MANUAL_PLACEHOLDER)).toBeOnTheScreen();
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  });

  it('manual: koordinat lat,lon yang valid dikirim sebagai origin', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Manual' }));
    await fireEvent.changeText(screen.getByPlaceholderText(MANUAL_PLACEHOLDER), '-6.9219, 107.6072');
    await submit();
    expect(sentOrigin()).toMatchObject({ origin: [-6.9219, 107.6072] });
  });

  it.each([
    ['95,107.6', 'Latitude harus di antara -90 dan 90.'],
    ['-6.9,181', 'Longitude harus di antara -180 dan 180.'],
  ])('manual: %s ditolak', async (text, message) => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Manual' }));
    await fireEvent.changeText(screen.getByPlaceholderText(MANUAL_PLACEHOLDER), text);
    await submit();
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('manual: memilih dari hasil pencarian tempat memakai lokasi tempat itu', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Manual' }));
    await fireEvent.changeText(screen.getByPlaceholderText(MANUAL_PLACEHOLDER), '-6.9219,107.6072');
    await fireEvent.press(screen.getByRole('button', { name: 'Cari tempat di sekitar koordinat ini' }));
    expect(lastUrl(fetchFn, '/places')).toBe(
      'https://integrasi.test/api/places?lat=-6.9219&lon=107.6072&radius=800&limit=5',
    );
    await fireEvent.press(await screen.findByText('Destinasi uji'));
    await submit();
    expect(sentOrigin()).toMatchObject({ origin: [-6.9219415, 107.6074435], originLabel: 'Destinasi uji' });
  });

  it('manual: mengubah koordinat menghapus hasil pencarian lama', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Manual' }));
    const input = screen.getByPlaceholderText(MANUAL_PLACEHOLDER);
    await fireEvent.changeText(input, '-6.9219,107.6072');
    await fireEvent.press(screen.getByRole('button', { name: 'Cari tempat di sekitar koordinat ini' }));
    await screen.findByText('Destinasi uji');
    await fireEvent.changeText(input, '-6.8915,107.6107');
    expect(screen.queryByText('Destinasi uji')).not.toBeOnTheScreen();
    await submit();
    expect(sentOrigin()).toMatchObject({ origin: [-6.8915, 107.6107] });
  });
});
