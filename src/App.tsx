import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Moon,
  Package,
  Settings,
  ShoppingCart,
  Sun,
} from 'lucide-react';
import type {
  AppState,
  CreditTransaction,
  CurrencyCode,
  Customer,
  DisplayCurrencyMode,
  PageId,
  Product,
  Sale,
  ShopSettings,
  StockLog,
} from './types';
import {
  addDaysDateKey,
  formatReceiptNumber,
  generateId,
  isOverdue,
  roundMoney,
  zigToUsd,
} from './utils/currency';
import { loadState, saveState } from './utils/storage';
import { createDemoState, createEmptyState } from './data/seed';
import { OverviewPage } from './pages/OverviewPage';
import { PosPage, type CompleteSalePayload } from './pages/PosPage';
import { StockPage } from './pages/StockPage';
import { CreditPage } from './pages/CreditPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ReceiptModal } from './components/ReceiptModal';
import { ExchangeRateModal } from './components/ExchangeRateModal';
import { ConfirmModal } from './components/ConfirmModal';

interface ToastItem {
  id: string;
  msg: string;
  isError?: boolean;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [page, setPage] = useState<PageId>('overview');
  const [stockFilter, setStockFilter] = useState<string>('all');
  const [creditFilter, setCreditFilter] = useState<string>('all');

  const [activeReceipt, setActiveReceipt] = useState<Sale | null>(null);
  const [voidCandidate, setVoidCandidate] = useState<Sale | null>(null);
  const [rateModalOpen, setRateModalOpen] = useState(false);

