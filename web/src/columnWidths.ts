// SPDX-License-Identifier: MIT

/**
 * Widths the user gave the torrent table's columns. The name column's is its
 * minimum, not its width: Name takes whatever the others leave, so the table
 * fills its container, and its minimum (`--col-name-min`) is what a fit to the
 * longest name raises, with the table scrolling inside its wrapper if the
 * window cannot hold it (see AGENTS.md, Responsive layout).
 *
 * Widths live in localStorage, which can hold anything (an old build, another
 * tab, a hand edit), so `sanitizeWidths` repairs them on read rather than
 * trusting the shape.
 */

export type ColumnKey =
  | 'name'
  | 'size'
  | 'progress'
  | 'status'
  | 'peers'
  | 'downRate'
  | 'upRate'
  | 'ratio'
  | 'eta'
  | 'addedAt'
  | 'seeds'
  | 'priority';

export const COLUMN_KEYS: readonly ColumnKey[] = [
  'name',
  'size',
  'progress',
  'status',
  'peers',
  'downRate',
  'upRate',
  'ratio',
  'eta',
  'addedAt',
  'seeds',
  'priority',
];

/** Pixels; a key that is absent has the stylesheet's default. */
export type ColumnWidths = Partial<Record<ColumnKey, number>>;

export const MIN_WIDTH = 48;
export const MAX_WIDTH = 640;
/** Name's own bounds: below its floor the table's rows are unreadable, and a name past the cap scrolls. */
export const NAME_MIN_WIDTH = 160;
export const NAME_MAX_WIDTH = 900;
export const KEY_STEP = 8;
export const KEY_STEP_LARGE = 32;
export const PROGRESS_BAR_MIN = 80;

const VARS: Record<ColumnKey, string> = {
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
};

export function isColumnKey(v: unknown): v is ColumnKey {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(VARS, v);
}

export function columnVar(key: ColumnKey): string {
  return VARS[key];
}

export function widthBounds(key?: ColumnKey): { min: number; max: number } {
  return key === 'name' ? { min: NAME_MIN_WIDTH, max: NAME_MAX_WIDTH } : { min: MIN_WIDTH, max: MAX_WIDTH };
}

export function clampWidth(px: number, key?: ColumnKey): number {
  const { min, max } = widthBounds(key);
  if (!Number.isFinite(px)) return min;
  return Math.min(max, Math.max(min, Math.round(px)));
}

/** A column on one side of a divider, and the width it is drawn at. */
export interface Side {
  key: ColumnKey;
  width: number;
  /** In an overflowing table Name is held at its minimum instead of stretching. */
  atMinimum?: boolean;
}

/**
 * A divider dragged by `delta` px (right is positive): the column on its left
 * gets wider and the one on its right narrower by the same amount, so the table's
 * total does not change and the divider stays under the pointer. Name takes the
 * rest of the table. Its ceiling only applies when dragging its minimum
 * in a scrolling table. Movement stops at either column's bounds.
 */
export function splitWidths(delta: number, left: Side, right: Side): { left: number; right: number } {
  const bounds = (key: ColumnKey) => {
    const { min, max } = widthBounds(key);
    return { min, max: key === 'name' ? Infinity : max };
  };
  const l = left.atMinimum ? widthBounds(left.key) : bounds(left.key);
  const r = bounds(right.key);
  const lo = Math.max(l.min - left.width, right.width - r.max);
  const hi = Math.min(l.max - left.width, right.width - r.min);
  const moved = Number.isFinite(delta) && lo <= hi ? Math.min(hi, Math.max(lo, Math.round(delta))) : 0;
  return { left: Math.round(left.width + moved), right: Math.round(right.width - moved) };
}

// While the table scrolls, moving Name must move its minimum by exactly
// the same amount. Otherwise leave it free to shrink with the viewport.
export function nameMinimum(moved: number, left: Side, current = NAME_MIN_WIDTH): number {
  return left.atMinimum ? moved : Math.min(moved, current);
}

export function sanitizeWidths(raw: unknown): ColumnWidths {
  const out: ColumnWidths = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const record = raw as Record<string, unknown>;
  for (const key of COLUMN_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
    const v = record[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = clampWidth(v, key);
  }
  return out;
}

export function resizeWidth(start: number, delta: number, key?: ColumnKey): number {
  return clampWidth(start + delta, key);
}

export function keyDelta(key: string, shift: boolean): number | null {
  const step = shift ? KEY_STEP_LARGE : KEY_STEP;
  if (key === 'ArrowLeft') return -step;
  if (key === 'ArrowRight') return step;
  return null;
}

/** Width that fits the widest measured content plus the cell's padding and handle. */
export function fitFromMeasures(contentWidths: readonly number[], extra: number, key?: ColumnKey): number {
  if (contentWidths.length === 0) return widthBounds(key).min;
  // Passing one argument per row to Math.max exceeds the engine's argument limit on large lists.
  const widest = contentWidths.reduce((max, px) => Math.max(max, px));
  return clampWidth(Math.ceil(widest) + extra, key);
}

export function widthVars(widths: ColumnWidths): Record<string, string> {
  const clean = sanitizeWidths(widths);
  const out: Record<string, string> = {};
  for (const key of COLUMN_KEYS) {
    const v = clean[key];
    if (v !== undefined) out[VARS[key]] = `${v}px`;
  }
  return out;
}
