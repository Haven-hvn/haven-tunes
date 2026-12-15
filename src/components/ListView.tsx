import { useMemo, useRef, useState } from 'react';
import type { MediaItem } from '../types';
import { useScrollRestore } from '../lib/scrollRestore';
import { useHaven } from '../state/HavenContext';
import { usePlayer } from '../state/PlayerContext';
import { LockIcon, PlayIcon, UnlockIcon } from './icons';

type SortKey = 'title' | 'durationSec' | 'artist' | 'album' | 'kind' | 'rating' | 'plays';

function fmtDur(sec: number): string {
  if (!sec || sec <= 0) return '—';
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

interface ListViewProps {
  items: MediaItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  activePlaylistId?: string | null;
}

export function ListView({ items, selectedId, onSelect, activePlaylistId }: ListViewProps) {
  const haven = useHaven();
  const player = usePlayer();
  const [sortKey, setSortKey] = useState<SortKey>('title');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const wrapRef = useRef<HTMLDivElement | null>(null);
  useScrollRestore(wrapRef, 'haven-tunes:scroll:list', items.length > 0);

  const sorted = useMemo(() => {
    const arr = [...items];
    arr.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [items, sortDir, sortKey]);

  // Roving tabindex: the selected row (or the first, when the selection was
  // filtered out) is the only Tab stop; arrows move focus+selection.
  const tabbableId = sorted.some((i) => i.id === selectedId) ? selectedId : sorted[0]?.id;

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(k);
      setSortDir('asc');
    }
  };

  if (sorted.length === 0) {
    return (
      <div className="w2k-empty-pane">
        <p>
          {haven.scanning
            ? 'Looking for shared music and video…'
            : activePlaylistId
              ? 'This playlist is empty. Add songs from All Media.'
              : 'Nothing matches here yet — shared files appear as people add them.'}
        </p>
        <button className="w2k-btn" onClick={() => void haven.refreshLibrary(true)}>
          Look again
        </button>{' '}
        {!haven.scanning && !activePlaylistId && (
          <button
            className="w2k-btn"
            onClick={() => {
              // Embedded: the desktop opens Share Files right here.
              // Standalone: open the desktop (deep-linked to Share Files).
              if (!haven.openDesktopApp('haven-bay')) {
                haven.showToast('Open Share Files on your desktop to add a song or video here.', 'info');
              }
            }}
          >
            How do I add files?
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w2k-list-wrap" ref={wrapRef}>
      <table className="w2k-table">
        <thead>
          <tr>
            <th style={{ width: 28 }} />
            <th aria-sort={sortKey === 'title' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('title')}>
                Name {sortKey === 'title' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            <th style={{ width: 58 }} aria-sort={sortKey === 'durationSec' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('durationSec')}>
                Time {sortKey === 'durationSec' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            <th aria-sort={sortKey === 'artist' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('artist')}>
                Creator / Artist {sortKey === 'artist' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            <th aria-sort={sortKey === 'album' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('album')}>
                Folder / Album {sortKey === 'album' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            <th style={{ width: 64 }} aria-sort={sortKey === 'kind' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('kind')}>
                Type {sortKey === 'kind' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            <th style={{ width: 128 }}>Access</th>
            <th style={{ width: 84 }} aria-sort={sortKey === 'rating' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('rating')}>
                Rating {sortKey === 'rating' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            <th style={{ width: 48 }} aria-sort={sortKey === 'plays' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => toggleSort('plays')}>
                Plays {sortKey === 'plays' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </button>
            </th>
            {activePlaylistId && <th style={{ width: 32 }} />}
          </tr>
        </thead>
        <tbody>
          {sorted.map((item, idx) => {
            const isSel = selectedId === item.id;
            const isNow = player.currentItem?.id === item.id;
            const standing = haven.standingFor(item);
            const isUnlocking = item.gate && haven.unlockingGateId === item.gate.gateId;

            return (
              <tr
                key={item.id}
                tabIndex={item.id === tabbableId ? 0 : -1}
                className={`${idx % 2 === 1 ? 'odd' : ''} ${isSel ? 'selected' : ''} ${isNow ? 'now' : ''}`}
                onClick={() => onSelect(item.id)}
                onDoubleClick={() => void player.playItem(item, sorted)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void player.playItem(item, sorted);
                  } else if (e.key === ' ') {
                    e.preventDefault();
                    onSelect(item.id);
                  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    const next = sorted[idx + (e.key === 'ArrowDown' ? 1 : -1)];
                    if (!next) return;
                    onSelect(next.id);
                    // Focus follows selection so repeated arrows walk the list.
                    const sibling = (e.key === 'ArrowDown' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling) as HTMLElement | null;
                    sibling?.focus();
                  }
                }}
              >
                <td className="w2k-col-play">
                  <button
                    className="w2k-row-play"
                    tabIndex={-1}
                    aria-label={`Play ${item.title}`}
                    title="Play / Open"
                    onClick={(e) => {
                      e.stopPropagation();
                      void player.playItem(item, sorted);
                    }}
                  >
                    {isNow && player.isPlaying ? '🔊' : <PlayIcon size={10} />}
                  </button>
                </td>
                <td className="w2k-col-title">
                  <span>{item.title}</span>
                  {item.demo && <span className="w2k-chip demo">DEMO</span>}
                  {item.dripIdx != null && (
                    <span className="w2k-chip" title="Series part">
                      Part #{item.dripIdx}
                    </span>
                  )}
                  {item.mcapUsd != null && item.mcapUsd > 0 && (
                    <span className="w2k-chip" title="Unlocks at this market cap">
                      ${item.mcapUsd.toLocaleString()}
                    </span>
                  )}
                  {item.attestation?.verified && (
                    <span className="w2k-chip attn" title="Holder checked">
                      ✓ Holder
                    </span>
                  )}
                </td>
                <td className="w2k-col-num">{fmtDur(item.durationSec)}</td>
                <td>{item.artist}</td>
                <td>{item.album}</td>
                <td className="w2k-col-kind">{item.kind.toUpperCase()}</td>
                <td>
                  {!item.gate ? (
                    <span className="w2k-gate-pill pub">🌐 Open</span>
                  ) : standing === 'member' ? (
                    <span className="w2k-gate-pill ok">
                      <UnlockIcon size={10} /> Unlocked
                    </span>
                  ) : (
                    <button
                      className="w2k-gate-btn"
                      disabled={Boolean(isUnlocking)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.gate) void haven.unlockGate(item.gate.gateId, item.epoch);
                      }}
                    >
                      <LockIcon size={10} /> {isUnlocking ? 'Signing…' : 'Unlock once'}
                    </button>
                  )}
                </td>
                <td>
                  <span className="w2k-stars" onClick={(e) => e.stopPropagation()}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`w2k-star ${n <= item.rating ? 'on' : ''}`}
                        aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
                        aria-pressed={n <= item.rating}
                        onClick={() => haven.setRating(item.id, n === item.rating ? 0 : n)}
                      >
                        ★
                      </button>
                    ))}
                  </span>
                </td>
                <td className="w2k-col-num">{item.plays}</td>
                {activePlaylistId && (
                  <td>
                    <button
                      className="w2k-row-play"
                      aria-label={`Remove ${item.title} from playlist`}
                      title="Remove from playlist"
                      onClick={(e) => {
                        e.stopPropagation();
                        haven.removeFromPlaylist(activePlaylistId, item.id);
                      }}
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
