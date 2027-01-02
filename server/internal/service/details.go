// SPDX-License-Identifier: MIT

package service

import (
	"context"
	"maps"
	"slices"

	"github.com/JohanLindvall/Cascade/server/internal/contracts"
	"github.com/JohanLindvall/Cascade/server/internal/rtorrent"
)

// Files lists a torrent's files, each with where it stands.
func (s *Service) Files(ctx context.Context, hash string) ([]contracts.TorrentFile, error) {
	if err := s.caps.Ensure(ctx); err != nil {
		return nil, err
	}
	rows, err := s.client.FieldMulticall(ctx, "f.multicall", []any{hash, ""}, s.caps.Dialect().FileFields)
	if err != nil {
		return nil, err
	}
	files := make([]contracts.TorrentFile, len(rows))
	for i, row := range rows {
		files[i] = rtorrent.MapFile(row, i)
	}
	return files, nil
}

// Peers lists the peers a torrent is connected to.
func (s *Service) Peers(ctx context.Context, hash string) ([]contracts.Peer, error) {
	if err := s.caps.Ensure(ctx); err != nil {
		return nil, err
	}
	rows, err := s.client.FieldMulticall(ctx, "p.multicall", []any{hash, ""}, s.caps.Dialect().PeerFields)
	if err != nil {
		return nil, err
	}
	peers := make([]contracts.Peer, len(rows))
	for i, row := range rows {
		peers[i] = rtorrent.MapPeer(row)
	}
	return peers, nil
}

// Trackers lists a torrent's trackers, with their announce and scrape
// counters.
func (s *Service) Trackers(ctx context.Context, hash string) ([]contracts.Tracker, error) {
	if err := s.caps.Ensure(ctx); err != nil {
		return nil, err
	}
	rows, err := s.client.FieldMulticall(ctx, "t.multicall", []any{hash, ""}, s.caps.Dialect().TrackerFields)
	if err != nil {
		return nil, err
	}
	trackers := make([]contracts.Tracker, len(rows))
	for i, row := range rows {
		trackers[i] = rtorrent.MapTracker(row, i)
	}
	return trackers, nil
}

// trackerHostBatch is how many torrents one request to rtorrent asks about: it
// answers nothing else meanwhile, so a large session is read in steps.
const trackerHostBatch = 80

// AllTrackerHosts is TrackerHosts for every torrent in the session.
func (s *Service) AllTrackerHosts(ctx context.Context) (map[string]string, error) {
	if err := s.caps.Ensure(ctx); err != nil {
		return nil, err
	}
	session, err := s.sessionHashes(ctx)
	if err != nil {
		return nil, err
	}
	return s.TrackerHosts(ctx, slices.Collect(maps.Keys(session)))
}

// TrackerHosts is the primary tracker host per torrent, used for the sidebar
// grouping.
func (s *Service) TrackerHosts(ctx context.Context, hashes []string) (map[string]string, error) {
	if err := s.caps.Ensure(ctx); err != nil {
		return nil, err
	}
	hosts := make(map[string]string, len(hashes))
	for batch := range slices.Chunk(hashes, trackerHostBatch) {
		calls := make([]rtorrent.Call, len(batch))
		for i, hash := range batch {
			calls[i] = call("t.multicall", hash, "", "t.url=")
		}
		results, err := s.client.MulticallSettled(ctx, calls)
		if err != nil {
			return nil, err
		}
		for i, hash := range batch {
			hosts[hash] = trackerHostOf(results[i])
		}
	}
	return hosts, nil
}

// trackerHostOf is the host of the first tracker in a t.multicall answer.
func trackerHostOf(result rtorrent.Result) string {
	rows, ok := result.Value.([]any)
	if result.Err != nil || !ok || len(rows) == 0 {
		return "unknown"
	}
	url := rtorrent.Text(rows[0])
	if first, isRow := rows[0].([]any); isRow {
		url = ""
		if len(first) > 0 {
			url = rtorrent.Text(first[0])
		}
	}
	return rtorrent.TrackerHost(url)
}
