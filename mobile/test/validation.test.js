import { parseLatLonInput } from '../src/utils/validation';

describe('parseLatLonInput', () => {
  it.each([
    ['-6.8915,107.6107', [-6.8915, 107.6107]],
    ['-6.8915, 107.6107', [-6.8915, 107.6107]],
    ['  -6.8915 107.6107 ', [-6.8915, 107.6107]],
    ['90,-180', [90, -180]],
    ['-90,180', [-90, 180]],
  ])('menerima %s', (text, point) => {
    expect(parseLatLonInput(text)).toEqual({ point, error: null });
  });

  it.each([
    ['90.0001,107', 'Latitude harus di antara -90 dan 90.'],
    ['-91,107', 'Latitude harus di antara -90 dan 90.'],
    ['-6.9,180.5', 'Longitude harus di antara -180 dan 180.'],
    ['-6.9,-181', 'Longitude harus di antara -180 dan 180.'],
  ])('menolak rentang %s', (text, error) => {
    expect(parseLatLonInput(text)).toEqual({ point: null, error });
  });

  it.each(['', 'abc', '-6.9', '-6,9,107', '-6.9;107.6'])('menolak format "%s"', (text) => {
    const result = parseLatLonInput(text);
    expect(result.point).toBeNull();
    expect(result.error).toEqual(expect.any(String));
  });
});
