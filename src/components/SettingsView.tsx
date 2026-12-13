import { ARKIV_PRESETS } from '../lib/config';
import { useHaven } from '../state/HavenContext';

export function SettingsView() {
  const haven = useHaven();
  const cfg = haven.config;

  return (
    <div className="w2k-panel-scroll">
      <div className="w2k-groupbox">
        <div className="w2k-group-title">File shelf &amp; storage (advanced)</div>
        <div className="w2k-form-grid">
          <label htmlFor="w2k-preset">Preset</label>
          <select
            id="w2k-preset"
            className="w2k-input"
            value={cfg.arkivPreset}
            onChange={(e) => {
              const p = e.target.value as 'rabdi' | 'localhost' | 'custom';
              haven.updateConfig({
                arkivPreset: p,
                arkivRpcUrl: p === 'custom' ? cfg.arkivRpcUrl : ARKIV_PRESETS[p].rpcUrl,
              });
            }}
          >
            <option value="rabdi">{ARKIV_PRESETS.rabdi.label}</option>
            <option value="localhost">{ARKIV_PRESETS.localhost.label}</option>
            <option value="custom">Custom shelf address</option>
          </select>

          <label htmlFor="w2k-rpc">Shelf address</label>
          <input
            id="w2k-rpc"
            className="w2k-input w2k-mono"
            value={cfg.arkivRpcUrl}
            onChange={(e) => haven.updateConfig({ arkivPreset: 'custom', arkivRpcUrl: e.target.value })}
          />

          <label htmlFor="w2k-key">Access key</label>
          <input
            id="w2k-key"
            className="w2k-input w2k-mono"
            type="password"
            placeholder="Optional shelf access key"
            value={cfg.arkivAccessKey}
            onChange={(e) => haven.updateConfig({ arkivAccessKey: e.target.value })}
          />

          <label htmlFor="w2k-gateway">File server (advanced)</label>
          <input
            id="w2k-gateway"
            className="w2k-input w2k-mono"
            value={cfg.ipfsGateway}
            onChange={(e) => haven.updateConfig({ ipfsGateway: e.target.value })}
          />

          <label htmlFor="w2k-net">Storage network</label>
          <select
            id="w2k-net"
            className="w2k-input"
            value={cfg.filecoinChainId}
            onChange={(e) =>
              haven.updateConfig({ filecoinChainId: Number(e.target.value) === 314 ? 314 : 314159 })
            }
          >
            <option value={314159}>Test storage</option>
            <option value={314}>Main storage</option>
          </select>

          <label className="w2k-check">
            <input
              type="checkbox"
              checked={cfg.synapseEnableCdn}
              onChange={(e) => haven.updateConfig({ synapseEnableCdn: e.target.checked })}
            />
            Faster downloads
          </label>

          <label htmlFor="w2k-synapse">Storage service address</label>
          <input
            id="w2k-synapse"
            className="w2k-input w2k-mono"
            value={cfg.synapseBaseUrl}
            onChange={(e) => haven.updateConfig({ synapseBaseUrl: e.target.value })}
          />

          <label htmlFor="w2k-synkey">Storage access key</label>
          <input
            id="w2k-synkey"
            className="w2k-input w2k-mono"
            type="password"
            placeholder="Optional storage access key"
            value={cfg.synapseApiKey}
            onChange={(e) => haven.updateConfig({ synapseApiKey: e.target.value })}
          />

          <label htmlFor="w2k-canister">Unlock helper address</label>
          <input
            id="w2k-canister"
            className="w2k-input w2k-mono"
            value={cfg.aolCanisterId}
            onChange={(e) => haven.updateConfig({ aolCanisterId: e.target.value })}
          />

          <label htmlFor="w2k-icp">Helper server</label>
          <input
            id="w2k-icp"
            className="w2k-input w2k-mono"
            value={cfg.icpHost}
            onChange={(e) => haven.updateConfig({ icpHost: e.target.value })}
          />

          <label>Demo Synth Library</label>
          <label className="w2k-check">
            <input
              type="checkbox"
              checked={cfg.showDemoTracks}
              onChange={(e) => haven.updateConfig({ showDemoTracks: e.target.checked })}
            />
            Show built-in demo songs next to shared files
          </label>
        </div>

        <div className="w2k-actions-row">
          <button
            className="w2k-btn w2k-btn-primary"
            onClick={() => {
              haven.showToast('Settings saved — looking for shared files again.', 'ok');
              void haven.refreshLibrary(true);
            }}
          >
            Save &amp; look again
          </button>
          {haven.scanError && <span className="w2k-err-text">Last error: {haven.scanError}</span>}
        </div>
      </div>

      <div className="w2k-groupbox">
        <div className="w2k-group-title">Unlocked folders ({Object.keys(haven.keyring).length})</div>
        {Object.keys(haven.keyring).length === 0 ? (
          <p className="w2k-help">No folders unlocked yet. Click "Unlock once" on any locked song or video.</p>
        ) : (
          <>
            <ul className="w2k-key-list">
              {Object.values(haven.keyring).map((k) => (
                <li key={k.gateId}>
                  <strong>{haven.daos.find((d) => d.gateId === k.gateId)?.name ?? k.gateId}</strong> —
                  unlocked
                </li>
              ))}
            </ul>
            <button className="w2k-btn" onClick={haven.clearKeyring}>
              Lock all unlocked folders
            </button>
          </>
        )}
      </div>
    </div>
  );
}
