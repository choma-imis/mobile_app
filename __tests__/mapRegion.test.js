import { isInsideDefaultArea, INITIAL_LOCATION } from '../src/core/constants/map';

test('the default extent is Choma', () => {
  expect(isInsideDefaultArea(INITIAL_LOCATION)).toBe(true);
});

test('a device in Choma district counts as inside', () => {
  expect(isInsideDefaultArea({ latitude: -16.83, longitude: 27.01 })).toBe(true);
});

test('a device elsewhere does not move the map away from Choma', () => {
  expect(isInsideDefaultArea({ latitude: 27.68, longitude: 85.32 })).toBe(false);
  expect(isInsideDefaultArea(undefined)).toBe(false);
});
