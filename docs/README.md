# Cascade documentation

[Quick start](../README.md#quick-start) · [Installation](install.md) · [Using Cascade](ui.md) ·
[API reference](api.md) · [Troubleshooting](../SUPPORT.md#troubleshooting)

## Configuration

Set environment variables with `docker run -e` or under the service's `environment` in
[compose.yaml](../compose.yaml). Recreate the container to apply changes. For a list of
options in the published image, run `docker run --rm ghcr.io/johanlindvall/cascade:latest --help`.

[Paths and identity](#paths-and-identity) · [Bandwidth and slots](#bandwidth-and-slots) ·
[Peers](#peers) · [Network](#network) · [Trackers and DHT](#trackers-and-dht) ·
[Storage](#storage) · [Resource limits](#resource-limits) · [RPC](#rpc) ·
[Web server](#web-server) · [Custom configuration](#escape-hatches)

### Docker example with host folders

Replace the password and host paths. On Linux, match `PUID` and `PGID` to the directory
owner. Use `id -u` and `id -g` to see your IDs.

**This example publishes the web port on all interfaces.** For local access, change
`-p 8080:8080` to `-p 127.0.0.1:8080:8080`. Keep both credentials set and use
[TLS for remote access](../SECURITY.md#what-cascade-protects-and-what-it-does-not).

<!-- generated: usage -->
```bash
docker run \
  -d \
  --name=cascade \
  -e PUID=1000 \
  -e PGID=1000 \
  -e TZ=Europe/Stockholm \
  -e WEB_USER=admin \
  -e WEB_PASS=change-me \
  -e RT_PORT_RANGE=50000-50000 \
  -p 8080:8080 \
  -p 50000:50000 \
  -p 50000:50000/udp \
  -v /home/torrent/config:/config \
  -v /home/torrent/downloads:/downloads \
  -v /home/torrent/watch:/watch \
  --restart unless-stopped \
  --stop-timeout 60 \
  ghcr.io/johanlindvall/cascade:latest
```
<!-- /generated -->

### Value formats

Invalid values stop startup with an error naming the variable. Leave optional rtorrent
settings unset to use the backend defaults. Changes to live rtorrent settings last until
restart. Use the environment to make them persistent.

- Boolean values accept `1`, `true`, `yes`, `on` or `0`, `false`, `no`, `off`, ignoring case.
- `RT_UMASK` is octal. For example, `22` means `0022`.
- `RT_WATCH_INTERVAL` accepts seconds or a time such as `00:00:10`.
- `RT_SCGI_PORT` is decimal. For example, `05000` means port 5000.

If you keep a supplied `RT_CONFIG_FILE`, set the umask, watch interval and random-port
behaviour in that file. Cascade still validates the SCGI settings. The file must open the
socket at `RT_SCGI_SOCKET` or listen on `RT_SCGI_BIND` and `RT_SCGI_PORT` when you set a port.
See [backend compatibility](install.md#backend-compatibility) for settings that depend on rtorrent.

<!-- generated: options -->
### Paths and identity

| Variable | Default | Meaning |
| --- | --- | --- |
| `PUID` | `1000` | User id rtorrent and the web server run as |
| `PGID` | `1000` | Group id rtorrent and the web server run as |
| `TZ` | `UTC` | Container timezone |
| `RT_DOWNLOAD_DIR` | `/downloads` | Default download directory |
| `RT_COMPLETED_DIR` | unset | Move finished downloads here |
| `RT_SESSION_DIR` | `/config/session` | rtorrent's session state |
| `RT_WATCH_DIR` | `/watch` | .torrent files dropped here are loaded and started |
| `RT_WATCH_ENABLE` | `1` | Set 0 to ignore the watch directory |
| `RT_WATCH_INTERVAL` | `10` | Watch-directory poll interval: seconds, MM:SS or HH:MM:SS |
| `RT_LOG_FILE` | `/config/rtorrent.log` | rtorrent's log file, surfaced in the UI |
| `RT_LOG_LEVEL` | `info` | Log scopes: info, debug, dht_debug, tracker_debug, … (more can be raised live from the log dialog) |
| `RT_UMASK` | `0022` | umask rtorrent creates files with, in octal |
| `CASCADE_STATE_FILE` | `/config/cascade-state.json` | Preferences, progress, add times and throttle groups |
| `CASCADE_CHOWN_DOWNLOADS` | `0` | Set 1 to chown the download directory at startup (slow on large libraries) |
| `RT_SESSION_LOCK_KEEP` | `0` | Set 1 to keep a leftover rtorrent.lock instead of clearing it |

### Bandwidth and slots

Rates are in KiB/s, at most 4194303 (just under 4 GiB/s); 0 means unlimited.

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_DOWNLOAD_RATE` | rtorrent default | Global download limit |
| `RT_UPLOAD_RATE` | rtorrent default | Global upload limit |
| `RT_MAX_UPLOADS` | rtorrent default | Upload slots per torrent |
| `RT_MIN_UPLOADS` | rtorrent default | Minimum upload slots per torrent |
| `RT_MAX_UPLOADS_GLOBAL` | rtorrent default | Upload slots across all torrents |
| `RT_MAX_DOWNLOADS` | rtorrent default | Download slots per torrent |
| `RT_MIN_DOWNLOADS` | rtorrent default | Minimum download slots per torrent |
| `RT_MAX_DOWNLOADS_GLOBAL` | rtorrent default | Download slots across all torrents |

### Peers

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_MIN_PEERS` | rtorrent default | Minimum peers while leeching |
| `RT_MAX_PEERS` | rtorrent default | Maximum peers while leeching |
| `RT_MIN_PEERS_SEED` | rtorrent default | Minimum peers while seeding (-1 disables) |
| `RT_MAX_PEERS_SEED` | rtorrent default | Maximum peers while seeding (-1 disables) |
| `RT_PEX` | rtorrent default | Peer exchange, yes/no |

### Network

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_PORT_RANGE` | `50000-50000` | Incoming peer port range |
| `RT_PORT_RANDOM` | `no` | Pick a random port from the range, yes/no |
| `RT_PORT_OPEN` | rtorrent default | Open the listening port, yes/no (removed in rtorrent 0.16) |
| `RT_ENCRYPTION` | rtorrent default | e.g. allow_incoming,try_outgoing,enable_retry |
| `RT_BIND` | unset | Bind address for outgoing connections |
| `RT_IP` | unset | Address reported to trackers |
| `RT_BIND_IPV4` | unset | IPv4 bind address (rtorrent 0.16+) |
| `RT_BIND_IPV6` | unset | IPv6 bind address (rtorrent 0.16+) |
| `RT_PROXY` | unset | HTTP proxy for tracker announces |
| `RT_PROXY_HTTP` | unset | Proxy for all HTTP traffic (rtorrent 0.16+) |
| `RT_PROXY_GLOBAL` | unset | Proxy for all traffic, by IPv4 address: socks5://10.0.0.1:1080 (rtorrent 0.16+) |
| `RT_BLOCK_OUTGOING` | rtorrent default | yes refuses outgoing connections (rtorrent 0.16+) |

### Trackers and DHT

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_DHT` | rtorrent default | disable, off, auto or on |
| `RT_DHT_PORT` | rtorrent default | DHT UDP port (read-only on rtorrent 0.16.1+, which takes RT_DHT_OVERRIDE_PORT) |
| `RT_DHT_OVERRIDE_PORT` | rtorrent default | Announce a different DHT port (rtorrent 0.16+) |
| `RT_UDP_TRACKERS` | rtorrent default | Allow UDP trackers, yes/no (always on from rtorrent 0.16.12) |
| `RT_TRACKER_NUMWANT` | rtorrent default | Peers requested per announce (-1 leaves it to the tracker) |
| `RT_HTTP_CAPATH` | unset | Directory of CA certificates for tracker TLS |
| `RT_HTTP_CACERT` | unset | CA bundle file for tracker TLS |
| `RT_SSL_VERIFY_PEER` | rtorrent default | Verify tracker TLS certificates, yes/no |
| `RT_SSL_VERIFY_HOST` | rtorrent default | Verify tracker TLS hostnames, yes/no |

### Storage

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_PREALLOCATE` | rtorrent default | Preallocate files, yes/no |
| `RT_HASH_ON_COMPLETION` | rtorrent default | Re-verify on completion, yes/no |
| `RT_ADVISE_RANDOM_HASHING` | rtorrent default | Random-access hint while hashing, yes/no (rtorrent 0.16+) |
| `RT_USE_SANITIZED_NAME` | rtorrent default | List a torrent under its saved name, a / in it shown as _, yes/no (rtorrent 0.16.22+) |
| `RT_ALLOW_LEGACY_UTF8` | rtorrent default | Use name.utf-8 and path.utf-8 for torrent and file names, yes/no (rtorrent 0.16.25+; single-file paths 0.16.27+) |
| `RT_MEMORY_MAX` | rtorrent default | Piece memory cap, bytes |
| `RT_MAX_FILE_SIZE` | rtorrent default | Largest accepted file, bytes |
| `RT_SYNC_TIMEOUT` | rtorrent default | Piece disk-sync timeout, seconds |
| `RT_PRELOAD_TYPE` | rtorrent default | Piece preload: 0 off, 1 madvise, 2 direct paging |
| `RT_PRELOAD_MIN_SIZE` | rtorrent default | Only preload torrents above this piece size, bytes |
| `RT_PRELOAD_MIN_RATE` | rtorrent default | Only preload above this upload rate, bytes/s |

### Resource limits

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_MAX_OPEN_FILES` | rtorrent default | Open file handle cap (read-only on rtorrent 0.16.15+) |
| `RT_MAX_OPEN_SOCKETS` | rtorrent default | Open socket cap |
| `RT_MAX_HTTP_OPEN` | rtorrent default | Concurrent HTTP requests (read-only on rtorrent 0.16+) |
| `RT_HTTP_MAX_HOST` | rtorrent default | HTTP connections per host (rtorrent 0.16+) |
| `RT_DNS_CACHE_TIMEOUT` | rtorrent default | DNS cache lifetime, seconds |
| `RT_RECEIVE_BUFFER` | rtorrent default | Socket receive buffer, bytes |
| `RT_SEND_BUFFER` | rtorrent default | Socket send buffer, bytes |

### RPC

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_SCGI_SOCKET` | `/run/rtorrent/rpc.socket` | Unix socket rtorrent listens on, unless RT_SCGI_PORT is set |
| `RT_SCGI_PORT` | unset | Listen for SCGI on this TCP port instead of the socket (unauthenticated — keep it private) |
| `RT_SCGI_BIND` | `127.0.0.1` | Address RT_SCGI_PORT listens on; 0.0.0.0 lets a published port reach it |
| `RT_XMLRPC_SIZE_LIMIT` | `16777216` | Max XML-RPC request size, bytes (raises the .torrent upload ceiling) |
| `CASCADE_SCGI` | RT_SCGI_SOCKET, or RT_SCGI_PORT (on 127.0.0.1 for a wildcard RT_SCGI_BIND) | Endpoint the web server talks to — a path, or host:port for a remote rtorrent |

### Web server

| Variable | Default | Meaning |
| --- | --- | --- |
| `WEB_PORT` | `8080` | HTTP port |
| `WEB_HOST` | `0.0.0.0` | Bind address |
| `WEB_USER` | unset (no auth) | Basic-auth user; auth is enabled only when both are set |
| `WEB_PASS` | unset (no auth) | Basic-auth password |
| `WEB_BASE_PATH` | `/` | Serve under a sub-path, e.g. /rtorrent |
| `CASCADE_ALLOW_RAW_RPC` | `1` | Set 0 to disable the API console and /RPC2 |
| `CASCADE_ALLOW_DATA_DELETE` | `1` | Set 0 to forbid deleting downloaded data |
| `CASCADE_DELETE_ROOTS` | download + completed dirs | Extra :-separated roots data may be deleted from |
| `CASCADE_MAX_UPLOAD_MB` | `64` | Maximum combined .torrent file size per upload batch, MiB |
| `CASCADE_POLL_MS` | `1000` | Backend sampling interval for the rate graph, ms |
| `CASCADE_STATE_POLL_MS` | `500` | How often the torrent list is read while a page is open, ms (100-60000; the UI can override it) |
| `CASCADE_GAMIFY` | `1` | Set 0 to remove levels, badges and celebrations |
| `CASCADE_WEB_ROOT` | `/app/web` | Directory the built UI is served from |

### Escape hatches

Settings given as environment variables are applied over XML-RPC at startup rather than written into rtorrent.rc, so changes made in the UI last until the container restarts. The torrent-name switches go into rtorrent.rc as well, where the build has them, since rtorrent names its session's torrents before anything else can reach it.

| Variable | Default | Meaning |
| --- | --- | --- |
| `RT_EXTRA_CONFIG` | unset | Raw rtorrent.rc lines appended to the generated config |
| `RT_EXTRA_CONFIG_FILE` | unset | File of extra rtorrent.rc lines to append |
| `RT_CONFIG_FILE` | `/config/rtorrent.rc` | Use this rtorrent.rc verbatim instead of generating one |
| `RT_CONFIG_KEEP` | `1` | Set 0 to regenerate RT_CONFIG_FILE on every start |
| `CASCADE_BOOT_SETTINGS` | `/run/cascade/boot-settings.json` | Where the entrypoint stages the settings it hands the server |
<!-- /generated -->
