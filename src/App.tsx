import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem, SourceId, ViewMode } from './types';
import { sniffMimeType } from './lib/sniffMime';
import { HavenProvider, useHaven } from './state/HavenContext';
import { PlayerProvider, usePlayer } from './state/PlayerContext';
import { MenuBar } from './components/MenuBar';
import { Toolbar } from './components/Toolbar';
import { Sidebar } from './components/Sidebar';
import { VideoTheater } from './components/VideoTheater';
import { ListView } from './components/ListView';
import { GridView } from './components/GridView';
import { CoverFlowView } from './components/CoverFlowView';
import { SettingsView } from './components/SettingsView';
import { StatusBar } from './components/StatusBar';
import { WinampPlayer, SkinPicker } from './components/WinampPlayer';
import { builtinSkin, parseWsz, revokeSkinUrls, type WinampSkin } from './lib/winampSkin';
import { skinCandidates } from './lib/skinCatalog';
import { fetchAndPrepareMediaUrl } from './lib/aol';

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

/** Plain kind word for the inspector line, from the file's type. */
function plainKind(item: { mimeType?: string; grp?: string }): string {
  const mime = item.mimeType || '';
  if (mime.startsWith('video/')) return 'Video';
  if (mime.startsWith('audio/')) return 'Song';
  if (mime.startsWith('image/')) return 'Picture';
  const grp = item.grp || '';
  if (grp.includes('board')) return 'Post';
  if (grp.includes('dance') || grp.includes('game')) return 'Dance pack';
  return 'File';
}

