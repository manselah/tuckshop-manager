import { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Database,
  Moon,
  RefreshCw,
  Save,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppState,
  CurrencyCode,
  DisplayCurrencyMode,
  ShopSettings,
} from '../types';
import { formatDateTime } from '../utils/currency';
import { downloadFile, getStorageSizeKb, validateBackupJson } from '../utils/storage';
import { ConfirmModal } from '../components/ConfirmModal';

interface SettingsPageProps {
  state: AppState;
  onUpdateSettings: (partial: Partial<ShopSettings>) => void;
  onRestoreState: (nextState: AppState, label: string) => void;
  onLoadDemo: () => void;
  onResetEmpty: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SettingsPage({
  state,
  onUpdateSettings,
  onRestoreState,
  onLoadDemo,
  onResetEmpty,
  onNotify,
}: SettingsPageProps) {
  const { settings } = state;
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    shopName: settings.shopName,
    tagline: settings.tagline,
    phone: settings.phone,
    address: settings.address,
    ecocashCode: settings.ecocashCode,
    receiptFooter: settings.receiptFooter,
    exchangeRateZigPerUsd: String(settings.exchangeRateZigPerUsd),
    displayCurrency: settings.displayCurrency,
    defaultPosCurrency: settings.defaultPosCurrency,
  });

  const [pendingRestore, setPendingRestore] = useState<AppState | null>(null);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = parseFloat(form.exchangeRateZigPerUsd);
    if (!Number.isFinite(rate) || rate <= 0) {
      onNotify('Enter a valid positive exchange rate', true);
      return;
    }
    onUpdateSettings({
      shopName: form.shopName.trim() || 'My Tuckshop',
      tagline: form.tagline.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      ecocashCode: form.ecocashCode.trim(),
      receiptFooter: form.receiptFooter.trim(),
      exchangeRateZigPerUsd: Math.round(rate * 100) / 100,
      rateUpdatedAt:
        rate !== settings.exchangeRateZigPerUsd
          ? new Date().toISOString()
          : settings.rateUpdatedAt,
      displayCurrency: form.displayCurrency as DisplayCurrencyMode,
      defaultPosCurrency: form.defaultPosCurrency as CurrencyCode,
    });
    onNotify('Shop settings saved');
  };

  const handleExportJson = () => {
    const filename = `dukaledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
    downloadFile(filename, JSON.stringify(state, null, 2), 'application/json');
    onNotify('Full JSON backup downloaded');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = validateBackupJson(String(reader.result ?? ''));
      if (!result.ok) {
        onNotify(result.error, true);
      } else {
        setPendingRestore(result.state);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const storageKb = getStorageSizeKb();

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div className="page-title-block">
          <h1>Settings &amp; Backup</h1>
          <p className="page-subtitle">
            Customize shop details, USD/ZiG exchange rate, theme, and offline backups
          </p>
        </div>
      </header>

      <div className="grid-2-uneven" style={{ alignItems: 'start' }}>
        {/* Shop Profile & Currency Form */}
        <form className="card" onSubmit={handleSaveProfile}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Shop Details &amp; Receipts</h2>
              <p className="card-subtitle">Shown on printed receipts and WhatsApp reminders</p>
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              <Save size={14} /> Save Settings
            </button>
          </div>
          <div className="card-pad">
            <div className="form-grid">
              <div className="field full">
                <label htmlFor="s-name">Shop / Business Name</label>
                <input
                  id="s-name"
                  className="input"
                  value={form.shopName}
                  onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="s-tag">Tagline</label>
                <input
                  id="s-tag"
                  className="input"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="s-phone">Phone Number</label>
                <input
                  id="s-phone"
                  className="input"
                  placeholder="+263 77 ..."
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="s-addr">Address / Market Stall</label>
                <input
                  id="s-addr"
                  className="input"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="s-eco">EcoCash / Merchant Code</label>
                <input
                  id="s-eco"
                  className="input mono"
                  placeholder="e.g. *151*2*2*0771234567# or Merchant 44210"
                  value={form.ecocashCode}
                  onChange={(e) => setForm({ ...form, ecocashCode: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="s-footer">Receipt Footer Message</label>
                <input
                  id="s-footer"
                  className="input"
                  value={form.receiptFooter}
                  onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="s-rate">USD → ZiG Exchange Rate</label>
                <input
                  id="s-rate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input mono"
                  value={form.exchangeRateZigPerUsd}
                  onChange={(e) => setForm({ ...form, exchangeRateZigPerUsd: e.target.value })}
                />
                <span className="field-hint">Updated {formatDateTime(settings.rateUpdatedAt)}</span>
              </div>
              <div className="field">
                <label htmlFor="s-disp">Display Currencies</label>
                <select
                  id="s-disp"
                  className="select"
                  value={form.displayCurrency}
                  onChange={(e) =>
                    setForm({ ...form, displayCurrency: e.target.value as DisplayCurrencyMode })
                  }
                >
                  <option value="BOTH">Show Both (USD + ZiG)</option>
                  <option value="USD">USD Only</option>
                  <option value="ZiG">ZiG Only</option>
                </select>
              </div>
              <div className="field full">
                <label>Default POS Checkout Currency</label>
                <div className="segmented" style={{ width: 'fit-content' }}>
                  <button
                    type="button"
                    className={form.defaultPosCurrency === 'USD' ? 'active' : ''}
                    onClick={() => setForm({ ...form, defaultPosCurrency: 'USD' })}
                  >
                    USD ($)
                  </button>
                  <button
                    type="button"
                    className={form.defaultPosCurrency === 'ZiG' ? 'active' : ''}
                    onClick={() => setForm({ ...form, defaultPosCurrency: 'ZiG' })}
                  >
                    ZiG
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Right column: Appearance + Backup */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Appearance</h2>
            </div>
            <div className="card-pad" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 600 }}>Theme Mode</div>
                <div className="row-sub">Light for bright counters, dark for evening shifts</div>
              </div>
              <div className="segmented">
                <button
                  type="button"
                  className={settings.theme === 'light' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Sun size={13} /> Light
                </button>
                <button
                  type="button"
                  className={settings.theme === 'dark' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Moon size={13} /> Dark
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Offline Backup &amp; Restore</h2>
                <p className="card-subtitle">All data is saved automatically on this device</p>
              </div>
              <Database size={18} style={{ color: 'var(--accent)' }} />
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  fontSize: 12.5,
                }}
              >
                <div>Products: <strong className="mono">{state.products.length}</strong></div>
                <div>Customers: <strong className="mono">{state.customers.length}</strong></div>
                <div>Sales: <strong className="mono">{state.sales.length}</strong></div>
                <div>Storage: <strong className="mono">{storageKb} KB</strong></div>
              </div>

              <button type="button" className="btn btn-primary btn-block" onClick={handleExportJson}>
                <ArrowDownToLine size={16} /> Download Full Backup (JSON)
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => fileRef.current?.click()}
              >
                <ArrowUpFromLine size={16} /> Restore from Backup File
              </button>

              <div className="callout warning" style={{ fontSize: 12 }}>
                Download a weekly JSON backup to your phone or Google Drive so your ledger is safe even if browser storage is cleared.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Workspace Data</h2>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => setConfirmDemo(true)}
              >
                <RefreshCw size={15} /> Load Sample Demo Data
              </button>
              <button
                type="button"
                className="btn btn-danger-soft btn-block"
                onClick={() => setConfirmReset(true)}
              >
                <Trash2 size={15} /> Start Fresh (Clear All Data)
              </button>
            </div>
          </div>
        </div>
      </div>

      {pendingRestore && (
        <ConfirmModal
          title="Restore Backup?"
          message={`Replace your current data with this backup (${pendingRestore.products.length} products, ${pendingRestore.customers.length} customers, ${pendingRestore.sales.length} sales)?`}
          confirmLabel="Restore Backup"
          onCancel={() => setPendingRestore(null)}
          onConfirm={() => {
            onRestoreState(pendingRestore, 'Backup restored successfully');
            setPendingRestore(null);
          }}
        />
      )}

      {confirmDemo && (
        <ConfirmModal
          title="Load Sample Demo Data?"
          message="This will replace your current shop data with the Zimbabwe tuckshop demo dataset so you can test all features."
          confirmLabel="Load Demo Data"
          onCancel={() => setConfirmDemo(false)}
          onConfirm={() => {
            onLoadDemo();
            setConfirmDemo(false);
          }}
        />
      )}

      {confirmReset && (
        <ConfirmModal
          title="Clear All Shop Data?"
          message="This permanently removes all products, customers, sales, and credit history from this device. Download a backup first if you need it!"
          confirmLabel="Clear Everything"
          danger
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            onResetEmpty();
            setConfirmReset(false);
          }}
        />
      )}
    </div>
  );
}
