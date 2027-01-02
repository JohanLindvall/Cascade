// SPDX-License-Identifier: MIT

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { isCustom, layoutVars, visibleColumns, type ColumnLayout } from '../columnLayout';
import {
  MIN_WIDTH,
  columnVar,
  isColumnKey,
  keyDelta,
  nameMinimum,
  splitWidths,
  widthBounds,
  widthVars,
  type ColumnKey,
  type ColumnWidths,
  type Side,
} from '../columnWidths';
import { bytes, rate } from '../format';
import type { SelectMods } from '../selection';
import type { SortKey, SortState } from '../sort';
import type { Torrent } from '../types';
import { StatusPill, TorrentProgress, TorrentTags, definition, etaText, messageOf, type ColumnDefinition } from './columns';
import { fitColumn } from './fitColumn';
import { IconDown } from './icons';
import { EmptyState } from './ui';

export { SORT_OPTIONS } from './columns';

/** Checkbox that selects one row, shared by the table and the card. */
function RowCheck({
  torrent,
  checked,
  onSelect,
}: {
  torrent: Torrent;
  checked: boolean;
  onSelect: (hash: string, mods: SelectMods) => void;
}) {
  return (
    <input
      className="check"
      type="checkbox"
      checked={checked}
      onClick={(event) => event.stopPropagation()}
      onChange={() => onSelect(torrent.hash, { ctrl: true, shift: false })}
      aria-label={`Select ${torrent.name || torrent.hash}`}
    />
  );
}

/** What one row or card is handed. The callbacks must be stable, or every row redraws on every update. */
interface RowProps {
  torrent: Torrent;
  selected: boolean;
  focused: boolean;
  onSelect: (hash: string, mods: SelectMods) => void;
  onContextMenu: (hash: string, event: MouseEvent) => void;
}

interface TorrentTableProps {
  /** Render as stacked cards instead of a table (narrow viewports). */
  compact?: boolean;
  torrents: Torrent[];
  selected: ReadonlySet<string>;
  focused: string | null;
  sort: SortState;
  onSort: (key: SortKey) => void;
  onSelect: RowProps['onSelect'];
  onSelectAll: (checked: boolean) => void;
  onContextMenu: RowProps['onContextMenu'];
  /** What to say when there are no rows: still loading, nothing added, or nothing matching. */
  empty: { title: string; hint?: string };
  /** Stored column widths in px; a column without one keeps the stylesheet's default. */
  widths: ColumnWidths;
  onResizeColumn: (key: ColumnKey, px: number, partner?: Side) => void;
  onResetColumn: (key: ColumnKey) => void;
  /** Which columns show, and in what order. */
  layout: ColumnLayout;
  /** The header's context menu: `column` is null off any column header (the check box, empty space). */
  onColumnMenu: (column: ColumnKey | null, x: number, y: number) => void;
}

/**
 * Some browsers end a drag with a click on the header under the pointer, which
 * would sort by the column just resized. Only one drag runs at a time, so one
 * flag, cleared on the next tick, covers it.
 */
let swallowSortClick = false;

/** The table owns the custom properties the widths ride on. */
function tableOf(element: Element): HTMLTableElement | null {
  return element.closest('table');
}

/** The column's current drawn width, which is what a resize starts from. */
function drawnWidth(element: Element): number {
  return element.closest('th')?.getBoundingClientRect().width ?? MIN_WIDTH;
}

/** The next column that is showing: a divider trades width with it. Some drop out at narrow widths. */
function neighbourOf(th: HTMLElement): { element: HTMLElement; key: ColumnKey } | null {
  for (let element = th.nextElementSibling; element; element = element.nextElementSibling) {
    if (!(element instanceof HTMLElement) || getComputedStyle(element).display === 'none') continue;
    const key = element.dataset.col;
    return isColumnKey(key) ? { element, key } : null;
  }
  return null;
}

