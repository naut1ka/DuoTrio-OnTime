import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';
import PlaceSearchScreen from '../src/screens/plan/PlaceSearchScreen';
import { lastUrl, mockFetch } from './helpers/fetchMock';

const ORIGIN_A = [-6.9013, 107.6582];
const ORIGIN_B = [-6.8915, 107.6107];

function placesNear(name, location) {
  return { status: 200, body: { items: [{ id: name, name, location }], meta: {} } };
}

function params(origin, originLabel) {
  return { origin, originLabel, vehicle: 'motorcycle', targetArrival: '2099-01-01T08:00:00+07:00' };
}

function element(origin, label) {
  return <PlaceSearchScreen navigation={{ navigate: jest.fn() }} route={{ params: params(origin, label) }} />;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('PlaceSearchScreen: titik awal sebagai pusat pencarian', () => {
  it('GET /places memakai origin, dan hasil lama hilang saat origin berubah', async () => {
    const fetchFn = mockFetch([
      ['lat=-6.9013', placesNear('Tempat dekat A', [-6.902, 107.657])],
      ['lat=-6.8915', placesNear('Tempat dekat B', [-6.892, 107.611])],
    ]);
    const view = await render(element(ORIGIN_A, 'Titik A'));
    expect(await screen.findByText('Tempat dekat A')).toBeOnTheScreen();
    expect(lastUrl(fetchFn, '/places')).toContain('lat=-6.9013&lon=107.6582');

    await view.rerender(element(ORIGIN_B, 'Titik B'));
    expect(screen.queryByText('Tempat dekat A')).not.toBeOnTheScreen();
    expect(await screen.findByText('Tempat dekat B')).toBeOnTheScreen();
    expect(lastUrl(fetchFn, '/places')).toContain('lat=-6.8915&lon=107.6107');
  });

  it('respons usang dari origin lama diabaikan', async () => {
    let releaseA;
    mockFetch([
      ['lat=-6.9013', () => new Promise((resolve) => { releaseA = () => resolve(placesNear('Tempat dekat A', [-6.902, 107.657])); })],
      ['lat=-6.8915', placesNear('Tempat dekat B', [-6.892, 107.611])],
    ]);
    const view = await render(element(ORIGIN_A, 'Titik A'));
    await view.rerender(element(ORIGIN_B, 'Titik B'));
    expect(await screen.findByText('Tempat dekat B')).toBeOnTheScreen();
    releaseA();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('Tempat dekat A')).not.toBeOnTheScreen();
    expect(screen.getByText('Tempat dekat B')).toBeOnTheScreen();
  });
});
