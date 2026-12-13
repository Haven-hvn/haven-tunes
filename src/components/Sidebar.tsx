import { useRef, useState } from 'react';
import type { SourceId } from '../types';
import { useHaven } from '../state/HavenContext';
import { usePlayer } from '../state/PlayerContext';
import { getCoverArtDataUrl } from '../lib/coverArt';
import { FilmIcon, FolderDaoIcon, GeniusIcon, LockIcon, MusicNoteIcon, UnlockIcon } from './icons';

interface SidebarProps {
  source: SourceId;
  onSelect: (s: SourceId) => void;
}

export function Sidebar({ source, onSelect }: SidebarProps) {
  const haven = useHaven();
  const player = usePlayer();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const cancelRef = useRef(false);
  const focusRow = (id: string) =>
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-playlist-row="${id}"]`)?.focus());
  const commitRename = (id: string) => {
    const n = draft.trim();
    if (n) haven.renamePlaylist(id, n);
    setRenamingId(null);
    focusRow(id);
  };
  const current = player.currentItem;

  const musicCount = haven.allItems.filter((i) => i.kind === 'audio').length;
  const videoCount = haven.allItems.filter((i) => i.kind === 'video').length;
  const imageCount = haven.allItems.filter((i) => i.kind === 'image').length;
  const dripCount = haven.allItems.filter((i) => i.kind === 'drip').length;

  return (
    <aside className="w2k-sidebar">
      <div className="w2k-sidebar-scroll">
        <div className="w2k-sb-section">LIBRARY</div>
        <button className={`w2k-sb-item ${source === 'all' ? 'active' : ''}`} aria-current={source === 'all' ? 'true' : undefined} onClick={() => onSelect('all')}>
          <MusicNoteIcon />
          <span>Everything</span>
          <em className="w2k-sb-count">{haven.allItems.length}</em>
        </button>
        <button className={`w2k-sb-item ${source === 'music' ? 'active' : ''}`} aria-current={source === 'music' ? 'true' : undefined} onClick={() => onSelect('music')}>
          <MusicNoteIcon />
          <span>Music</span>
          <em className="w2k-sb-count">{musicCount}</em>
        </button>
        <button className={`w2k-sb-item ${source === 'videos' ? 'active' : ''}`} aria-current={source === 'videos' ? 'true' : undefined} onClick={() => onSelect('videos')}>
          <FilmIcon />
          <span>Videos</span>
          <em className="w2k-sb-count">{videoCount}</em>
        </button>
        <button className={`w2k-sb-item ${source === 'images' ? 'active' : ''}`} aria-current={source === 'images' ? 'true' : undefined} onClick={() => onSelect('images')}>
          <span>🖼</span>
          <span>Images</span>
          <em className="w2k-sb-count">{imageCount}</em>
        </button>
        <button className={`w2k-sb-item ${source === 'drips' ? 'active' : ''}`} aria-current={source === 'drips' ? 'true' : undefined} onClick={() => onSelect('drips')}>
          <FilmIcon />
          <span>Series</span>
          <em className="w2k-sb-count">{dripCount}</em>
        </button>
        <button
          className={`w2k-sb-item ${source === 'my-uploads' ? 'active' : ''}`} aria-current={source === 'my-uploads' ? 'true' : undefined}
          onClick={() => onSelect('my-uploads')}
        >
          <FolderDaoIcon />
          <span>Files I Shared</span>
        </button>

        <div className="w2k-sb-section">LOCKED FOLDERS</div>
        {haven.daos.length === 0 ? (
          <div className="w2k-sb-empty">
            {haven.scanning ? 'Looking for locked folders…' : 'No locked folders yet — unlocked ones show up here'}
          </div>
        ) : (
          haven.daos.map((dao) => {
            const id: SourceId = `dao:${dao.gateId}`;
            const unlocked = Boolean(haven.keyring[dao.gateId]);
            return (
              <button
                key={dao.gateId}
                className={`w2k-sb-item ${source === id ? 'active' : ''}`} aria-current={source === id ? 'true' : undefined}
                onClick={() => onSelect(id)}
                title={`${dao.name} (${dao.chain}:${dao.tokenAddress})`}
              >
                {unlocked || dao.standing === 'member' ? (
                  <UnlockIcon style={{ color: source === id ? '#fff' : '#1b7a3d' }} />
                ) : (
                  <LockIcon style={{ color: source === id ? '#fff' : '#8b4513' }} />
                )}
                <span className="w2k-truncate">{dao.name}</span>
                <em className="w2k-sb-count">{dao.itemCount}</em>
              </button>
            );
          })
        )}

        <div className="w2k-sb-section">HAVEN NETWORK</div>
        <button
          className={`w2k-sb-item ${source === 'community' ? 'active' : ''}`} aria-current={source === 'community' ? 'true' : undefined}
          onClick={() => onSelect('community')}
        >
          <span>◎</span>
          <span>Shared files</span>
        </button>
        <button
          className={`w2k-sb-item ${source === 'settings' ? 'active' : ''}`} aria-current={source === 'settings' ? 'true' : undefined}
          onClick={() => onSelect('settings')}
        >
          <span>⚙</span>
          <span>Network &amp; Keyring</span>
        </button>

        <div className="w2k-sb-section">PLAYLISTS</div>
        <button
          className={`w2k-sb-item ${source === 'genius' ? 'active' : ''}`} aria-current={source === 'genius' ? 'true' : undefined}
          onClick={() => onSelect('genius')}
        >
          <GeniusIcon />
          <span>Genius Mix</span>
        </button>
        <button
          className={`w2k-sb-item ${source === 'smart-unlocked' ? 'active' : ''}`} aria-current={source === 'smart-unlocked' ? 'true' : undefined}
          onClick={() => onSelect('smart-unlocked')}
        >
          <span>✦</span>
          <span>Unlocked &amp; Public</span>
        </button>
        <button
          className={`w2k-sb-item ${source === 'smart-attested' ? 'active' : ''}`} aria-current={source === 'smart-attested' ? 'true' : undefined}
          onClick={() => onSelect('smart-attested')}
        >
          <span>✓</span>
          <span>Holder Attested</span>
        </button>
        <button
          className={`w2k-sb-item ${source === 'smart-recent' ? 'active' : ''}`} aria-current={source === 'smart-recent' ? 'true' : undefined}
          onClick={() => onSelect('smart-recent')}
        >
          <span>◷</span>
          <span>Recently Added</span>
        </button>
        <button
          className={`w2k-sb-item ${source === 'smart-top' ? 'active' : ''}`} aria-current={source === 'smart-top' ? 'true' : undefined}
          onClick={() => onSelect('smart-top')}
        >
          <span>★</span>
          <span>Top 25 Most Played</span>
        </button>

        {haven.playlists.map((pl) =>
          renamingId === pl.id ? (
            <input
              key={pl.id}
              className="w2k-sb-item w2k-input"
              aria-label="Playlist name"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename(pl.id);
                if (e.key === 'Escape') {
                  cancelRef.current = true;
                  setRenamingId(null);
                  focusRow(pl.id);
                }
              }}
              onBlur={() => {
                if (cancelRef.current) {
                  cancelRef.current = false;
                  return;
                }
                commitRename(pl.id);
              }}
            />
          ) : (
            <button
              key={pl.id}
              data-playlist-row={pl.id}
              className={`w2k-sb-item ${source === pl.id ? 'active' : ''}`} aria-current={source === pl.id ? 'true' : undefined}
              title={`${pl.name} (F2 to rename)`}
              onClick={() => onSelect(pl.id as SourceId)}
              onDoubleClick={() => {
                setDraft(pl.name);
                setRenamingId(pl.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'F2') {
                  e.preventDefault();
                  setDraft(pl.name);
                  setRenamingId(pl.id);
                }
              }}
            >
              <span>♫</span>
              <span className="w2k-truncate">{pl.name}</span>
              <em className="w2k-sb-count">{pl.trackIds.length}</em>
            </button>
          ),
        )}
      </div>

      {/* Classic bottom-left Now Playing Artwork Box */}
      <div className="w2k-sb-artbox">
        <div className="w2k-sb-artbar">Now Playing</div>
        <div className="w2k-sb-artframe">
          {current ? (
            <img
              src={
                player.activeImageUrl ||
                current.thumbnailUrl ||
                getCoverArtDataUrl(current.album || current.title, current.artist, current.kind === 'video')
              }
              alt={current.title}
            />
          ) : (
            <div className="w2k-sb-artempty">Select a track, video, or image</div>
          )}
        </div>
      </div>
    </aside>
  );
}
