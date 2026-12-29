// SPDX-License-Identifier: MIT

import { COLUMN_LABELS, type ColumnLayout } from '../columnLayout.ts';
import type { ColumnKey, ColumnWidths } from '../columnWidths.ts';
import { IconDown, IconRefresh, IconUp } from './icons';
import { ContextMenu, MenuGroup, MenuItem } from './menu';

/** What the header menu can do; each acts on the column it is handed. */
export interface ColumnMenuActions {
  sort(key: ColumnKey, dir: 'asc' | 'desc'): void;
  fit(key: ColumnKey): void;
  fitAll(): void;
  resetWidth(key: ColumnKey): void;
  resetAllWidths(): void;
  move(key: ColumnKey, dir: -1 | 1): void;
  toggle(key: ColumnKey): void;
  resetLayout(): void;
}

/**
 * The menu a right-click (or long-press) on the table header opens: what can
 * be done to the column under the pointer, then the table's columns as a
 * whole. `column` is null on the check-box header and on empty header space.
 */
export function ColumnMenu({
  x,
  y,
  column,
  shown,
  layout,
  widths,
  actions,
  onClose,
}: {
  x: number;
  y: number;
  column: ColumnKey | null;
  shown: readonly ColumnKey[];
  layout: ColumnLayout;
  widths: ColumnWidths;
  actions: ColumnMenuActions;
  onClose: () => void;
}) {
  // Every item but a toggle closes the menu first, then acts; a toggle stays
  // open so several columns can be switched in one visit.
  const pick = (act: () => void) => () => {
    onClose();
    act();
  };
  // Index 0 is Name, which never moves, so the first movable column is at 1.
  const index = column === null ? -1 : shown.indexOf(column);
  const display: ColumnKey[] = ['name', ...layout.order];
  return (
    <ContextMenu x={x} y={y} label="Column actions" onClose={onClose}>
      {column !== null && (
        <>
          <MenuGroup heading={COLUMN_LABELS[column]}>
            <MenuItem
              icon={<IconUp size={13} />}
              label="Sort ascending"
              onClick={pick(() => actions.sort(column, 'asc'))}
            />
            <MenuItem
              icon={<IconDown size={13} />}
              label="Sort descending"
              onClick={pick(() => actions.sort(column, 'desc'))}
            />
            <MenuItem label="Auto-size column" disabled={index < 0} onClick={pick(() => actions.fit(column))} />
            <MenuItem
              label="Reset width"
              disabled={widths[column] === undefined}
              title={widths[column] === undefined ? 'No custom width' : undefined}
              onClick={pick(() => actions.resetWidth(column))}
            />
            {column !== 'name' && (
              <>
                <MenuItem
                  label="Move left"
                  disabled={index <= 1}
                  onClick={pick(() => actions.move(column, -1))}
                />
                <MenuItem
                  label="Move right"
                  disabled={index < 1 || index >= shown.length - 1}
                  onClick={pick(() => actions.move(column, 1))}
                />
                <MenuItem label="Hide column" disabled={index < 0} onClick={pick(() => actions.toggle(column))} />
              </>
            )}
          </MenuGroup>
          <hr />
        </>
      )}
      <MenuGroup heading="Columns">
        {display.map((key) => (
          <MenuItem
            key={key}
            label={COLUMN_LABELS[key]}
            toggled={key === 'name' || !layout.hidden.includes(key)}
            disabled={key === 'name'}
            title={key === 'name' ? 'Name is always shown' : undefined}
            onClick={() => actions.toggle(key)}
          />
        ))}
      </MenuGroup>
      <hr />
      <MenuItem label="Auto-size all columns" onClick={pick(() => actions.fitAll())} />
      <MenuItem
        label="Reset all widths"
        disabled={Object.keys(widths).length === 0}
        onClick={pick(() => actions.resetAllWidths())}
      />
      <MenuItem icon={<IconRefresh size={13} />} label="Reset columns" onClick={pick(() => actions.resetLayout())} />
    </ContextMenu>
  );
}
