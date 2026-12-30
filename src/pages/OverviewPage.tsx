import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  MessageCircle,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CreditTransaction,
  Customer,
  PageId,
  Product,
  Sale,
  ShopSettings,
} from '../types';
import {
  daysOverdue,
  formatDateTime,
  formatPrimaryMoney,
  formatSecondaryMoney,
  formatUsd,
  formatZig,
  isOverdue,
  toLocalDateKey,
} from '../utils/currency';
import { buildCreditReminderText, buildWhatsAppUrl } from '../utils/messages';

interface OverviewPageProps {
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  creditTransactions: CreditTransaction[];
  settings: ShopSettings;
  onNavigate: (page: PageId, filter?: string) => void;
  onOpenReceipt: (sale: Sale) => void;
  onQuickRestock: (product: Product) => void;
  onOpenCollect: (customer: Customer) => void;
  onOpenRateModal: () => void;
}

export function OverviewPage({
  products,
  customers,
  sales,
  creditTransactions,
  settings,
  onNavigate,
  onOpenReceipt,
  onQuickRestock,
  onOpenCollect,
  onOpenRateModal,
}: OverviewPageProps) {
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const rate = settings.exchangeRateZigPerUsd;
  const mode = settings.displayCurrency;
  const todayKey = toLocalDateKey(new Date());

  const stats = useMemo(() => {
    const activeSales = sales.filter((s) => s.status === 'completed');
    const todaySales = activeSales.filter((s) => toLocalDateKey(s.createdAt) === todayKey);

    const todayRevenue = todaySales.reduce((sum, s) => sum + s.totalUsd, 0);
    const todayProfit = todaySales.reduce((sum, s) => sum + s.profitUsd, 0);
    const todayCash = todaySales
      .filter((s) => s.paymentMethod === 'cash' || s.paymentMethod === 'split')
      .reduce((sum, s) => sum + (s.paymentMethod === 'cash' ? s.totalUsd : s.amountPaidNowUsd), 0);
    const todayEcocash = todaySales
      .filter((s) => s.paymentMethod === 'ecocash')
      .reduce((sum, s) => sum + s.amountPaidNowUsd, 0);
    const todayBank = todaySales
      .filter((s) => s.paymentMethod === 'bank')
      .reduce((sum, s) => sum + s.amountPaidNowUsd, 0);
    const todayCredit = todaySales.reduce((sum, s) => sum + s.creditAddedUsd, 0);

    const todayRepayments = creditTransactions
      .filter((t) => t.type === 'payment' && toLocalDateKey(t.createdAt) === todayKey)
      .reduce((sum, t) => sum + Math.abs(t.amountUsd), 0);

    const totalOwed = customers.reduce((sum, c) => sum + Math.max(0, c.balanceUsd), 0);
    const overdueCustomers = customers.filter((c) => isOverdue(c.nextDueDate, c.balanceUsd));
    const owingCustomers = customers
      .filter((c) => c.balanceUsd > 0.009)
      .sort((a, b) => {
        const aOver = isOverdue(a.nextDueDate, a.balanceUsd) ? 1 : 0;
        const bOver = isOverdue(b.nextDueDate, b.balanceUsd) ? 1 : 0;
        if (aOver !== bOver) return bOver - aOver;
        return b.balanceUsd - a.balanceUsd;
      });

    const lowStock = products
      .filter((p) => p.stock <= p.reorderLevel)
      .sort((a, b) => a.stock - b.stock);
    const outOfStockCount = products.filter((p) => p.stock <= 0).length;

    // 7-day trend
    const daily: { key: string; label: string; revenue: number; profit: number; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = toLocalDateKey(d);
      const label = i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' });
      const daySales = activeSales.filter((s) => toLocalDateKey(s.createdAt) === key);
      daily.push({
        key,
        label,
        revenue: daySales.reduce((s, x) => s + x.totalUsd, 0),
        profit: daySales.reduce((s, x) => s + x.profitUsd, 0),
        count: daySales.length,
      });
    }

    // 7-day payment mix
    const weekKeys = new Set(daily.map((d) => d.key));
    const weekSales = activeSales.filter((s) => weekKeys.has(toLocalDateKey(s.createdAt)));
    const mix = { cash: 0, ecocash: 0, bank: 0, credit: 0 };
    for (const s of weekSales) {
      if (s.paymentMethod === 'cash') mix.cash += s.amountPaidNowUsd;
      else if (s.paymentMethod === 'ecocash') mix.ecocash += s.amountPaidNowUsd;
      else if (s.paymentMethod === 'bank') mix.bank += s.amountPaidNowUsd;
      else if (s.paymentMethod === 'split') mix.cash += s.amountPaidNowUsd;
      mix.credit += s.creditAddedUsd;
    }
    const mixTotal = mix.cash + mix.ecocash + mix.bank + mix.credit;

    return {
      todayCount: todaySales.length,
      todayRevenue,
      todayProfit,
      todayCash,
      todayEcocash,
      todayBank,
      todayCredit,
      todayRepayments,
      totalOwed,
      overdueCount: overdueCustomers.length,
      owingCustomers,
      lowStock,
      outOfStockCount,
      daily,
      mix,
      mixTotal,
    };
  }, [products, customers, sales, creditTransactions, todayKey]);

  const maxRev = Math.max(10, ...stats.daily.map((d) => d.revenue));
  const recentSales = sales.slice(0, 6);

  const dateLabel = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div className="page-title-block">
          <h1>{settings.shopName}</h1>
          <p className="page-subtitle">
            {dateLabel} · Rate:{' '}
            <button
              type="button"
              onClick={onOpenRateModal}
              style={{
                color: 'var(--accent)',
                fontWeight: 700,
                textDecoration: 'underline',
                textUnderlineOffset: 3,
              }}
            >
              $1 = ZiG {rate.toFixed(2)}
            </button>
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate('credit')}
          >
            <Wallet size={16} /> Record Payment
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('pos')}
          >
            <Plus size={16} /> New Sale
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <section className="kpi-grid" aria-label="Daily business metrics">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Today&apos;s Sales</span>
            <span className="kpi-icon emerald">
              <Banknote size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatPrimaryMoney(stats.todayRevenue, rate, mode)}</div>
          {formatSecondaryMoney(stats.todayRevenue, rate, mode) && (
            <div className="kpi-secondary">
              {formatSecondaryMoney(stats.todayRevenue, rate, mode)}
            </div>
          )}
          <div className="kpi-foot">
            <span>{stats.todayCount} receipt{stats.todayCount === 1 ? '' : 's'}</span>
            {stats.todayRepayments > 0 && (
              <span>· +{formatUsd(stats.todayRepayments)} repaid</span>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Today&apos;s Est. Profit</span>
            <span className="kpi-icon blue">
              <TrendingUp size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatPrimaryMoney(stats.todayProfit, rate, mode)}</div>
          {formatSecondaryMoney(stats.todayProfit, rate, mode) && (
            <div className="kpi-secondary">
              {formatSecondaryMoney(stats.todayProfit, rate, mode)}
            </div>
          )}
          <div className="kpi-foot">
            {stats.todayRevenue > 0
              ? `${Math.round((stats.todayProfit / stats.todayRevenue) * 100)}% gross margin`
              : 'No sales recorded yet today'}
          </div>
        </div>

        <button
          type="button"
          className="kpi-card"
          onClick={() => onNavigate('credit', 'owing')}
        >
          <div className="kpi-top">
            <span className="kpi-label">Owed on Credit</span>
            <span className={`kpi-icon ${stats.overdueCount > 0 ? 'red' : 'amber'}`}>
              <Users size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatPrimaryMoney(stats.totalOwed, rate, mode)}</div>
          {formatSecondaryMoney(stats.totalOwed, rate, mode) && (
            <div className="kpi-secondary">
              {formatSecondaryMoney(stats.totalOwed, rate, mode)}
            </div>
          )}
          <div className="kpi-foot">
            <span>{stats.owingCustomers.length} customer{stats.owingCustomers.length === 1 ? '' : 's'}</span>
            {stats.overdueCount > 0 && (
              <span className="badge badge-danger">{stats.overdueCount} overdue</span>
            )}
          </div>
        </button>

        <button
          type="button"
          className="kpi-card"
          onClick={() => onNavigate('stock', 'low')}
        >
          <div className="kpi-top">
            <span className="kpi-label">Stock Alerts</span>
            <span className={`kpi-icon ${stats.outOfStockCount > 0 ? 'red' : stats.lowStock.length > 0 ? 'amber' : 'emerald'}`}>
              <Package size={16} />
            </span>
          </div>
          <div className="kpi-value">{stats.lowStock.length}</div>
          <div className="kpi-secondary">of {products.length} products low</div>
          <div className="kpi-foot">
            {stats.outOfStockCount > 0 ? (
              <span className="badge badge-danger">{stats.outOfStockCount} out of stock</span>
            ) : stats.lowStock.length > 0 ? (
              <span className="badge badge-warning">Reorder soon</span>
            ) : (
              <span className="badge badge-success">All stocked up</span>
            )}
          </div>
        </button>
      </section>

      {/* Chart + Payment Mix */}
      <section className="grid-2-uneven">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Last 7 Days Sales &amp; Profit</h2>
              <p className="card-subtitle">Hover or tap a day to inspect totals</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('reports')}
            >
              Full Report <ArrowRight size={14} />
            </button>
          </div>
          <div className="card-pad">
            <div className="chart-wrap">
              {hoveredBar !== null && stats.daily[hoveredBar] && (
                <div className="chart-tooltip">
                  <strong>{stats.daily[hoveredBar].label}</strong>:{' '}
                  <span className="mono">{formatUsd(stats.daily[hoveredBar].revenue)}</span> sales ·{' '}
                  <span className="mono" style={{ color: 'var(--success)' }}>
                    {formatUsd(stats.daily[hoveredBar].profit)}
                  </span>{' '}
                  profit ({stats.daily[hoveredBar].count})
                </div>
              )}
              <svg
                viewBox="0 0 560 190"
                style={{ width: '100%', height: 'auto', display: 'block' }}
                role="img"
                aria-label="7 day sales and profit bar chart"
              >
                {[0, 0.5, 1].map((t) => {
                  const y = 148 - t * 116;
                  return (
                    <g key={t}>
                      <line
                        x1="44"
                        y1={y}
                        x2="546"
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray={t === 0 ? undefined : '4 4'}
                      />
                      <text
                        x="38"
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10.5"
                        fill="var(--text-muted)"
                        fontFamily="var(--font-mono)"
                      >
                        ${Math.round(maxRev * t)}
                      </text>
                    </g>
                  );
                })}
                {stats.daily.map((d, i) => {
                  const slot = 502 / 7;
                  const cx = 44 + i * slot + slot / 2;
                  const revH = Math.max(d.revenue > 0 ? 4 : 0, (d.revenue / maxRev) * 116);
                  const profH = Math.max(d.profit > 0 ? 3 : 0, (d.profit / maxRev) * 116);
                  const isToday = i === 6;
                  return (
                    <g
                      key={d.key}
                      onMouseEnter={() => setHoveredBar(i)}
                      onMouseLeave={() => setHoveredBar(null)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={cx - 24}
                        y={20}
                        width={48}
                        height={155}
                        fill="transparent"
                      />
                      <rect
                        x={cx - 17}
                        y={148 - revH}
                        width={18}
                        height={revH}
                        rx={4}
                        fill={isToday ? 'var(--accent)' : 'var(--accent-soft-strong)'}
                      />
                      <rect
                        x={cx + 3}
                        y={148 - profH}
                        width={14}
                        height={profH}
                        rx={4}
                        fill="var(--warning)"
                        opacity={hoveredBar === i ? 1 : 0.8}
                      />
                      <text
                        x={cx}
                        y={170}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight={isToday ? 700 : 500}
                        fill={isToday ? 'var(--text-primary)' : 'var(--text-muted)'}
                      >
                        {d.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="legend-swatch" style={{ background: 'var(--accent)' }} /> Revenue
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="legend-swatch" style={{ background: 'var(--warning)' }} /> Est. Profit
              </span>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">7-Day Payment Mix</h2>
              <p className="card-subtitle">Cash, EcoCash, Bank &amp; Credit</p>
            </div>
            <span className="mono" style={{ fontWeight: 700, fontSize: 13.5 }}>
              {formatUsd(stats.mixTotal)}
            </span>
          </div>
          <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
            <div className="stacked-bar">
              {stats.mixTotal > 0 ? (
                <>
                  <div style={{ width: `${(stats.mix.cash / stats.mixTotal) * 100}%`, background: 'var(--accent)' }} />
                  <div style={{ width: `${(stats.mix.ecocash / stats.mixTotal) * 100}%`, background: '#1d5b79' }} />
                  <div style={{ width: `${(stats.mix.bank / stats.mixTotal) * 100}%`, background: '#6c7a6e' }} />
                  <div style={{ width: `${(stats.mix.credit / stats.mixTotal) * 100}%`, background: 'var(--warning)' }} />
                </>
              ) : null}
            </div>

            <div className="stacked-legend">
              {[
                { label: 'Cash', val: stats.mix.cash, color: 'var(--accent)' },
                { label: 'EcoCash', val: stats.mix.ecocash, color: '#1d5b79' },
                { label: 'Bank / ZIPIT', val: stats.mix.bank, color: '#6c7a6e' },
                { label: 'Credit (Tab)', val: stats.mix.credit, color: 'var(--warning)' },
              ].map((item) => (
                <div className="legend-item" key={item.label}>
                  <span className="legend-label">
                    <span className="legend-swatch" style={{ background: item.color }} />
                    {item.label}
                  </span>
                  <span className="mono" style={{ fontWeight: 600 }}>
                    {formatUsd(item.val)}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <span>Today Cash: <strong className="mono">{formatUsd(stats.todayCash)}</strong></span>
              <span>EcoCash: <strong className="mono">{formatUsd(stats.todayEcocash)}</strong></span>
              <span>Tab: <strong className="mono">{formatUsd(stats.todayCredit)}</strong></span>
            </div>
          </div>
        </div>
      </section>

      {/* Actionable Attention Row */}
      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Low Stock Watchlist</h2>
              <p className="card-subtitle">Items at or below reorder level</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('stock', 'low')}
            >
              Manage Stock <ArrowRight size={14} />
            </button>
          </div>
          {stats.lowStock.length === 0 ? (
            <div className="empty-state" style={{ padding: '26px 18px' }}>
              <Package size={24} />
              <h3>Inventory looks healthy</h3>
              <p>Every product is currently above its reorder level.</p>
            </div>
          ) : (
            <div className="list-stack">
              {stats.lowStock.slice(0, 5).map((p) => (
                <div className="list-row" key={p.id}>
                  <div className="list-row-main">
                    <div className="list-row-title">{p.name}</div>
                    <div className="list-row-sub">
                      <span className={`badge ${p.stock <= 0 ? 'badge-danger' : 'badge-warning'}`}>
                        {p.stock <= 0 ? 'Out of stock' : `${p.stock} ${p.unit} left`}
                      </span>
                      <span>Reorder at {p.reorderLevel}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onQuickRestock(p)}
                  >
                    + Restock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Credit Follow-ups</h2>
              <p className="card-subtitle">Customers with open balances</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('credit', 'owing')}
            >
              Credit Book <ArrowRight size={14} />
            </button>
          </div>
          {stats.owingCustomers.length === 0 ? (
            <div className="empty-state" style={{ padding: '26px 18px' }}>
              <Users size={24} />
              <h3>No open tabs</h3>
              <p>All customer credit balances are currently settled.</p>
            </div>
          ) : (
            <div className="list-stack">
              {stats.owingCustomers.slice(0, 5).map((c) => {
                const over = isOverdue(c.nextDueDate, c.balanceUsd);
                const overDays = daysOverdue(c.nextDueDate);
                const waUrl = buildWhatsAppUrl(c.phone, buildCreditReminderText(c, settings));
                return (
                  <div className="list-row" key={c.id}>
                    <div className="list-row-main">
                      <div className="list-row-title">{c.name}</div>
                      <div className="list-row-sub">
                        <span className="mono" style={{ fontWeight: 700, color: over ? 'var(--danger)' : 'var(--text-primary)' }}>
                          {formatUsd(c.balanceUsd)}
                        </span>
                        <span>({formatZig(c.balanceUsd, rate)})</span>
                        {over && (
                          <span className="badge badge-danger">
                            <AlertTriangle size={11} /> {overDays}d overdue
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="action-group">
                      <a
                        className="icon-btn bordered"
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="Send WhatsApp reminder"
                        aria-label={`Send WhatsApp reminder to ${c.name}`}
                      >
                        <MessageCircle size={15} style={{ color: '#1f8a4c' }} />
                      </a>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenCollect(c)}
                      >
                        Collect
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Recent Sales */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Sales</h2>
            <p className="card-subtitle">Click any receipt to view, print, or share</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate('reports')}
          >
            View All <ArrowRight size={14} />
          </button>
        </div>
        {recentSales.length === 0 ? (
          <div className="empty-state">
            <ShoppingBag size={26} />
            <h3>No sales yet</h3>
            <p>Ring up your first counter sale to start tracking daily profit and stock.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('pos')}>
              Open Quick Sell
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th className="num">Total</th>
                  <th className="num">Profit</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onOpenReceipt(s)}
                    style={{ cursor: 'pointer', opacity: s.status === 'voided' ? 0.55 : 1 }}
                  >
                    <td>
                      <div className="mono" style={{ fontWeight: 600 }}>{s.receiptNo}</div>
                      <div className="row-sub">{formatDateTime(s.createdAt)}</div>
                    </td>
                    <td>
                      <div>{s.items.map((i) => `${i.qty}× ${i.name}`).slice(0, 2).join(', ')}{s.items.length > 2 ? ` +${s.items.length - 2}` : ''}</div>
                      {s.customerName && <div className="row-sub">{s.customerName}</div>}
                    </td>
                    <td>
                      {s.status === 'voided' ? (
                        <span className="badge badge-danger">Voided</span>
                      ) : (
                        <span className={`badge ${s.paymentMethod === 'credit' || s.paymentMethod === 'split' ? 'badge-warning' : 'badge-neutral'}`}>
                          {s.paymentMethod.toUpperCase()} · {s.currencyPaid}
                        </span>
                      )}
                    </td>
                    <td className="num">
                      <div style={{ fontWeight: 600 }}>{formatUsd(s.totalUsd)}</div>
                      <div className="row-sub">{formatZig(s.totalUsd, s.exchangeRate)}</div>
                    </td>
                    <td className="num" style={{ color: s.status === 'voided' ? 'var(--text-muted)' : 'var(--success)', fontWeight: 600 }}>
                      {formatUsd(s.profitUsd)}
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
