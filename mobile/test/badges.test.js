import AsyncStorage from '@react-native-async-storage/async-storage';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import TripOptionsScreen from '../src/screens/plan/TripOptionsScreen';
import WalkToStopScreen from '../src/screens/plan/WalkToStopScreen';
import Chip from '../src/components/Chip';
import InfoBadge from '../src/components/InfoBadge';
import { etaLabel } from '../src/services/mappers';
import { fonts } from '../src/theme';
import { tripOptions } from './fixtures/responses';
import { mockFetch } from './helpers/fetchMock';

const destination = { id: 'demo', name: 'Destinasi uji', location: [-6.9219415, 107.6074435] };
const params = { origin: [-6.8869, 107.6131], originLabel: 'Kos', vehicle: 'motorcycle', targetArrival: '2099-01-01T08:00:00+07:00', destination };

function withEta(etaMinutes) {
  const body = tripOptions.normal.body;
  return { ...tripOptions.normal, body: { ...body, busOptions: [{ ...body.busOptions[0], etaMinutes }] } };
}

function flat(node) {
  return StyleSheet.flatten(node.props.style) || {};
}

function expectSentenceText(textNode) {
  const style = flat(textNode);
  expect(style).toMatchObject({ flex: 1, flexShrink: 1, flexWrap: 'wrap' });
  expect(style.fontFamily).not.toBe(fonts.display);
  expect(style.fontVariant || []).not.toContain('small-caps');
  expect(style.letterSpacing || 0).toBeLessThanOrEqual(0.5);
  expect(style.textTransform).toBeUndefined();
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('ontime.token', 'token-uji');
  jest.clearAllMocks();
});

describe('teks ETA bus pakai kalimat biasa yang pendek', () => {
  it('Bus tiba di halte naik ±N mnt lagi', () => {
    expect(etaLabel(2)).toBe('Bus tiba di halte naik ±2 mnt lagi');
    expect(etaLabel(0)).toBe('Bus tiba di halte naik sekarang');
    expect(etaLabel(null)).toBe('Estimasi kedatangan bus belum tersedia');
  });
});

describe('InfoBadge tidak keluar dari kartu', () => {
  it('container melebar sebatas parent, baris dengan ikon tetap dan teks yang membungkus', async () => {
    await render(<InfoBadge testID="badge" icon="time-outline" label="Teks panjang sekali yang harus turun ke baris berikutnya di layar sempit" />);
    const badge = screen.getByTestId('badge');
    expect(flat(badge)).toMatchObject({ alignSelf: 'stretch', flexDirection: 'row' });
    expect(flat(badge).width).toBeUndefined();
    expect(flat(badge).minWidth).toBeUndefined();
    expect(flat(screen.getByTestId('badge-icon')).flexShrink).toBe(0);
    expectSentenceText(within(badge).getByText(/Teks panjang/));
  });

  it('Chip pendek di layar lain juga tidak bisa lebih lebar dari parent', async () => {
    await render(<Chip label="Kamis, 1 Januari 2099 sampai sore" icon="calendar-outline" />);
    const text = screen.getByText('Kamis, 1 Januari 2099 sampai sore');
    expect(flat(text).flexShrink).toBe(1);
    let node = text.parent;
    while (node && flat(node).maxWidth !== '100%') node = node.parent;
    expect(node).toBeTruthy();
  });
});

describe('layar Opsi Bus dan Jalan ke Halte memakai badge yang membungkus', () => {
  it('Opsi Bus: badge ETA di kartu bus memakai InfoBadge', async () => {
    mockFetch([['/trip-options', withEta(2)]]);
    const navigation = { navigate: jest.fn() };
    await render(<TripOptionsScreen navigation={navigation} route={{ params }} />);
    const badge = await screen.findByTestId('bus-eta-badge');
    expect(flat(badge)).toMatchObject({ alignSelf: 'stretch', flexDirection: 'row' });
    expectSentenceText(within(badge).getByText('Bus tiba di halte naik ±2 mnt lagi'));
    expect(screen.queryByText(/diperkirakan tiba di halte/)).toBeNull();
  });

  it('Jalan ke Halte: badge ETA juga kalimat biasa yang membungkus', async () => {
    mockFetch([['/trip-options', withEta(5)]]);
    const navigation = { navigate: jest.fn() };
    await render(<TripOptionsScreen navigation={navigation} route={{ params }} />);
    await fireEvent.press(await screen.findByLabelText('Pilih bus Rute uji'));
    const walkParams = navigation.navigate.mock.calls.find(([name]) => name === 'WalkToStop')[1];
    await render(<WalkToStopScreen navigation={navigation} route={{ params: walkParams }} />);
    expectSentenceText(await screen.findByText('Bus tiba di halte naik ±5 mnt lagi'));
  });
});
