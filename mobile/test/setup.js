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