  const [externalRestockProduct, setExternalRestockProduct] = useState<Product | null>(null);
  const [externalCollectCustomer, setExternalCollectCustomer] = useState<Customer | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Apply light/dark theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.settings.theme);
  }, [state.settings.theme]);

  const notify = useCallback((msg: string, isError = false) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, msg, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const navigate = useCallback((target: PageId, filter?: string) => {
    setPage(target);
    if (target === 'stock') setStockFilter(filter ?? 'all');
    if (target === 'credit') setCreditFilter(filter ?? 'all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const lowStockCount = useMemo(
    () => state.products.filter((p) => p.stock <= p.reorderLevel).length,
    [state.products]
  );

  const overdueCount = useMemo(
    () => state.customers.filter((c) => isOverdue(c.nextDueDate, c.balanceUsd)).length,
    [state.customers]
  );

  // Settings updater
  const updateSettings = useCallback((partial: Partial<ShopSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const handleQuickRateSave = useCallback(
    (rate: number, displayCurrency: DisplayCurrencyMode) => {
      updateSettings({
        exchangeRateZigPerUsd: rate,
        displayCurrency,
        rateUpdatedAt: new Date().toISOString(),
      });
      notify(`Rate updated: $1 = ZiG ${rate.toFixed(2)}`);
    },
    [updateSettings, notify]
  );

  // Complete POS Sale
  const handleCompleteSale = useCallback(
    (payload: CompleteSalePayload): Sale | null => {
      const rate = state.settings.exchangeRateZigPerUsd;
      const now = new Date().toISOString();
      const subtotalUsd = roundMoney(payload.items.reduce((s, i) => s + i.totalUsd, 0));
      const discountUsd = roundMoney(Math.min(subtotalUsd, Math.max(0, payload.discountUsd)));
      const totalUsd = roundMoney(Math.max(0, subtotalUsd - discountUsd));
      const totalCostUsd = roundMoney(
        payload.items.reduce((s, i) => s + i.costUsd * i.qty, 0)
      );
      const profitUsd = roundMoney(totalUsd - totalCostUsd);
      const amountPaidNowUsd =
        payload.paymentMethod === 'credit'
          ? 0
          : payload.paymentMethod === 'split'
          ? roundMoney(Math.min(totalUsd, Math.max(0, payload.amountPaidNowUsd)))
          : totalUsd;
      const creditAddedUsd = roundMoney(Math.max(0, totalUsd - amountPaidNowUsd));

      const customer = payload.customerId
        ? state.customers.find((c) => c.id === payload.customerId) ?? null
        : null;

      if (creditAddedUsd > 0 && !customer) {
        notify('Select a customer for credit sales', true);
        return null;
      }

      const receiptNo = formatReceiptNumber(state.settings.nextReceiptSeq);
      const sale: Sale = {
        id: generateId('sale'),
        receiptNo,
        createdAt: now,
        items: payload.items,
        subtotalUsd,
        discountUsd,
        totalUsd,
        totalCostUsd,
        profitUsd,
        paymentMethod: payload.paymentMethod,
        currencyPaid: payload.currencyPaid,
        exchangeRate: rate,
        amountPaidNowUsd,
        creditAddedUsd,
        tenderedAmount: payload.tenderedAmount,
        changeUsd: payload.changeUsd,
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? null,
        note: payload.note,
        status: 'completed',
      };

      setState((prev) => {
        // Deduct stock & log movements
        const nextProducts = prev.products.map((p) => ({ ...p }));
        const newLogs: StockLog[] = [];

        for (const item of payload.items) {
          if (!item.productId) continue;
          const target = nextProducts.find((p) => p.id === item.productId);
          if (!target) continue;
          target.stock = Math.max(0, target.stock - item.qty);
          target.updatedAt = now;
          newLogs.push({
            id: generateId('sl'),
            productId: target.id,
            productName: target.name,
            type: 'sale',
            delta: -item.qty,
            stockAfter: target.stock,
            note: `Sale ${receiptNo}`,
            createdAt: now,
          });
        }

        // Update customer balance & credit ledger if credit added
        let nextCustomers = prev.customers;
        let nextCreditTx = prev.creditTransactions;
        if (customer && creditAddedUsd > 0) {
          const newBalance = roundMoney(customer.balanceUsd + creditAddedUsd);
          nextCustomers = prev.customers.map((c) =>
            c.id === customer.id
              ? {
                  ...c,
                  balanceUsd: newBalance,
                  nextDueDate: c.nextDueDate ?? addDaysDateKey(c.defaultDueDays),
                  lastActivityAt: now,
                }
              : c
          );
          const tx: CreditTransaction = {
            id: generateId('ct'),
            customerId: customer.id,
            type: 'sale_credit',
            amountUsd: creditAddedUsd,
            balanceAfterUsd: newBalance,
            currencyPaid: payload.currencyPaid,
            exchangeRate: rate,
            originalAmount:
              payload.currencyPaid === 'USD'
                ? creditAddedUsd
                : roundMoney(creditAddedUsd * rate),
            method: 'tab',
            reference: receiptNo,
            note:
              payload.paymentMethod === 'split'
                ? `Balance after $${amountPaidNowUsd.toFixed(2)} deposit`
                : payload.note || 'Counter credit sale',
            saleId: sale.id,
            createdAt: now,
          };
          nextCreditTx = [tx, ...prev.creditTransactions];
        }

        return {
          ...prev,
          products: nextProducts,
          customers: nextCustomers,
          sales: [sale, ...prev.sales],
          creditTransactions: nextCreditTx,
          stockLogs: [...newLogs, ...prev.stockLogs],
          settings: {
            ...prev.settings,
            nextReceiptSeq: prev.settings.nextReceiptSeq + 1,
          },
        };
      });

      setActiveReceipt(sale);
      notify(`Sale ${receiptNo} completed`);
      return sale;
    },
    [state.settings.exchangeRateZigPerUsd, state.settings.nextReceiptSeq, state.customers, notify]
  );

  // Void Sale (restores stock + reverses credit!)
  const handleVoidSale = useCallback(
    (sale: Sale) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const nextProducts = prev.products.map((p) => ({ ...p }));
        const returnLogs: StockLog[] = [];
        for (const item of sale.items) {
          if (!item.productId) continue;
          const target = nextProducts.find((p) => p.id === item.productId);
          if (!target) continue;
          target.stock += item.qty;
          target.updatedAt = now;
          returnLogs.push({
            id: generateId('sl'),
            productId: target.id,
            productName: target.name,
            type: 'void_return',
            delta: item.qty,
            stockAfter: target.stock,
            note: `Voided ${sale.receiptNo}`,
            createdAt: now,
          });
        }

        let nextCustomers = prev.customers;
        let nextCreditTx = prev.creditTransactions;
        if (sale.customerId && sale.creditAddedUsd > 0) {
          const cust = prev.customers.find((c) => c.id === sale.customerId);
          if (cust) {
            const newBal = roundMoney(Math.max(0, cust.balanceUsd - sale.creditAddedUsd));
            nextCustomers = prev.customers.map((c) =>
              c.id === cust.id
                ? {
                    ...c,
                    balanceUsd: newBal,
                    nextDueDate: newBal <= 0.009 ? null : c.nextDueDate,
                    lastActivityAt: now,
                  }
                : c
            );
            nextCreditTx = [
              {
                id: generateId('ct'),
                customerId: cust.id,
                type: 'void_reversal',
                amountUsd: -sale.creditAddedUsd,
                balanceAfterUsd: newBal,
                currencyPaid: 'USD',
                exchangeRate: sale.exchangeRate,
                originalAmount: sale.creditAddedUsd,
                method: 'tab',
                reference: sale.receiptNo,
                note: 'Sale voided / refunded',
                saleId: sale.id,
                createdAt: now,
              },
              ...prev.creditTransactions,
            ];
          }
        }

        return {
          ...prev,
          products: nextProducts,
          customers: nextCustomers,
          creditTransactions: nextCreditTx,
          stockLogs: [...returnLogs, ...prev.stockLogs],
          sales: prev.sales.map((s) =>
            s.id === sale.id ? { ...s, status: 'voided', voidedAt: now } : s
          ),
        };
      });

      setVoidCandidate(null);
      setActiveReceipt(null);
      notify(`Receipt ${sale.receiptNo} voided — stock restored`);
    },
    [notify]
  );

  // Products CRUD & stock adjustments
  const handleSaveProduct = useCallback(
    (data: Omit<Product, 'id' | 'updatedAt'>, editingId: string | null) => {
      const now = new Date().toISOString();
      if (editingId) {
        setState((prev) => ({
          ...prev,
          products: prev.products.map((p) =>
            p.id === editingId ? { ...p, ...data, stock: p.stock, updatedAt: now } : p
          ),
        }));
        notify(`Updated ${data.name}`);
      } else {
        const newProd: Product = {
          ...data,
          id: generateId('p'),
          updatedAt: now,
        };
        const openingLog: StockLog | null =
          data.stock > 0
            ? {
                id: generateId('sl'),
                productId: newProd.id,
                productName: newProd.name,
                type: 'initial',
                delta: data.stock,
                stockAfter: data.stock,
                note: 'Opening stock',
                createdAt: now,
              }
            : null;
        setState((prev) => ({
          ...prev,
          products: [newProd, ...prev.products],
          stockLogs: openingLog ? [openingLog, ...prev.stockLogs] : prev.stockLogs,
        }));
        notify(`Added ${data.name} to stock`);
      }
    },
    [notify]
  );

  const handleAdjustStock = useCallback(
    (productId: string, mode: 'add' | 'set' | 'damage', qty: number, note: string) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        if (!target) return prev;
        let nextStock = target.stock;
        let logType: StockLog['type'] = 'restock';
        if (mode === 'add') {
          nextStock = target.stock + qty;
          logType = 'restock';
        } else if (mode === 'set') {
          nextStock = Math.max(0, qty);
          logType = 'adjust';
        } else {
          nextStock = Math.max(0, target.stock - qty);
          logType = 'damage';
        }
        const delta = nextStock - target.stock;
        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productId ? { ...p, stock: nextStock, updatedAt: now } : p
          ),
          stockLogs: [
            {
              id: generateId('sl'),
              productId: target.id,
              productName: target.name,
              type: logType,
              delta,
              stockAfter: nextStock,
              note: note || (mode === 'add' ? 'Stock delivery' : mode === 'damage' ? 'Damaged / expired' : 'Manual count'),
              createdAt: now,
            },
            ...prev.stockLogs,
          ],
        };
      });
      notify('Stock level updated');
    },
    [notify]
  );

  const handleDeleteProduct = useCallback(
    (productId: string) => {
      setState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
      notify('Product removed from stock');
    },
    [notify]
  );

  // Customer CRUD & Credit Book operations
  const handleSaveCustomer = useCallback(
    (
      data: Pick<Customer, 'name' | 'phone' | 'address' | 'creditLimitUsd' | 'defaultDueDays' | 'notes'>,
      editingId: string | null
    ) => {
      const now = new Date().toISOString();
      if (editingId) {
        setState((prev) => ({
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === editingId ? { ...c, ...data, lastActivityAt: now } : c
          ),
        }));
        notify(`Updated ${data.name}`);
      } else {
        const created: Customer = {
          id: generateId('c'),
          ...data,
          balanceUsd: 0,
          nextDueDate: null,
          createdAt: now,
          lastActivityAt: now,
        };
        setState((prev) => ({
          ...prev,
          customers: [created, ...prev.customers],
        }));
        notify(`Added customer ${data.name}`);
      }
    },
    [notify]
  );

  const handleQuickAddCustomer = useCallback(
    (name: string, phone: string, limitUsd: number): Customer => {
      const now = new Date().toISOString();
      const created: Customer = {
        id: generateId('c'),
        name,
        phone,
        address: '',
        creditLimitUsd: Math.max(1, limitUsd),
        balanceUsd: 0,
        defaultDueDays: 7,
        nextDueDate: null,
        notes: '',
        createdAt: now,
        lastActivityAt: now,
      };
      setState((prev) => ({
        ...prev,
        customers: [created, ...prev.customers],
      }));
      notify(`Added ${name}`);
      return created;
    },
    [notify]
  );

  const handleDeleteCustomer = useCallback(
    (customerId: string) => {
      setState((prev) => ({
        ...prev,
        customers: prev.customers.filter((c) => c.id !== customerId),
      }));
      notify('Customer account removed');
    },
    [notify]
  );

  const handleRecordPayment = useCallback(
    (payload: {
      customerId: string;
      amountInput: number;
      currency: CurrencyCode;
      method: 'cash' | 'ecocash' | 'bank';
      reference: string;
      note: string;
    }) => {
      const rate = state.settings.exchangeRateZigPerUsd;
      const now = new Date().toISOString();
      const amountUsd =
        payload.currency === 'USD'
          ? roundMoney(payload.amountInput)
          : zigToUsd(payload.amountInput, rate);

      setState((prev) => {
        const cust = prev.customers.find((c) => c.id === payload.customerId);
        if (!cust) return prev;
        const applied = Math.min(cust.balanceUsd, amountUsd);
        const nextBalance = roundMoney(Math.max(0, cust.balanceUsd - applied));
        const tx: CreditTransaction = {
          id: generateId('ct'),
          customerId: cust.id,
          type: 'payment',
          amountUsd: -roundMoney(applied),
          balanceAfterUsd: nextBalance,
          currencyPaid: payload.currency,
          exchangeRate: rate,
          originalAmount: payload.amountInput,
          method: payload.method,
          reference: payload.reference || 'PMT',
          note: payload.note || `Repayment (${payload.method.toUpperCase()})`,
          createdAt: now,
        };
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === cust.id
              ? {
                  ...c,
                  balanceUsd: nextBalance,
                  nextDueDate: nextBalance <= 0.009 ? null : c.nextDueDate,
                  lastActivityAt: now,
                }
              : c
          ),
          creditTransactions: [tx, ...prev.creditTransactions],
        };
      });

      notify(`Payment of $${amountUsd.toFixed(2)} recorded`);
    },
    [state.settings.exchangeRateZigPerUsd, notify]
  );

  const handleAddCharge = useCallback(
    (payload: {
      customerId: string;
      amountUsd: number;
      dueDate: string | null;
      note: string;
    }) => {
      const rate = state.settings.exchangeRateZigPerUsd;
      const now = new Date().toISOString();
      setState((prev) => {
        const cust = prev.customers.find((c) => c.id === payload.customerId);
        if (!cust) return prev;
        const nextBalance = roundMoney(cust.balanceUsd + payload.amountUsd);
        const tx: CreditTransaction = {
          id: generateId('ct'),
          customerId: cust.id,
          type: 'charge',
          amountUsd: payload.amountUsd,
          balanceAfterUsd: nextBalance,
          currencyPaid: 'USD',
          exchangeRate: rate,
          originalAmount: payload.amountUsd,
          method: 'tab',
          reference: `TAB-${Math.floor(100 + Math.random() * 900)}`,
          note: payload.note,
          createdAt: now,
        };
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === cust.id
              ? {
                  ...c,
                  balanceUsd: nextBalance,
                  nextDueDate: payload.dueDate ?? c.nextDueDate ?? addDaysDateKey(c.defaultDueDays),
                  lastActivityAt: now,
                }
              : c
          ),
          creditTransactions: [tx, ...prev.creditTransactions],
        };
      });
      notify(`Added $${payload.amountUsd.toFixed(2)} to customer tab`);
    },
    [state.settings.exchangeRateZigPerUsd, notify]
  );

  const navItems: { id: PageId; label: string; shortLabel: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'pos', label: 'Quick Sell (POS)', shortLabel: 'Sell', icon: ShoppingCart },
    { id: 'stock', label: 'Stock Inventory', shortLabel: 'Stock', icon: Package, badge: lowStockCount || undefined },
    { id: 'credit', label: 'Credit Book', shortLabel: 'Credit', icon: BookOpen, badge: overdueCount || undefined },
    { id: 'reports', label: 'Sales & Reports', shortLabel: 'Reports', icon: BarChart3 },
  ];

  const receiptCustomerPhone = activeReceipt?.customerId
    ? state.customers.find((c) => c.id === activeReceipt.customerId)?.phone ?? ''
    : '';

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar no-print" aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">D</div>
          <div className="brand-text">
            <div className="brand-name">DukaLedger</div>
            <div className="brand-sub">{state.settings.shopName}</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${page === item.id ? 'active' : ''}`}
                onClick={() => navigate(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
              </button>
            );
          })}
          <button
            type="button"
            className={`nav-btn ${page === 'settings' ? 'active' : ''}`}
            onClick={() => navigate('settings')}
          >
            <Settings size={18} />
            <span>Settings &amp; Backup</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="rate-chip"
            onClick={() => setRateModalOpen(true)}
            title="Click to update exchange rate"
          >
            <span className="rate-chip-label">USD / ZiG</span>
            <span className="rate-chip-value">
              {state.settings.exchangeRateZigPerUsd.toFixed(2)}
            </span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="sidebar-status">
              <span className="status-dot" />
              <span>Saved offline</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              onClick={() =>
                updateSettings({
                  theme: state.settings.theme === 'light' ? 'dark' : 'light',
                })
              }
              aria-label="Toggle color theme"
            >
              {state.settings.theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Topbar */}
      <header className="mobile-topbar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <div className="brand-mark" style={{ width: 32, height: 32, fontSize: 14 }}>D</div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-name" style={{ fontSize: 15 }}>DukaLedger</div>
            <div className="brand-sub" style={{ fontSize: 11 }}>{state.settings.shopName}</div>
          </div>
        </div>
        <div className="mobile-topbar-actions">
          <button
            type="button"
            className="chip mono"
            style={{ padding: '5px 9px', fontSize: 11.5 }}
            onClick={() => setRateModalOpen(true)}
          >
            1:{state.settings.exchangeRateZigPerUsd.toFixed(1)}
          </button>
          <button
            type="button"
            className="icon-btn bordered"
            onClick={() =>
              updateSettings({
                theme: state.settings.theme === 'light' ? 'dark' : 'light',
              })
            }
            aria-label="Toggle theme"
          >
            {state.settings.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button
            type="button"
            className={`icon-btn bordered ${page === 'settings' ? 'active' : ''}`}
            onClick={() => navigate('settings')}
            aria-label="Settings"
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* Active Page */}
      <main className="main-stage">
        {page === 'overview' && (
          <OverviewPage
            products={state.products}
            customers={state.customers}
            sales={state.sales}
            creditTransactions={state.creditTransactions}
            settings={state.settings}
            onNavigate={navigate}
            onOpenReceipt={(sale) => setActiveReceipt(sale)}
            onQuickRestock={(product) => {
              setExternalRestockProduct(product);
              navigate('stock');
            }}
            onOpenCollect={(customer) => {
              setExternalCollectCustomer(customer);
              navigate('credit');
            }}
            onOpenRateModal={() => setRateModalOpen(true)}
          />
        )}

        {page === 'pos' && (
          <PosPage
            products={state.products}
            customers={state.customers}
            settings={state.settings}
            onCompleteSale={handleCompleteSale}
            onQuickAddCustomer={handleQuickAddCustomer}
            onNotify={notify}
          />
        )}

        {page === 'stock' && (
          <StockPage
            key={`stock-${stockFilter}`}
            products={state.products}
            stockLogs={state.stockLogs}
            settings={state.settings}
            initialFilter={stockFilter}
            onSaveProduct={handleSaveProduct}
            onAdjustStock={handleAdjustStock}
            onDeleteProduct={handleDeleteProduct}
            onNotify={notify}
            externalRestockProduct={externalRestockProduct}
            onClearExternalRestock={() => setExternalRestockProduct(null)}
          />
        )}

        {page === 'credit' && (
          <CreditPage
            key={`credit-${creditFilter}`}
            customers={state.customers}
            creditTransactions={state.creditTransactions}
            settings={state.settings}
            initialFilter={creditFilter}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onRecordPayment={handleRecordPayment}
            onAddCharge={handleAddCharge}
            onNotify={notify}
            externalCollectCustomer={externalCollectCustomer}
            onClearExternalCollect={() => setExternalCollectCustomer(null)}
          />
        )}

        {page === 'reports' && (
          <ReportsPage
            sales={state.sales}
            products={state.products}
            creditTransactions={state.creditTransactions}
            settings={state.settings}
            onOpenReceipt={(sale) => setActiveReceipt(sale)}
            onNotify={notify}
          />
        )}

        {page === 'settings' && (
          <SettingsPage
            state={state}
            onUpdateSettings={updateSettings}
            onRestoreState={(next, msg) => {
              setState(next);
              notify(msg);
            }}
            onLoadDemo={() => {
              setState(createDemoState());
              notify('Sample demo data loaded');
            }}
            onResetEmpty={() => {
              setState(createEmptyState());
              notify('Fresh empty shop created');
            }}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="bottom-nav no-print" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav-btn ${page === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <Icon size={19} />
              <span>{item.shortLabel}</span>
              {item.badge ? <span className="bottom-nav-dot" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {activeReceipt && (
        <ReceiptModal
          sale={activeReceipt}
          settings={state.settings}
          customerPhone={receiptCustomerPhone}
          onClose={() => setActiveReceipt(null)}
          onVoid={(s) => setVoidCandidate(s)}
          onNotify={notify}
        />
      )}

      {voidCandidate && (
        <ConfirmModal
          title={`Void Receipt ${voidCandidate.receiptNo}?`}
          message="This marks the receipt as voided, restores sold item quantities back to stock, and reverses any customer credit balance added by this sale."
          confirmLabel="Void & Restore Stock"
          danger
          onCancel={() => setVoidCandidate(null)}
          onConfirm={() => handleVoidSale(voidCandidate)}
        />
      )}

      {rateModalOpen && (
        <ExchangeRateModal
          currentRate={state.settings.exchangeRateZigPerUsd}
          updatedAt={state.settings.rateUpdatedAt}
          displayCurrency={state.settings.displayCurrency}
          onSave={handleQuickRateSave}
          onClose={() => setRateModalOpen(false)}
        />
      )}

      {/* Toast stack */}
      <div className="toast-stack no-print" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.isError ? 'error' : ''}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