/** The last column showing has nothing on its right to trade with, so its handle is hidden. */
function markLastColumn(table: HTMLTableElement): void {
  const headers = [...table.querySelectorAll<HTMLElement>('thead th')];
  const last = headers.filter((th) => getComputedStyle(th).display !== 'none').at(-1);
  for (const th of headers) th.toggleAttribute('data-last', th === last);
}

/**
 * The handle on a column's right edge, a divider with the column after it:
 * dragging it right makes this column wider and that one narrower, so the line
 * follows the pointer and the table keeps its width. Name stretches unless
 * the table already scrolls, in which case its minimum has to move with the
 * divider. During a drag the widths go straight onto the table's custom
 * properties to avoid re-rendering the page on every pointer move. Only
 * commit the widths on release.
 */
function ColumnResizer({
  columnKey,
  label,
  width,
  onResize,
  onReset,
}: {
  columnKey: ColumnKey;
  label: string;
  width: number | undefined;
  onResize: (key: ColumnKey, px: number, partner?: Side) => void;
  onReset: (key: ColumnKey) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const { min: widthMin, max: widthMax } = widthBounds(columnKey);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    left: Side;
    right: Side;
    previous: Array<[string, string]>;
    moved: boolean;
    stop: () => void;
  } | null>(null);

  // aria-valuenow is the drawn width, which only the layout knows (the default
  // comes from the stylesheet), so it is set on the element instead of rendered.
  const syncValue = () => {
    const element = ref.current;
    if (!element) return;
    const px = Math.round(drawnWidth(element));
    if (!px) return;
    element.setAttribute('aria-valuenow', String(px));
    element.setAttribute('aria-valuemax', String(Math.max(widthMax, px)));
  };
  // The drawn width can change when a neighbour changes or a breakpoint
  // passes, even if this column's stored width stays the same.
  useLayoutEffect(() => {
    const th = ref.current?.closest('th');
    if (!th) return;
    const observer = new ResizeObserver(syncValue);
    observer.observe(th);
    return () => observer.disconnect();
  }, [widthMax]);

  /** Both sides of the divider as drawn now, or null with nothing to trade with. */
  const sides = (element: Element): { left: Side; right: Side } | null => {
    const th = element.closest('th');
    const next = th && neighbourOf(th);
    if (!th || !next) return null;
    const wrap = th.closest('.table-wrap');
    const atMinimum = columnKey === 'name' && !!wrap && wrap.scrollWidth > wrap.clientWidth;
    return {
      left: { key: columnKey, width: th.getBoundingClientRect().width, atMinimum },
      right: { key: next.key, width: next.element.getBoundingClientRect().width },
    };
  };

  const leftWidth = (left: Side, px: number) => left.key === 'name' ? nameMinimum(px, left, width) : px;

  const paint = (table: HTMLTableElement, moved: { left: number; right: number }, left: Side, right: Side) => {
    table.style.setProperty(columnVar(right.key), `${moved.right}px`);
    table.style.setProperty(columnVar(left.key), `${leftWidth(left, moved.left)}px`);
  };

  const commit = (moved: { left: number; right: number }, left: Side, right: Side) => {
    if (moved.right === Math.round(right.width)) return;
    if (left.key === 'name') {
      onResize('name', leftWidth(left, moved.left), { key: right.key, width: moved.right });
    } else {
      onResize(right.key, moved.right);
      onResize(left.key, moved.left);
    }
  };

  const endDrag = (restore: boolean) => {
    const state = drag.current;
    const element = ref.current;
    if (!state) return;
    drag.current = null;
    state.stop();
    const table = element && tableOf(element);
    if (restore && table) {
      for (const [name, value] of state.previous) {
        if (value) table.style.setProperty(name, value);
        else table.style.removeProperty(name);
      }
    }
    if (element?.hasPointerCapture(state.pointerId)) element.releasePointerCapture(state.pointerId);
    if (state.moved) {
      swallowSortClick = true;
      window.setTimeout(() => {
        swallowSortClick = false;
      }, 0);
    }
  };
  // A resizer unmounted mid-drag (the layout went compact) must not leave a listener behind.
  useEffect(() => () => drag.current?.stop(), []);

  const onPointerDown = (event: ReactPointerEvent<HTMLSpanElement>) => {
    event.stopPropagation();
    if (event.button !== 0 || !event.isPrimary || drag.current) return;
    const element = event.currentTarget;
    const table = tableOf(element);
    const both = sides(element);
    if (!table || !both) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    const cancelOnEscape = (key: KeyboardEvent) => {
      if (key.key !== 'Escape') return;
      key.preventDefault();
      key.stopPropagation();
      endDrag(true);
    };
    document.addEventListener('keydown', cancelOnEscape, true);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      ...both,
      previous: [both.left.key, both.right.key].map((key): [string, string] => [
        columnVar(key),
        table.style.getPropertyValue(columnVar(key)),
      ]),
      moved: false,
      stop: () => document.removeEventListener('keydown', cancelOnEscape, true),
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const state = drag.current;
    const table = tableOf(event.currentTarget);
    if (!state || !table || event.pointerId !== state.pointerId) return;
    const moved = splitWidths(event.clientX - state.startX, state.left, state.right);
    if (moved.right !== Math.round(state.right.width)) state.moved = true;
    paint(table, moved, state.left, state.right);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const state = drag.current;
    if (!state || event.pointerId !== state.pointerId) return;
    event.stopPropagation();
    const moved = splitWidths(event.clientX - state.startX, state.left, state.right);
    const changed = moved.right !== Math.round(state.right.width);
    endDrag(!changed);
    if (changed) commit(moved, state.left, state.right);
  };

  // A capture lost without a pointerup (the browser took the gesture) is a cancel;
  // after pointerup the drag is already gone and this does nothing.
  const onCancel = () => endDrag(true);

  /** Always keep the measured minimum, even when an earlier fit already supplied it. */
  const fit = (element: Element) => {
    const table = tableOf(element);
    if (!table) return;
    const px = fitColumn(table, columnKey);
    if (px !== undefined) onResize(columnKey, px);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLSpanElement>) => {
    // Nothing typed here may reach the header's sort key or the app's shortcuts.
    event.stopPropagation();
    const element = event.currentTarget;
    const delta = keyDelta(event.key, event.shiftKey);
    if (delta !== null) {
      event.preventDefault();
      const both = sides(element);
      if (both) commit(splitWidths(delta, both.left, both.right), both.left, both.right);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      fit(element);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onReset(columnKey);
    }
  };

  const onDoubleClick = (event: MouseEvent<HTMLSpanElement>) => {
    event.stopPropagation();
    event.preventDefault();
    if (event.shiftKey) return onReset(columnKey);
    fit(event.currentTarget);
  };

  return (
    <span
      ref={ref}
      className="col-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column`}
      aria-valuemin={widthMin}
      aria-valuemax={widthMax}
      tabIndex={0}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onCancel}
      onLostPointerCapture={onCancel}
      onKeyDown={onKeyDown}
      onFocus={syncValue}
      onPointerEnter={syncValue}
    />
  );
}