function HavenTunesShell() {
  const haven = useHaven();
  const player = usePlayer();
  // Resume the last library view (source + layout) across iframe reloads —
  // the desktop's session restore remounts this app fresh, so without this
  // every return resets to All Media/list. Search text deliberately resets:
  // a stale query silently hiding the library is worse than a fresh box.
  const [source, setSource] = useState<SourceId>(() => {
    const saved = localStorage.getItem('haven-tunes:source');
    if (!saved) return 'all';
    const staticSources: SourceId[] = [
      'all', 'music', 'videos', 'images', 'drips', 'my-uploads', 'community',
      'smart-unlocked', 'smart-recent', 'smart-attested', 'smart-top', 'genius',
    ];
    return (staticSources as string[]).includes(saved) || saved.startsWith('dao:') || saved.startsWith('pl:')
      ? (saved as SourceId)
      : 'all';
  });
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('haven-tunes:view');
    return saved === 'grid' || saved === 'coverflow' ? saved : 'list';
  });
  useEffect(() => {
    localStorage.setItem('haven-tunes:source', source);
  }, [source]);
  useEffect(() => {
    localStorage.setItem('haven-tunes:view', viewMode);
  }, [viewMode]);
  const [search, setSearch] = useState(() => {
    try {
      return localStorage.getItem('haven-tunes:search') ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      if (search) localStorage.setItem('haven-tunes:search', search);
      else localStorage.removeItem('haven-tunes:search');
    } catch {
      // ignore unavailable storage
    }
  }, [search]);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('haven-tunes:selected');
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      if (selectedId) localStorage.setItem('haven-tunes:selected', selectedId);
      else localStorage.removeItem('haven-tunes:selected');
    } catch {
      // ignore unavailable storage
    }
  }, [selectedId]);
  const [showInspector, setShowInspector] = useState(true);
  const [renamingPlaylist, setRenamingPlaylist] = useState(false);
  const [playlistDraft, setPlaylistDraft] = useState('');
  const renameBtnRef = useRef<HTMLButtonElement>(null);
  const closeRename = () => {
    setRenamingPlaylist(false);
    requestAnimationFrame(() => renameBtnRef.current?.focus());
  };
  const [nav, setNav] = useState<{ back: SourceId[]; forward: SourceId[] }>({ back: [], forward: [] });
  const [winampMode, setWinampMode] = useState(() => localStorage.getItem('haven-tunes:winamp') === '1');
  const [skinPickerOpen, setSkinPickerOpen] = useState(false);
  // Internal fallback only (not listed in the picker). The picker's single
  // entry for now is the bundled placeholder .wsz; Arkiv/Filecoin skin
  // loading will replace it later.
  const [activeSkin, setActiveSkin] = useState<WinampSkin>(() => builtinSkin());
  useEffect(() => { localStorage.setItem('haven-tunes:winamp', winampMode ? '1' : '0'); }, [winampMode]);

  // Reconnect recovery: rescan the library as soon as the browser comes
  // back online instead of waiting for a manual refresh. (Embedded, the
  // desktop's own rescan also arrives via the bridge.)
  const refreshLibrary = haven.refreshLibrary;
  useEffect(() => {
    const onOnline = () => void refreshLibrary(true);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refreshLibrary]);

  // Tab title follows the now-playing track (standalone tab-spotting);
  // embedded, the desktop host's active-window title takes precedence.
  useEffect(() => {
    document.title = player.currentItem
      ? `♪ ${player.currentItem.title} — Music & Video`
      : 'Music & Video — your library';
    return () => {
      document.title = 'Music & Video — your library';
    };
  }, [player.currentItem]);

  // Space toggles playback when focus isn't on a control (buttons/inputs
  // keep their native Space behavior); media keys already work via
  // MediaSession, this covers plain keyboards on the library views.
  const togglePlayRef = useRef(player.togglePlay);
  togglePlayRef.current = player.togglePlay;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        !t ||
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        t.isContentEditable ||
        (typeof t.closest === 'function' && t.closest('button, a'))
      )
        return;
      e.preventDefault();
      togglePlayRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const toggleWinamp = useCallback(() => {
    setWinampMode((on) => { if (!on) setSkinPickerOpen(true); return !on; });
  }, []);
  // Load a .wsz from the Haven library: same Arkiv/Filecoin fetch path as
  // playback (fetchAndPrepareMediaUrl), unlocking gated files first.
  const loadLibrarySkin = useCallback(async (c: { item: import('./types').MediaItem; label: string }) => {
    let key = c.item.gate ? haven.keyring[c.item.gate.gateId] : undefined;
    if (c.item.encrypted && c.item.gate && !key) {
      key = (await haven.unlockGate(c.item.gate.gateId, c.item.epoch)) ?? undefined;
      if (!key) throw new Error('Unlock that folder first, then pick the skin again.');
    }
    const { objectUrl } = await fetchAndPrepareMediaUrl(c.item, haven.config, key);
    const bytes = await (await fetch(objectUrl)).arrayBuffer();
    URL.revokeObjectURL(objectUrl);
    return parseWsz(bytes, c.item.id, c.label, c.item.id);
  }, [haven]);

  const selectSource = useCallback((next: SourceId) => {
    setSource((cur) => {
      if (cur !== next) {
        setNav((n) => ({ back: [...n.back, cur], forward: [] }));
        setSelectedId(null);
      }
      return next;
    });
  }, []);

  const goBack = useCallback(() => {
    if (nav.back.length === 0) return;
    const prev = nav.back[nav.back.length - 1];
    setNav({ back: nav.back.slice(0, -1), forward: [source, ...nav.forward] });
    setSource(prev);
  }, [nav, source]);

  const goForward = useCallback(() => {
    if (nav.forward.length === 0) return;
    const next = nav.forward[0];
    setNav({ back: [...nav.back, source], forward: nav.forward.slice(1) });
    setSource(next);
  }, [nav, source]);

  // Handle Haven OS Gate Explorer "Open in Haven Tunes" bridge event
  useEffect(() => {
    if (!haven.pendingOpenEntityKey) return;
    const match = haven.allItems.find(
      (i) => i.entityKey === haven.pendingOpenEntityKey || i.id === haven.pendingOpenEntityKey,
    );
    if (match) {
      setSource('all');
      setSelectedId(match.id);
      haven.clearPendingOpenEntity();
      void player.playItem(match, haven.allItems);
    }
  }, [haven, player]);

  const sourceItems = useMemo(() => haven.itemsForSource(source), [haven, source]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sourceItems;
    return sourceItems.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.artist.toLowerCase().includes(q) ||
        i.album.toLowerCase().includes(q) ||
        i.grp.toLowerCase().includes(q) ||
        i.tags.some((t) => t.toLowerCase().includes(q)) ||
        (i.cid && i.cid.toLowerCase().includes(q)),
    );
  }, [search, sourceItems]);

  const handleCreatePlaylist = () => {
    const pl = haven.createPlaylist();
    selectSource(pl.id as SourceId);
    setPlaylistDraft(pl.name);
    setRenamingPlaylist(true);
  };

  const handleGenius = () => {
    const seed =
      haven.allItems.find((i) => i.id === selectedId) ?? visibleItems[0] ?? haven.allItems[0];
    if (!seed) {
      haven.showToast('Select a track first to build a Genius Mix.', 'warn');
      return;
    }
    haven.runGenius(seed);
    selectSource('genius');
  };

  const activeDao = source.startsWith('dao:')
    ? haven.daos.find((d) => d.gateId === source.slice(4))
    : null;

  const activePlaylist = source.startsWith('pl:')
    ? haven.playlists.find((p) => p.id === source) ?? null
    : null;

  useEffect(() => {
    setRenamingPlaylist(false);
  }, [activePlaylist?.id]);

  const inspectedItem = useMemo(
    () => haven.allItems.find((i) => i.id === selectedId) ?? player.currentItem ?? null,
    [haven.allItems, player.currentItem, selectedId],
  );

  // Drop-to-play: a dropped audio/video/image file plays immediately as a
  // local library item (session-only object URL; never uploaded).
  const [draggingFile, setDraggingFile] = useState(false);
  const dragCounterRef = useRef(0);
  const handleDropPlay = async (files: FileList | null): Promise<void> => {
    const f = files?.[0];
    if (!f) return;
    let mime = f.type;
    if (!mime || mime === 'application/octet-stream') {
      try {
        const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
        mime = sniffMimeType(head) ?? mime;
      } catch {
        // fall through with the declared type
      }
    }
    const kind = mime.startsWith('audio/')
      ? 'audio'
      : mime.startsWith('video/')
        ? 'video'
        : mime.startsWith('image/')
          ? 'image'
          : null;
    if (!kind) {
      haven.showToast("Tunes plays audio, video and pictures — that file type isn't playable here.", 'warn');
      return;
    }
    const id = `local:${crypto.randomUUID()}`;
    const item: MediaItem = {
      id,
      entityKey: id,
      grp: kind === 'audio' ? 'haven.audio.full' : kind === 'video' ? 'haven.video.full' : 'haven.image.full',
      kind,
      title: f.name.replace(/\.[^.]+$/, '') || f.name,
      artist: 'Local file',
      album: '',
      creator: '',
      description: '',
      mimeType: mime || 'application/octet-stream',
      durationSec: 0,
      sizeBytes: f.size,
      createdAtBlock: 0,
      createdAtMs: Date.now(),
      mediaUrl: URL.createObjectURL(f),
      encrypted: false,
      tags: [],
      rating: 0,
      plays: 0,
    };
    haven.addLocalPublishedItem(item);
    void player.playItem(item, [item, ...haven.allItems.filter((i) => i.id !== item.id)]);
  };

  return (
    <div
      className="w2k-app"
      style={{ position: 'relative' }}
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          dragCounterRef.current += 1;
          setDraggingFile(true);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        dragCounterRef.current -= 1;
        if (dragCounterRef.current <= 0) {
          dragCounterRef.current = 0;
          setDraggingFile(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragCounterRef.current = 0;
        setDraggingFile(false);
        void handleDropPlay(e.dataTransfer.files);
      }}
      onPaste={(e) => {
        // Paste-to-play (copied files / screenshots as audio): same path as
        // drop-to-play, unless the clipboard carries text for a text field.
        if (!e.clipboardData.files?.length) return;
        const target = e.target as HTMLElement;
        const typingText =
          target instanceof HTMLTextAreaElement ||
          target.isContentEditable ||
          (target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox' && target.type !== 'file');
        if (typingText && e.clipboardData.getData('text/plain')) return;
        e.preventDefault();
        void handleDropPlay(e.clipboardData.files);
      }}
    >
      <h1 className="w2k-sr-only">Music &amp; Video</h1>
      {draggingFile && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', inset: 8, zIndex: 50, pointerEvents: 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '3px dashed #000080', background: 'rgba(192,192,192,0.85)',
            color: '#000080', fontWeight: 'bold', fontSize: 18,
          }}
        >
          Drop or paste to play
        </div>
      )}
      <MenuBar
        viewMode={viewMode}
        setViewMode={setViewMode}
        setSource={selectSource}
        onCreatePlaylist={handleCreatePlaylist}
        showInspector={showInspector}
        onToggleInspector={() => setShowInspector((s) => !s)}
        winampMode={winampMode}
        onToggleWinamp={toggleWinamp}
      />

      <Toolbar
        viewMode={viewMode}
        setViewMode={setViewMode}
        search={search}
        setSearch={setSearch}
        canBack={nav.back.length > 0}
        canForward={nav.forward.length > 0}
        onBack={goBack}
        onForward={goForward}
        winampMode={winampMode}
        onToggleWinamp={toggleWinamp}
      />

      {winampMode ? (
        <WinampPlayer skin={activeSkin} items={visibleItems} onExit={() => setWinampMode(false)} onChangeSkin={() => setSkinPickerOpen(true)} />
      ) : (
      <div className="w2k-body">
        <Sidebar source={source} onSelect={selectSource} />

        <main className="w2k-main">
          {activeDao && (
            <div className="w2k-dao-banner">
              <div>
                <strong>{activeDao.name}</strong> ({activeDao.symbol}) — needs its token to open
                {activeDao.balanceFormatted != null && (
                  <span> · Your balance: {activeDao.balanceFormatted}</span>
                )}
              </div>
              <button
                className="w2k-btn w2k-btn-xs"
                onClick={() => void haven.unlockGate(activeDao.gateId)}
                disabled={haven.unlockingGateId === activeDao.gateId}
              >
                {haven.keyring[activeDao.gateId]
                  ? `✓ Unlocked`
                  : haven.unlockingGateId === activeDao.gateId
                    ? 'Signing…'
                    : '🔑 Unlock this folder once'}
              </button>
            </div>
          )}

          {activePlaylist && (
            <div className="w2k-dao-banner" key={activePlaylist.id}>
              <div>
                {renamingPlaylist && activePlaylist ? (
                  <>
                    <input
                      className="w2k-input"
                      aria-label="Playlist name"
                      value={playlistDraft}
                      autoFocus
                      onChange={(e) => setPlaylistDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const n = playlistDraft.trim();
                          if (n) haven.renamePlaylist(activePlaylist.id, n);
                          closeRename();
                        }
                        if (e.key === 'Escape') closeRename();
                      }}
                    />{' '}
                    <button
                      className="w2k-btn w2k-btn-xs"
                      onClick={() => {
                        const n = playlistDraft.trim();
                        if (n) haven.renamePlaylist(activePlaylist.id, n);
                        closeRename();
                      }}
                    >
                      Save
                    </button>{' '}
                    <button className="w2k-btn w2k-btn-xs" onClick={closeRename}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <strong>♫ {activePlaylist.name}</strong> · {activePlaylist.trackIds.length} item
                    {activePlaylist.trackIds.length === 1 ? '' : 's'}
                  </>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {!renamingPlaylist && (
                  <button
                    ref={renameBtnRef}
                    className="w2k-btn w2k-btn-xs"
                    onClick={() => {
                      setPlaylistDraft(activePlaylist.name);
                      setRenamingPlaylist(true);
                    }}
                  >
                    Rename
                  </button>
                )}
                <button
                  className="w2k-btn w2k-btn-xs"
                  onClick={() => {
                    haven.deletePlaylist(activePlaylist.id);
                    selectSource('all');
                  }}
                >
                  Delete Playlist
                </button>
              </div>
            </div>
          )}

          <VideoTheater />

          {source === 'settings' ? (
            <SettingsView />
          ) : viewMode === 'list' ? (
            <ListView
              items={visibleItems}
              selectedId={selectedId}
              onSelect={setSelectedId}
              activePlaylistId={activePlaylist?.id ?? null}
            />
          ) : viewMode === 'grid' ? (
            <GridView items={visibleItems} selectedId={selectedId} onSelect={setSelectedId} />
          ) : (
            <CoverFlowView items={visibleItems} selectedId={selectedId} onSelect={setSelectedId} />
          )}

          {showInspector && inspectedItem && source !== 'settings' && (
            <div className="w2k-inspector">
              <div className="w2k-inspector-meta">
                <strong>{inspectedItem.title}</strong>
                <span className="w2k-inspector-sep">·</span>
                <span>{plainKind(inspectedItem)}</span>
                {inspectedItem.sizeBytes ? (
                  <>
                    <span className="w2k-inspector-sep">·</span>
                    <span>{formatSize(inspectedItem.sizeBytes)}</span>
                  </>
                ) : null}
                {inspectedItem.cid ? (
                  <>
                    <span className="w2k-inspector-sep">·</span>
                    <code className="w2k-mono" title={inspectedItem.cid}>
                      {inspectedItem.pieceCid ? 'Stored file: ' : 'File ID: '}
                      {inspectedItem.cid.slice(0, 14)}…
                    </code>
                  </>
                ) : null}
              </div>
              <div className="w2k-inspector-actions">
                <button
                  className="w2k-btn w2k-btn-xs"
                  onClick={() => void player.playItem(inspectedItem, visibleItems)}
                >
                  ▶ Play
                </button>
                {haven.playlists.length > 0 && (
                  <select
                    className="w2k-input w2k-inspector-select"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        haven.addToPlaylist(e.target.value, inspectedItem.id);
                      }
                    }}
                  >
                    <option value="">+ Add to Playlist…</option>
                    {haven.playlists.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                )}
                {inspectedItem.cid && (
                  <button
                    className="w2k-btn w2k-btn-xs"
                    onClick={() => {
                      void navigator.clipboard?.writeText(inspectedItem.cid!);
                      haven.showToast('Copied file ID.', 'ok');
                    }}
                  >
                    Copy file ID
                  </button>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
      )}

      <SkinPicker
        open={skinPickerOpen}
        onClose={() => setSkinPickerOpen(false)}
        activeId={activeSkin.id}
        candidates={skinCandidates(haven.allItems)}
        onPickCandidate={loadLibrarySkin}
        onRefresh={() => void haven.refreshLibrary(true)}
        onPickItem={(s) => { revokeSkinUrls(activeSkin); setActiveSkin(s); setSkinPickerOpen(false); setWinampMode(true); haven.showToast(`Winamp skin "${s.name}" loaded.`, 'ok'); }}
      />
      {!winampMode && <StatusBar items={visibleItems} onCreatePlaylist={handleCreatePlaylist} onGenius={handleGenius} />}

      {haven.toast && (
        <div className={`w2k-toast ${haven.toast.tone || 'info'}`} role="status">{haven.toast.text}</div>
      )}
    </div>
  );
}

export function App() {
  return (
    <HavenProvider>
      <PlayerProvider>
        <HavenTunesShell />
      </PlayerProvider>
    </HavenProvider>
  );
}

export default App;
