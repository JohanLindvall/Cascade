// SPDX-License-Identifier: MIT

import { PROGRESS_BAR_MIN, fitFromMeasures, isColumnKey, type ColumnKey } from '../columnWidths.ts';

/** Slack so a value that just fits is not ellipsized by a sub-pixel. */
const SLACK = 4;
/** Used when the stylesheet gives the progress cell no gap to read. */
const PROGRESS_GAP = 8;
/** Used when the header's resize handle cannot be measured. */
const HANDLE_FALLBACK = 10;

/**
 * The width of what a cell holds, not of the cell. A Range measures the
 * content's own boxes, which `overflow: hidden` on the cell does not clip, so
 * a value cut off by an ellipsis still reports the width it needs.
 */
function contentWidth(node: Element): number {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range.getBoundingClientRect().width;
}

function horizontalPadding(cell: Element): number {
  const style = getComputedStyle(cell);
  return (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

/**
 * A name cell's line is the name and its tags side by side; flex lets them
 * shrink and clip, so each is measured by its own content, with the box a tag
 * draws around it, and the gaps between are added.
 */
function nameLineWidth(cell: Element): number {
  const line = cell.querySelector('.name-line');
  if (!line) return contentWidth(cell);
  let total = 0;
  for (const child of line.children) {
    const style = getComputedStyle(child);
    const box = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']
      .reduce((sum, side) => sum + (parseFloat(style[side as 'paddingLeft']) || 0), 0);
    total += contentWidth(child) + box;
  }
  const gap = parseFloat(getComputedStyle(line).columnGap) || 0;
  return total + gap * Math.max(0, line.children.length - 1);
}

/** The progress cell's text sits beside a bar that must keep a usable length. */
function progressGap(cell: Element): number {
  const bar = cell.querySelector('.progress-cell');
  if (!bar) return PROGRESS_GAP;
  const style = getComputedStyle(bar);
  return parseFloat(style.columnGap) || parseFloat(style.gap) || PROGRESS_GAP;
}

// CSS is the authority on breakpoint visibility. Never measure a hidden
// header: its zero-width cells would overwrite a saved width with the minimum.
export function renderedColumns(table: HTMLTableElement): ColumnKey[] {
  return [...table.querySelectorAll<HTMLElement>('thead th[data-col]')]
    .filter((header) => header.offsetWidth > 0)
    .map((header) => header.dataset.col)
    .filter(isColumnKey);
}

/**
 * The width that shows a column's header and every value in it, measured from
 * the rendered table. Header and body are fitted with their own extras (the
 * header also holds the resize handle) and the wider wins. The arithmetic is
 * `fitFromMeasures`'s; this only reads the DOM.
 */
export function fitColumn(table: HTMLTableElement, key: ColumnKey): number | undefined {
  const th = table.querySelector<HTMLTableCellElement>(`th[data-col="${key}"]`);
  if (!th?.parentElement || !th.offsetWidth) return undefined;
  const index = Array.prototype.indexOf.call(th.parentElement.children, th);

  let fitted = fitFromMeasures([], 0, key);
  const label = th.querySelector('.col-label');
  if (label) {
    const handle = th.querySelector('.col-resizer')?.getBoundingClientRect().width || HANDLE_FALLBACK;
    fitted = fitFromMeasures([contentWidth(label)], horizontalPadding(th) + SLACK + handle, key);
  }

  const body: number[] = [];
  let bodyExtra = SLACK;
  let padded = false;
  for (const row of table.tBodies[0]?.rows ?? []) {
    const cell = row.cells[index];
    if (!cell) continue;
    if (!padded) {
      bodyExtra += horizontalPadding(cell);
      padded = true;
    }
    if (key === 'progress') {
      const text = cell.querySelector('.progress-cell .num');
      if (text) body.push(contentWidth(text) + PROGRESS_BAR_MIN + progressGap(cell));
    } else if (key === 'name') {
      body.push(nameLineWidth(cell));
    } else {
      body.push(contentWidth(cell));
    }
  }
  if (body.length > 0) fitted = Math.max(fitted, fitFromMeasures(body, bodyExtra, key));
  return fitted;
}
