// SPDX-License-Identifier: MIT

/**
 * Which torrent-table columns show, and in what order. Name is pinned first and
 * never listed in `order` or `hidden`: it takes whatever the others leave, so the
 * table always has a column that absorbs the slack, and a table with no Name
 * would have nothing to click on to select or open a row.
 *
 * The layout lives in localStorage, which can hold anything (an old build,
 * another tab, a hand edit), so `sanitizeLayout` repairs it on read rather than
 * trusting the shape.
 *
 * Order alone is not "custom" (`isCustom`): the stylesheet's breakpoints drop
 * columns by usefulness for the default set only, and moving a column does not
 * change which ones there is room for. Once the visible set differs the user has
 * chosen what to see, and the breakpoints stand down.
 */

import { COLUMN_KEYS, type ColumnKey } from './columnWidths.ts';

export const COLUMN_LABELS: Record<ColumnKey, string> = {
  name: 'Name',
  size: 'Size',
  progress: 'Progress',
  status: 'Status',
  peers: 'Peers',
  seeds: 'Seeds',
  priority: 'Priority',
  downRate: 'Down',
  upRate: 'Up',
  ratio: 'Ratio',
  eta: 'ETA',
  addedAt: 'Added',
};

export const COLUMN_CLASS: Record<ColumnKey, string> = {
  name: 'col-name',
  size: 'col-size',
  progress: 'col-progress',
  status: 'col-status',
  peers: 'col-peers',
  seeds: 'col-seeds',
  priority: 'col-priority',
  downRate: 'col-down',
  upRate: 'col-up',
  ratio: 'col-ratio',
  eta: 'col-eta',
  addedAt: 'col-added',
};

export type ColumnLayout = { order: ColumnKey[]; hidden: ColumnKey[] };

export const DEFAULT_ORDER: readonly ColumnKey[] = [
  'size',
  'progress',
  'status',
  'peers',
  'seeds',
  'priority',
  'downRate',
  'upRate',
  'ratio',
  'eta',
  'addedAt',
];

export const DEFAULT_HIDDEN: readonly ColumnKey[] = ['seeds', 'priority'];

export function defaultLayout(): ColumnLayout {
  return { order: [...DEFAULT_ORDER], hidden: [...DEFAULT_HIDDEN] };
}

const MOVABLE = new Set<ColumnKey>(DEFAULT_ORDER);

function isMovable(v: unknown): v is ColumnKey {
  return typeof v === 'string' && MOVABLE.has(v as ColumnKey);
}

export function sanitizeLayout(raw: unknown): ColumnLayout {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return defaultLayout();
  const record = raw as Record<string, unknown>;
  const order: ColumnKey[] = [];
  if (Array.isArray(record.order)) {
    for (const v of record.order) if (isMovable(v) && !order.includes(v)) order.push(v);
  }
  for (const key of DEFAULT_ORDER) if (!order.includes(key)) order.push(key);
  const hidden: ColumnKey[] = [];
  if (Array.isArray(record.hidden)) {
    for (const v of record.hidden) if (isMovable(v) && !hidden.includes(v)) hidden.push(v);
  } else {
    hidden.push(...DEFAULT_HIDDEN);
  }
  return { order, hidden };
}

export function visibleColumns(layout: ColumnLayout): ColumnKey[] {
  return ['name', ...layout.order.filter((k) => !layout.hidden.includes(k))];
}

export function isCustom(layout: ColumnLayout): boolean {
  const shown = new Set(visibleColumns(layout));
  const base = new Set<ColumnKey>(['name', ...DEFAULT_ORDER.filter((k) => !DEFAULT_HIDDEN.includes(k))]);
  if (shown.size !== base.size) return true;
  for (const k of shown) if (!base.has(k)) return true;
  return false;
}

// Breakpoints can hide more columns than the user's checklist. Swap just the
// two rendered neighbours, keeping every other column in its original slot.
export function moveColumn(
  layout: ColumnLayout,
  key: ColumnKey,
  dir: -1 | 1,
  shown: readonly ColumnKey[] = visibleColumns(layout),
): ColumnLayout {
  const pos = shown.indexOf(key);
  const other = shown[pos + dir];
  if (pos < 1 || !other || other === 'name') return layout;
  const at = layout.order.indexOf(key);
  const target = layout.order.indexOf(other);
  if (at < 0 || target < 0 || layout.hidden.includes(key) || layout.hidden.includes(other)) return layout;
  const order = [...layout.order];
  order[at] = order[target]!;
  order[target] = key;
  return { order, hidden: [...layout.hidden] };
}

export function toggleColumn(layout: ColumnLayout, key: ColumnKey): ColumnLayout {
  if (key === 'name' || !MOVABLE.has(key)) return layout;
  const hidden = layout.hidden.includes(key) ? layout.hidden.filter((k) => k !== key) : [...layout.hidden, key];
  return { order: [...layout.order], hidden };
}

const ON_VARS: Partial<Record<ColumnKey, string>> = {
  size: '--on-size',
  progress: '--on-progress',
  status: '--on-status',
  peers: '--on-peers',
  seeds: '--on-seeds',
  priority: '--on-priority',
  downRate: '--on-down',
  upRate: '--on-up',
  ratio: '--on-ratio',
  eta: '--on-eta',
  addedAt: '--on-added',
};

export function layoutVars(layout: ColumnLayout): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of COLUMN_KEYS) {
    const v = ON_VARS[key];
    if (v) out[v] = layout.order.includes(key) && !layout.hidden.includes(key) ? '1' : '0';
  }
  return out;
}
