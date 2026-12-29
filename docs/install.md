# Installing and running Cascade

[Quick start](../README.md#quick-start) · [Configuration](README.md#configuration) ·
[Using Cascade](ui.md) · [Troubleshooting](../SUPPORT.md#troubleshooting)

Use the [Docker quick start](../README.md#quick-start) for named volumes, the
[host folder example](README.md#docker-example-with-host-folders) for bind mounts,
or Docker Compose to keep the settings alongside your data.

## Docker Compose

The repository includes [compose.yaml](../compose.yaml) and [.env.example](../.env.example).
With Git and Docker Compose installed, run the following commands.

```bash
git clone https://github.com/JohanLindvall/Cascade.git
cd Cascade
cp .env.example .env
```

Set `WEB_PASS` in `.env` and keep `WEB_USER` set. Compose requires both. On Linux, set
`PUID` and `PGID` to the owner of the data directories. The default parent directory is
`./data`. If you change `CASCADE_DATA_DIR`, create the three directories there instead.

```bash
mkdir -p data/config data/downloads data/watch
docker compose up -d
docker compose ps
```

Open <http://localhost:8080> on the Docker host. The UI binds to `127.0.0.1` by default.
Use a [TLS reverse proxy](../SECURITY.md#what-cascade-protects-and-what-it-does-not)
for remote access. The peer port uses both TCP and UDP. Changing `PEER_PORT` in `.env`
updates the listening port and both mappings.

To pass [additional container settings](README.md#configuration), add them to the
service's `environment` in `compose.yaml`. Putting a variable in `.env` alone only makes
it available for Compose to substitute. Run `docker compose up -d` after edits.

## Storage and backups

| Container path | Default Compose path | Contents |
| --- | --- | --- |
| `/config` | `./data/config` | rtorrent session, log and Cascade state |
| `/downloads` | `./data/downloads` | Torrent data |
| `/watch` | `./data/watch` | New `.torrent` files to load and start automatically |

Stop Cascade before backing up `/config`. Back up downloads separately. Keep the same
mounts when replacing the container. `/config/cascade-state.json` holds preferences,
sharing progress, add times and throttle groups. If Cascade cannot read it, it preserves
the file with a `.corrupt` suffix and starts with empty state.

## Image tags

Choose an image on the [package page](https://github.com/JohanLindvall/Cascade/pkgs/container/cascade).
Use `latest` for the newest published build, `vX.Y.Z` to pin a Cascade release or
`vX.Y.Z-<rtorrent-version>` to specify both versions. Set `CASCADE_IMAGE` in `.env` for Compose.

## Updates and shutdown

```bash
docker compose stop
# Back up the data directories before continuing.
docker compose pull
docker compose up -d
docker compose logs --tail=100 cascade
```

With `docker run`, pull the image, run `docker stop -t 60 cascade` and `docker rm cascade`,
then repeat your original run command with the same volumes. A clean stop gives rtorrent
time to notify trackers, save the session and release its lock. Keep `--stop-timeout 60`
or the Compose setting `stop_grace_period: 60s`.

The entrypoint restarts rtorrent if it exits and clears a stale session lock when no
live process in the container holds it. Use `RT_SESSION_LOCK_KEEP=1` to refuse startup
instead, especially if you share the session directory.

- Check container health with `docker exec cascade cascade health`. The built-in health
  check uses `/healthz` at the root, regardless of `WEB_BASE_PATH`.
- Attach to rtorrent's terminal UI with `docker exec -it cascade cascade-attach`.
  Press `Ctrl+A` then `D` to detach. For Compose, use `docker compose exec cascade`
  in place of `docker exec cascade`.

## Choosing the rtorrent version

Check **Settings → Backend** for the running version. To override the
[default release](../README.md#choosing-the-rtorrent-version), set `RTORRENT_VERSION`
to an upstream release number without the leading `v` and build from the repository root.

```bash
docker build --build-arg RTORRENT_VERSION="${RTORRENT_VERSION:?Set RTORRENT_VERSION}" -t cascade .
```

The [Dockerfile](../Dockerfile) pairs rtorrent with the matching libtorrent tag.
Use `LIBTORRENT_VERSION` to override it, `RTORRENT_REPO` and `LIBTORRENT_REPO` for
forks, and `ALPINE_VERSION` for the base image. See [Contributing](../CONTRIBUTING.md)
for local development and tests.

### The version presented to trackers

Trackers can check both the HTTP User-Agent and the peer ID. For tracker compatibility,
builds newer than 0.16.29 identify as 0.16.29 by default (`rtorrent/0.16.29` and
`-lt101D-`). Other builds report their own version. Check the rules of your tracker.

To choose a different identity, set `USER_AGENT` and `PEER_NAME` together at build time.
For libtorrent 0.15 and later the peer ID prefix uses `-lt` followed by the minor and
patch numbers in two-digit hexadecimal and a trailing hyphen. Pass both values to
`make build` and run `make version` to check what the image reports.

### Backend compatibility

Cascade checks which commands rtorrent supports. A greyed-out control is unavailable or
read-only on the running backend. Check the [option tables](README.md#configuration)
for version requirements.

- Use plain addresses for `RT_BIND`, `RT_BIND_IPV4` and `RT_BIND_IPV6`. The global
  proxy needs an IPv4 address, scheme and port, for example `socks5://10.0.0.1:1080`.
- Use `RT_DHT_OVERRIDE_PORT` where the DHT port is read-only. Ports must fit in 1–65535.
- Global rates must stay below 4 GiB/s. Some backends impose lower limits.
  Group and global rates round up to whole KiB/s.
- For torrents with multiple filename encodings, check the
  [file naming settings](ui.md#file-names) before changing versions or rechecking data.
