import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { injectJavaScript } from 'react-native-webview';
import MapPickerScreen, { buildMapHtml } from '../src/screens/trips/MapPickerScreen';

function postFromMap(message) {
  return fireEvent(screen.getByTestId('map-webview'), 'message', { nativeEvent: { data: JSON.stringify(message) } });
}

function renderPicker(params = { returnTo: 'TripForm', target: 'destination' }) {
  const navigation = { navigate: jest.fn() };
  return render(<MapPickerScreen navigation={navigation} route={{ params }} />).then(() => navigation);
}

beforeEach(() => {
  jest.clearAllMocks();
  Location.hasServicesEnabledAsync.mockResolvedValue(true);
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
  Location.getLastKnownPositionAsync.mockResolvedValue({ coords: { latitude: -6.9, longitude: 107.62 } });
});

describe('buildMapHtml', () => {
  it('memakai Leaflet, tile OpenStreetMap, atribusi, dan postMessage', () => {
    const html = buildMapHtml([-6.8915, 107.6107], false);
    expect(html).toContain('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
    expect(html).toContain('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(html).toContain('OpenStreetMap</a> contributors');
    expect(html).toContain('window.ReactNativeWebView.postMessage');
    expect(html).toContain('var start=[-6.8915,107.6107]');
    expect(html).toContain('if(false)');
  });
});

describe('MapPickerScreen', () => {
  it('tanpa nilai awal, peta dibuka di Kampus ITB dan belum ada titik', async () => {
    await renderPicker();
    expect(screen.getByTestId('map-webview').props.source.html).toContain('var start=[-6.8915,107.6107]');
    expect(screen.getByRole('button', { name: 'Pakai titik ini' })).toBeDisabled();
  });

  it('nilai yang sedang terisi jadi titik awal peta beserta penandanya', async () => {
    await renderPicker({ initial: [-6.8869, 107.6131] });
    const html = screen.getByTestId('map-webview').props.source.html;
    expect(html).toContain('var start=[-6.8869,107.6131]');
    expect(html).toContain('if(true)');
    expect(screen.getByRole('button', { name: 'Pakai titik ini' })).toBeEnabled();
  });

  it('titik dari peta (ketuk atau geser) dikirim balik ke form', async () => {
    const navigation = await renderPicker();
    await postFromMap({ type: 'ready' });
    await postFromMap({ type: 'pick', latitude: -6.9219, longitude: 107.6072 });
    expect(screen.getByText('Titik terpilih: -6.922, 107.607')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Pakai titik ini' }));
    expect(navigation.navigate).toHaveBeenCalledWith(
      'TripForm',
      { pickedLocation: { target: 'destination', name: 'Titik di peta', location: [-6.9219, 107.6072], source: 'map' } },
      { merge: true, pop: true },
    );
  });

  it('Pakai lokasi saya: memakai GPS dan memindahkan penanda di peta', async () => {
    await renderPicker();
    await fireEvent.press(screen.getByRole('button', { name: 'Pakai lokasi saya' }));
    expect(await screen.findByText('Titik terpilih: -6.900, 107.620')).toBeOnTheScreen();
    expect(injectJavaScript).toHaveBeenCalledWith(expect.stringContaining('window.setPoint(-6.9, 107.62)'));
  });

  it('Pakai lokasi saya: izin ditolak menampilkan pesan', async () => {
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await renderPicker();
    await fireEvent.press(screen.getByRole('button', { name: 'Pakai lokasi saya' }));
    expect(await screen.findByText('Izin lokasi ditolak. Ketuk peta untuk memilih titik.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Pakai titik ini' })).toBeDisabled();
  });

  it('peta gagal dimuat (offline): pesan + Coba lagi memuat ulang peta', async () => {
    await renderPicker();
    await postFromMap({ type: 'error', reason: 'tiles' });
    expect(screen.getByText('Peta gagal dimuat. Periksa koneksi internet lalu coba lagi.')).toBeOnTheScreen();
    expect(screen.queryByTestId('map-webview')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(screen.getByTestId('map-webview')).toBeOnTheScreen();
    expect(screen.getByText('Memuat peta…')).toBeOnTheScreen();
  });

  it('peta yang tidak kunjung siap dianggap gagal', async () => {
    jest.useFakeTimers();
    try {
      await renderPicker();
      await act(async () => {
        jest.advanceTimersByTime(15000);
      });
      expect(screen.getByText('Peta gagal dimuat. Periksa koneksi internet lalu coba lagi.')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });
});
