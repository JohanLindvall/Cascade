// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COLUMN_CLASS,
  COLUMN_LABELS,
  DEFAULT_HIDDEN,
  DEFAULT_ORDER,
  defaultLayout,
  isCustom,
  layoutVars,
  moveColumn,
  sanitizeLayout,
  toggleColumn,
  visibleColumns,
  type ColumnLayout,
} from './columnLayout.ts';
import { COLUMN_KEYS } from './columnWidths.ts';

test('the default layout shows everything but Seeds and Priority', () => {
  const d = defaultLayout();
  assert.deepEqual(d.order, [...DEFAULT_ORDER]);
  assert.deepEqual(d.hidden, ['seeds', 'priority']);
  assert.deepEqual(DEFAULT_HIDDEN, ['seeds', 'priority']);
  assert.deepEqual(visibleColumns(d), [
    'name', 'size', 'progress', 'status', 'peers', 'downRate', 'upRate', 'ratio', 'eta', 'addedAt',
  ]);
  assert.notEqual(defaultLayout().order, d.order);
});

test('sanitizeLayout falls back to the default for anything that is not an object', () => {
  for (const v of [null, undefined, [], ['size'], 'size', '{"order":[]}', 42, true]) {
    assert.deepEqual(sanitizeLayout(v), defaultLayout(), String(v));
  }
});

test('sanitizeLayout drops junk, duplicates, name and non-string entries', () => {
  const l = sanitizeLayout({
    order: ['ratio', 'bogus', 'ratio', 'name', 5, null, {}, 'size', 'toString', '__proto__'],
    hidden: ['eta', 'eta', 'name', 'bogus', 7, 'ratio'],
  });
  assert.deepEqual(l.order, ['ratio', 'size', 'progress', 'status', 'peers', 'seeds', 'priority', 'downRate', 'upRate', 'eta', 'addedAt']);
  assert.deepEqual(l.hidden, ['eta', 'ratio']);
});

test('sanitizeLayout appends missing keys in default order', () => {
  const l = sanitizeLayout({ order: ['eta', 'size'], hidden: [] });
  assert.deepEqual(l.order, ['eta', 'size', 'progress', 'status', 'peers', 'seeds', 'priority', 'downRate', 'upRate', 'ratio', 'addedAt']);
  assert.deepEqual(l.hidden, []);
});

test('sanitizeLayout repairs a non-array order, and a missing hidden gets the default', () => {
  assert.deepEqual(sanitizeLayout({ order: 'size', hidden: 'eta' }), { order: [...DEFAULT_ORDER], hidden: ['seeds', 'priority'] });
  assert.deepEqual(sanitizeLayout({}), defaultLayout());
});

test('sanitizeLayout keeps hidden keys only when they are columns', () => {
  const l = sanitizeLayout({ order: [...DEFAULT_ORDER], hidden: ['size', 'nope'] });
  assert.deepEqual(l.hidden, ['size']);
});

test('sanitizeLayout passes a valid layout through', () => {
  const valid: ColumnLayout = {
    order: ['addedAt', 'eta', 'ratio', 'upRate', 'downRate', 'priority', 'seeds', 'peers', 'status', 'progress', 'size'],
    hidden: ['ratio', 'size'],
  };
  assert.deepEqual(sanitizeLayout(valid), valid);
  assert.deepEqual(sanitizeLayout(JSON.parse(JSON.stringify(valid))), valid);
});

test('sanitizeLayout does not alias its input', () => {
  const input = { order: [...DEFAULT_ORDER], hidden: ['eta'] };
  const l = sanitizeLayout(input);
  assert.notEqual(l.order, input.order);
  assert.notEqual(l.hidden, input.hidden);
});

test('visibleColumns puts Name first and leaves out hidden columns', () => {
  const l: ColumnLayout = { order: ['eta', 'size', 'ratio'], hidden: ['size'] };
  assert.deepEqual(visibleColumns(l), ['name', 'eta', 'ratio']);
});

test('isCustom is false for the default and for a pure reorder', () => {
  assert.equal(isCustom(defaultLayout()), false);
  const l = defaultLayout();
  l.order.reverse();
  assert.equal(isCustom(l), false);
});

test('isCustom is true once the visible set differs', () => {
  assert.equal(isCustom(toggleColumn(defaultLayout(), 'ratio')), true);
  assert.equal(isCustom(toggleColumn(defaultLayout(), 'seeds')), true);
  assert.equal(isCustom(toggleColumn(defaultLayout(), 'priority')), true);
});

test('isCustom is false again after hiding a column and showing it back', () => {
  assert.equal(isCustom(toggleColumn(toggleColumn(defaultLayout(), 'eta'), 'eta')), false);
  assert.equal(isCustom(toggleColumn(toggleColumn(defaultLayout(), 'seeds'), 'seeds')), false);
});

