import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  DataDaoEntry,
  GateStanding,
  HavenConfig,
  MediaItem,
  Playlist,
  SourceId,
  ToastMessage,
  WalletState,
} from '../types';
import { loadConfig, saveConfig } from '../lib/config';
import {
  buildDataDaoDirectory,
  fetchHavenMediaLibrary,
  loadCachedMediaLibrary,
  parseBridgeEntityToMedia,
} from '../lib/arkiv';
import { connectWallet, inspectDaoGateStanding, type Eip1193Provider } from '../lib/evm';
import {
  deserializeBridgeVetKey,
  unlockGateViaVetKd,
  type UnlockedGateKey,
} from '../lib/aol';
import {
  registerHavenOsBridge,
  type HavenOsBridgeClient,
  type HavenOsBridgeConfig,
} from '../lib/osBridge';
import { DEMO_MEDIA_ITEMS } from '../data/demoLibrary';

const PLAYLISTS_KEY = 'haven-tunes-2000:playlists:v1';
const META_KEY = 'haven-tunes-2000:meta:v1';

interface LocalMeta {
  ratings: Record<string, number>;
  plays: Record<string, number>;
}

function loadPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    // Shape-guard: valid JSON of the wrong shape must not crash the
    // library (downstream .find/.map assume Playlist objects).
    return parsed.filter(
      (p): p is Playlist =>
        !!p &&
        typeof p === 'object' &&
        typeof (p as Playlist).id === 'string' &&
        Array.isArray((p as Playlist).trackIds),
    );
  } catch {
    return [];
  }
}

function loadLocalMeta(): LocalMeta {
  const empty: LocalMeta = { ratings: {}, plays: {} };
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalMeta> | null;
    if (!parsed || typeof parsed !== 'object') return empty;
    return {
      ratings: parsed.ratings && typeof parsed.ratings === 'object' ? parsed.ratings : {},
      plays: parsed.plays && typeof parsed.plays === 'object' ? parsed.plays : {},
    };
  } catch {
    return empty;
  }
}

interface HavenContextValue {
  config: HavenConfig;
  updateConfig: (patch: Partial<HavenConfig>) => void;
  wallet: WalletState;
  osBridgeActive: boolean;
  osBridgeOrigin: string | null;
  providerRef: React.MutableRefObject<Eip1193Provider | null>;
  connect: () => Promise<void>;
  disconnect: () => void;
  scanning: boolean;
  scanError: string | null;
  blockNumber: number | null;
  lastScanMs: number | null;
  refreshLibrary: (forceRpc?: boolean) => Promise<void>;
  liveItems: MediaItem[];
  allItems: MediaItem[];
  daos: DataDaoEntry[];
  keyring: Record<string, UnlockedGateKey>;
  unlockingGateId: string | null;
  unlockGate: (gateId: string, epoch?: number) => Promise<UnlockedGateKey | null>;
  clearKeyring: () => void;
  standingFor: (item: MediaItem) => GateStanding;
  playlists: Playlist[];
  createPlaylist: (name?: string, trackIds?: string[]) => Playlist;
  renamePlaylist: (playlistId: string, name: string) => void;
  addToPlaylist: (playlistId: string, trackId: string) => void;
  removeFromPlaylist: (playlistId: string, trackId: string) => void;
  deletePlaylist: (playlistId: string) => void;
  setRating: (id: string, rating: number) => void;
  recordPlay: (id: string) => void;
  addLocalPublishedItem: (item: MediaItem) => void;
  geniusSeedId: string | null;
  geniusIds: string[];
  runGenius: (seedItem: MediaItem) => void;
  itemsForSource: (source: SourceId) => MediaItem[];
  pendingOpenEntityKey: string | null;
  clearPendingOpenEntity: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  /**
   * Open another Desktop 98 app: inside the desktop this asks the host to
   * open a window (unlocks/wallet carry over); standalone it opens the
   * desktop deep link in a new tab instead of dead-ending in a toast.
   */
  openDesktopApp: (appId: string, params?: { entityKey?: string; gateKey?: string }) => boolean;
}

const HavenContext = createContext<HavenContextValue | null>(null);

let toastSeq = 0;
let welcomeToastShown = false;

