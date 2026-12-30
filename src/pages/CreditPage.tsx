import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  BookOpen,
  Copy,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CreditTransaction,
  CurrencyCode,
  Customer,
  ShopSettings,
} from '../types';
import {
  addDaysDateKey,
  daysOverdue,
  formatDateShort,
  formatDateTime,
  formatUsd,
  formatZig,
  isOverdue,
  roundMoney,
  toLocalDateKey,
  zigToUsd,
} from '../utils/currency';
import { buildCreditReminderText, buildWhatsAppUrl } from '../utils/messages';
import { downloadFile, toCsv } from '../utils/storage';
import { ConfirmModal } from '../components/ConfirmModal';

interface CreditPageProps {
  customers: Customer[];
  creditTransactions: CreditTransaction[];
  settings: ShopSettings;
  initialFilter?: string;
  onSaveCustomer: (
    data: Pick<Customer, 'name' | 'phone' | 'address' | 'creditLimitUsd' | 'defaultDueDays' | 'notes'>,
    editingId: string | null
  ) => void;
  onDeleteCustomer: (customerId: string) => void;
  onRecordPayment: (payload: {
    customerId: string;
    amountInput: number;
    currency: CurrencyCode;
    method: 'cash' | 'ecocash' | 'bank';
    reference: string;
    note: string;
  }) => void;
  onAddCharge: (payload: {
    customerId: string;
    amountUsd: number;
    dueDate: string | null;
    note: string;
  }) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  externalCollectCustomer?: Customer | null;
  onClearExternalCollect?: () => void;
}

type CreditFilter = 'all' | 'owing' | 'overdue' | 'settled';

