import AsyncStorage from '@react-native-async-storage/async-storage';
import ApiService from '../src/services/ApiService';
import { places, tripOptions, tripOptionsBody } from './fixtures/responses';
import { lastUrl, mockFetch, requestBody } from './helpers/fetchMock';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('origin dikirim ke layanan integrasi', () => {
  it('503 menahan pencarian meski radius berubah, lalu menunggu percobaan manual', async () => {
    jest.useFakeTimers();
    try {
      const params = { lat: -6.8915, lon: 107.6107, radius: 1500 };
      const fetchFn = mockFetch([['/places', { status: 503, body: { retry_after_seconds: 37 } }]]);
      await expect(ApiService.searchPlaces(params)).rejects.toMatchObject({ status: 503, retryAfter: 37 });
      jest.advanceTimersByTime(30000);
      await expect(ApiService.searchPlaces({ ...params, radius: 800 })).rejects.toMatchObject({ retryAfter: 7 });
      jest.advanceTimersByTime(7000);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      const retry = mockFetch([['/places', places.normal]]);
      await ApiService.searchPlaces(params);
      expect(lastUrl(retry, '/places')).toContain('radius=1500');
    } finally {
      jest.useRealTimers();
    }
  });

  it('GET /places memakai origin sebagai lat dan lon', async () => {
    const fetchFn = mockFetch([['/places', places.normal]]);
    await ApiService.searchPlaces({ lat: -6.8915, lon: 107.6107 });
    expect(lastUrl(fetchFn, '/places')).toBe(
      'https://integrasi.test/api/places?lat=-6.8915&lon=107.6107&radius=800&limit=5',
    );
  });

  it('POST /trip-options memakai origin [lat, lon] dan Bearer', async () => {
    const fetchFn = mockFetch([['/trip-options', tripOptions.normal]]);
    await ApiService.getTripOptions(tripOptionsBody, 'token-uji');
    expect(requestBody(fetchFn, '/trip-options')).toMatchObject({
      origin: [-6.9013, 107.6582],
      destination: [-6.9219415, 107.6074435],
    });
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer token-uji');
  });
});
