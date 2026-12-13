// SPDX-License-Identifier: MIT

/**
 * The torrent table's column widths, order and visibility live in this browser
 * only: they are facts about one screen, so they are not worth a place in the
 * server's state file. Storage can hold anything, so a read repairs it.
 */
import { sanitizeWidths, type ColumnWidths } from './columnWidths.ts';
import { defaultLayout, sanitizeLayout, type ColumnLayout } from './columnLayout.ts';

export const COLUMN_WIDTHS_KEY = 'cascade.columns';

export interface ColumnState {
  widths: ColumnWidths;
  layout: ColumnLayout;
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
    return { widths: sanitizeWidths(object.widths), layout: sanitizeLayout(object) };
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
        JSON.stringify({ widths: state.widths, order: state.layout.order, hidden: state.layout.hidden }),
      );
    }
  } catch {
    // Private mode or a full quota; the layout still holds for this page.
  }
}
