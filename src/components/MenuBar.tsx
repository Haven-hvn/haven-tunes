import { useEffect, useRef, useState } from 'react';
import type { SourceId, ViewMode } from '../types';
import { useHaven } from '../state/HavenContext';
import { usePlayer } from '../state/PlayerContext';

interface MenuBarProps {
  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;
  setSource: (s: SourceId) => void;
  onCreatePlaylist: () => void;
  showInspector: boolean;
  onToggleInspector: () => void;
  winampMode?: boolean;
  onToggleWinamp?: () => void;
}

export function MenuBar({
  viewMode,
  setViewMode,
  setSource,
  onCreatePlaylist,
  showInspector,
  onToggleInspector,
  winampMode,
  onToggleWinamp,
}: MenuBarProps) {
  const haven = useHaven();
  const player = usePlayer();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const act = (fn: () => void) => {
    fn();
    setOpenMenu(null);
  };

  return (
    <div className="win2k-menubar" ref={barRef}>
      <div className="win2k-menu-wrap">
        <button
          aria-haspopup="menu"
          aria-expanded={openMenu === 'file'}
          className={`win2k-menu-btn ${openMenu === 'file' ? 'open' : ''}`}
          onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}
        >
          <u>F</u>ile
        </button>
        {openMenu === 'file' && (
          <div className="win2k-dropdown">
            <button onClick={() => act(onCreatePlaylist)}>New Playlist…</button>
            <button
              onClick={() =>
                act(() => {
                  // Embedded: the desktop opens Share Files beside this
                  // window. Standalone: open the desktop deep-linked there.
                  if (!haven.openDesktopApp('haven-bay')) {
                    haven.showToast('Use Share Files on your desktop to add a file here.', 'info');
                  }
                })
              }
            >
              Share a file…
            </button>
            <div className="win2k-sep" />
            <button onClick={() => act(() => void haven.refreshLibrary(true))}>Look for files again</button>
            <button onClick={() => act(() => setSource('settings'))}>Settings…</button>
          </div>
        )}
      </div>

      <div className="win2k-menu-wrap">
        <button
          aria-haspopup="menu"
          aria-expanded={openMenu === 'controls'}
          className={`win2k-menu-btn ${openMenu === 'controls' ? 'open' : ''}`}
          onClick={() => setOpenMenu(openMenu === 'controls' ? null : 'controls')}
        >
          <u>C</u>ontrols
        </button>
        {openMenu === 'controls' && (
          <div className="win2k-dropdown">
            <button onClick={() => act(player.togglePlay)}>{player.isPlaying ? 'Pause' : 'Play'}</button>
            <button onClick={() => act(player.next)}>Next Track</button>
            <button onClick={() => act(player.prev)}>Previous Track</button>
            <div className="win2k-sep" />
            <button onClick={() => act(player.toggleShuffle)}>
              {player.shuffle ? '✓ ' : ''}Shuffle
            </button>
            <button onClick={() => act(player.cycleRepeat)}>
              Repeat: {player.repeat.toUpperCase()}
            </button>
          </div>
        )}
      </div>

      <div className="win2k-menu-wrap">
        <button
          aria-haspopup="menu"
          aria-expanded={openMenu === 'view'}
          className={`win2k-menu-btn ${openMenu === 'view' ? 'open' : ''}`}
          onClick={() => setOpenMenu(openMenu === 'view' ? null : 'view')}
        >
          <u>V</u>iew
        </button>
        {openMenu === 'view' && (
          <div className="win2k-dropdown">
            <button onClick={() => act(() => setViewMode('list'))}>
              {viewMode === 'list' ? '✓ ' : ''}as List
            </button>
            <button onClick={() => act(() => setViewMode('grid'))}>
              {viewMode === 'grid' ? '✓ ' : ''}as Grid
            </button>
            <button onClick={() => act(() => setViewMode('coverflow'))}>
              {viewMode === 'coverflow' ? '✓ ' : ''}as Cover Flow
            </button>
            <div className="win2k-sep" />
            <button onClick={() => act(onToggleInspector)}>
              {showInspector ? '✓ ' : ''}Track Inspector Bar
            </button>
            {onToggleWinamp && (
              <button onClick={() => act(onToggleWinamp)}>
                {winampMode ? '✓ ' : ''}Winamp Mode (.wsz skins)
              </button>
            )}
            <button
              onClick={() =>
                act(() => haven.updateConfig({ showDemoTracks: !haven.config.showDemoTracks }))
              }
            >
              {haven.config.showDemoTracks ? '✓ ' : ''}Show Demo Synth Tracks
            </button>
          </div>
        )}
      </div>

      <div className="win2k-menu-wrap">
        <button
          aria-haspopup="menu"
          aria-expanded={openMenu === 'dao'}
          className={`win2k-menu-btn ${openMenu === 'dao' ? 'open' : ''}`}
          onClick={() => setOpenMenu(openMenu === 'dao' ? null : 'dao')}
        >
          <u>D</u>ataDAOs
        </button>
        {openMenu === 'dao' && (
          <div className="win2k-dropdown">
            {haven.wallet.connected ? (
              <button onClick={() => act(haven.disconnect)}>
                Disconnect Wallet ({haven.wallet.address?.slice(0, 6)}…{haven.wallet.address?.slice(-4)})
              </button>
            ) : (
              <button onClick={() => act(() => void haven.connect())}>Connect wallet…</button>
            )}
            <button onClick={() => act(haven.clearKeyring)}>
              Lock folders again ({Object.keys(haven.keyring).length})
            </button>
            <div className="win2k-sep" />
            <button onClick={() => act(() => setSource('community'))}>Browse shared files</button>
          </div>
        )}
      </div>

      <div className="win2k-menu-wrap">
        <button
          aria-haspopup="menu"
          aria-expanded={openMenu === 'help'}
          className={`win2k-menu-btn ${openMenu === 'help' ? 'open' : ''}`}
          onClick={() => setOpenMenu(openMenu === 'help' ? null : 'help')}
        >
          <u>H</u>elp
        </button>
        {openMenu === 'help' && (
          <div className="win2k-dropdown">
            <button
              onClick={() =>
                act(() =>
                  haven.showToast(
                    'Music & Video — plays the same shared files as the rest of this desktop.',
                    'info',
                  ),
                )
              }
            >
              About
            </button>
          </div>
        )}
      </div>

      <div className="win2k-menubar-right">
        {haven.osBridgeActive ? (
          <span
            className="win2k-net-pill"
            title="Connected to the desktop — unlocks are shared"
          >
            <span className="win2k-led ok" />
            DESKTOP ✓
          </span>
        ) : (
          <a
            className="win2k-net-pill"
            href="https://web3-desktop.pinme.dev/?app=haven-media"
            target="_blank"
            rel="noopener noreferrer"
            title="Open inside Desktop 98 to share your wallet and unlocks"
          >
            <span className="win2k-led busy" />
            STANDALONE ↗
          </a>
        )}
        <span className="win2k-net-pill" title={haven.config.arkivRpcUrl}>
          <span className={`win2k-led ${haven.scanError ? 'err' : haven.scanning ? 'busy' : 'ok'}`} />
          {haven.config.arkivPreset.toUpperCase()}
          {haven.blockNumber ? ` #${haven.blockNumber}` : ''}
        </span>
      </div>
    </div>
  );
}