/** Plain words first for errors shown in toasts. */
export function plainToastError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  const lower = raw.toLowerCase();
  if (lower.includes('user rejected') || lower.includes('user denied') || lower.includes('rejected the request')) {
    return 'Cancelled — nothing was signed.';
  }
  if (lower.includes('insufficient funds')) return 'Not enough funds — add funds and try again.';
  const first = raw.split('\n').find((l) => l.trim().length > 0) ?? raw;
  return first.length > 120 ? `${first.slice(0, 120)}…` : first;
}

export function HavenProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<HavenConfig>(() => loadConfig());
  const [wallet, setWallet] = useState<WalletState>({
    connected: false,
    address: null,
    chainId: null,
    providerName: null,
  });
  const [osBridgeActive, setOsBridgeActive] = useState(false);
  const [osBridgeOrigin, setOsBridgeOrigin] = useState<string | null>(null);
  const bridgeRef = useRef<HavenOsBridgeClient | null>(null);
  const providerRef = useRef<Eip1193Provider | null>(null);
  const configRef = useRef<HavenConfig>(config);
  configRef.current = config;
  const walletRef = useRef<WalletState>(wallet);
  walletRef.current = wallet;

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [blockNumber, setBlockNumber] = useState<number | null>(null);
  const [lastScanMs, setLastScanMs] = useState<number | null>(null);
  // Parse the cached library once (it was previously JSON-parsed twice at
  // mount — once for items, once for the DAO directory built from it).
  const [initialCache] = useState<MediaItem[]>(() => loadCachedMediaLibrary(loadConfig().arkivRpcUrl));
  const [liveItems, setLiveItems] = useState<MediaItem[]>(initialCache);
  const [localPublished, setLocalPublished] = useState<MediaItem[]>([]);
  const [daos, setDaos] = useState<DataDaoEntry[]>(() => buildDataDaoDirectory(initialCache));
  const [keyring, setKeyring] = useState<Record<string, UnlockedGateKey>>({});
  const [unlockingGateId, setUnlockingGateId] = useState<string | null>(null);
  // Cold deep link: Desktop 98 puts ?entityKey=… in the iframe URL on first
  // open, but the openEntity bridge event can beat this listener registering.
  // Seed from the URL so a cold "Open in Music & Video" keeps its file; warm
  // opens still arrive via the bridge event below.
  const [pendingOpenEntityKey, setPendingOpenEntityKey] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('entityKey');
    } catch {
      return null;
    }
  });

  const [playlists, setPlaylists] = useState<Playlist[]>(() => loadPlaylists());
  const [localMeta, setLocalMeta] = useState<LocalMeta>(() => loadLocalMeta());
  const [geniusSeedId, setGeniusSeedId] = useState<string | null>(null);
  const [geniusIds, setGeniusIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    toastSeq += 1;
    const id = toastSeq;
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3400);
  }, []);

  const openDesktopApp = useCallback(
    (appId: string, params?: { entityKey?: string; gateKey?: string }): boolean => {
      const embedded = typeof window !== 'undefined' && window.parent !== window;
      if (embedded && osBridgeOrigin) {
        window.parent.postMessage(
          { type: 'HAVEN_OS_OPEN_APP', appId, ...(params ? { params } : {}) },
          osBridgeOrigin,
        );
        return true;
      }
      const url = new URL('https://web3-desktop.pinme.dev/');
      url.searchParams.set('app', appId);
      if (params?.entityKey) url.searchParams.set('entityKey', params.entityKey);
      if (params?.gateKey) url.searchParams.set('gateKey', params.gateKey);
      return window.open(url.toString(), '_blank', 'noopener,noreferrer') !== null;
    },
    [osBridgeOrigin],
  );

  const updateConfig = useCallback((patch: Partial<HavenConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveConfig(next);
      return next;
    });
  }, []);

  // Sequence guards: overlapping syncs (welcome + entitiesChanged bursts +
  // manual refreshes) must not let a slower older snapshot win.
  const syncSeqRef = useRef(0);
  const refreshSeqRef = useRef(0);

  const syncFromBridgeEntities = useCallback(
    async (bridge: HavenOsBridgeClient, forceRefresh = false): Promise<boolean> => {
      const seq = ++syncSeqRef.current;
      const t0 = performance.now();
      try {
        const rawList = await bridge.getEntities({ grpPrefix: 'haven.', refresh: forceRefresh });
        if (seq !== syncSeqRef.current) return false;
        if (!Array.isArray(rawList) || rawList.length === 0) return false;
        const parsed: MediaItem[] = [];
        const seen = new Set<string>();
        for (const ent of rawList) {
          if (!ent || typeof ent !== 'object') continue;
          const item = parseBridgeEntityToMedia(ent as Record<string, unknown>, configRef.current);
          if (item && !seen.has(item.id)) {
            seen.add(item.id);
            parsed.push(item);
          }
        }
        parsed.sort((a, b) => b.createdAtBlock - a.createdAtBlock || b.createdAtMs - a.createdAtMs);
        setLiveItems(parsed);
        setDaos(buildDataDaoDirectory(parsed));
        setLastScanMs(Math.round(performance.now() - t0));
        setScanError(null);
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  const refreshLibrary = useCallback(
    async (forceRpc = false) => {
      const seq = ++refreshSeqRef.current;
      const isCurrent = () => seq === refreshSeqRef.current;
      setScanning(true);
      setScanError(null);

      // Prefer Haven OS shared Arkiv entity cache when embedded
      if (bridgeRef.current?.connectedToHost) {
        const ok = await syncFromBridgeEntities(bridgeRef.current, forceRpc);
        if (!isCurrent()) return;
        if (ok) {
          setScanning(false);
          return;
        }
      }

      try {
        const res = await fetchHavenMediaLibrary(config);
        if (!isCurrent()) return;
        setBlockNumber(res.blockNumber);
        setLastScanMs(res.elapsedMs);
        if (res.error) {
          setScanError(res.error);
        }
        setLiveItems(res.items);
        setDaos(buildDataDaoDirectory(res.items));
      } catch (err) {
        if (!isCurrent()) return;
        setScanError(plainToastError(err, 'Could not load the library'));
      } finally {
        if (isCurrent()) setScanning(false);
      }
    },
    [config, syncFromBridgeEntities],
  );

  // Cross-site Haven OS Bridge (haven-os:v1) handshake & live sync
  useEffect(() => {
    const bridge = registerHavenOsBridge({ appId: 'haven-tunes' });
    if (!bridge) return;
    bridgeRef.current = bridge;

    let cancelled = false;
    void bridge.waitForWelcome(2000).then((welcome) => {
      if (cancelled || !welcome) return;
      setOsBridgeActive(true);
      setOsBridgeOrigin(bridge.hostOrigin);
      providerRef.current = bridge.provider as unknown as Eip1193Provider;

      // Sync active Control Panel config from Haven OS
      if (welcome.config) {
        updateConfig({
          arkivPreset: welcome.config.arkivRpcUrl.includes('127.0.0.1')
            ? 'localhost'
            : welcome.config.arkivRpcUrl.includes('rabdi')
              ? 'rabdi'
              : 'custom',
          arkivRpcUrl: welcome.config.arkivRpcUrl,
          ipfsGateway: welcome.config.ipfsGateway,
          aolCanisterId: welcome.config.havenAolCanisterId,
          icpHost: welcome.config.icpHost,
          ...(welcome.config.filecoinChainId === 314 || welcome.config.filecoinChainId === 314159
            ? { filecoinChainId: welcome.config.filecoinChainId }
            : {}),
          ...(typeof welcome.config.synapseEnableCdn === 'boolean'
            ? { synapseEnableCdn: welcome.config.synapseEnableCdn }
            : {}),
        });
      }

      // Auto-attach Haven OS shared wallet if already connected
      if (welcome.wallet?.address) {
        setWallet({
          connected: true,
          address: welcome.wallet.address.toLowerCase(),
          chainId: welcome.wallet.chainId ?? 1,
          providerName: welcome.wallet.walletName
            ? `${welcome.wallet.walletName} (Haven OS)`
            : 'Haven OS Shared Wallet',
        });
        // Once per page load, not on every Music & Video window open.
        if (!welcomeToastShown) {
          welcomeToastShown = true;
          showToast(
            `Attached to Haven OS Shared Wallet (${welcome.wallet.address.slice(0, 6)}…${welcome.wallet.address.slice(-4)})`,
            'ok',
          );
        }
      }

      // Pull shared Arkiv entities immediately from Haven OS cache
      void syncFromBridgeEntities(bridge, false);
    });

    const offAccounts = bridge.onEvent('accountsChanged', (data) => {
      const accounts = Array.isArray(data) ? (data as string[]) : [];
      if (accounts.length > 0 && accounts[0]) {
        providerRef.current = bridge.provider as unknown as Eip1193Provider;
        setWallet((prev) => ({
          connected: true,
          address: accounts[0].toLowerCase(),
          chainId: prev.chainId ?? 1,
          providerName: 'Haven OS Shared Wallet',
        }));
      } else {
        setWallet({ connected: false, address: null, chainId: null, providerName: null });
      }
    });

    const offChain = bridge.onEvent('chainChanged', (data) => {
      const hex = String(data || '0x1');
      const id = parseInt(hex, 16) || 1;
      setWallet((prev) => (prev.connected ? { ...prev, chainId: id } : prev));
    });

    const offConfig = bridge.onEvent('configChanged', (data) => {
      const c = data as Partial<HavenOsBridgeConfig> | null;
      if (!c) return;
      updateConfig({
        ...(c.arkivRpcUrl ? { arkivRpcUrl: c.arkivRpcUrl } : {}),
        ...(c.ipfsGateway ? { ipfsGateway: c.ipfsGateway } : {}),
        ...(c.havenAolCanisterId ? { aolCanisterId: c.havenAolCanisterId } : {}),
        ...(c.icpHost ? { icpHost: c.icpHost } : {}),
        ...(c.filecoinChainId === 314 || c.filecoinChainId === 314159
          ? { filecoinChainId: c.filecoinChainId }
          : {}),
        ...(typeof c.synapseEnableCdn === 'boolean'
          ? { synapseEnableCdn: c.synapseEnableCdn }
          : {}),
      });
    });

    const offEntities = bridge.onEvent('entitiesChanged', () => {
      void syncFromBridgeEntities(bridge, false);
    });

    const offOpenEntity = bridge.onEvent('openEntity', (data) => {
      const key =
        typeof data === 'string'
          ? data
          : data && typeof data === 'object'
            ? String((data as { key?: unknown; entityKey?: unknown }).key ?? (data as { entityKey?: unknown }).entityKey ?? '')
            : '';
      if (key) {
        setPendingOpenEntityKey(key);
      }
    });

    return () => {
      cancelled = true;
      offAccounts();
      offChain();
      offConfig();
      offEntities();
      offOpenEntity();
    };
  }, [showToast, syncFromBridgeEntities, updateConfig]);

  useEffect(() => {
    // Config changes on every Settings keystroke (and on bridge
    // configChanged): debounce so typing a new shelf address coalesces
    // into one scan instead of a full paged scan per character. The
    // manual "Save & look again" button still refreshes immediately.
    const t = window.setTimeout(() => void refreshLibrary(false), 800);
    return () => window.clearTimeout(t);
  }, [refreshLibrary]);

  // Inspect on-chain ERC-20/721 metadata & balanceOf whenever the DAO set
  // or wallet changes. Keyed by gate-id signature, not liveItems identity:
  // every bridge sync replaces the items array, which used to re-inspect
  // 24 gates (multiple RPCs each) on every broadcast even when the set of
  // folders was unchanged.
  const daosRef = useRef(daos);
  daosRef.current = daos;
  const daoSignature = useMemo(
    () => daos.slice(0, 24).map((d) => d.gateId).join('|'),
    [daos],
  );
  useEffect(() => {
    const list = daosRef.current;
    if (list.length === 0) return;
    let cancelled = false;
    void (async () => {
      // Batch 4 at a time: each inspection fans out several RPC reads, and
      // 24-wide parallelism self-inflicts public-RPC rate limiting.
      const inspected: DataDaoEntry[] = [];
      const top = list.slice(0, 24);
      for (let i = 0; i < top.length; i += 4) {
        if (cancelled) return;
        inspected.push(...(await Promise.all(top.slice(i, i + 4).map((d) => inspectDaoGateStanding(d, wallet.address)))));
      }
      if (!cancelled) {
        setDaos((prev) => {
          const map = new Map(inspected.map((d) => [d.gateId, d]));
          return prev.map((d) => map.get(d.gateId) ?? d);
        });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet.address, daoSignature]);

  const connect = useCallback(async () => {
    try {
      if (bridgeRef.current?.connectedToHost) {
        const accounts = (await bridgeRef.current.provider.request({
          method: 'eth_requestAccounts',
        })) as string[];
        if (!accounts || accounts.length === 0) {
          throw new Error('Wallet connection cancelled.');
        }
        const chainHex = (await bridgeRef.current.provider.request({
          method: 'eth_chainId',
        })) as string;
        providerRef.current = bridgeRef.current.provider as unknown as Eip1193Provider;
        setWallet({
          connected: true,
          address: accounts[0].toLowerCase(),
          chainId: parseInt(chainHex, 16) || 1,
          providerName: 'Haven OS Shared Wallet',
        });
        showToast(
          `Connected via Haven OS Bridge (${accounts[0].slice(0, 6)}…${accounts[0].slice(-4)})`,
          'ok',
        );
        return;
      }

      const res = await connectWallet();
      providerRef.current = res.provider;
      setWallet({
        connected: true,
        address: res.address,
        chainId: res.chainId,
        providerName: res.providerName,
      });
      showToast(`Connected ${res.providerName} (${res.address.slice(0, 6)}…${res.address.slice(-4)})`, 'ok');
    } catch (err) {
      showToast(plainToastError(err, 'Wallet connection failed'), 'err');
    }
  }, [showToast]);

  const disconnect = useCallback(() => {
    providerRef.current = null;
    setWallet({ connected: false, address: null, chainId: null, providerName: null });
    // Disconnecting drops unlocked keys too (matching the desktop kernel):
    // folders must not stay open under a disconnected identity.
    setKeyring({});
    showToast('Wallet disconnected.', 'info');
  }, [showToast]);

  const unlockInFlightRef = useRef<Map<string, Promise<UnlockedGateKey | null>>>(new Map());

  const unlockGate = useCallback(
    async (gateId: string, epoch?: number): Promise<UnlockedGateKey | null> => {
      // Epoch-aware cache: a key unlocked for a previous 30-day epoch cannot
      // decrypt this epoch's files, so don't hand it back for a new epoch.
      const cached = keyring[gateId];
      if (cached && (epoch === undefined || cached.epoch === epoch)) return cached;
      // Dedupe concurrent unlocks (rapid play clicks on same-gate songs):
      // one signature prompt per gate+epoch, shared by all callers.
      const flightKey = `${gateId}:${epoch ?? 'current'}`;
      const inFlight = unlockInFlightRef.current.get(flightKey);
      if (inFlight) return inFlight;
      const promise = (async (): Promise<UnlockedGateKey | null> => {
      const dao = daos.find((d) => d.gateId === gateId);
      if (!dao) {
        showToast('This locked folder could not be found.', 'err');
        return null;
      }
      if (!wallet.connected || !wallet.address || !providerRef.current) {
        showToast('Connect your wallet first — one signature unlocks this folder everywhere.', 'warn');
        return null;
      }
      setUnlockingGateId(gateId);
      try {
        let key: UnlockedGateKey;

        // Exercise Haven OS shared VetKD keyring first when embedded
        if (bridgeRef.current?.connectedToHost) {
          const cached = await bridgeRef.current.getGateKey(
            {
              gateId,
              chainId: dao.chainId,
              chainVariant: dao.chainVariant,
              tokenAddress: dao.tokenAddress,
              threshold: dao.threshold,
              epoch,
            },
            epoch,
          );
          const resolved =
            cached ??
            (await bridgeRef.current.unlockGate({
              gateId,
              chainId: dao.chainId,
              chainVariant: dao.chainVariant,
              tokenAddress: dao.tokenAddress,
              threshold: dao.threshold,
              epoch,
            }));
          const bin = atob(resolved.rawKeyBase64);
          const rawKeyMaterial = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) rawKeyMaterial[i] = bin.charCodeAt(i);
          key = {
            gateId,
            epoch: resolved.epoch,
            rawKeyMaterial,
            vetKey: deserializeBridgeVetKey(resolved.vetKeyBase64),
            unlockedAt: Date.now(),
          };
        } else {
          key = await unlockGateViaVetKd({
            config,
            provider: providerRef.current,
            address: wallet.address,
            chainId: dao.chainId,
            chainVariant: dao.chainVariant,
            tokenAddress: dao.tokenAddress,
            threshold: dao.threshold,
            epoch,
            gateId,
          });
        }
        // Identity guard: if the wallet disconnected/switched while the
        // signature was pending, discard the result instead of storing
        // keys for the previous identity (disconnect also clears).
        const nowWallet = walletRef.current;
        if (
          !nowWallet.connected ||
          !nowWallet.address ||
          nowWallet.address.toLowerCase() !== wallet.address.toLowerCase()
        ) {
          showToast('Your wallet changed while unlocking — try again.', 'warn');
          return null;
        }
        setKeyring((prev) => ({ ...prev, [gateId]: key }));
        setDaos((prev) =>
          prev.map((d) =>
            d.gateId === gateId ? { ...d, standing: 'member', unlockedEpoch: key.epoch } : d,
          ),
        );
        showToast(`Unlocked ${dao.symbol}! Its files now open here and in every desktop app.`, 'ok');
        return key;
      } catch (err) {
        showToast(plainToastError(err, 'Unlock failed'), 'err');
        return null;
      } finally {
        setUnlockingGateId((cur) => (cur === gateId ? null : cur));
      }
      })();
      unlockInFlightRef.current.set(flightKey, promise);
      promise.then(
        () => unlockInFlightRef.current.delete(flightKey),
        () => unlockInFlightRef.current.delete(flightKey),
      );
      return promise;
    },
    [config, daos, keyring, showToast, wallet.address, wallet.connected],
  );

  const clearKeyring = useCallback(() => {
    setKeyring({});
    showToast('Locked all unlocked folders again.', 'info');
  }, [showToast]);

  const allItems = useMemo(() => {
    const merged = [
      ...localPublished,
      ...liveItems,
      ...(config.showDemoTracks ? DEMO_MEDIA_ITEMS : []),
    ];
    return merged.map((item) => ({
      ...item,
      rating: localMeta.ratings[item.id] ?? item.rating,
      plays: (localMeta.plays[item.id] ?? 0) + item.plays,
    }));
  }, [config.showDemoTracks, liveItems, localMeta, localPublished]);

  const standingFor = useCallback(
    (item: MediaItem): GateStanding => {
      if (!item.gate) return 'public';
      if (keyring[item.gate.gateId]) return 'member';
      const dao = daos.find((d) => d.gateId === item.gate!.gateId);
      return dao?.standing ?? 'unchecked';
    },
    [daos, keyring],
  );

  const createPlaylist = useCallback(
    (name?: string, trackIds: string[] = []): Playlist => {
      const pl: Playlist = {
        id: `pl:${Date.now().toString(36)}`,
        name: name?.trim() || `Untitled Playlist ${playlists.length + 1}`,
        trackIds,
        createdAt: Date.now(),
      };
      setPlaylists((prev) => {
        const next = [...prev, pl];
        localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(next));
        return next;
      });
      return pl;
    },
    [playlists.length],
  );

  const renamePlaylist = useCallback((playlistId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPlaylists((prev) => {
      const next = prev.map((p) => (p.id === playlistId ? { ...p, name: clean } : p));
      localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const addToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) => {
        const next = prev.map((p) =>
          p.id === playlistId && !p.trackIds.includes(trackId)
            ? { ...p, trackIds: [...p.trackIds, trackId] }
            : p,
        );
        localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(next));
        return next;
      });
      showToast('Added item to playlist.', 'ok');
    },
    [showToast],
  );

  const removeFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) => {
        const next = prev.map((p) =>
          p.id === playlistId ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) } : p,
        );
        localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(next));
        return next;
      });
      showToast('Removed item from playlist.', 'info');
    },
    [showToast],
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => {
        const next = prev.filter((p) => p.id !== playlistId);
        localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(next));
        return next;
      });
      showToast('Playlist deleted.', 'info');
    },
    [showToast],
  );

  const setRating = useCallback((id: string, rating: number) => {
    setLocalMeta((prev) => {
      const next = { ...prev, ratings: { ...prev.ratings, [id]: rating } };
      localStorage.setItem(META_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const recordPlay = useCallback((id: string) => {
    setLocalMeta((prev) => {
      const next = { ...prev, plays: { ...prev.plays, [id]: (prev.plays[id] ?? 0) + 1 } };
      localStorage.setItem(META_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const addLocalPublishedItem = useCallback((item: MediaItem) => {
    setLocalPublished((prev) => [item, ...prev]);
  }, []);

  const runGenius = useCallback(
    (seedItem: MediaItem) => {
      const scored = allItems
        .filter((it) => it.id !== seedItem.id)
        .map((it) => {
          let score = 0;
          if (it.kind === seedItem.kind) score += 3;
          if (it.gate?.gateId && it.gate.gateId === seedItem.gate?.gateId) score += 5;
          if (it.creator === seedItem.creator) score += 4;
          if (it.album === seedItem.album) score += 2;
          for (const t of it.tags) {
            if (seedItem.tags.includes(t)) score += 2;
          }
          return { it, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 20)
        .map((x) => x.it.id);
      setGeniusSeedId(seedItem.id);
      setGeniusIds([seedItem.id, ...scored]);
      showToast(`Genius Mix built from "${seedItem.title}" (${scored.length + 1} items).`, 'ok');
    },
    [allItems, showToast],
  );

  const itemsForSource = useCallback(
    (source: SourceId): MediaItem[] => {
      if (source === 'all' || source === 'community') return allItems;
      if (source === 'music') return allItems.filter((i) => i.kind === 'audio');
      if (source === 'videos') return allItems.filter((i) => i.kind === 'video');
      if (source === 'images') return allItems.filter((i) => i.kind === 'image');
      if (source === 'drips') return allItems.filter((i) => i.kind === 'drip');
      if (source === 'my-uploads') {
        if (!wallet.address) return localPublished;
        return allItems.filter((i) => i.creator === wallet.address || localPublished.some((l) => l.id === i.id));
      }
      if (source === 'smart-unlocked') {
        return allItems.filter((i) => {
          const st = standingFor(i);
          return st === 'public' || st === 'member';
        });
      }
      if (source === 'smart-recent') {
        return [...allItems].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 30);
      }
      if (source === 'smart-attested') {
        return allItems.filter((i) => i.attestation?.verified);
      }
      if (source === 'smart-top') {
        return [...allItems].sort((a, b) => b.plays - a.plays || b.rating - a.rating).slice(0, 25);
      }
      if (source === 'genius') {
        const set = new Set(geniusIds);
        return geniusIds
          .map((id) => allItems.find((i) => i.id === id))
          .filter((x): x is MediaItem => Boolean(x) && set.has(x!.id));
      }
      if (source.startsWith('dao:')) {
        const gateId = source.slice(4);
        return allItems.filter((i) => i.gate?.gateId === gateId);
      }
      if (source.startsWith('pl:')) {
        const pl = playlists.find((p) => p.id === source);
        if (!pl) return [];
        return pl.trackIds
          .map((id) => allItems.find((i) => i.id === id))
          .filter((x): x is MediaItem => Boolean(x));
      }
      return allItems;
    },
    [allItems, geniusIds, localPublished, playlists, standingFor, wallet.address],
  );

  const clearPendingOpenEntity = useCallback(() => setPendingOpenEntityKey(null), []);

  return (
    <HavenContext.Provider
      value={{
        config,
        updateConfig,
        wallet,
        osBridgeActive,
        osBridgeOrigin,
        providerRef,
        connect,
        disconnect,
        scanning,
        scanError,
        blockNumber,
        lastScanMs,
        refreshLibrary,
        liveItems,
        allItems,
        daos,
        keyring,
        unlockingGateId,
        unlockGate,
        clearKeyring,
        standingFor,
        playlists,
        createPlaylist,
        renamePlaylist,
        addToPlaylist,
        removeFromPlaylist,
        deletePlaylist,
        setRating,
        recordPlay,
        addLocalPublishedItem,
        geniusSeedId,
        geniusIds,
        runGenius,
        itemsForSource,
        pendingOpenEntityKey,
        clearPendingOpenEntity,
        toast,
        showToast,
        openDesktopApp,
      }}
    >
      {children}
    </HavenContext.Provider>
  );
}

export function useHaven(): HavenContextValue {
  const ctx = useContext(HavenContext);
  if (!ctx) throw new Error('useHaven must be used within HavenProvider');
  return ctx;
}
