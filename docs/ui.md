# Using Cascade

[Live demo](https://johanlindvall.github.io/Cascade/) · [Configuration](README.md#configuration) ·
[Keyboard shortcuts](#keyboard-shortcuts) · [Managing files](#managing-files) ·
[Mobile layout](#on-small-screens)

## Add and find torrents

Open **Add torrent** to select a `.torrent` file, paste a magnet link or enter a torrent URL.
Choose a label and a destination inside the container. The dialog keeps failed items for
retry. Dropping files or links on the main window adds and starts them immediately.

<details>
<summary>Screenshots of adding torrents</summary>

![Add torrent dialog](screenshot-add.png)

![Drop target](screenshot-drop.png)

![Drop confirmation](screenshot-drop-burst.png)

</details>

Press `/` to search. Each word can match a different field, in any order. For example,
`forest 1080` matches `Forest.Walk.1080p`. Search covers names, hashes, file paths,
trackers, labels, download directories, status, throttle groups and messages. Narrow
results further with the sidebar. The list indicates when the server is still indexing
files and trackers or retrying failed reads.

Select a torrent to inspect its files, peers and trackers. Set file priorities to **Skip**,
**Normal** or **High**. Expand a peer for connection details or a tracker for announce
timings and scrape counts. Add HTTP, HTTPS or UDP announce URLs in the Trackers tab.

<details>
<summary>Screenshots of torrent details</summary>

![Files and priorities](screenshot-files.png)

![Peer connections](screenshot-peers.png)

![Tracker details](screenshot-trackers.png)

</details>

## Selecting torrents

A selection survives filtering. Actions apply only to visible rows. For example, with
`2 selected +1 hidden`, removing the selection affects just the two visible torrents.
The confirmation dialog lists the affected torrents.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus search; `Esc` in search clears it |
| `n` | Open Add torrent |
| `↑` / `↓`, `Home` / `End` | Move through torrents; hold `Shift` to extend the selection |
| `Ctrl/⌘` + click | Toggle a torrent in the selection |
| `Shift` + click | Select a range; add `Ctrl/⌘` to keep the previous selection too |
| `Ctrl/⌘` + `A` | Select all visible torrents |
| `Delete` or `⌘⌫` | Remove selected torrents, after confirmation |
| `Shift` + `Delete` | Remove selected torrents **and their data**, after confirmation |
| Menu key or `Shift` + `F10` | Open the torrent's context menu |
| `Esc` | Close the current menu, dialog or drawer, then clear the selection |

Use the arrow keys to switch detail tabs and `↑` or `↓` on the detail pane's divider to resize it.

## Table columns

Click a header or focus it and press `Enter` to sort. Right-click a header or press
`Shift` + `F10` on it to move, size, hide or show columns. **Seeds** and **Priority** start hidden.
Name always comes first.

- Drag a divider or focus it and press `←` or `→`. Hold `Shift` for larger steps.
  The next visible column gives up or gains the same amount of space.
- Double-click a divider or press `Enter` to fit the column. Fitting Name sets a minimum
  width for names and labels. **Auto-size all columns** preserves widths for hidden columns.
- Press `Delete` on a divider or `Shift` + double-click to reset its width. Resetting Name
  restores its neighbour's previous width unless you resized it separately.

The automatic layout hides columns as the window narrows. Once you change which columns
are visible, the table scrolls sideways to keep them available. **Reset columns** restores
the automatic layout. The browser remembers column order, visibility and widths.
Cascade saves the theme, sort order, refresh interval and detail pane height on the server.

## Managing files

### Moving and rechecking data

**Change directory** changes where rtorrent looks for data. You must move the files yourself.

1. Wait for a magnet to finish fetching metadata. Choose **Change directory** and enter
   the destination parent directory inside the container. Cascade stops torrents whose
   paths change. Torrents already there stay as they are.
2. Move the single file or the entire multi-file folder to the destination. Keep the
   folder name. For example, moving `/downloads/Collection` to `/archive/Collection`
   means entering `/archive` in the dialog.
3. Choose **Recheck & restart** to verify the data and resume, or **Force recheck**
   to inspect the result while the torrent stays stopped.

For automatic moves, mount a writable destination and set `RT_COMPLETED_DIR`. The move
keeps the on-disk name and refuses to overwrite an existing destination. Failed moves
leave the source in place. Only downloads that rtorrent finishes trigger a move.
Adding a torrent whose files already pass the initial hash check leaves them in place.

### File names

The Files tab shows **on disk as** when a stored name differs from the torrent metadata.
The image shortens names over 255 bytes at a character boundary, preserves the extension
and adds a hash suffix to distinguish similar names.

- `RT_USE_SANITIZED_NAME` controls which name the list shows. File uploads reject a slash
  in a torrent name. Other input methods use rtorrent's handling.
- `RT_ALLOW_LEGACY_UTF8` determines whether rtorrent uses the UTF-8 fields of torrents
  that also contain names in another encoding. Choose this before adding them. If you
  change it, compare the expected and actual names before rechecking existing data.
- rtorrent reads these settings when loading torrents, including the saved session at
  startup. Live changes apply to newly added torrents. See [Storage](README.md#storage)
  for backend requirements.

XML-RPC cannot represent every filename. Where available, Cascade reads the original
bytes and displays invalid UTF-8 as `�`. Other backends can return a substitute name.
If rtorrent cannot report a folder reliably, a directory change or deletion can fail.
Check the on-disk names and the backend version before retrying.

### Removing data

**Remove** keeps the files. **Remove + delete data** deletes files only under
`RT_DOWNLOAD_DIR`, `RT_COMPLETED_DIR` or additional `CASCADE_DELETE_ROOTS`.
The roots themselves are protected. If Cascade cannot identify the data safely it refuses
the operation before removing the torrent. Set `CASCADE_ALLOW_DATA_DELETE=0` to disable
the delete-data action. Review [raw RPC access](../SECURITY.md#what-cascade-protects-and-what-it-does-not)
separately.

## Settings and speed limits

Use **Settings → Backend** to check the running rtorrent version. Greyed-out controls
are unavailable or read-only. Save persistent rtorrent limits in the
[container configuration](README.md#configuration).

Rate fields accept `500k`, `2M`, `1.5 MiB/s` and `800 B/s`. A bare number is KiB/s.
An empty field means unlimited. Global and group limits round up to whole KiB/s.
To limit individual torrents, create a throttle group and assign it from the torrent menu.
Deleting a group clears its limits and removes it from the UI.

**Settings → Interface** controls the refresh interval from 100 ms to one minute.
The server reads the list once per interval for all tabs and stops when no clients are
watching. Increase the interval for large libraries.

<details>
<summary>Screenshots of settings and tools</summary>

![Settings](screenshot-settings.png)

![Throttle groups](screenshot-throttles.png)

![API console](screenshot-console.png)

</details>

## Logs and tracker privacy

The log uses local time. Under **Verbosity**, `RT_LOG_LEVEL` scopes are fixed. Enable
extra scopes for immediate logging. Cascade remembers them across restarts. To stop
logging a scope, switch it off and restart the container.

The UI masks tracker passkeys and credentials in URLs, messages and log lines.
Copied magnets omit trackers. The [API](api.md) can return unmasked values.
Remove secrets before sharing logs or responses.

## Themes and badges

Choose **System**, **Light**, **Dark**, **Retro 8-bit** or **Black Metal** in the header.
Transfer totals earn sharing badges and levels across restarts. Set `CASCADE_GAMIFY=0`
to disable progress, badges and celebrations.

<details>
<summary>Screenshots of themes and sharing progress</summary>

![Theme picker](screenshot-theme-menu.png)

![Light theme](screenshot-light.png)

![Sharing progress](screenshot-progress.png)

![Retro theme](screenshot-retro.png)

![Retro progress](screenshot-retro-progress.png)

![Black Metal theme](screenshot-blackmetal.png)

![Black Metal progress](screenshot-blackmetal-grimoire.png)

</details>

## On small screens

At 720 px and below, the table turns into cards. Tap a card for details or its checkbox
for bulk selection. Long-press for actions. The toolbar has a sort menu and the filter
drawer holds settings, throttles and the console. Press `Esc` to close the drawer or
details sheet. Live updates pause when the tab is in the background.

<p>
  <img src="screenshot-mobile.png" alt="Mobile layout" width="290">
  <img src="screenshot-mobile-drawer.png" alt="Filter drawer" width="290">
</p>
