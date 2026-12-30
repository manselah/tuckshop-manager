import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Printer,
  ReceiptText,
  Search,
} from 'lucide-react';
import type {
  CreditTransaction,
  Product,
  Sale,
  ShopSettings,
} from '../types';
import {
  formatDateTime,
  formatUsd,
  formatZig,
  toLocalDateKey,
} from '../utils/currency';
import { downloadFile, toCsv } from '../utils/storage';

interface ReportsPageProps {
  sales: Sale[];
  products: Product[];
  creditTransactions: CreditTransaction[];
  settings: ShopSettings;
  onOpenReceipt: (sale: Sale) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type RangePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export function ReportsPage({
  sales,
  products,
  creditTransactions,
  settings,
  onOpenReceipt,
  onNotify,
}: ReportsPageProps) {
  const rate = settings.exchangeRateZigPerUsd;
  const [range, setRange] = useState<RangePreset>('7d');
  const [fromDate, setFromDate] = useState(toLocalDateKey(new Date(Date.now() - 6 * 86400000)));
  const [toDate, setToDate] = useState(toLocalDateKey(new Date()));
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('all');

  const dateBounds = useMemo(() => {
    const today = toLocalDateKey(new Date());
    if (range === 'today') return { from: today, to: today };
    if (range === '7d') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      return { from: toLocalDateKey(d), to: today };
    }
    if (range === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 29);
      return { from: toLocalDateKey(d), to: today };
    }
    if (range === 'custom') return { from: fromDate, to: toDate };
    return { from: '0000-01-01', to: '9999-12-31' };
  }, [range, fromDate, toDate]);

  const inRangeSales = useMemo(() => {
    return sales.filter((s) => {
      const k = toLocalDateKey(s.createdAt);
      return k >= dateBounds.from && k <= dateBounds.to;
    });
  }, [sales, dateBounds]);

  const activeSales = useMemo(
    () => inRangeSales.filter((s) => s.status === 'completed'),
    [inRangeSales]
  );

  const visibleSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inRangeSales.filter((s) => {
      if (methodFilter !== 'all' && s.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        s.receiptNo.toLowerCase().includes(q) ||
        (s.customerName ?? '').toLowerCase().includes(q) ||
        s.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [inRangeSales, search, methodFilter]);

  const metrics = useMemo(() => {
    const revenue = activeSales.reduce((s, x) => s + x.totalUsd, 0);
    const profit = activeSales.reduce((s, x) => s + x.profitUsd, 0);
    const cash = activeSales
      .filter((x) => x.paymentMethod === 'cash' || x.paymentMethod === 'split')
      .reduce((s, x) => s + x.amountPaidNowUsd, 0);
    const ecocash = activeSales
      .filter((x) => x.paymentMethod === 'ecocash')
      .reduce((s, x) => s + x.amountPaidNowUsd, 0);
    const bank = activeSales
      .filter((x) => x.paymentMethod === 'bank')
      .reduce((s, x) => s + x.amountPaidNowUsd, 0);
    const creditIssued = activeSales.reduce((s, x) => s + x.creditAddedUsd, 0);

    const repayments = creditTransactions
      .filter((t) => {
        if (t.type !== 'payment') return false;
        const k = toLocalDateKey(t.createdAt);
        return k >= dateBounds.from && k <= dateBounds.to;
      })
      .reduce((s, t) => s + Math.abs(t.amountUsd), 0);

    const voidedCount = inRangeSales.filter((s) => s.status === 'voided').length;

    // Best sellers
    const byProd = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    for (const sale of activeSales) {
      for (const item of sale.items) {
        const key = item.productId ?? item.name;
        const curr = byProd.get(key) ?? { name: item.name, qty: 0, revenue: 0, profit: 0 };
        curr.qty += item.qty;
        curr.revenue += item.totalUsd;
        curr.profit += item.totalUsd - item.costUsd * item.qty;
        byProd.set(key, curr);
      }
    }
    const topProducts = [...byProd.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);

    // Profit by category
    const prodCategory = new Map(products.map((p) => [p.id, p.category]));
    const byCat = new Map<string, { category: string; revenue: number; profit: number }>();
    for (const sale of activeSales) {
      for (const item of sale.items) {
        const cat = (item.productId && prodCategory.get(item.productId)) || 'Other';
        const curr = byCat.get(cat) ?? { category: cat, revenue: 0, profit: 0 };
        curr.revenue += item.totalUsd;
        curr.profit += item.totalUsd - item.costUsd * item.qty;
        byCat.set(cat, curr);
      }
    }
    const categories = [...byCat.values()].sort((a, b) => b.revenue - a.revenue);

    return {
      revenue,
      profit,
      marginPct: revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
      cash,
      ecocash,
      bank,
      creditIssued,
      repayments,
      voidedCount,
      topProducts,
      categories,
    };
  }, [activeSales, inRangeSales, creditTransactions, dateBounds, products]);

  const maxCatRev = Math.max(1, ...metrics.categories.map((c) => c.revenue));

  const handleExportCsv = () => {
    const csv = toCsv(
      ['Receipt', 'Date', 'Status', 'Customer', 'Items', 'Payment Method', 'Currency', 'Total USD', 'Total ZiG', 'Profit USD', 'Paid Now USD', 'Credit Added USD', 'Note'],
      visibleSales.map((s) => [
        s.receiptNo,
        s.createdAt,
        s.status,
        s.customerName ?? '',
        s.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
        s.paymentMethod,
        s.currencyPaid,
        s.totalUsd.toFixed(2),
        (s.totalUsd * s.exchangeRate).toFixed(2),
        s.profitUsd.toFixed(2),
        s.amountPaidNowUsd.toFixed(2),
        s.creditAddedUsd.toFixed(2),
        s.note,
      ])
    );
    downloadFile(`dukaledger-sales-${dateBounds.from}-to-${dateBounds.to}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('Sales report exported as CSV');
  };

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div className="page-title-block">
          <h1>Sales History &amp; Reports</h1>
          <p className="page-subtitle">
            Review revenue, gross profit, best-sellers, and reprint or void receipts
          </p>
        </div>
        <div className="page-actions no-print">
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <ArrowDownToLine size={16} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} /> Print Report
          </button>
        </div>
      </header>

      {/* Date range selector */}
      <div className="toolbar no-print" style={{ justifyContent: 'space-between' }}>
        <div className="segmented">
          {(
            [
              ['today', 'Today'],
              ['7d', '7 Days'],
              ['30d', '30 Days'],
              ['all', 'All Time'],
              ['custom', 'Custom'],
            ] as [RangePreset, string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={range === k ? 'active' : ''}
              onClick={() => setRange(k)}
            >
              {lbl}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>to</span>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* Summary KPIs */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Revenue</span>
          <div className="kpi-value">{formatUsd(metrics.revenue)}</div>
          <div className="kpi-secondary">{formatZig(metrics.revenue, rate)}</div>
          <div className="kpi-foot">
            {activeSales.length} sale{activeSales.length === 1 ? '' : 's'}
            {metrics.voidedCount > 0 ? ` · ${metrics.voidedCount} voided` : ''}
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Gross Profit</span>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatUsd(metrics.profit)}
          </div>
          <div className="kpi-secondary">{formatZig(metrics.profit, rate)}</div>
          <div className="kpi-foot">{metrics.marginPct}% average margin</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Cash + EcoCash + Bank</span>
          <div className="kpi-value">
            {formatUsd(metrics.cash + metrics.ecocash + metrics.bank)}
          </div>
          <div className="kpi-foot">
            Cash {formatUsd(metrics.cash)} · EcoCash {formatUsd(metrics.ecocash)}
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Credit Issued / Repaid</span>
          <div className="kpi-value">{formatUsd(metrics.creditIssued)}</div>
          <div className="kpi-foot" style={{ color: 'var(--success)' }}>
            +{formatUsd(metrics.repayments)} collected in period
          </div>
        </div>
      </section>

      {/* Top Products & Category Breakdown */}
      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Top-Selling Products</h2>
              <p className="card-subtitle">Ranked by revenue in selected period</p>
            </div>
          </div>
          {metrics.topProducts.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>
              <p>No completed sales in this period.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Qty</th>
                    <th className="num">Revenue</th>
                    <th className="num">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.topProducts.map((tp) => (
                    <tr key={tp.name}>
                      <td style={{ fontWeight: 600 }}>{tp.name}</td>
                      <td className="num">{tp.qty}</td>
                      <td className="num">{formatUsd(tp.revenue)}</td>
                      <td className="num" style={{ color: 'var(--success)', fontWeight: 600 }}>
                        {formatUsd(tp.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Sales by Category</h2>
              <p className="card-subtitle">Share of revenue and profit margin</p>
            </div>
          </div>
          <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            {metrics.categories.length === 0 ? (
              <p className="card-subtitle">No category data for this period.</p>
            ) : (
              metrics.categories.map((cat) => (
                <div key={cat.category}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{cat.category}</span>
                    <span className="mono">
                      {formatUsd(cat.revenue)}{' '}
                      <span style={{ color: 'var(--success)', fontSize: 11.5 }}>
                        (+{formatUsd(cat.profit)})
                      </span>
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${(cat.revenue / maxCatRev) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Sales History Table */}
      <section className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div className="toolbar" style={{ width: '100%' }}>
            <h2 className="card-title" style={{ marginRight: 'auto' }}>
              Transactions ({visibleSales.length})
            </h2>
            <div className="search-box no-print" style={{ maxWidth: 280 }}>
              <Search size={15} className="search-icon" />
              <input
                type="search"
                className="input"
                placeholder="Search receipt, item, customer..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="select no-print"
              style={{ width: 'auto' }}
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
            >
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="ecocash">EcoCash</option>
              <option value="bank">Bank / ZIPIT</option>
              <option value="credit">Credit</option>
              <option value="split">Split</option>
            </select>
          </div>
        </div>

        {visibleSales.length === 0 ? (
          <div className="empty-state">
            <ReceiptText size={24} />
            <h3>No receipts match your filter</h3>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Items Sold</th>
                  <th>Method</th>
                  <th className="num">Total</th>
                  <th className="num">Profit</th>
                  <th style={{ textAlign: 'right' }} className="no-print">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {visibleSales.map((s) => (
                  <tr
                    key={s.id}
                    style={{ opacity: s.status === 'voided' ? 0.56 : 1 }}
                  >
                    <td>
                      <div className="mono" style={{ fontWeight: 700 }}>{s.receiptNo}</div>
                      <div className="row-sub">{formatDateTime(s.createdAt)}</div>
                    </td>
                    <td>
                      <div>
                        {s.items.map((i) => `${i.qty}× ${i.name}`).slice(0, 3).join(', ')}
                        {s.items.length > 3 ? ` +${s.items.length - 3} more` : ''}
                      </div>
                      {s.customerName && <div className="row-sub">Customer: {s.customerName}</div>}
                    </td>
                    <td>
                      {s.status === 'voided' ? (
                        <span className="badge badge-danger">Voided</span>
                      ) : (
                        <span className={`badge ${s.creditAddedUsd > 0 ? 'badge-warning' : 'badge-neutral'}`}>
                          {s.paymentMethod.toUpperCase()} · {s.currencyPaid}
                        </span>
                      )}
                    </td>
                    <td className="num">
                      <div style={{ fontWeight: 600 }}>{formatUsd(s.totalUsd)}</div>
                      <div className="row-sub">{formatZig(s.totalUsd, s.exchangeRate)}</div>
                    </td>
                    <td
                      className="num"
                      style={{ color: s.status === 'voided' ? 'var(--text-muted)' : 'var(--success)', fontWeight: 600 }}
                    >
                      {formatUsd(s.profitUsd)}
                    </td>
                    <td style={{ textAlign: 'right' }} className="no-print">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenReceipt(s)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
