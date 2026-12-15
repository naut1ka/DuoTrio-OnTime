import { fireEvent, screen, within } from '@testing-library/react-native';
import * as Location from 'expo-location';

export function picker(id) {
  return within(screen.getByTestId(`location-picker-${id}`));
}

export async function chooseMode(id, label) {
  await fireEvent.press(picker(id).getByRole('button', { name: label }));
}

export async function chooseFavorite(id, name) {
  await fireEvent.press(await picker(id).findByRole('button', { name }));
}

export async function typeManual(id, text) {
  await chooseMode(id, 'Koordinat manual');
  await fireEvent.changeText(picker(id).getByPlaceholderText('Latitude,longitude'), text);
}

export function mockGps({ status = 'granted', coords = { latitude: -6.9, longitude: 107.6 } } = {}) {
  Location.hasServicesEnabledAsync.mockResolvedValue(true);
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ status });
  Location.getLastKnownPositionAsync.mockResolvedValue({ coords });
}

export function mockAddress(address) {
  Location.reverseGeocodeAsync.mockResolvedValue(address ? [address] : []);
}

export function mockGeocodeOffline() {
  Location.reverseGeocodeAsync.mockRejectedValue(new Error('offline'));
}

export function pickedFromMap(id, location) {
  return { pickedLocation: { target: id, name: 'Titik di peta', location, source: 'map' } };
}
