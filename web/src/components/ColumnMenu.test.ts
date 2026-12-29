// SPDX-License-Identifier: MIT

/**
 * The header menu is a component, which the node runner cannot render, so
 * this reads its source for the rules it rests on: a toggle leaves the menu
 * open, everything else closes it first, and Name can be neither moved nor
 * hidden.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const source = (path: string) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const menu = source('./ColumnMenu.tsx');
// Each chunk runs from one item's tag to the next item's, which holds all its props.
const items = menu.split('<MenuItem').slice(1);

test('only the column toggles skip the closing pick', () => {
  const unpicked = items.filter((props) => !/onClick=\{pick\(/.test(props));
  assert.equal(unpicked.length, 1, 'one MenuItem, the toggle, is not wrapped in pick');
  assert.match(unpicked[0], /\btoggled=/);
  assert.match(unpicked[0], /actions\.toggle\(key\)/);
  assert.doesNotMatch(unpicked[0], /onClose/);
});

test('pick closes before it acts', () => {
  assert.match(menu, /const pick = \(act: \(\) => void\) => \(\) => \{\s*onClose\(\);\s*act\(\);/);
});

test('every action goes through pick', () => {
  for (const action of ['sort', 'fit', 'fitAll', 'resetWidth', 'resetAllWidths', 'move', 'resetLayout']) {
    assert.match(menu, new RegExp(`pick\\(\\(\\) => actions\\.${action}\\(`), action);
  }
  assert.match(menu, /pick\(\(\) => actions\.toggle\(column\)\)/, 'Hide column closes the menu');
});

test('Name has no Move or Hide items', () => {
  const guarded = menu.match(/column !== 'name' && \(([\s\S]*?)\n\s*\)\}/);
  assert.ok(guarded, 'the per-column items sit behind a name check');
  for (const label of ['Move left', 'Move right', 'Hide column']) {
    assert.match(guarded[1], new RegExp(label), label);
    assert.equal(menu.split(label).length - 1, 1, `${label} appears once`);
  }
});

test('the Columns group lists Name and then every column in display order', () => {
  assert.match(menu, /\['name', \.\.\.layout\.order\]/);
  assert.match(menu, /heading="Columns"/);
  assert.match(menu, /display\.map\(/);
});

test('Name is a disabled, checked toggle', () => {
  assert.match(menu, /key === 'name' \|\| /);
  assert.match(menu, /disabled=\{key === 'name'\}/);
});

test('MenuItem supports toggled as a checkbox item', () => {
  const menuSource = source('./menu.tsx');
  assert.match(menuSource, /toggled\?: boolean/);
  assert.match(menuSource, /menuitemcheckbox/);
  assert.match(menuSource, /menuitemradio/);
});

test('unchecking the current column disables Hide and Auto-size while the menu stays open', () => {
  for (const label of ['Hide column', 'Auto-size column']) {
    const item = items.find((props) => props.includes('label="' + label + '"'));
    assert.ok(item);
    assert.match(item, /disabled=\{index < 0\}/);
  }
});
