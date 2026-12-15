import { useMemo, useRef, useState } from 'react';
import type { GridGroup, MediaItem } from '../types';
import { getCoverArtDataUrl } from '../lib/coverArt';
import { useScrollRestore } from '../lib/scrollRestore';
import { useHaven } from '../state/HavenContext';
import { usePlayer } from '../state/PlayerContext';
import { LockIcon, UnlockIcon } from './icons';

interface GridViewProps {
  items: MediaItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function GridView({ items, selectedId, onSelect }: GridViewProps) {
  const haven = useHaven();
  const player = usePlayer();
  const [groupBy, setGroupBy] = useState<GridGroup>('all');

  const cards = useMemo(() => {
    if (groupBy === 'all') {
      return items.map((item) => ({
        key: item.id,
        title: item.title,
        sub: item.artist,
        badge: item.kind.toUpperCase(),
        cover:
          item.thumbnailUrl ||
          getCoverArtDataUrl(item.album || item.title, item.artist, item.kind === 'video'),
        lead: item,
        tracks: items,
        count: 1,
      }));
    }
    const groups = new Map<string, MediaItem[]>();
    for (const it of items) {
      const k =
        groupBy === 'dao'
          ? it.album
          : groupBy === 'creator'
            ? it.artist
            : it.kind.toUpperCase();
      const arr = groups.get(k) ?? [];
      arr.push(it);
      groups.set(k, arr);
    }
    return Array.from(groups.entries()).map(([k, list]) => ({
      key: k,
      title: k,
      sub: `${list.length} item${list.length === 1 ? '' : 's'}`,
      badge: list[0].gate ? list[0].gate.chain.toUpperCase() : 'OPEN',
      cover:
        list[0].thumbnailUrl ||
        getCoverArtDataUrl(k, list[0].artist, list[0].kind === 'video'),
      lead: list[0],
      tracks: list,
      count: list.length,
    }));
  }, [groupBy, items]);

  // Roving tabindex: the selected card (or the first, when the selection is
  // outside this grouping) is the only Tab stop; arrows move focus+selection.
  const tabbableCardId = cards.some((c) => c.lead.id === selectedId) ? selectedId : cards[0]?.lead.id;

  const gridRef = useRef<HTMLDivElement | null>(null);
  useScrollRestore(gridRef, `haven-tunes:scroll:grid:${groupBy}`, cards.length > 0);

  return (
    <div className="w2k-grid-shell">
      <div className="w2k-subbar">
        <span>Group by:</span>
        {(['all', 'dao', 'creator', 'kind'] as GridGroup[]).map((g) => (
          <button
            key={g}
            className={`w2k-subtab ${groupBy === g ? 'active' : ''}`}
            aria-pressed={groupBy === g}
            onClick={() => setGroupBy(g)}
          >
            {g === 'all' ? 'All Items' : g === 'dao' ? 'Locked folders / Albums' : g === 'creator' ? 'Creators' : 'Media Type'}
          </button>
        ))}
      </div>

      {cards.length === 0 && (
        <div className="w2k-empty-pane">
          <p>
            {haven.scanning
              ? 'Looking for shared music and video…'
              : 'Nothing here yet — shared files appear as people add them.'}
          </p>
          <button className="w2k-btn" onClick={() => void haven.refreshLibrary(true)}>
            Look again
          </button>{' '}
          {!haven.scanning && (
            <button
              className="w2k-btn"
              onClick={() => {
                if (!haven.openDesktopApp('haven-bay')) {
                  haven.showToast('Open Share Files on your desktop to add a song or video here.', 'info');
                }
              }}
            >
              How do I add files?
            </button>
          )}
        </div>
      )}
      <div className="w2k-grid" ref={gridRef}>
        {cards.map((c) => {
          const standing = haven.standingFor(c.lead);
          const isSel = selectedId === c.lead.id;
          return (
            <div
              key={c.key}
              className={`w2k-card ${isSel ? 'selected' : ''}`}
              role="button"
              tabIndex={c.lead.id === tabbableCardId ? 0 : -1}
              aria-label={`${c.title}, ${c.sub}${c.lead.gate ? (standing === 'member' ? ', unlocked' : ', locked') : ''}`}
              onClick={() => {
                // Second tap/click on the already-selected card plays it —
                // touch has no reliable double-tap to depend on.
                if (isSel) void player.playItem(c.lead, c.tracks);
                else onSelect(c.lead.id);
              }}
              data-item-id={c.lead.id}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void player.playItem(c.lead, c.tracks);
                else if (e.key === ' ') {
                  e.preventDefault();
                  onSelect(c.lead.id);
                } else if (e.key.startsWith('Arrow')) {
                  // Arrow navigation across the grid (focus + selection follow,
                  // mirroring ListView rows); columns derived from layout.
                  e.preventDefault();
                  const parent = e.currentTarget.parentElement;
                  if (!parent) return;
                  const sibs = Array.from(parent.children) as HTMLElement[];
                  const idx = sibs.indexOf(e.currentTarget);
                  if (idx < 0) return;
                  let target: HTMLElement | undefined;
                  if (e.key === 'ArrowRight') target = sibs[idx + 1];
                  else if (e.key === 'ArrowLeft') target = sibs[idx - 1];
                  else {
                    const cols = Math.max(1, sibs.filter((s) => s.offsetTop === sibs[0].offsetTop).length);
                    target = sibs[idx + (e.key === 'ArrowDown' ? cols : -cols)];
                  }
                  if (target) {
                    target.focus();
                    if (target.dataset.itemId) onSelect(target.dataset.itemId);
                  }
                }
              }}
            >
              <div className="w2k-jewel">
                <img src={c.cover} alt="" loading="lazy" decoding="async" />
                <span className="w2k-jewel-badge">
                  {c.lead.gate ? (
                    standing === 'member' ? (
                      <UnlockIcon size={10} />
                    ) : (
                      <LockIcon size={10} />
                    )
                  ) : null}
                  {c.badge}
                </span>
              </div>
              <div className="w2k-card-title" title={c.title}>
                {c.title}
              </div>
              <div className="w2k-card-sub">{c.sub}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
