// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readColumnState, resetColumnWidth, setColumnWidth, writeColumnState } from './columnWidthStore.ts';
import { defaultLayout } from './columnLayout.ts';

const KEY = 'cascade.columns';
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

interface Stub {
  data: Map<string, string>;
  removed: string[];
  failGet?: boolean;
  failSet?: boolean;
}

function install(stub: Stub): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(k: string) {
        if (stub.failGet) throw new Error('denied');
        return stub.data.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        if (stub.failSet) throw new Error('quota');
        stub.data.set(k, v);
      },
      removeItem(k: string) {
        stub.removed.push(k);
        stub.data.delete(k);
      },
    },
  });
}

const DEFAULT = { widths: {}, layout: defaultLayout() };

describe('column state store', () => {
  let stub: Stub;
  beforeEach(() => {
    stub = { data: new Map(), removed: [] };
    install(stub);
  });
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('reads nothing as the defaults', () => {
    assert.deepEqual(readColumnState(), DEFAULT);
  });

  it('reads junk JSON as the defaults', () => {
    stub.data.set(KEY, '{not json');
    assert.deepEqual(readColumnState(), DEFAULT);
  });

  it('reads JSON that is not an object as the defaults', () => {
    for (const raw of ['42', '"x"', 'null', '[1,2]', 'true']) {
      stub.data.set(KEY, raw);
      assert.deepEqual(readColumnState(), DEFAULT, raw);
    }
  });

  it('ignores the old flat shape', () => {
    stub.data.set(KEY, JSON.stringify({ size: 100, eta: 120 }));
    assert.deepEqual(readColumnState(), DEFAULT);
  });

  it('drops unknown keys and bad values', () => {
    stub.data.set(
      KEY,
      JSON.stringify({
        widths: { size: 100, eta: 'wide', ratio: null, bogus: 5 },
        order: ['bogus', 'eta', 7],
        hidden: ['nope'],
      }),
    );
    const state = readColumnState();
    assert.deepEqual(state.widths, { size: 100 });
    assert.equal(state.layout.order[0], 'eta');
    assert.equal(state.layout.order.length, defaultLayout().order.length);
    assert.deepEqual(state.layout.hidden, []);
  });

  it('survives a storage that throws on read', () => {
    stub.failGet = true;
    assert.deepEqual(readColumnState(), DEFAULT);
  });

  it('survives a storage that throws on write', () => {
    stub.failSet = true;
    assert.doesNotThrow(() => writeColumnState({ widths: { size: 100 }, layout: defaultLayout() }));
  });

  it('survives a storage that throws on removal', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        removeItem() {
          throw new Error('denied');
        },
      },
    });
    assert.doesNotThrow(() => writeColumnState(DEFAULT));
  });

  it('round-trips widths, order and hidden', () => {
    const layout = { order: [...defaultLayout().order].reverse(), hidden: ['ratio' as const, 'eta' as const] };
    writeColumnState({ widths: { size: 120, downRate: 90 }, layout });
    assert.deepEqual(readColumnState(), { widths: { size: 120, downRate: 90 }, layout });
  });

  it('removes the key when the state is the default', () => {
    writeColumnState({ widths: { size: 120 }, layout: defaultLayout() });
    assert.equal(stub.data.has(KEY), true);
    writeColumnState(DEFAULT);
    assert.deepEqual(stub.removed, [KEY]);
    assert.equal(stub.data.has(KEY), false);
  });

  it('keeps the key when only the layout differs', () => {
    const layout = defaultLayout();
    layout.hidden = [...layout.hidden, 'ratio'];
    writeColumnState({ widths: {}, layout });
    assert.equal(stub.data.has(KEY), true);
  });

  it('resets both sides of the Name divider after repeated steps and a reload', () => {
    for (const before of [DEFAULT, setColumnWidth(DEFAULT, 'size', 115)]) {
      const first = setColumnWidth(before, 'name', 160, { key: 'size', width: 80 });
      const second = setColumnWidth(first, 'name', 160, { key: 'size', width: 72 });
      writeColumnState(second);
      const restored = readColumnState();
      assert.deepEqual(restored.widths, { name: 160, size: 72 });
      assert.deepEqual(resetColumnWidth(restored, 'name'), before);
    }
  });

  it('resetting Name respects a later edit or reset of its neighbour', () => {
    const before = setColumnWidth(DEFAULT, 'size', 115);
    const drag = setColumnWidth(before, 'name', 220, { key: 'size', width: 55 });
    const edited = setColumnWidth(drag, 'size', 100);
    assert.deepEqual(resetColumnWidth(edited, 'name').widths, { size: 100 });
    assert.deepEqual(resetColumnWidth(resetColumnWidth(drag, 'size'), 'name'), DEFAULT);
  });

  it('repairs invalid divider history from storage', () => {
    const widths = { name: 220, size: 65 };
    for (const namePartner of [null, 42, { key: 'name' }, { key: 'bogus' }, { key: 'size', previous: 'wide' }]) {
      stub.data.set(KEY, JSON.stringify({ widths, namePartner }));
      assert.deepEqual(readColumnState(), { ...DEFAULT, widths });
    }
  });
});
