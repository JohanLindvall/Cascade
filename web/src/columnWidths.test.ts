// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COLUMN_KEYS,
  KEY_STEP,
  KEY_STEP_LARGE,
  MAX_WIDTH,
  MIN_WIDTH,
  NAME_MAX_WIDTH,
  NAME_MIN_WIDTH,
  clampWidth,
  columnVar,
  fitFromMeasures,
  isColumnKey,
  keyDelta,
  nameMinimum,
  resizeWidth,
  sanitizeWidths,
  splitWidths,
  widthBounds,
  widthVars,
} from './columnWidths.ts';

test('isColumnKey accepts every column and nothing else', () => {
  for (const key of COLUMN_KEYS) assert.equal(isColumnKey(key), true);
  assert.equal(COLUMN_KEYS.length, 12);
  for (const v of ['label', '', 'Size', 'toString', '__proto__', 5, null, undefined, {}, []]) {
    assert.equal(isColumnKey(v), false, String(v));
  }
});

test('columnVar maps every key to its custom property', () => {
  assert.deepEqual(Object.fromEntries(COLUMN_KEYS.map((k) => [k, columnVar(k)])), {
    name: '--col-name-min',
    size: '--col-size',
    progress: '--col-progress',
    status: '--col-status',
    peers: '--col-peers',
    downRate: '--col-down',
    upRate: '--col-up',
    ratio: '--col-ratio',
    eta: '--col-eta',
    addedAt: '--col-added',
    seeds: '--col-seeds',
    priority: '--col-priority',
  });
});

test('clampWidth rounds, clamps and survives non-finite input', () => {
  assert.equal(clampWidth(NaN), MIN_WIDTH);
  assert.equal(clampWidth(Infinity), MIN_WIDTH);
  assert.equal(clampWidth(-Infinity), MIN_WIDTH);
  assert.equal(clampWidth(-10), MIN_WIDTH);
  assert.equal(clampWidth(0), MIN_WIDTH);
  assert.equal(clampWidth(MIN_WIDTH), MIN_WIDTH);
  assert.equal(clampWidth(MIN_WIDTH - 0.4), MIN_WIDTH);
  assert.equal(clampWidth(100.4), 100);
  assert.equal(clampWidth(100.5), 101);
  assert.equal(clampWidth(MAX_WIDTH), MAX_WIDTH);
  assert.equal(clampWidth(MAX_WIDTH + 0.4), MAX_WIDTH);
  assert.equal(clampWidth(1e9), MAX_WIDTH);
});

test('sanitizeWidths answers {} for anything that is not an object', () => {
  for (const v of [null, undefined, [], [100], '{"size":100}', 'size', 42, true]) {
    assert.deepEqual(sanitizeWidths(v), {}, String(v));
  }
});

test('sanitizeWidths drops unknown keys and keeps name within its own bounds', () => {
  assert.deepEqual(sanitizeWidths({ name: 300, bogus: 100, size: 90 }), { name: 300, size: 90 });
  assert.deepEqual(sanitizeWidths({ name: 50 }), { name: NAME_MIN_WIDTH });
  assert.deepEqual(sanitizeWidths({ name: 5000 }), { name: NAME_MAX_WIDTH });
  assert.deepEqual(sanitizeWidths({ __proto__: { size: 90 } }), {});
});

test('sanitizeWidths drops values that are not numbers', () => {
  assert.deepEqual(
    sanitizeWidths({
      size: NaN,
      progress: '120',
      status: null,
      peers: undefined,
      downRate: {},
      upRate: [100],
      ratio: Infinity,
      eta: true,
    }),
    {},
  );
});

test('sanitizeWidths rounds and clamps what it keeps', () => {
  assert.deepEqual(
    sanitizeWidths({ size: -5, progress: 1e9, status: 100.6, peers: 0, downRate: 120 }),
    { size: MIN_WIDTH, progress: MAX_WIDTH, status: 101, peers: MIN_WIDTH, downRate: 120 },
  );
});

test('sanitizeWidths clamps the Seeds and Priority widths like the others', () => {
  assert.deepEqual(sanitizeWidths({ seeds: 1, priority: 1e9 }), { seeds: MIN_WIDTH, priority: MAX_WIDTH });
  assert.deepEqual(sanitizeWidths({ seeds: 90, priority: 70 }), { seeds: 90, priority: 70 });
});

test('sanitizeWidths passes valid widths through', () => {
  const all = Object.fromEntries(COLUMN_KEYS.map((k, i) => [k, 200 + i * 10]));
  assert.deepEqual(sanitizeWidths(all), all);
});

test('resizeWidth adds the drag delta and clamps', () => {
  assert.equal(resizeWidth(100, 25), 125);
  assert.equal(resizeWidth(100, -25), 75);
  assert.equal(resizeWidth(100, 0.4), 100);
  assert.equal(resizeWidth(100, -500), MIN_WIDTH);
  assert.equal(resizeWidth(600, 500), MAX_WIDTH);
  assert.equal(resizeWidth(100, NaN), MIN_WIDTH);
});

test('keyDelta steps by arrow, larger with shift', () => {
  assert.equal(keyDelta('ArrowLeft', false), -KEY_STEP);
  assert.equal(keyDelta('ArrowRight', false), KEY_STEP);
  assert.equal(keyDelta('ArrowLeft', true), -KEY_STEP_LARGE);
  assert.equal(keyDelta('ArrowRight', true), KEY_STEP_LARGE);
});

