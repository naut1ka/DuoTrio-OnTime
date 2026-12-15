import { useState } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import TripOptionsScreen from '../src/screens/plan/TripOptionsScreen';
import EditPlaceScreen from '../src/screens/trips/EditPlaceScreen';
import LocationPicker from '../src/components/LocationPicker';
import { BANDUNG_VIEWBOX, SEARCH_ERROR, SEARCH_LIMIT, SEARCH_USER_AGENT, searchPlaceByName, searchUrl } from '../src/services/placeSearch';
import { WALK_SPEED_KMH, distanceMeters, formatDistance, mapsUrl, walkingMinutes } from '../src/utils/places';
import { validateTrip } from '../src/utils/validation';
import { tripOptions } from './fixtures/responses';
import { mockFetch, requestBody } from './helpers/fetchMock';

const PVJ = [-6.8890732, 107.5960928];
const DUNIA_ANTARIKSA = [-6.8877461, 107.5958408];
const KOS = [-6.8869, 107.6131];
const TARGET = '2099-01-01T08:00:00+07:00';
const destination = { id: 'demo', name: 'Destinasi uji', location: [-6.9219415, 107.6074435] };

const NOMINATIM_PVJ = [
  {
    place_id: 31318992,
    lat: '-6.8890732',
    lon: '107.5960928',
    name: 'Paris Van Java',
    display_name: 'Paris Van Java, Jalan Sukamaju, Pasteur, Sukajadi, Kota Bandung, Jawa Barat, 40161, Indonesia',
  },
  {
    place_id: 31414047,
    lat: '-6.8892931',
    lon: '107.5965282',
    name: 'Paris Van Java',
    display_name: 'Paris Van Java, Jalan Sukajadi, Cipedes, Sukajadi, Kota Bandung',
  },
];

let navigation;

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('estimasi jalan kaki: satuan jarak dan kecepatan', () => {
  it('jarak dalam meter: 1 derajat lintang sekitar 111 km', () => {
    expect(distanceMeters([0, 0], [1, 0])).toBeGreaterThan(111000);
    expect(distanceMeters([0, 0], [1, 0])).toBeLessThan(111400);
    expect(distanceMeters(PVJ, PVJ)).toBe(0);
    expect(distanceMeters(null, PVJ)).toBeNull();
  });

  it('5 km/jam: 1 km butuh 12 menit, 2,5 km butuh 30 menit', () => {
    expect(WALK_SPEED_KMH).toBe(5);
    expect(walkingMinutes(1000)).toBe(12);
    expect(walkingMinutes(2500)).toBe(30);
    expect(walkingMinutes(0)).toBe(1);
    expect(walkingMinutes(-1)).toBeNull();
  });

  it('PVJ ke Dunia Antariksa sekitar 150 m, jadi 2 menit; 1 menit hanya kalau titiknya di bawah ±83 m', () => {
    const meters = distanceMeters(PVJ, DUNIA_ANTARIKSA);
    expect(meters).toBeGreaterThan(140);
    expect(meters).toBeLessThan(160);
    expect(formatDistance(meters)).toBe('150 m');
    expect(walkingMinutes(meters)).toBe(2);
    expect(walkingMinutes(83)).toBe(1);
    expect(walkingMinutes(84)).toBe(2);
  });

  it('jarak di atas 1 km ditulis dalam km', () => {
    expect(formatDistance(distanceMeters(KOS, PVJ))).toMatch(/^1,9 km$/);
  });

  it('Google Maps memakai mode walking untuk jalan kaki', () => {
    expect(mapsUrl(PVJ, DUNIA_ANTARIKSA, 'walk')).toContain('travelmode=walking');
    expect(mapsUrl(PVJ, DUNIA_ANTARIKSA, 'motorcycle')).toContain('travelmode=two-wheeler');
    expect(mapsUrl(PVJ, DUNIA_ANTARIKSA, 'car')).toContain('travelmode=driving');
  });
});

describe('mode jalan kaki diterima untuk rute rutin', () => {
  it('validasi menerima walk, menolak mode lain', () => {
    const base = { kind: 'routine', originId: 1, destinationId: 2, weekdays: [1], time: '07:00' };
    expect(validateTrip({ ...base, vehicle: 'walk' }).vehicle).toBeUndefined();
    expect(validateTrip({ ...base, vehicle: 'bike' }).vehicle).toBe('Pilih mode perjalanan.');
  });
});

