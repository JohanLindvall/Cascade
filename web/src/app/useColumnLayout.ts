// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatest } from '../hooks';
import {
  COLUMN_WIDTHS_KEY,
  defaultColumnState,
  readColumnState,
  writeColumnState,
  type ColumnState,
} from '../columnWidthStore';
import { clampWidth, type ColumnKey, type ColumnWidths } from '../columnWidths';
import { moveColumn as moveInLayout, toggleColumn as toggleInLayout, type ColumnLayout } from '../columnLayout';

/**
 * The table's column widths, order and visibility, kept in this browser. A
 * drag changes them many times a second, so the write is debounced like the
 * preferences' and flushed when the page goes away; another tab's change
 * arrives as a storage event.
 */
export function useColumnLayout(): {
  widths: ColumnWidths;
  layout: ColumnLayout;
  setWidth: (key: ColumnKey, px: number) => void;
  resetWidth: (key: ColumnKey) => void;
  resetAllWidths: () => void;
  moveColumn: (key: ColumnKey, dir: -1 | 1) => void;
  toggleColumn: (key: ColumnKey) => void;
  resetLayout: () => void;
} {
  const [state, setState] = useState<ColumnState>(readColumnState);
  // What storage is known to hold, so a value that came from storage (or was
  // already written) is not written back.
  const saved = useRef(JSON.stringify(state));
  const latest = useLatest(state);

  const setWidth = useCallback((key: ColumnKey, px: number) => {
    setState((prev) => ({ ...prev, widths: { ...prev.widths, [key]: clampWidth(px, key) } }));
  }, []);

  const resetWidth = useCallback((key: ColumnKey) => {
    setState((prev) => {
      if (!(key in prev.widths)) return prev;
      const widths = { ...prev.widths };
      delete widths[key];
      return { ...prev, widths };
    });
  }, []);

  const resetAllWidths = useCallback(() => {
    setState((prev) => (Object.keys(prev.widths).length === 0 ? prev : { ...prev, widths: {} }));
  }, []);

  const moveColumn = useCallback((key: ColumnKey, dir: -1 | 1) => {
    setState((prev) => {
      const layout = moveInLayout(prev.layout, key, dir);
      return JSON.stringify(layout) === JSON.stringify(prev.layout) ? prev : { ...prev, layout };
    });
  }, []);

  const toggleColumn = useCallback((key: ColumnKey) => {
    setState((prev) => {
      const layout = toggleInLayout(prev.layout, key);
      return JSON.stringify(layout) === JSON.stringify(prev.layout) ? prev : { ...prev, layout };
    });
  }, []);

  const resetLayout = useCallback(() => {
    setState(defaultColumnState());
  }, []);

  const timer = useRef<number | undefined>(undefined);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const json = JSON.stringify(latest.current);
    if (json === saved.current) return;
    saved.current = json;
    writeColumnState(latest.current);
  }, [latest]);

  useEffect(() => {
    if (JSON.stringify(state) === saved.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 400);
  }, [state, flush]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // A null key is storage.clear().
      if (e.key !== null && e.key !== COLUMN_WIDTHS_KEY) return;
      const next = readColumnState();
      saved.current = JSON.stringify(next);
      window.clearTimeout(timer.current);
      timer.current = undefined;
      setState(next);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', flush);
      // A change made just before unmounting must not be lost with the timer.
      flush();
    };
  }, [flush]);

  return {
    widths: state.widths,
    layout: state.layout,
    setWidth,
    resetWidth,
    resetAllWidths,
    moveColumn,
    toggleColumn,
    resetLayout,
  };
}
