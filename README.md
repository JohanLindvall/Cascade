# Cascade

[![CI](https://github.com/JohanLindvall/Cascade/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JohanLindvall/Cascade/actions/workflows/ci.yml?query=branch%3Amain)
[![Image](https://img.shields.io/github/v/tag/JohanLindvall/Cascade?label=image)](https://github.com/JohanLindvall/Cascade/pkgs/container/cascade)
[![License](https://img.shields.io/github/license/JohanLindvall/Cascade)](LICENSE)
[![Live demo](https://img.shields.io/badge/demo-live-7c9bff)](https://johanlindvall.github.io/Cascade/)

**Cascade is a self-hosted web UI for [rtorrent](https://github.com/rakshasa/rtorrent).**
Manage downloads, set file priorities and watch transfer rates from a desktop or phone.
One Docker image includes both Cascade and rtorrent for Linux on amd64 and arm64.

[Try the live demo](https://johanlindvall.github.io/Cascade/) · [Docker Compose](#docker-compose) ·
[Documentation](#documentation) · [Get help](SUPPORT.md)

## Quick start

Install Docker and replace `change-me` with your own password before running this command.

```bash
docker run -d --name cascade --stop-timeout 60 \
  -e WEB_USER=admin -e WEB_PASS=change-me \
  -p 127.0.0.1:8080:8080 -p 50000:50000 -p 50000:50000/udp \
  -v cascade-config:/config -v cascade-downloads:/downloads \
  ghcr.io/johanlindvall/cascade
```

Open <http://localhost:8080> and sign in as `admin`. The two named volumes keep your
session and downloads across container updates. Use `docker stop cascade` for a clean shutdown.

Keep authentication enabled even on localhost. For remote access, use a TLS reverse proxy
and review the [security settings](SECURITY.md#what-cascade-protects-and-what-it-does-not).

![Cascade showing downloads, seeding torrents and live transfer rates](docs/screenshot-main.png)

### Docker Compose

For downloads you can access directly on the host, follow the
[Compose setup](docs/install.md#docker-compose). The included [compose.yaml](compose.yaml)
stores downloads, configuration and watched torrents under `./data` by default.

### Add your first torrent

Choose **Add torrent** to open a `.torrent` file, paste a magnet link or enter a URL.
Choose a label and a destination inside the container, such as `/downloads`.
Dropping a torrent on the main window starts it immediately.

## Highlights

- Search by name, file path, tracker or label. Select a torrent to inspect its files and peers.
- Resize and reorder columns, use keyboard shortcuts or long-press a card on your phone.
- Set global speed limits or assign torrents to named throttle groups.
- Choose from five themes and optionally track sharing progress with levels and badges.

## Documentation

| Guide | What it covers |
| --- | --- |
| <a name="image-tags"></a>[Installation](docs/install.md) | Compose, storage, [image tags](docs/install.md#image-tags), backups and updates |
| <a name="configuration"></a>[Configuration](docs/README.md#configuration) | Environment variables, defaults and [host folders](docs/README.md#docker-example-with-host-folders) |
| <a name="the-ui"></a><a name="keyboard-shortcuts"></a><a name="on-small-screens"></a>[Using Cascade](docs/ui.md) | Search, [keyboard shortcuts](docs/ui.md#keyboard-shortcuts), [mobile layout](docs/ui.md#on-small-screens) and screenshots |
| <a name="notes-and-limitations"></a>[Managing files](docs/ui.md#managing-files) | Moving data, rechecking torrents and deleting files |
| <a name="api"></a><a name="the-state-stream"></a>[API reference](docs/api.md) | HTTP endpoints, uploads, the [event stream](docs/api.md#the-state-stream) and XML-RPC |

<a name="building-it-yourself"></a>
<a name="the-version-presented-to-trackers"></a>

### Choosing the rtorrent version

The image includes **rtorrent 0.16.32, compiled from source**. See the
[build guide](docs/install.md#choosing-the-rtorrent-version) to select a different release
or check [which version trackers see](docs/install.md#the-version-presented-to-trackers).

<a name="development"></a>

## Contributing and support

[Get help](SUPPORT.md) · [Report a bug or suggest a feature](https://github.com/JohanLindvall/Cascade/issues/new/choose) ·
[Contribute](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md)

Thanks to everyone who contributes to Cascade, including
[Chris Alexander (@crainte)](https://github.com/crainte) for the
[customizable torrent table](https://github.com/JohanLindvall/Cascade/pull/34)
and the Seeds and Priority columns.

Cascade is maintained by [Johan Lindvall](https://github.com/JohanLindvall).
Support and reviews are best effort.

## Security

Report vulnerabilities [privately](SECURITY.md#reporting-a-vulnerability).
Raw RPC allows command execution inside the container. Set `CASCADE_ALLOW_RAW_RPC=0`
if you do not need the console or `/RPC2`. Keep the unauthenticated SCGI port private.

## License

Cascade uses the [MIT License](LICENSE). See [CITATION.cff](CITATION.cff) for citation details.

| Bundled software | License |
| --- | --- |
| rtorrent and libtorrent with [local patches](docker/patches) | GPL-2.0-or-later |
| Go standard library, golang.org/x/sys and klauspost/compress | BSD-3-Clause, with Apache-2.0 for `gzhttp` |
| lightning, arena, React, React DOM and scheduler | MIT |
| Alpine Linux packages | Individual package licenses |

The image includes notices in `/usr/local/share/licenses/` and `/app/web/licenses.txt`.
