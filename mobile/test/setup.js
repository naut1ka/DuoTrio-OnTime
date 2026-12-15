jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../src/config', () => ({
  ...jest.requireActual('../src/config'),
  ONTIME_BASE_URL: 'https://core.test/api',
  INTEGRATION_BASE_URL: 'https://integrasi.test/api',
}));

jest.mock('@expo/vector-icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('react-native-webview', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  const { View } = require('react-native');
  const injectJavaScript = jest.fn();
  const WebView = forwardRef((props, ref) => {
    useImperativeHandle(ref, () => ({ injectJavaScript }));
    return <View {...props} />;
  });
  return { __esModule: true, default: WebView, WebView, injectJavaScript };
});

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  hasServicesEnabledAsync: jest.fn(async () => true),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getLastKnownPositionAsync: jest.fn(async () => ({ coords: { latitude: -6.9, longitude: 107.6 } })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: -6.9, longitude: 107.6 } })),
  reverseGeocodeAsync: jest.fn(async () => []),
}));

console.info = jest.fn();

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => {}),
  hide: jest.fn(),
  setOptions: jest.fn(),
}));
