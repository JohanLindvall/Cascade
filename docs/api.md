# Cascade API

[Configuration](README.md#web-server) · [Security](../SECURITY.md) · [State stream](#the-state-stream) ·
[XML-RPC](#xml-rpc)

Use the same HTTP Basic credentials as the UI. Prefix the paths below with `WEB_BASE_PATH`
if configured. The health check always lives at `/healthz` and requires no credentials.
The following examples use the local Docker setup. Enter your password when curl prompts.

```bash
curl -u admin http://localhost:8080/api/state
```

**Keep API responses private.** They can contain tracker credentials that the UI masks.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/healthz` | Liveness (outside Basic auth and always available at the root, even with `WEB_BASE_PATH`) |
| `GET` | `/api/state` | Torrents, global status, throttle groups and the game, all at once |
| `GET` | `/api/stream` | The same state as server-sent events: a snapshot, then deltas ([below](#the-state-stream)) |
| `GET` | `/api/torrents?view=main` | Torrent list for an rtorrent view |
| `GET` | `/api/search?q=` | Matching torrent hashes, `pending`/`failed` counts and an optional `error`; repeat while indexing is pending |
| `GET` | `/api/status` | Global rates, limits, backend summary and policy on their own |
| `GET` | `/api/capabilities` | Backend version and supported feature map |
| `GET` | `/api/game` | Level, XP and badge progress, each badge with its unit |
| `GET`/`PATCH` | `/api/prefs` | UI preferences (theme, sort, layout, refresh interval) |
| `GET` | `/api/torrents/:hash/files` \| `/peers` \| `/trackers` | Per-torrent detail |
| `GET` | `/api/trackers` | Each torrent's main tracker host, by hash; `?hashes=` limits it to a comma-separated list |
| `POST` | `/api/torrents/upload` | Multipart: repeated `torrents` file fields, `urls`, `start`, `directory`, `label` |
| `POST` | `/api/torrents/url` | Add one magnet/URL as JSON |
| `POST` | `/api/torrents/:hash/action/:action` | `start`, `stop`, `pause`, `resume`, `recheck`, `recheck-restart`, `announce` |
| `POST` | `/api/torrents/action/:action` | Same, for a list of hashes |
| `PATCH` | `/api/torrents/:hash` | `priority` (0 off … 3 high), `label`, `throttle`, `directory`, `maxUploads`, `maxDownloads` |
| `POST` | `/api/torrents/remove` | Remove hashes, optionally `deleteData` |
| `DELETE` | `/api/torrents/:hash?deleteData=false` | Remove one torrent, optionally its data |
| `POST` | `/api/torrents/:hash/files/:index/priority` | `0` skip, `1` normal, `2` high |
| `POST` | `/api/torrents/:hash/trackers` | Add an announce URL: `url` (`http(s)://`, `udp://`), optional `group` |
| `POST` | `/api/torrents/:hash/trackers/:index/enabled` | Enable/disable a tracker |
| `GET`/`POST` | `/api/settings` | Read/write rtorrent's live settings |
| `GET`/`POST` | `/api/throttles` | List or save groups: `name`, `up`, `down` (bytes/s) |
| `PATCH`/`DELETE` | `/api/throttles/:name` | Change either limit without replacing the other, or delete a group |
| `GET` | `/api/log?lines=300` | Tail of the rtorrent log (1-2000 lines) |
| `GET`/`POST` | `/api/log/scopes` | Log verbosity: raise scopes live, on top of `RT_LOG_LEVEL` |
| `GET` | `/api/rpc/methods` | List rtorrent commands |
| `POST` | `/api/rpc` | Run an rtorrent command as JSON |
| `POST` | `/api/rpc/help` | `system.methodHelp` / `methodSignature` for one command |
| `POST` | `/RPC2` | Raw XML-RPC passthrough |

## Requests and errors

- `400` identifies an invalid field. Hashes must be 40 hexadecimal digits. Numeric
  settings reject nulls, booleans, fractions, unsafe integers and malformed strings.
- `403` covers disallowed actions and browser writes or streams from another origin.
  The server checks `Sec-Fetch-Site` or `Origin` before authentication. Command-line
  requests without those headers still need the configured credentials.
- `409` indicates a duplicate info hash, a directory change while a magnet is fetching
  metadata or an ambiguous [data deletion](ui.md#removing-data).
- Bulk operations validate all hashes before applying changes, normalise case, remove
  duplicates and report individual failures by hash in `errors`.
- Once submitted, a change runs to completion even if the client disconnects.

Fields sent as text to rtorrent must be valid UTF-8 and representable by its XML-RPC
library. Characters beyond U+FFFF, U+FFFE, U+FFFF, carriage returns and most control
characters fail validation. Labels are URL-encoded. The console and `/RPC2` pass through
rtorrent's own faults.

## Uploads and directories

Send multipart data to `POST /api/torrents/upload`. Use one `torrents` field per file
and one non-empty line per link in `urls`. A batch can contain up to 50 files and URLs
combined. `CASCADE_MAX_UPLOAD_MB` limits the combined file size. Cascade validates v1
and hybrid torrents and rejects v2-only uploads.

The response includes `added`, `errors`, `failedFiles` and `failedUrls`. The last two
contain zero-based indices into the submitted files and non-empty URL lines. An invalid
directory rejects the batch. A failed file, duplicate or invalid link leaves the other
items eligible to load.

Use a container path for `directory`. A single file goes directly into that directory.
A multi-file torrent keeps its own folder inside it. The root `/` and paths with control
characters are invalid. An omitted or empty upload directory uses rtorrent's default.
A directory change on a pending magnet rejects the entire patch. See
[moving and rechecking data](ui.md#moving-and-rechecking-data).

## XML-RPC

Raw RPC can run commands inside the container. Disable it with
`CASCADE_ALLOW_RAW_RPC=0` unless you need the console or RPC tools.

```bash
curl -u admin http://localhost:8080/RPC2 \
  -H 'content-type: text/xml' \
  --data '<?xml version="1.0"?><methodCall><methodName>system.client_version</methodName></methodCall>'
```

`/RPC2` also accepts JSON such as `{"method":"system.client_version","params":[]}`
and returns XML-RPC. Use `POST /api/rpc` for a JSON response. Both JSON adapters
reject whole numbers outside the signed 64-bit range.

The default SCGI listener is a Unix socket inside the container. `RT_SCGI_PORT`
replaces it with a TCP listener at `RT_SCGI_BIND`. **SCGI has no authentication.**
Keep it private. See [SCGI access and network boundaries](../SECURITY.md#what-cascade-protects-and-what-it-does-not)
before enabling TCP.

## The state stream

```bash
curl -N --compressed -u admin http://localhost:8080/api/stream
```

`GET /api/stream` sends server-sent events, with zstd or gzip compression when requested.

| Event | Payload |
| --- | --- |
| `snapshot` | The state from `/api/state`, with torrents keyed by info hash and `status.history` keyed by `t` |
| `delta` | A patch to apply to the previous state |
| `failure` | `{"error":"…"}` when rtorrent cannot be read. The stream stays open. |
| `ok` | `{}` when reading resumes |

Apply object patches key by key. The `"-"` member lists keys to remove. An object
patches an array of the same length by index. `{"=": value}` replaces the entire previous
value. Other values replace their predecessors directly.

Snapshots and deltas carry event IDs. Reconnect with `Last-Event-ID` or `?since=<id>`.
The server replays available deltas or sends a fresh snapshot. Clients share one read
per refresh interval, controlled by `CASCADE_STATE_POLL_MS` or the UI. Changes trigger
an immediate refresh. A comment every 20 seconds keeps idle connections open through
proxies. The server allows 100 concurrent streams and returns `503` with `Retry-After`
when full.