export function CreditPage({
  customers,
  creditTransactions,
  settings,
  initialFilter = 'all',
  onSaveCustomer,
  onDeleteCustomer,
  onRecordPayment,
  onAddCharge,
  onNotify,
  externalCollectCustomer,
  onClearExternalCollect,
}: CreditPageProps) {
  const rate = settings.exchangeRateZigPerUsd;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CreditFilter>(
    initialFilter === 'owing' ? 'owing' : 'all'
  );

  // Add/Edit customer modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    address: '',
    creditLimitUsd: '30',
    defaultDueDays: '7',
    notes: '',
  });

  // Record payment modal
  const [payTarget, setPayTarget] = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payCurrency, setPayCurrency] = useState<CurrencyCode>('USD');
  const [payMethod, setPayMethod] = useState<'cash' | 'ecocash' | 'bank'>('cash');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  // Manual charge modal
  const [chargeTarget, setChargeTarget] = useState<Customer | null>(null);
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDue, setChargeDue] = useState(addDaysDateKey(7));
  const [chargeNote, setChargeNote] = useState('');

  // Ledger Drawer
  const [ledgerCustomerId, setLedgerCustomerId] = useState<string | null>(null);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const activePayCustomer = payTarget ?? externalCollectCustomer ?? null;
  const closePay = () => {
    setPayTarget(null);
    onClearExternalCollect?.();
    setPayAmount('');
    setPayRef('');
    setPayNote('');
    setPayCurrency('USD');
    setPayMethod('cash');
  };

  const summary = useMemo(() => {
    const totalOwed = customers.reduce((s, c) => s + Math.max(0, c.balanceUsd), 0);
    const owingCount = customers.filter((c) => c.balanceUsd > 0.009).length;
    const overdueCount = customers.filter((c) => isOverdue(c.nextDueDate, c.balanceUsd)).length;
    const monthPrefix = toLocalDateKey(new Date()).slice(0, 7);
    const collectedThisMonth = creditTransactions
      .filter((t) => t.type === 'payment' && toLocalDateKey(t.createdAt).startsWith(monthPrefix))
      .reduce((s, t) => s + Math.abs(t.amountUsd), 0);
    return { totalOwed, owingCount, overdueCount, collectedThisMonth };
  }, [customers, creditTransactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        const over = isOverdue(c.nextDueDate, c.balanceUsd);
        if (filter === 'owing' && c.balanceUsd <= 0.009) return false;
        if (filter === 'overdue' && !over) return false;
        if (filter === 'settled' && c.balanceUsd > 0.009) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aOver = isOverdue(a.nextDueDate, a.balanceUsd) ? 1 : 0;
        const bOver = isOverdue(b.nextDueDate, b.balanceUsd) ? 1 : 0;
        if (aOver !== bOver) return bOver - aOver;
        return b.balanceUsd - a.balanceUsd;
      });
  }, [customers, search, filter]);

  const ledgerCustomer = customers.find((c) => c.id === ledgerCustomerId) ?? null;
  const ledgerRows = useMemo(
    () =>
      ledgerCustomer
        ? creditTransactions
            .filter((t) => t.customerId === ledgerCustomer.id)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        : [],
    [ledgerCustomer, creditTransactions]
  );

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCustForm({
      name: '',
      phone: '',
      address: '',
      creditLimitUsd: '30',
      defaultDueDays: '7',
      notes: '',
    });
    setCustModalOpen(true);
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer(c);
    setCustForm({
      name: c.name,
      phone: c.phone,
      address: c.address,
      creditLimitUsd: String(c.creditLimitUsd),
      defaultDueDays: String(c.defaultDueDays),
      notes: c.notes,
    });
    setCustModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim()) {
      onNotify('Customer name is required', true);
      return;
    }
    onSaveCustomer(
      {
        name: custForm.name.trim(),
        phone: custForm.phone.trim(),
        address: custForm.address.trim(),
        creditLimitUsd: Math.max(1, roundMoney(parseFloat(custForm.creditLimitUsd) || 25)),
        defaultDueDays: Math.max(1, parseInt(custForm.defaultDueDays, 10) || 7),
        notes: custForm.notes.trim(),
      },
      editingCustomer?.id ?? null
    );
    setCustModalOpen(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayCustomer) return;
    const raw = parseFloat(payAmount);
    if (!Number.isFinite(raw) || raw <= 0) {
      onNotify('Enter a valid payment amount', true);
      return;
    }
    onRecordPayment({
      customerId: activePayCustomer.id,
      amountInput: raw,
      currency: payCurrency,
      method: payMethod,
      reference: payRef.trim(),
      note: payNote.trim(),
    });
    closePay();
  };

  const handleChargeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chargeTarget) return;
    const amt = parseFloat(chargeAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Enter a valid credit amount', true);
      return;
    }
    onAddCharge({
      customerId: chargeTarget.id,
      amountUsd: roundMoney(amt),
      dueDate: chargeDue || null,
      note: chargeNote.trim() || 'Manual tab entry',
    });
    setChargeTarget(null);
    setChargeAmount('');
    setChargeNote('');
  };

  const handleCopyReminder = async (c: Customer) => {
    const text = buildCreditReminderText(c, settings);
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Reminder copied for ${c.name}`);
    } catch {
      onNotify('Could not copy automatically', true);
    }
  };

  const handleExportCsv = () => {
    const csv = toCsv(
      ['Name', 'Phone', 'Address', 'Balance USD', 'Balance ZiG', 'Credit Limit USD', 'Next Due Date', 'Status', 'Notes'],
      customers.map((c) => [
        c.name,
        c.phone,
        c.address,
        c.balanceUsd.toFixed(2),
        (c.balanceUsd * rate).toFixed(2),
        c.creditLimitUsd.toFixed(2),
        c.nextDueDate ?? '',
        isOverdue(c.nextDueDate, c.balanceUsd) ? 'Overdue' : c.balanceUsd > 0 ? 'Owing' : 'Settled',
        c.notes,
      ])
    );
    downloadFile(`dukaledger-credit-book-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('Credit statement exported as CSV');
  };

  const payUsdPreview = activePayCustomer
    ? payCurrency === 'USD'
      ? parseFloat(payAmount) || 0
      : zigToUsd(parseFloat(payAmount) || 0, rate)
    : 0;

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div className="page-title-block">
          <h1>Credit Book</h1>
          <p className="page-subtitle">
            Manage customer tabs, credit limits, repayments, and WhatsApp reminders
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <ArrowDownToLine size={16} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={openAddCustomer}>
            <UserPlus size={16} /> Add Customer
          </button>
        </div>
      </header>

      {/* Summary Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Receivable</span>
          <div className="kpi-value">{formatUsd(summary.totalOwed)}</div>
          <div className="kpi-secondary">{formatZig(summary.totalOwed, rate)}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Customers Owing</span>
          <div className="kpi-value">{summary.owingCount}</div>
          <div className="kpi-foot">of {customers.length} total accounts</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Overdue Accounts</span>
          <div
            className="kpi-value"
            style={{ color: summary.overdueCount > 0 ? 'var(--danger)' : 'var(--success)' }}
          >
            {summary.overdueCount}
          </div>
          <div className="kpi-foot">
            {summary.overdueCount > 0 ? 'Send WhatsApp reminders' : 'No overdue balances'}
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Collected This Month</span>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatUsd(summary.collectedThisMonth)}
          </div>
          <div className="kpi-secondary">{formatZig(summary.collectedThisMonth, rate)}</div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="toolbar">
        <div className="search-box">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            className="input"
            placeholder="Search customer name, phone, or address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="segmented">
          {(
            [
              ['all', 'All'],
              ['owing', 'Owing'],
              ['overdue', 'Overdue'],
              ['settled', 'Settled'],
            ] as [CreditFilter, string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={filter === k ? 'active' : ''}
              onClick={() => setFilter(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Customer Cards */}
      {filtered.length === 0 ? (
        <div className="card empty-state">
          <Users size={26} />
          <h3>No matching customers</h3>
          <p>Add regular customers here to track tabs, set credit limits, and send payment reminders.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddCustomer}>
            <UserPlus size={14} /> Add Customer
          </button>
        </div>
      ) : (
        <div className="customer-grid">
          {filtered.map((c) => {
            const over = isOverdue(c.nextDueDate, c.balanceUsd);
            const overDays = daysOverdue(c.nextDueDate);
            const ratio = c.creditLimitUsd > 0 ? Math.min(100, (c.balanceUsd / c.creditLimitUsd) * 100) : 0;
            const waUrl = buildWhatsAppUrl(c.phone, buildCreditReminderText(c, settings));
            return (
              <article className="customer-card" key={c.id}>
                <div className="customer-head">
                  <div style={{ display: 'flex', gap: 11, minWidth: 0 }}>
                    <div className={`avatar ${over ? 'overdue' : ''}`}>{initials(c.name)}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.name}
                      </div>
                      <div className="row-sub" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Phone size={11} /> {c.phone || 'No phone saved'}
                      </div>
                    </div>
                  </div>
                  {over ? (
                    <span className="badge badge-danger">
                      <AlertTriangle size={11} /> {overDays}d overdue
                    </span>
                  ) : c.balanceUsd > 0.009 ? (
                    <span className="badge badge-warning">Owing</span>
                  ) : (
                    <span className="badge badge-success">Settled</span>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Balance Owed</span>
                    <span className="mono" style={{ fontSize: 20, fontWeight: 700, color: over ? 'var(--danger)' : 'var(--text-primary)' }}>
                      {formatUsd(c.balanceUsd)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginBottom: 7 }}>
                    <span>
                      {c.nextDueDate && c.balanceUsd > 0
                        ? `Due ${formatDateShort(c.nextDueDate)}`
                        : `Limit ${formatUsd(c.creditLimitUsd)}`}
                    </span>
                    <span className="mono">{formatZig(c.balanceUsd, rate)}</span>
                  </div>
                  <div className="progress-track" aria-label="Credit limit usage">
                    <div
                      className={`progress-fill ${ratio >= 95 ? 'danger' : ratio >= 70 ? 'warning' : ''}`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    {Math.round(ratio)}% of {formatUsd(c.creditLimitUsd)} limit used
                  </div>
                </div>

                <div className="customer-actions">
                  {c.balanceUsd > 0.009 && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setPayTarget(c);
                        setPayAmount(c.balanceUsd.toFixed(2));
                      }}
                    >
                      <Wallet size={13} /> Collect
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setChargeTarget(c);
                      setChargeDue(addDaysDateKey(c.defaultDueDays));
                    }}
                  >
                    <Plus size={13} /> Add Tab
                  </button>
                  {c.balanceUsd > 0.009 && (
                    <a
                      className="btn btn-whatsapp btn-sm"
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Send WhatsApp reminder"
                    >
                      <MessageCircle size={13} /> Remind
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => setLedgerCustomerId(c.id)}
                  >
                    <BookOpen size={13} /> Ledger
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {custModalOpen && (
        <div className="backdrop" onClick={() => setCustModalOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveCustomer}>
            <div className="modal-header">
              <h2>{editingCustomer ? 'Edit Customer' : 'Add Customer Account'}</h2>
              <button type="button" className="icon-btn" onClick={() => setCustModalOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="c-name">Full Name *</label>
                  <input
                    id="c-name"
                    className="input"
                    placeholder="e.g. Chipo Dube"
                    value={custForm.name}
                    onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
                    autoFocus
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="c-phone">Phone / WhatsApp</label>
                  <input
                    id="c-phone"
                    className="input"
                    placeholder="+263 77 123 4567"
                    value={custForm.phone}
                    onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="c-limit">Credit Limit (USD)</label>
                  <input
                    id="c-limit"
                    type="number"
                    min="1"
                    step="1"
                    className="input mono"
                    value={custForm.creditLimitUsd}
                    onChange={(e) => setCustForm({ ...custForm, creditLimitUsd: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="c-due">Default Terms (days)</label>
                  <input
                    id="c-due"
                    type="number"
                    min="1"
                    max="90"
                    className="input mono"
                    value={custForm.defaultDueDays}
                    onChange={(e) => setCustForm({ ...custForm, defaultDueDays: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="c-addr">Address / Landmark</label>
                  <input
                    id="c-addr"
                    className="input"
                    placeholder="e.g. House 420"
                    value={custForm.address}
                    onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="c-notes">Notes</label>
                  <textarea
                    id="c-notes"
                    className="textarea"
                    placeholder="Payday preference, trusted contact, etc."
                    value={custForm.notes}
                    onChange={(e) => setCustForm({ ...custForm, notes: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setCustModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editingCustomer ? 'Save Changes' : 'Add Customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Repayment Modal */}
      {activePayCustomer && (
        <div className="backdrop" onClick={closePay}>
          <form className="modal" role="dialog" aria-modal="true" aria-label="Record Payment" onClick={(e) => e.stopPropagation()} onSubmit={handlePaymentSubmit}>
            <div className="modal-header">
              <div>
                <h2>Record Payment</h2>
                <p className="card-subtitle">
                  {activePayCustomer.name} owes{' '}
                  <strong className="mono">{formatUsd(activePayCustomer.balanceUsd)}</strong> ({formatZig(activePayCustomer.balanceUsd, rate)})
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={closePay} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>Currency Paid</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={payCurrency === 'USD' ? 'active' : ''}
                    onClick={() => {
                      setPayCurrency('USD');
                      setPayAmount(activePayCustomer.balanceUsd.toFixed(2));
                    }}
                  >
                    USD
                  </button>
                  <button
                    type="button"
                    className={payCurrency === 'ZiG' ? 'active' : ''}
                    onClick={() => {
                      setPayCurrency('ZiG');
                      setPayAmount((activePayCustomer.balanceUsd * rate).toFixed(2));
                    }}
                  >
                    ZiG
                  </button>
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="pay-amount">Amount Paid ({payCurrency}) *</label>
                  <input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="input mono"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    autoFocus
                    required
                  />
                  {payCurrency === 'ZiG' && payUsdPreview > 0 && (
                    <span className="field-hint">≈ {formatUsd(payUsdPreview)} at {rate.toFixed(2)}</span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="pay-method">Method</label>
                  <select
                    id="pay-method"
                    className="select"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as 'cash' | 'ecocash' | 'bank')}
                  >
                    <option value="cash">Cash</option>
                    <option value="ecocash">EcoCash</option>
                    <option value="bank">Bank / ZIPIT</option>
                  </select>
                </div>
                <div className="field full">
                  <label htmlFor="pay-ref">EcoCash / Receipt Reference (optional)</label>
                  <input
                    id="pay-ref"
                    className="input mono"
                    placeholder="e.g. EC250411..."
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="pay-note">Note</label>
                  <input
                    id="pay-note"
                    className="input"
                    placeholder="e.g. Partial payment, rest Friday"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                  />
                </div>
              </div>

              <div className="callout info">
                <div>
                  New balance after payment:{' '}
                  <strong className="mono">
                    {formatUsd(Math.max(0, activePayCustomer.balanceUsd - payUsdPreview))}
                  </strong>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={closePay}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Charge Modal */}
      {chargeTarget && (
        <div className="backdrop" onClick={() => setChargeTarget(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleChargeSubmit}>
            <div className="modal-header">
              <div>
                <h2>Add Credit Charge</h2>
                <p className="card-subtitle">Manual tab entry for {chargeTarget.name}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setChargeTarget(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="ch-amt">Amount (USD) *</label>
                  <input
                    id="ch-amt"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="input mono"
                    value={chargeAmount}
                    onChange={(e) => setChargeAmount(e.target.value)}
                    autoFocus
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="ch-due">Due Date</label>
                  <input
                    id="ch-due"
                    type="date"
                    className="input"
                    value={chargeDue}
                    onChange={(e) => setChargeDue(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="ch-note">Items / Reason *</label>
                  <input
                    id="ch-note"
                    className="input"
                    placeholder="e.g. 2× bread, airtime, cooking oil"
                    value={chargeNote}
                    onChange={(e) => setChargeNote(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setChargeTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Add to Tab
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer Ledger Slide-Over Drawer */}
      {ledgerCustomer && (
        <div className="backdrop drawer-mode" onClick={() => setLedgerCustomerId(null)}>
          <aside className="drawer" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} aria-label="Customer credit ledger">
            <div className="modal-header">
              <div>
                <h2>{ledgerCustomer.name}</h2>
                <p className="card-subtitle">
                  {ledgerCustomer.phone || 'No phone'} {ledgerCustomer.address ? `· ${ledgerCustomer.address}` : ''}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setLedgerCustomerId(null)} aria-label="Close drawer">
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ flex: 1 }}>
              <div className="card card-pad" style={{ background: 'var(--bg-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>Current Balance</span>
                  <span className="mono" style={{ fontSize: 22, fontWeight: 700, color: ledgerCustomer.balanceUsd > 0 ? 'var(--danger)' : 'var(--success)' }}>
                    {formatUsd(ledgerCustomer.balanceUsd)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  <span>Limit: {formatUsd(ledgerCustomer.creditLimitUsd)}</span>
                  <span className="mono">{formatZig(ledgerCustomer.balanceUsd, rate)}</span>
                </div>
                {ledgerCustomer.notes && (
                  <p style={{ marginTop: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {ledgerCustomer.notes}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {ledgerCustomer.balanceUsd > 0.009 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setPayTarget(ledgerCustomer);
                      setPayAmount(ledgerCustomer.balanceUsd.toFixed(2));
                    }}
                  >
                    <Wallet size={13} /> Collect
                  </button>
                )}
                {ledgerCustomer.balanceUsd > 0.009 && (
                  <>
                    <a
                      className="btn btn-whatsapp btn-sm"
                      href={buildWhatsAppUrl(ledgerCustomer.phone, buildCreditReminderText(ledgerCustomer, settings))}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </a>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyReminder(ledgerCustomer)}
                    >
                      <Copy size={13} /> Copy Msg
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openEditCustomer(ledgerCustomer)}
                >
                  <Edit3 size={13} /> Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={() => setDeleteTarget(ledgerCustomer)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>

              <div>
                <h3 className="card-title" style={{ marginBottom: 8 }}>Transaction History</h3>
                {ledgerRows.length === 0 ? (
                  <p className="card-subtitle">No credit transactions yet.</p>
                ) : (
                  <div className="card">
                    <div className="list-stack">
                      {ledgerRows.map((tx) => {
                        const isPayment = tx.amountUsd < 0;
                        return (
                          <div className="list-row" key={tx.id}>
                            <div className="list-row-main">
                              <div className="list-row-title">
                                {tx.type === 'payment'
                                  ? `Payment (${tx.method.toUpperCase()})`
                                  : tx.type === 'sale_credit'
                                  ? `Credit Sale ${tx.reference}`
                                  : tx.type === 'void_reversal'
                                  ? `Void Reversal ${tx.reference}`
                                  : `Manual Tab ${tx.reference}`}
                              </div>
                              <div className="list-row-sub">
                                <span>{formatDateTime(tx.createdAt)}</span>
                                {tx.note && <span>· {tx.note}</span>}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div
                                className="mono"
                                style={{
                                  fontWeight: 700,
                                  color: isPayment ? 'var(--success)' : 'var(--danger)',
                                }}
                              >
                                {isPayment ? formatUsd(tx.amountUsd) : `+${formatUsd(tx.amountUsd)}`}
                              </div>
                              <div className="row-sub mono">
                                Bal: {formatUsd(tx.balanceAfterUsd)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          title="Delete Customer"
          message={
            deleteTarget.balanceUsd > 0.009
              ? `${deleteTarget.name} still owes ${formatUsd(deleteTarget.balanceUsd)}. Are you sure you want to remove this account?`
              : `Remove ${deleteTarget.name} from your Credit Book?`
          }
          confirmLabel="Delete Account"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            onDeleteCustomer(deleteTarget.id);
            setLedgerCustomerId(null);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}