test('moveColumn moves a column one visible step in either direction', () => {
  const l = defaultLayout();
  const left = moveColumn(l, 'status', -1);
  assert.deepEqual(visibleColumns(left).slice(0, 4), ['name', 'size', 'status', 'progress']);
  const right = moveColumn(l, 'progress', 1);
  assert.deepEqual(visibleColumns(right).slice(0, 4), ['name', 'size', 'status', 'progress']);
});

test('moveColumn steps over a hidden column, which keeps its slot', () => {
  const l = defaultLayout();
  const r = moveColumn(l, 'peers', 1);
  assert.deepEqual(r.order, ['size', 'progress', 'status', 'downRate', 'seeds', 'priority', 'peers', 'upRate', 'ratio', 'eta', 'addedAt']);
  assert.deepEqual(r.hidden, ['seeds', 'priority']);
  assert.deepEqual(moveColumn(r, 'peers', -1), l);
  const fromRight = moveColumn(l, 'downRate', -1);
  assert.deepEqual(fromRight.order.slice(0, 7), ['size', 'progress', 'status', 'downRate', 'seeds', 'priority', 'peers']);
});

test('moveColumn is a no-op at the ends, for name and for a hidden key', () => {
  const l = defaultLayout();
  assert.deepEqual(moveColumn(l, 'size', -1), l);
  assert.deepEqual(moveColumn(l, 'addedAt', 1), l);
  assert.deepEqual(moveColumn(l, 'name', 1), l);
  assert.deepEqual(moveColumn(l, 'name', -1), l);
  assert.deepEqual(moveColumn(l, 'seeds', 1), l);
  assert.deepEqual(moveColumn(l, 'priority', -1), l);
});

test('moveColumn treats the last visible column as the end even when hidden ones follow', () => {
  const l = toggleColumn(defaultLayout(), 'addedAt');
  assert.deepEqual(moveColumn(l, 'eta', 1), l);
});

test('moveColumn and toggleColumn do not mutate their input', () => {
  const l = defaultLayout();
  const snapshot = JSON.stringify(l);
  moveColumn(l, 'status', -1);
  toggleColumn(l, 'status');
  assert.equal(JSON.stringify(l), snapshot);
});

test('toggleColumn hides, shows and ignores name', () => {
  const l = defaultLayout();
  assert.deepEqual(toggleColumn(l, 'name'), l);
  const hid = toggleColumn(l, 'ratio');
  assert.deepEqual(hid.hidden, ['seeds', 'priority', 'ratio']);
  assert.deepEqual(hid.order, l.order);
  assert.deepEqual(toggleColumn(hid, 'ratio'), l);
  assert.deepEqual(toggleColumn(l, 'seeds').hidden, ['priority']);
});

test('layoutVars gives 1 or 0 for each of the eleven columns but Name', () => {
  const vars = layoutVars(defaultLayout());
  assert.deepEqual(vars, {
    '--on-size': '1',
    '--on-progress': '1',
    '--on-status': '1',
    '--on-peers': '1',
    '--on-seeds': '0',
    '--on-priority': '0',
    '--on-down': '1',
    '--on-up': '1',
    '--on-ratio': '1',
    '--on-eta': '1',
    '--on-added': '1',
  });
  const shown = layoutVars(toggleColumn(toggleColumn(defaultLayout(), 'seeds'), 'size'));
  assert.equal(shown['--on-seeds'], '1');
  assert.equal(shown['--on-size'], '0');
});

test('every column has a label and a distinct class', () => {
  for (const key of COLUMN_KEYS) {
    assert.ok(COLUMN_LABELS[key], key);
    assert.match(COLUMN_CLASS[key], /^col-[a-z]+$/, key);
  }
  assert.equal(new Set(COLUMN_KEYS.map((k) => COLUMN_CLASS[k])).size, COLUMN_KEYS.length);
  assert.equal(Object.keys(COLUMN_LABELS).length, COLUMN_KEYS.length);
  assert.equal(Object.keys(COLUMN_CLASS).length, COLUMN_KEYS.length);
});

test('moves skip breakpoint-hidden columns and stop at the last rendered header', () => {
  const layout = defaultLayout();
  const shown = ['name', 'size', 'progress', 'status', 'downRate'] as const;
  const moved = moveColumn(layout, 'status', 1, shown);
  assert.deepEqual(moved.order.slice(2, 7), ['downRate', 'peers', 'seeds', 'priority', 'status']);
  assert.deepEqual(moved.hidden, layout.hidden);
  assert.deepEqual(moveColumn(layout, 'downRate', -1, shown), moved);
  assert.equal(moveColumn(layout, 'downRate', 1, shown), layout);
  assert.equal(moveColumn(layout, 'peers', 1, shown), layout);
});
