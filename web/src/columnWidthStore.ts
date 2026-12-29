// SPDX-License-Identifier: MIT

/**
 * The torrent table's column widths, order and visibility live in this browser
 * only: they are facts about one screen, so they are not worth a place in the
 * server's state file. Storage can hold anything, so a read repairs it.
 */
import { clampWidth, isColumnKey, sanitizeWidths, type ColumnKey, type ColumnWidths, type Side } from './columnWidths.ts';
import { defaultLayout, sanitizeLayout, type ColumnLayout } from './columnLayout.ts';

export const COLUMN_WIDTHS_KEY = 'cascade.columns';

export interface ColumnState {
  widths: ColumnWidths;
  layout: ColumnLayout;
  /** Width before Name borrowed space. An absent width means the CSS default. */
  namePartner?: { key: ColumnKey; previous?: number };
}

// Commit both halves of a Name drag together. Repeated steps must remember
// the original neighbour width, even across a reload. Editing that neighbour
// independently replaces the borrowed width and ends the association.
export function setColumnWidth(state: ColumnState, key: ColumnKey, px: number, partner?: Side): ColumnState {
  const widths = { ...state.widths, [key]: clampWidth(px, key) };
  const next = { ...state, widths };
  if (key === 'name' && partner) {
    if (state.namePartner?.key !== partner.key) {
      next.namePartner = { key: partner.key, previous: widths[partner.key] };
    }
    widths[partner.key] = clampWidth(partner.width, partner.key);
  } else if (key === state.namePartner?.key) {
    delete next.namePartner;
  }
  return next;
}

export function resetColumnWidth(state: ColumnState, key: ColumnKey): ColumnState {
  if (!(key in state.widths)) return state;
  const widths = { ...state.widths };
  delete widths[key];
  const partner = state.namePartner;
  if (partner && key === 'name') {
    if (partner.previous === undefined) delete widths[partner.key];
    else widths[partner.key] = partner.previous;
  }
  if (key === 'name' || key === partner?.key) return { layout: state.layout, widths };
  return { ...state, widths };
}

export function defaultColumnState(): ColumnState {
  return { widths: {}, layout: defaultLayout() };
}

/** True when nothing differs from what the stylesheet and the default layout give. */
export function isDefaultColumnState(state: ColumnState): boolean {
  return (
    Object.keys(state.widths).length === 0 &&
    JSON.stringify(state.layout) === JSON.stringify(defaultLayout())
  );
}

export function readColumnState(): ColumnState {
  try {
    const raw = localStorage.getItem(COLUMN_WIDTHS_KEY);
    if (!raw) return defaultColumnState();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return defaultColumnState();
    const object = parsed as Record<string, unknown>;
    const widths = sanitizeWidths(object.widths);
    const state: ColumnState = { widths, layout: sanitizeLayout(object) };
    const partner = object.namePartner;
    if (widths.name !== undefined && partner && typeof partner === 'object') {
      const { key, previous } = partner as Record<string, unknown>;
      if (isColumnKey(key) && key !== 'name' && widths[key] !== undefined) {
        if (previous === undefined) state.namePartner = { key };
        else if (typeof previous === 'number' && Number.isFinite(previous)) {
          state.namePartner = { key, previous: clampWidth(previous, key) };
        }
      }
    }
    return state;
  } catch {
    return defaultColumnState();
  }
}

export function writeColumnState(state: ColumnState): void {
  try {
    // Everything at its default: keep no key rather than a stored record that
    // says nothing.
    if (isDefaultColumnState(state)) localStorage.removeItem(COLUMN_WIDTHS_KEY);
    else {
      localStorage.setItem(
        COLUMN_WIDTHS_KEY,
        JSON.stringify({ widths: state.widths, namePartner: state.namePartner, ...state.layout }),
      );
    }
  } catch {
    // Private mode or a full quota; the layout still holds for this page.
  }
}
