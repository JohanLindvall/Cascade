// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitColumn, renderedColumns } from './fitColumn.ts';

test('the rendered order includes Name and skips columns hidden by CSS', () => {
  const headers = [
    { dataset: { col: 'name' }, offsetWidth: 200 },
    { dataset: { col: 'status' }, offsetWidth: 150 },
    { dataset: { col: 'peers' }, offsetWidth: 0 },
    { dataset: { col: 'downRate' }, offsetWidth: 104 },
  ];
  const table = { querySelectorAll: () => headers } as unknown as HTMLTableElement;
  assert.deepEqual(renderedColumns(table), ['name', 'status', 'downRate']);
  headers[2].offsetWidth = 68;
  assert.deepEqual(renderedColumns(table), ['name', 'status', 'peers', 'downRate']);
});

test('missing and breakpoint-hidden headers have no measurement to save', () => {
  for (const header of [null, { parentElement: {}, offsetWidth: 0 }]) {
    const table = { querySelector: () => header } as unknown as HTMLTableElement;
    assert.equal(fitColumn(table, 'peers'), undefined);
  }
});
