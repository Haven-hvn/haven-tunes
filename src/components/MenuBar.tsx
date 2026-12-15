import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { SourceId, ViewMode } from '../types';
import { useHaven } from '../state/HavenContext';
import { usePlayer } from '../state/PlayerContext';

const MENU_ORDER = ['file', 'controls', 'view', 'dao', 'help'];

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
      // Alt+letter mnemonics (the underlined letters): open that menu and
      // focus its first item. Where the browser reserves the combo (e.g.
      // Chrome's Alt+F) the keydown never reaches us — harmless either way.
      // Mac Option+letter yields non-ASCII e.key, which never matches.
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const idx = ['f', 'c', 'v', 'd', 'h'].indexOf(e.key.toLowerCase());
        if (idx >= 0) {
          e.preventDefault();
          setOpenMenu(MENU_ORDER[idx]);
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              barRef.current
                ?.querySelectorAll('.win2k-menu-wrap')[idx]
                ?.querySelector<HTMLButtonElement>('.win2k-dropdown button:not(:disabled)')
                ?.focus();
            }),
          );
          return;
        }
      }
      if (e.key !== 'Escape' || !openMenu) return;
      setOpenMenu(null);
      const idx = MENU_ORDER.indexOf(openMenu);
      requestAnimationFrame(() => {
        barRef.current?.querySelectorAll<HTMLButtonElement>('.win2k-menu-btn')[idx]?.focus();
      });
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const act = (fn: () => void) => {
    const name = openMenu;
    fn();
    setOpenMenu(null);
    if (name) {
      const idx = MENU_ORDER.indexOf(name);
      requestAnimationFrame(() => {
        barRef.current?.querySelectorAll<HTMLButtonElement>('.win2k-menu-btn')[idx]?.focus();
      });
    }
  };

  // Classic menubar keys: ←/→ move across menus (opening along the way),
  // ↓/↑ opens the focused menu and walks its items with wrap-around.
  const onBarKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const wrap = target.closest<HTMLElement>('.win2k-menu-wrap');
    if (!wrap || !barRef.current) return;
    const wraps = Array.from(barRef.current.querySelectorAll<HTMLElement>('.win2k-menu-wrap'));
    const wrapIdx = wraps.indexOf(wrap);
    if (wrapIdx < 0) return;
    const btn = wrap.querySelector<HTMLButtonElement>('.win2k-menu-btn');

    // Tabbing away closes the menu (focus moves on naturally; the outside-
    // mousedown closer never fires for keyboard tabbing).
    if (e.key === 'Tab' && openMenu) {
      setOpenMenu(null);
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (MENU_ORDER[wrapIdx] !== openMenu) {
        btn?.click();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const mounted = wrap.querySelectorAll<HTMLButtonElement>('.win2k-dropdown button:not(:disabled)');
            (e.key === 'ArrowDown' ? mounted[0] : mounted[mounted.length - 1])?.focus();
          }),
        );
        return;
      }
      const items = Array.from(wrap.querySelectorAll<HTMLButtonElement>('.win2k-dropdown button:not(:disabled)'));
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      const cur = idx === -1 ? (e.key === 'ArrowDown' ? -1 : 0) : idx;
      const nextIdx = e.key === 'ArrowDown' ? (cur + 1) % items.length : (cur - 1 + items.length) % items.length;
      items[nextIdx]?.focus();
      return;
    }

    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && target === btn) {
      e.preventDefault();
      const nextIdx = (wrapIdx + (e.key === 'ArrowRight' ? 1 : -1) + MENU_ORDER.length) % MENU_ORDER.length;
      if (openMenu) setOpenMenu(MENU_ORDER[nextIdx]);
      barRef.current.querySelectorAll<HTMLButtonElement>('.win2k-menu-btn')[nextIdx]?.focus();
    }
  };

  return (
    <div className="win2k-menubar" ref={barRef} onKeyDown={onBarKeyDown}>
      <div className="win2k-menu-wrap">
        <button
          aria-haspopup="menu"
          aria-expanded={openMenu === 'file'}
          aria-keyshortcuts="Alt+F"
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
          aria-keyshortcuts="Alt+C"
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
          aria-keyshortcuts="Alt+V"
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
          aria-keyshortcuts="Alt+D"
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
          aria-keyshortcuts="Alt+H"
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