/**
 * The torrent list: a table, or stacked cards on a narrow viewport. The state
 * streams in up to ten times a second, but a torrent that did not change keeps
 * its object (see stream.ts), so each row is memoized on it and only the
 * torrents that moved are drawn again.
 */
export function TorrentTable({
  compact,
  torrents,
  selected,
  focused,
  sort,
  onSort,
  onSelect,
  onSelectAll,
  onContextMenu,
  empty,
  widths,
  onResizeColumn,
  onResetColumn,
  layout,
  onColumnMenu,
}: TorrentTableProps) {
  // Before the early returns: a hook may not follow them.
  const tableStyle = useMemo(() => ({ ...widthVars(widths), ...layoutVars(layout) }), [widths, layout]);
  // Stable between updates of the state, so the memoized rows are not redrawn by it.
  const columns = useMemo(() => visibleColumns(layout).map(definition), [layout]);
  const tableRef = useRef<HTMLTableElement>(null);
  const hasTable = !compact && torrents.length > 0;
  // Which columns show changes only with the window's width (the breakpoints in styles.css).
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const mark = () => markLastColumn(table);
    mark();
    window.addEventListener('resize', mark);
    return () => window.removeEventListener('resize', mark);
  }, [hasTable, layout]);

  if (torrents.length === 0) {
    return (
      <div className="table-wrap">
        <EmptyState glyph={<IconDown size={26} />} title={empty.title}>
          {empty.hint}
        </EmptyState>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="table-wrap">
        <div className="card-list">
          {torrents.map((torrent) => (
            <TorrentCard
              key={torrent.hash}
              torrent={torrent}
              selected={selected.has(torrent.hash)}
              focused={focused === torrent.hash}
              onSelect={onSelect}
              onContextMenu={onContextMenu}
            />
          ))}
        </div>
      </div>
    );
  }

  const onHeaderMenu = (event: MouseEvent<HTMLTableSectionElement>) => {
    event.preventDefault();
    const th = event.target instanceof Element ? event.target.closest<HTMLElement>('th[data-col]') : null;
    const key = th?.dataset.col;
    // A menu opened from the keyboard (a browser that still sends the event) has no pointer: use the header.
    const box = th?.getBoundingClientRect();
    const keyboard = event.clientX === 0 && event.clientY === 0 && box;
    onColumnMenu(isColumnKey(key) ? key : null, keyboard ? box.left : event.clientX, keyboard ? box.bottom : event.clientY);
  };

  const allSelected = torrents.every((t) => selected.has(t.hash));
  const someSelected = !allSelected && torrents.some((t) => selected.has(t.hash));

  return (
    <div className="table-wrap">
      <table ref={tableRef} className="torrents" data-custom={isCustom(layout) ? '' : undefined} style={tableStyle}>
        <thead onContextMenu={onHeaderMenu}>
          <tr>
            <th className="col-check">
              <input
                className="check"
                type="checkbox"
                checked={allSelected}
                ref={(element) => {
                  if (element) element.indeterminate = someSelected;
                }}
                onChange={(event) => onSelectAll(event.target.checked)}
                aria-label="Select all"
              />
            </th>
            {columns.map((column) => {
              const sorted = sort.key === column.key;
              return (
                <th
                  key={column.key}
                  className={`${column.className} ${sorted ? 'sorted' : ''}`}
                  aria-sort={sorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  data-col={column.key}
                  onClick={() => {
                    if (!swallowSortClick) onSort(column.key);
                  }}
                  // Sorting is an action, so the headers take the keyboard too.
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSort(column.key);
                    } else if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
                      // Claimed here: the app's own menu key opens the focused row's menu.
                      event.preventDefault();
                      const box = event.currentTarget.getBoundingClientRect();
                      onColumnMenu(column.key, box.left + Math.min(box.width / 3, 40), box.bottom);
                    }
                  }}
                >
                  <span className="col-label">
                    {column.label}
                    {sorted && <span className="arrow">{sort.dir === 'asc' ? '▲' : '▼'}</span>}
                  </span>
                  <ColumnResizer
                    columnKey={column.key}
                    label={column.label}
                    width={widths[column.key]}
                    onResize={onResizeColumn}
                    onReset={onResetColumn}
                  />
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {torrents.map((torrent) => (
            <TorrentRow
              key={torrent.hash}
              torrent={torrent}
              selected={selected.has(torrent.hash)}
              focused={focused === torrent.hash}
              onSelect={onSelect}
              onContextMenu={onContextMenu}
              columns={columns}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TorrentRow = memo(function TorrentRow({
  torrent,
  selected,
  focused,
  onSelect,
  onContextMenu,
  columns,
}: RowProps & { columns: readonly ColumnDefinition[] }) {  return (
    <tr
      data-hash={torrent.hash}
      className={[selected && 'selected', focused && 'focused'].filter(Boolean).join(' ')}
      onClick={(event) => onSelect(torrent.hash, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey })}
      onContextMenu={(event) => onContextMenu(torrent.hash, event)}
    >
      {/* The cell around the box is inert: a near-miss while
          multi-selecting must not collapse the selection to one row. */}
      <td className="col-check" onClick={(event) => event.stopPropagation()}>
        <RowCheck torrent={torrent} checked={selected} onSelect={onSelect} />
      </td>
      {columns.map((column) => (
        <td
          key={column.key}
          className={[column.numeric && 'num', column.className, column.cellClassName?.(torrent)].filter(Boolean).join(' ')}
        >
          {column.cell(torrent)}
        </td>
      ))}
    </tr>
  );
});

/**
 * One torrent as a stacked card. Touch has no hover or right-click, so the
 * whole card is the tap target and a long press stands in for the context menu.
 */
const TorrentCard = memo(function TorrentCard({ torrent, selected, focused, onSelect, onContextMenu }: RowProps) {
  const press = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(press.current), []);
  // Whether the long press already opened the menu; the synthesized click that
  // follows touchend must then be swallowed, or it instantly closes the menu
  // and selects the card underneath it.
  const pressFired = useRef(false);
  const pressStart = useRef({ x: 0, y: 0 });
  const message = messageOf(torrent);

  const startPress = (event: ReactTouchEvent) => {
    window.clearTimeout(press.current);
    if (event.touches.length !== 1 || (event.target instanceof Element && event.target.closest('input, button'))) return;
    const touch = event.touches[0];
    pressFired.current = false;
    pressStart.current = { x: touch.clientX, y: touch.clientY };
    press.current = window.setTimeout(() => {
      pressFired.current = true;
      onContextMenu(torrent.hash, {
        preventDefault: () => {},
        clientX: touch.clientX,
        clientY: touch.clientY,
      } as MouseEvent);
    }, 500);
  };
  const cancelPress = () => {
    window.clearTimeout(press.current);
    pressFired.current = false;
  };
  // A held finger trembles a few pixels; only real travel is a scroll. Any
  // movement at all used to cancel, which made the menu a lottery.
  const movePress = (event: ReactTouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return cancelPress();
    const dx = touch.clientX - pressStart.current.x;
    const dy = touch.clientY - pressStart.current.y;
    if (dx * dx + dy * dy > 10 * 10) cancelPress();
  };
  const endPress = (event: ReactTouchEvent) => {
    window.clearTimeout(press.current);
    if (pressFired.current) event.preventDefault();
  };

  return (
    <article
      className={['torrent-card', selected && 'selected', focused && 'focused'].filter(Boolean).join(' ')}
      data-hash={torrent.hash}
      onClick={(event) => {
        if (pressFired.current) {
          // Belt to the preventDefault braces: some browsers fire the click anyway.
          pressFired.current = false;
          return;
        }
        onSelect(torrent.hash, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey });
      }}
      onContextMenu={(event) => onContextMenu(torrent.hash, event)}
      onTouchStart={startPress}
      onTouchEnd={endPress}
      onTouchMove={movePress}
      onTouchCancel={cancelPress}
    >
      <div className="card-top">
        <RowCheck torrent={torrent} checked={selected} onSelect={onSelect} />
        <span className="card-name" title={torrent.name}>
          {torrent.name || torrent.hash}
        </span>
        <StatusPill torrent={torrent} />
      </div>

      <TorrentProgress torrent={torrent} />

      <div className="card-stats num">
        <span>{bytes(torrent.size)}</span>
        <span className={torrent.downRate ? 'rate-num down' : 'rate-num zero'}>↓ {rate(torrent.downRate)}</span>
        <span className={torrent.upRate ? 'rate-num up' : 'rate-num zero'}>↑ {rate(torrent.upRate)}</span>
        <span>{torrent.peersConnected} peers</span>
        <span>ratio {torrent.ratio.toFixed(2)}</span>
        {torrent.progress < 1 && <span>{etaText(torrent)}</span>}
      </div>

      {(torrent.label || torrent.throttle || message) && (
        <div className="card-tags">
          <TorrentTags torrent={torrent} />
          {message && (
            <span className="card-message" title={message}>
              {message}
            </span>
          )}
        </div>
      )}
    </article>
  );
});
