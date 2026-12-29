// SPDX-License-Identifier: MIT

import type { ReactNode } from 'react';
import { COLUMN_CLASS, COLUMN_LABELS } from '../columnLayout';
import { COLUMN_KEYS, type ColumnKey } from '../columnWidths';
import { TORRENT_PRIORITIES, bytes, duration, percent, priorityLabel, rate, relative } from '../format';
import { redactSecrets } from '../redact';
import type { SortKey } from '../sort';
import type { Torrent } from '../types';
import { useClock } from './clock';
import { ProgressBar, type BarVariant } from './ui';

/** Colour the ratio by how much the torrent has given back. */
function ratioTier(ratio: number): string {
  if (ratio >= 5) return 'gold';
  if (ratio >= 1) return 'good';
  if (ratio >= 0.5) return 'fair';
  return 'poor';
}

function barVariant(torrent: Torrent): BarVariant {
  if (torrent.status === 'error') return 'error';
  if (torrent.status === 'checking') return 'checking';
  if (torrent.progress >= 1) return 'done';
  if (torrent.status === 'stopped' || torrent.status === 'paused') return 'idle';
  return 'default';
}

/** The ETA as the list shows it: nothing to wait for once complete. */
export function etaText(torrent: Torrent): string {
  return torrent.progress >= 1 ? '—' : duration(torrent.eta);
}

/** The bar and its percentage, shared by the table row and the card. */
export function TorrentProgress({ torrent }: { torrent: Torrent }) {
  return (
    <div className="progress-cell">
      <ProgressBar
        value={torrent.progress}
        variant={barVariant(torrent)}
        striped={torrent.status === 'checking'}
        live={torrent.status === 'downloading' && torrent.progress < 1}
        label={`Progress of ${torrent.name || torrent.hash}`}
      />
      <span className="num">{percent(torrent.progress, torrent.progress >= 1 ? 0 : 1)}</span>
    </div>
  );
}

/** Label and throttle chips; the row adds the private flag, the card has no room. */
export function TorrentTags({ torrent, showPrivate }: { torrent: Torrent; showPrivate?: boolean }) {
  return (
    <>
      {torrent.label && <span className="tag accent">{torrent.label}</span>}
      {torrent.throttle && <span className="tag">⇅ {torrent.throttle}</span>}
      {showPrivate && torrent.isPrivate && <span className="tag">private</span>}
    </>
  );
}

/** A tracker or storage message, with any credential in it masked (see redact.ts). */
export function messageOf(torrent: Torrent): string {
  return redactSecrets(torrent.message);
}

/** When the torrent was added, relative to now: it moves with the clock, not the row. */
function Added({ at }: { at: number }) {
  useClock();
  return <>{relative(at)}</>;
}

export function StatusPill({ torrent }: { torrent: Torrent }) {
  const label =
    torrent.status === 'checking'
      ? `checking ${percent(torrent.hashing > 0 ? torrent.chunksDone / Math.max(1, torrent.chunksTotal) : 0, 0)}`
      : torrent.status;
  const live = torrent.status === 'downloading' || torrent.status === 'seeding';
  return (
    <span className={`pill ${torrent.status}`} title={messageOf(torrent) || undefined}>
      <span className={`dot ${live ? 'pulse' : ''}`} />
      {label}
    </span>
  );
}

export interface ColumnDefinition {
  key: ColumnKey;
  label: string;
  /** The header's classes: the column's own, plus `right` for a numeric one. */
  className: string;
  /** Numeric cells use the tabular figures (`num`). */
  numeric: boolean;
  cell(torrent: Torrent): ReactNode;
  /** Extra classes on the body cell that depend on the torrent. */
  cellClassName?(torrent: Torrent): string;
}

const RIGHT: ReadonlySet<ColumnKey> = new Set<ColumnKey>([
  'size',
  'peers',
  'seeds',
  'downRate',
  'upRate',
  'ratio',
  'eta',
  'addedAt',
]);

function define(
  key: ColumnKey,
  cell: ColumnDefinition['cell'],
  cellClassName?: ColumnDefinition['cellClassName'],
): ColumnDefinition {
  const numeric = RIGHT.has(key);
  return {
    key,
    label: COLUMN_LABELS[key],
    className: numeric ? `${COLUMN_CLASS[key]} right` : COLUMN_CLASS[key],
    numeric,
    cell,
    cellClassName,
  };
}

/**
 * Every column carries a class so styles.css can pin its width. Without that
 * the browser sizes columns from their content, and since most of these change
 * text on every poll ("2m 54s" becomes "2m 9s") the whole table shifts
 * sideways twice a second.
 */
const DEFINITIONS: Record<ColumnKey, ColumnDefinition> = {
  name: define('name', (torrent) => {
    const message = messageOf(torrent);
    return (
      <div className="name-cell">
        <div className="name-line">
          <span className="name-text" title={torrent.name}>
            {torrent.name || torrent.hash}
          </span>
          <TorrentTags torrent={torrent} showPrivate />
        </div>
        {message && (
          <div className="name-meta warn-text" title={message}>
            {message.slice(0, 120)}
          </div>
        )}
      </div>
    );
  }),
  size: define('size', (torrent) => bytes(torrent.size)),
  progress: define('progress', (torrent) => <TorrentProgress torrent={torrent} />),
  status: define('status', (torrent) => <StatusPill torrent={torrent} />),
  peers: define('peers', (torrent) => (
    <>
      <span className="dim">{torrent.peersConnected}</span>
      <span className="faint">/{torrent.peersNotConnected}</span>
    </>
  )),
  seeds: define('seeds', (torrent) => torrent.peersComplete),
  priority: define(
    'priority',
    (torrent) => priorityLabel(TORRENT_PRIORITIES, torrent.priority),
    () => 'dim',
  ),
  downRate: define(
    'downRate',
    (torrent) => rate(torrent.downRate),
    (torrent) => `rate-num ${torrent.downRate ? 'down' : 'zero'}`,
  ),
  upRate: define(
    'upRate',
    (torrent) => rate(torrent.upRate),
    (torrent) => `rate-num ${torrent.upRate ? 'up' : 'zero'}`,
  ),
  ratio: define(
    'ratio',
    (torrent) => torrent.ratio.toFixed(2),
    (torrent) => `ratio ${ratioTier(torrent.ratio)}`,
  ),
  eta: define('eta', etaText),
  addedAt: define(
    'addedAt',
    (torrent) => <Added at={torrent.addedAt} />,
    () => 'faint',
  ),
};

export function definition(key: ColumnKey): ColumnDefinition {
  return DEFINITIONS[key];
}

/** Sortable fields with labels, for the compact layout's sort dropdown. */
export const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  ...COLUMN_KEYS.map((key) => ({ key, label: DEFINITIONS[key].label })),
  { key: 'label', label: 'Label' },
];
