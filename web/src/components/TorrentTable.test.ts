// SPDX-License-Identifier: MIT

/**
 * The column resizer lives in a component the node runner cannot render, so
 * this reads the source for what its behaviour rests on: a drag or key on the
 * handle must never sort the column or reach the app's shortcuts, and a drag
 * must not re-render the table on every move.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const source = fs.readFileSync(new URL('./TorrentTable.tsx', import.meta.url), 'utf8');

/** The ColumnResizer function, up to the next top-level declaration. */
function resizer(): string {
  const start = source.indexOf('function ColumnResizer');
  assert.notEqual(start, -1, 'ColumnResizer exists');
  const end = source.indexOf('\nexport function TorrentTable', start);
  return source.slice(start, end === -1 ? undefined : end);
}

test('the resizer stops its click from sorting the column', () => {
  assert.match(resizer(), /onClick=\{\(\w+\) => \w+\.stopPropagation\(\)\}/);
});

test('the resizer keeps every key and its double-click from the header and the shortcuts', () => {
  const body = resizer();
  const keydown = body.slice(body.indexOf('const onKeyDown'), body.indexOf('const onDoubleClick'));
  assert.match(keydown, /\w+\.stopPropagation\(\)/);
  assert.ok(keydown.indexOf('stopPropagation') < keydown.indexOf('keyDelta'), 'stops before it looks at the key');
  assert.match(body.slice(body.indexOf('const onDoubleClick')), /stopPropagation\(\)/);
  assert.match(body, /onPointerDown = [^]*?stopPropagation\(\)/);
});

test('a handled key calls preventDefault', () => {
  const body = resizer();
  const keydown = body.slice(body.indexOf('const onKeyDown'), body.indexOf('const onDoubleClick'));
  const handled = keydown.match(/if \(delta !== null\)|'Enter'|'Delete'/g) ?? [];
  assert.equal(handled.length, 3);
  assert.equal((keydown.match(/preventDefault\(\)/g) ?? []).length, 3);
});

test('a drag captures the pointer and writes the table variable without a render', () => {
  const body = resizer();
  assert.match(body, /setPointerCapture\(/);
  assert.match(body, /style\.setProperty\(columnVar\(right\.key\)/);
  assert.match(body, /onLostPointerCapture=/);
  assert.match(body, /onPointerCancel=/);
  // The width is committed once, from pointer up.
  const move = body.slice(body.indexOf('const onPointerMove'), body.indexOf('const onPointerUp'));
  assert.doesNotMatch(move, /onResize\(/);
});

test('a divider trades width with the next column showing, and the last one has no handle', () => {
  const body = resizer();
  assert.match(body, /splitWidths\(/);
  assert.match(body, /neighbourOf\(/);
  // A Name step commits both sides together so its reset can undo the trade.
  assert.match(body, /onResize\('name', leftWidth\(left, moved\.left\), \{ key: right\.key, width: moved\.right \}\)/);
  assert.match(source, /toggleAttribute\('data-last'/);
});

test('the header swallows the click that ends a drag', () => {
  assert.match(source, /swallowSortClick/);
  assert.match(source, /if \(!swallowSortClick\) onSort\(/);
});

test('each column header carries its key and a resizer', () => {
  assert.match(source, /data-col=\{column\.key\}/);
  assert.match(source, /className="col-label"/);
  // Name is a key too: its handle is the divider before Size, and fitting it sets its minimum.
  assert.match(source, /<ColumnResizer\s+columnKey=\{column\.key\}/);
  assert.equal((source.match(/<ColumnResizer\b/g) ?? []).length, 1);
});

test('the table receives the widths and the layout as custom properties, computed before the early returns', () => {
  assert.match(source, /<table ref=\{tableRef\} className="torrents" data-custom=\{isCustom\(layout\) \? '' : undefined\} style=\{tableStyle\}>/);
  assert.match(source, /\{ \.\.\.widthVars\(widths\), \.\.\.layoutVars\(layout\) \}/);
  const vars = source.indexOf('widthVars(widths)');
  assert.ok(vars > source.indexOf('export function TorrentTable'));
  assert.ok(vars < source.indexOf('torrents.length === 0'), 'a hook may not follow an early return');
  const columns = source.indexOf('visibleColumns(layout).map(definition)');
  assert.ok(columns > source.indexOf('export function TorrentTable'));
  assert.ok(columns < source.indexOf('torrents.length === 0'), 'the columns are computed before the early returns');
});

test('header and body cells come from the same stable columns', () => {
  assert.match(source, /useMemo\(\(\) => visibleColumns\(layout\)\.map\(definition\), \[layout\]\)/);
  assert.match(source, /\{columns\.map\(\(column\) => \{\s*const sorted/);
  assert.match(source, /columns=\{columns\}/);
  assert.match(source, /column\.cell\(torrent\)/);
  assert.match(source, /column\.cellClassName\?\.\(torrent\)/);
  assert.doesNotMatch(source, /const COLUMNS\b/);
});

test('the rows stay memoized and the last-column mark follows the layout', () => {
  assert.match(source, /const TorrentRow = memo\(function TorrentRow/);
  assert.match(source, /const TorrentCard = memo\(function TorrentCard/);
  assert.match(source, /\[hasTable, layout\]/);
});

test('a right-click on the header opens the column menu and is claimed', () => {
  assert.match(source, /<thead onContextMenu=\{onHeaderMenu\}>/);
  const handler = source.slice(source.indexOf('const onHeaderMenu'), source.indexOf('const allSelected'));
  assert.match(handler, /event\.preventDefault\(\)/);
  assert.match(handler, /closest<HTMLElement>\('th\[data-col\]'\)/);
  assert.match(handler, /isColumnKey\(key\) \? key : null/);
  assert.match(handler, /onColumnMenu\(/);
});

test('every column has one definition, with Seeds and Priority among them', () => {
  const columns = fs.readFileSync(new URL('./columns.tsx', import.meta.url), 'utf8');
  for (const key of ['name', 'size', 'progress', 'status', 'peers', 'seeds', 'priority', 'downRate', 'upRate', 'ratio', 'eta', 'addedAt']) {
    assert.match(columns, new RegExp(`\\n  ${key}: define\\(`), key);
  }
  assert.match(columns, /seeds: define\('seeds', \(torrent\) => torrent\.peersComplete\)/);
  assert.match(columns, /priorityLabel\(TORRENT_PRIORITIES, torrent\.priority\)/);
  assert.match(columns, /export const SORT_OPTIONS/);
  assert.match(source, /export \{ SORT_OPTIONS \} from '\.\/columns'/);
});

test('the resizer is a labelled, focusable separator with its range', () => {
  const body = resizer();
  for (const part of [/role="separator"/, /aria-orientation="vertical"/, /tabIndex=\{0\}/, /Resize \$\{label\} column/, /aria-valuemin=\{widthMin\}/, /aria-valuemax=\{widthMax\}/]) {
    assert.match(body, part);
  }
});

test('a focused header opens the column menu from the keyboard and claims the key', () => {
  const header = source.slice(source.indexOf('<th\n'), source.indexOf('className="col-label"'));
  assert.match(header, /'ContextMenu'/);
  assert.match(header, /event\.key === 'F10' && event\.shiftKey/);
  const branch = header.slice(header.indexOf("'ContextMenu'"));
  assert.ok(branch.indexOf('preventDefault()') < branch.indexOf('onColumnMenu('), 'claims the key before it acts');
});
