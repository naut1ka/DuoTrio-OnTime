import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import App, { FONT_WAIT_MS } from '../App';

jest.mock('expo-font', () => ({ useFonts: () => [false, null] }));

jest.mock('../src/navigation/RootNavigator', () => {
  const { Text } = require('react-native');
  return () => <Text>Aplikasi siap</Text>;
});

afterEach(() => jest.useRealTimers());

it('font belum siap: native splash disembunyikan, intro tampil, dan app tetap muncul setelah batas tunggu', async () => {
  expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalled();
  jest.useFakeTimers();
  await render(<App />);
  expect(screen.getByText('Tahu kapan harus berangkat.')).toBeOnTheScreen();
  fireEvent(screen.getByTestId('intro-splash'), 'layout', { nativeEvent: { layout: {} } });
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  expect(screen.queryByText('Aplikasi siap')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(FONT_WAIT_MS + 100);
  });
  expect(screen.getByText('Aplikasi siap')).toBeOnTheScreen();
  expect(screen.queryByTestId('intro-splash')).toBeNull();
});