test('keyDelta leaves every other key alone', () => {
  for (const key of ['ArrowUp', 'ArrowDown', 'Enter', 'Home', 'End', ' ', 'a', '']) {
    assert.equal(keyDelta(key, false), null, key);
    assert.equal(keyDelta(key, true), null, key);
  }
});

test('fitFromMeasures takes the widest content plus the extra', () => {
  assert.equal(fitFromMeasures([60, 90.2, 70], 20), 111);
  assert.equal(fitFromMeasures([100], 0), 100);
});

test('fitFromMeasures clamps and handles no measures', () => {
  assert.equal(fitFromMeasures([], 20), MIN_WIDTH);
  assert.equal(fitFromMeasures([1, 2], 3), MIN_WIDTH);
  assert.equal(fitFromMeasures([5000], 20), MAX_WIDTH);
});

test('widthVars emits a custom property only for a stored width', () => {
  assert.deepEqual(widthVars({}), {});
  assert.deepEqual(widthVars({ downRate: 120, addedAt: 200 }), {
    '--col-down': '120px',
    '--col-added': '200px',
  });
});

test('widthVars sanitizes the values it writes', () => {
  assert.deepEqual(widthVars({ size: 1e9, eta: 10.4, ratio: NaN }), {
    '--col-size': `${MAX_WIDTH}px`,
    '--col-eta': `${MIN_WIDTH}px`,
  });
});

test('widthBounds gives Name a floor of its own', () => {
  assert.deepEqual(widthBounds('name'), { min: NAME_MIN_WIDTH, max: NAME_MAX_WIDTH });
  assert.deepEqual(widthBounds('size'), { min: MIN_WIDTH, max: MAX_WIDTH });
  assert.deepEqual(widthBounds(), { min: MIN_WIDTH, max: MAX_WIDTH });
  assert.equal(clampWidth(10, 'name'), NAME_MIN_WIDTH);
  assert.equal(resizeWidth(800, 500, 'name'), NAME_MAX_WIDTH);
  assert.equal(fitFromMeasures([], 0, 'name'), NAME_MIN_WIDTH);
});

test('splitWidths moves the divider: the left column grows by what the right gives up', () => {
  const left = { key: 'size', width: 100 } as const;
  const right = { key: 'progress', width: 200 } as const;
  assert.deepEqual(splitWidths(30, left, right), { left: 130, right: 170 });
  assert.deepEqual(splitWidths(-30, left, right), { left: 70, right: 230 });
  assert.deepEqual(splitWidths(0, left, right), { left: 100, right: 200 });
});

test('splitWidths keeps the total and stops where either column reaches its bound', () => {
  const left = { key: 'size', width: 100 } as const;
  const right = { key: 'progress', width: 200 } as const;
  assert.deepEqual(splitWidths(1000, left, right), { left: 252, right: MIN_WIDTH });
  assert.deepEqual(splitWidths(-1000, left, right), { left: MIN_WIDTH, right: 252 });
  const wide = splitWidths(-1000, { key: 'size', width: 600 }, { key: 'progress', width: 100 });
  assert.equal(wide.left + wide.right, 700);
  assert.equal(wide.right, MAX_WIDTH);
});

test('splitWidths with Name on the left floors it and never caps it', () => {
  const name = { key: 'name', width: 780 } as const;
  const size = { key: 'size', width: 140 } as const;
  assert.deepEqual(splitWidths(50, name, size), { left: 830, right: 90 });
  // Size stops at its ceiling before Name reaches its floor.
  assert.deepEqual(splitWidths(-5000, name, size), { left: 780 - (MAX_WIDTH - 140), right: MAX_WIDTH });
  assert.deepEqual(splitWidths(-5000, { key: 'name', width: 200 }, size), { left: NAME_MIN_WIDTH, right: 180 });
  const huge = splitWidths(0, { key: 'name', width: 1500 }, size);
  assert.deepEqual(huge, { left: 1500, right: 140 });
});

test('splitWidths ignores a bad delta and pulls a column that is out of bounds back in', () => {
  assert.deepEqual(splitWidths(NaN, { key: 'size', width: 100 }, { key: 'progress', width: 200 }), { left: 100, right: 200 });
  assert.deepEqual(splitWidths(10, { key: 'size', width: 100 }, { key: 'progress', width: 20 }), { left: 72, right: MIN_WIDTH });
});

test('fitting a large list does not pass every row as a function argument', () => {
  const measures = Array<number>(200_000).fill(60);
  measures[123_456] = 123.5;
  assert.equal(fitFromMeasures(measures, 10), 134);
});

test('the Name minimum tracks the divider only when the table scrolls', () => {
  const size = { key: 'size', width: 90 } as const;
  const name = { key: 'name', width: 160, atMinimum: true } as const;
  const moved = splitWidths(25, name, size);
  assert.deepEqual(moved, { left: 185, right: 65 });
  assert.equal(nameMinimum(moved.left, name), 185);
  const fitted = { ...name, width: 512 };
  assert.equal(nameMinimum(splitWidths(-25, fitted, size).left, fitted, 512), 487);
  const capped = { ...name, width: NAME_MAX_WIDTH };
  assert.deepEqual(splitWidths(10, capped, size), { left: NAME_MAX_WIDTH, right: 90 });
  const stretching = { ...name, width: 400, atMinimum: false };
  assert.equal(nameMinimum(420, stretching), NAME_MIN_WIDTH);
  assert.equal(nameMinimum(380, stretching, 395), 380);
});
