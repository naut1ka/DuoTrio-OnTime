import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';
import TripOptionsScreen from '../src/screens/plan/TripOptionsScreen';
import { tripOptions } from './fixtures/responses';
import { mockFetch, requestBody } from './helpers/fetchMock';

const ORIGIN_A = [-6.9013, 107.6582];
const ORIGIN_B = [-6.8915, 107.6107];
const destination = { id: 'demo', name: 'Destinasi uji', location: [-6.9219415, 107.6074435] };

function element(origin, originLabel) {
  return (
    <TripOptionsScreen
      navigation={{ navigate: jest.fn() }}
      route={{ params: { origin, originLabel, vehicle: 'motorcycle', targetArrival: '2099-01-01T08:00:00+07:00', destination } }}
    />
  );
}

function optionsFor(routeName) {
  const body = tripOptions.normal.body;
  return { status: 200, body: { ...body, busOptions: [{ ...body.busOptions[0], routeName }] } };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('POST /trip-options memakai origin, dan opsi lama hilang saat origin berubah', async () => {
  const fetchFn = mockFetch([
    ['/trip-options', (url, init) => (JSON.parse(init.body).origin[0] === ORIGIN_A[0] ? optionsFor('Rute dari A') : optionsFor('Rute dari B'))],
  ]);
  const view = await render(element(ORIGIN_A, 'Titik A'));
  expect(await screen.findByText('Rute dari A')).toBeOnTheScreen();
  expect(requestBody(fetchFn, '/trip-options')).toMatchObject({ origin: ORIGIN_A, destination: destination.location });

  await view.rerender(element(ORIGIN_B, 'Titik B'));
  expect(screen.queryByText('Rute dari A')).not.toBeOnTheScreen();
  expect(await screen.findByText('Rute dari B')).toBeOnTheScreen();
  expect(requestBody(fetchFn, '/trip-options')).toMatchObject({ origin: ORIGIN_B });
});