describe('Hasil Jelajah Tempat: Mulai Perjalanan', () => {
  function renderOptions(params) {
    return render(
      <TripOptionsScreen
        navigation={navigation}
        route={{ params: { origin: KOS, originLabel: 'Kos', vehicle: 'walk', targetArrival: TARGET, destination, ...params } }}
      />,
    );
  }

  it('tombol utama memulai perjalanan aktif seperti dari Beranda, termasuk jalan kaki', async () => {
    const fetchFn = mockFetch([
      ['/trip-options', tripOptions.normal],
      ['/trips/start', { status: 201, body: { id: 41 } }],
    ]);
    await renderOptions();
    expect((await screen.findAllByText(/Langsung/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Simpan jadi rute rutin' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai Perjalanan' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('ActiveTrip'));
    expect(requestBody(fetchFn, '/trips/start')).toEqual({ origin: KOS, destination: destination.location, vehicle: 'walk' });
    expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('travelmode=walking'));
    const stored = JSON.parse(await AsyncStorage.getItem('ontime.activeTrip'));
    expect(stored).toMatchObject({ id: 41, vehicle: 'walk', originName: 'Kos', destinationName: 'Destinasi uji' });
  });

  it('server gagal: tidak ada perjalanan aktif yang tersimpan dan tidak pindah layar', async () => {
    const { Alert } = require('react-native');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockFetch([
      ['/trip-options', tripOptions.normal],
      ['/trips/start', { status: 503, body: { error: 'down' } }],
    ]);
    await renderOptions();
    await fireEvent.press(screen.getByRole('button', { name: 'Mulai Perjalanan' }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Gagal memulai perjalanan', expect.any(String)));
    expect(navigation.navigate).not.toHaveBeenCalledWith('ActiveTrip');
    expect(await AsyncStorage.getItem('ontime.activeTrip')).toBeNull();
  });

  it('Simpan jadi rute rutin membawa mode jalan kaki, asal, tujuan, dan jam tiba', async () => {
    mockFetch([['/trip-options', tripOptions.normal]]);
    await renderOptions();
    await fireEvent.press(screen.getByRole('button', { name: 'Simpan jadi rute rutin' }));
    expect(navigation.navigate).toHaveBeenCalledWith('TripForm', {
      prefill: {
        origin: { name: 'Kos', location: KOS },
        destination: { name: 'Destinasi uji', location: destination.location },
        vehicle: 'walk',
        targetArrival: TARGET,
      },
    });
  });

  it('mode jalan kaki menampilkan jarak garis lurus', async () => {
    mockFetch([['/trip-options', tripOptions.normal]]);
    await renderOptions({ origin: PVJ, destination: { ...destination, location: DUNIA_ANTARIKSA } });
    expect(screen.getByText('Jarak garis lurus ±150 m')).toBeOnTheScreen();
  });

  it('teks sumber data bus menyebut Bis.In tanpa kata cache', async () => {
    mockFetch([['/trip-options', { status: 200, body: { ...tripOptions.normal.body, sources: { ...tripOptions.normal.body.sources, bisin: 'cached' } } }]]);
    await renderOptions({ vehicle: 'motorcycle' });
    expect(await screen.findByText('Data halte dan rute dari layanan integrasi (Bis.In).')).toBeOnTheScreen();
    expect(screen.queryByText(/cache/i)).toBeNull();
  });
});

describe('cari tempat pakai nama (Nominatim)', () => {
  it('URL: maksimal 5 hasil, bias ke Bandung, header User-Agent OnTime-app', async () => {
    const fetchFn = mockFetch([['nominatim.openstreetmap.org', { status: 200, body: NOMINATIM_PVJ }]]);
    const results = await searchPlaceByName('PVJ');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toContain('q=PVJ');
    expect(url).toContain(`limit=${SEARCH_LIMIT}`);
    expect(SEARCH_LIMIT).toBe(5);
    expect(url).toContain(`viewbox=${encodeURIComponent(BANDUNG_VIEWBOX)}`);
    expect(init.headers['User-Agent']).toBe('OnTime-app');
    expect(SEARCH_USER_AGENT).toBe('OnTime-app');
    expect(results[0]).toEqual({
      id: '31318992',
      name: 'Paris Van Java',
      address: NOMINATIM_PVJ[0].display_name,
      location: PVJ,
    });
  });

  it('tidak pernah lebih dari 5 hasil', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...NOMINATIM_PVJ[0], place_id: i }));
    mockFetch([['nominatim.openstreetmap.org', { status: 200, body: many }]]);
    expect(await searchPlaceByName('PVJ')).toHaveLength(5);
  });

  it('gagal jaringan atau HTTP error melempar pesan error', async () => {
    mockFetch([]);
    await expect(searchPlaceByName('PVJ')).rejects.toThrow(SEARCH_ERROR);
    mockFetch([['nominatim.openstreetmap.org', { status: 429, body: {} }]]);
    await expect(searchPlaceByName('PVJ')).rejects.toThrow(SEARCH_ERROR);
  });

  it('searchUrl meng-encode kata kunci', () => {
    expect(searchUrl('Taman Lansia & Cilaki')).toContain('q=Taman%20Lansia%20%26%20Cilaki');
  });

  function PickerHarness({ params = {} }) {
    const [value, setValue] = useState(null);
    return (
      <LocationPicker id="origin" label="Asal" value={value} onChange={setValue} navigation={navigation} route={{ name: 'Uji', params }} />
    );
  }

  async function typeSearch(text) {
    await fireEvent.changeText(screen.getByPlaceholderText('Contoh: PVJ'), text);
  }

  it('LocationPicker: ketik PVJ (debounce) → pilih hasil → titik terisi dan peta dibuka untuk konfirmasi', async () => {
    const fetchFn = mockFetch([['nominatim.openstreetmap.org', { status: 200, body: NOMINATIM_PVJ }]]);
    await render(<PickerHarness />);
    await typeSearch('P');
    await typeSearch('PV');
    await typeSearch('PVJ');
    expect(fetchFn).not.toHaveBeenCalled();
    const result = await screen.findByText('Paris Van Java, Jalan Sukamaju, Pasteur, Sukajadi, Kota Bandung, Jawa Barat, 40161, Indonesia', {}, { timeout: 3000 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Pilih Paris Van Java' })[0]);
    expect(result).not.toBeOnTheScreen();
    expect(screen.getByText('Lokasi dipilih: Paris Van Java')).toBeOnTheScreen();
    expect(navigation.navigate).toHaveBeenCalledWith('MapPicker', { initial: PVJ, returnTo: 'Uji', target: 'origin' });
  });

  it('LocationPicker: konfirmasi di peta tanpa menggeser titik tetap memakai nama hasil cari', async () => {
    mockFetch([['nominatim.openstreetmap.org', { status: 200, body: NOMINATIM_PVJ }]]);
    const view = await render(<PickerHarness />);
    await typeSearch('PVJ');
    await fireEvent.press((await screen.findAllByRole('button', { name: 'Pilih Paris Van Java' }, { timeout: 3000 }))[0]);
    const moved = [PVJ[0] + 0.0001, PVJ[1]];
    await view.rerender(<PickerHarness params={{ pickedLocation: { target: 'origin', name: 'Titik di peta', location: moved, source: 'map' } }} />);
    expect(await screen.findByText('Lokasi dipilih: Paris Van Java')).toBeOnTheScreen();
    expect(screen.getByText('Koordinat -6.889, 107.596')).toBeOnTheScreen();
    expect(navigation.setParams).toHaveBeenCalledWith({ pickedLocation: undefined });
  });

  it('LocationPicker: pencarian gagal menampilkan error dan menghapus hasil lama', async () => {
    mockFetch([['nominatim.openstreetmap.org', { status: 200, body: NOMINATIM_PVJ }]]);
    await render(<PickerHarness />);
    await typeSearch('PVJ');
    expect(await screen.findAllByRole('button', { name: 'Pilih Paris Van Java' }, { timeout: 3000 })).toHaveLength(2);
    mockFetch([]);
    await typeSearch('PVJ Bandung');
    expect(screen.queryAllByRole('button', { name: 'Pilih Paris Van Java' })).toHaveLength(0);
    expect(await screen.findByText(SEARCH_ERROR, {}, { timeout: 3000 })).toBeOnTheScreen();
    expect(screen.queryAllByRole('button', { name: 'Pilih Paris Van Java' })).toHaveLength(0);
  });

  it('Tambah Tempat: hasil cari mengisi koordinat dan nama, lalu membuka peta', async () => {
    mockFetch([['nominatim.openstreetmap.org', { status: 200, body: NOMINATIM_PVJ }]]);
    await render(<EditPlaceScreen navigation={navigation} route={{ name: 'EditPlace', params: {} }} />);
    await typeSearch('PVJ');
    await fireEvent.press((await screen.findAllByRole('button', { name: 'Pilih Paris Van Java' }, { timeout: 3000 }))[0]);
    expect(screen.getByPlaceholderText('Contoh: Kos, Rumah, Kampus').props.value).toBe('Paris Van Java');
    expect(screen.getByTestId('place-selected')).toBeOnTheScreen();
    expect(navigation.navigate).toHaveBeenCalledWith('MapPicker', { initial: PVJ, returnTo: 'EditPlace', target: 'place' });
  });
});
