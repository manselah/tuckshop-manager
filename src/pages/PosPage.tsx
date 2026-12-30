import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  type CurrencyCode,
  type Customer,
  type PaymentMethod,
  type Product,
  type Sale,
  type SaleItem,
  type ShopSettings,
} from '../types';
import {
  formatUsd,
  formatZig,
  formatZigDirect,
  roundMoney,
  usdToZig,
  zigToUsd,
} from '../utils/currency';

export interface CompleteSalePayload {
  items: SaleItem[];
  discountUsd: number;
  paymentMethod: PaymentMethod;
  currencyPaid: CurrencyCode;
  amountPaidNowUsd: number;
  tenderedAmount: number;
  changeUsd: number;
  customerId: string | null;
  note: string;
}

interface PosPageProps {
  products: Product[];
  customers: Customer[];
  settings: ShopSettings;
  onCompleteSale: (payload: CompleteSalePayload) => Sale | null;
  onQuickAddCustomer: (name: string, phone: string, limitUsd: number) => Customer;
  onNotify: (msg: string, isError?: boolean) => void;
}

interface CartLine {
  key: string;
  productId: string | null;
  name: string;
  unit: string;
  costUsd: number;
  unitPriceUsd: number;
  qty: number;
  maxStock: number | null;
}

export function PosPage({
  products,
  customers,
  settings,
  onCompleteSale,
  onQuickAddCustomer,
  onNotify,
}: PosPageProps) {
  const rate = settings.exchangeRateZigPerUsd;
  const searchRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountInput, setDiscountInput] = useState('');
  const [discountType, setDiscountType] = useState<'usd' | 'pct'>('usd');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [currencyPaid, setCurrencyPaid] = useState<CurrencyCode>(settings.defaultPosCurrency);
  const [tenderedInput, setTenderedInput] = useState('');
  const [splitPaidInput, setSplitPaidInput] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [note, setNote] = useState('');
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Ad-hoc custom item modal
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customCost, setCustomCost] = useState('');
  const [customQty, setCustomQty] = useState('1');

  // Inline quick customer modal
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustLimit, setNewCustLimit] = useState('25');

  // Keyboard shortcut: "/" focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, category, search]);

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      if (line.productId) {
        map.set(line.productId, (map.get(line.productId) ?? 0) + line.qty);
      }
    }
    return map;
  }, [cart]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      onNotify(`${product.name} is out of stock`, true);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          onNotify(`Only ${product.stock} ${product.unit} available in stock`, true);
          return prev;
        }
        return prev.map((l) =>
          l.productId === product.id ? { ...l, qty: l.qty + 1 } : l
        );
      }
      return [
        ...prev,
        {
          key: product.id,
          productId: product.id,
          name: product.name,
          unit: product.unit,
          costUsd: product.costUsd,
          unitPriceUsd: product.priceUsd,
          qty: 1,
          maxStock: product.stock,
        },
      ];
    });
  };

  const updateLineQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.key !== key) return line;
          const next = line.qty + delta;
          if (next <= 0) return null;
          if (line.maxStock !== null && next > line.maxStock) {
            onNotify(`Only ${line.maxStock} in stock`, true);
            return line;
          }
          return { ...line, qty: next };
        })
        .filter((x): x is CartLine => x !== null)
    );
  };

  const removeLine = (key: string) => {
    setCart((prev) => prev.filter((l) => l.key !== key));
  };

  const subtotalUsd = useMemo(
    () => roundMoney(cart.reduce((s, l) => s + l.unitPriceUsd * l.qty, 0)),
    [cart]
  );

  const discountUsd = useMemo(() => {
    const raw = parseFloat(discountInput);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    const calc = discountType === 'pct' ? subtotalUsd * (Math.min(100, raw) / 100) : raw;
    return roundMoney(Math.min(subtotalUsd, calc));
  }, [discountInput, discountType, subtotalUsd]);

  const totalUsd = roundMoney(Math.max(0, subtotalUsd - discountUsd));
  const totalZig = usdToZig(totalUsd, rate);
  const totalItems = cart.reduce((s, l) => s + l.qty, 0);

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? null;

  // Paid now vs credit math
  const amountPaidNowUsd = useMemo(() => {
    if (paymentMethod === 'credit') return 0;
    if (paymentMethod === 'split') {
      const raw = parseFloat(splitPaidInput);
      if (!Number.isFinite(raw) || raw <= 0) return 0;
      const inUsd = currencyPaid === 'USD' ? raw : zigToUsd(raw, rate);
      return roundMoney(Math.min(totalUsd, inUsd));
    }
    return totalUsd;
  }, [paymentMethod, splitPaidInput, currencyPaid, rate, totalUsd]);

  const creditAddedUsd = roundMoney(Math.max(0, totalUsd - amountPaidNowUsd));

  // Tendered & change
  const tenderedRaw = parseFloat(tenderedInput);
  const hasTendered = Number.isFinite(tenderedRaw) && tenderedRaw > 0;
  const dueInPaidCurrency =
    currencyPaid === 'USD' ? amountPaidNowUsd : usdToZig(amountPaidNowUsd, rate);
  const tenderedUsd = hasTendered
    ? currencyPaid === 'USD'
      ? tenderedRaw
      : zigToUsd(tenderedRaw, rate)
    : amountPaidNowUsd;
  const changeUsd =
    paymentMethod === 'cash' && hasTendered && tenderedUsd > amountPaidNowUsd
      ? roundMoney(tenderedUsd - amountPaidNowUsd)
      : 0;
  const cashShort =
    paymentMethod === 'cash' && hasTendered && tenderedRaw + 0.009 < dueInPaidCurrency;

  const creditExceedsLimit =
    selectedCustomer !== null &&
    creditAddedUsd > 0 &&
    selectedCustomer.balanceUsd + creditAddedUsd > selectedCustomer.creditLimitUsd;

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(customPrice);
    const cost = parseFloat(customCost || '0');
    const qty = parseInt(customQty, 10);
    if (!customName.trim() || !Number.isFinite(price) || price <= 0 || !Number.isFinite(qty) || qty <= 0) {
      onNotify('Enter a valid item name, price, and quantity', true);
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        key: `custom_${Date.now()}`,
        productId: null,
        name: customName.trim(),
        unit: 'each',
        costUsd: Number.isFinite(cost) && cost >= 0 ? roundMoney(cost) : 0,
        unitPriceUsd: roundMoney(price),
        qty,
        maxStock: null,
      },
    ]);
    setCustomName('');
    setCustomPrice('');
    setCustomCost('');
    setCustomQty('1');
    setCustomOpen(false);
  };

  const handleCreateQuickCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) {
      onNotify('Customer name is required', true);
      return;
    }
    const created = onQuickAddCustomer(
      newCustName.trim(),
      newCustPhone.trim(),
      parseFloat(newCustLimit) || 25
    );
    setCustomerId(created.id);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustOpen(false);
  };

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if ((paymentMethod === 'credit' || paymentMethod === 'split') && !customerId) {
      onNotify('Select a customer to record a credit tab', true);
      return;
    }
    if (paymentMethod === 'split' && creditAddedUsd <= 0) {
      onNotify('For full payment, choose Cash, EcoCash, or Bank instead of Split', true);
      return;
    }
    if (cashShort) {
      onNotify('Cash tendered is less than the total due', true);
      return;
    }

    const items: SaleItem[] = cart.map((l) => ({
      productId: l.productId,
      name: l.name,
      qty: l.qty,
      unit: l.unit,
      costUsd: l.costUsd,
      unitPriceUsd: l.unitPriceUsd,
      totalUsd: roundMoney(l.unitPriceUsd * l.qty),
    }));

    const sale = onCompleteSale({
      items,
      discountUsd,
      paymentMethod,
      currencyPaid,
      amountPaidNowUsd,
      tenderedAmount: hasTendered ? tenderedRaw : dueInPaidCurrency,
      changeUsd,
      customerId: paymentMethod === 'credit' || paymentMethod === 'split' ? customerId : customerId || null,
      note: note.trim(),
    });

    if (sale) {
      setCart([]);
      setDiscountInput('');
      setTenderedInput('');
      setSplitPaidInput('');
      setNote('');
      setPaymentMethod('cash');
      setMobileCartOpen(false);
    }
  };

  const quickTenderOptions =
    currencyPaid === 'USD' ? [1, 2, 5, 10, 20] : [50, 100, 200, 500, 1000];

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div className="page-title-block">
          <h1>Quick Sell</h1>
          <p className="page-subtitle">
            Tap items to build a ticket · Rate: <span className="mono">$1 = ZiG {rate.toFixed(2)}</span>
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCustomOpen(true)}
          >
            <Plus size={16} /> Custom Item
          </button>
        </div>
      </header>

      <div className="pos-layout">
        {/* Catalog */}
        <section className="pos-catalog" aria-label="Product catalog">
          <div className="toolbar">
            <div className="search-box">
              <Search size={16} className="search-icon" />
              <input
                ref={searchRef}
                type="search"
                className="input"
                placeholder="Search item name or SKU (press /)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="chip-row" role="tablist" aria-label="Filter by category">
            {['All', ...PRODUCT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                className={`chip ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="card empty-state">
              <Search size={24} />
              <h3>No matching products</h3>
              <p>Try a different search term or add a one-off custom item.</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                }}
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="pos-grid">
              {filteredProducts.map((p) => {
                const inCartQty = cartQtyByProduct.get(p.id) ?? 0;
                const out = p.stock <= 0;
                const low = !out && p.stock <= p.reorderLevel;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={out}
                    className={`product-tile ${inCartQty > 0 ? 'in-cart' : ''} ${out ? 'out-of-stock' : ''}`}
                    onClick={() => addToCart(p)}
                  >
                    {inCartQty > 0 && <span className="tile-qty-badge">{inCartQty}</span>}
                    <div className="tile-top">
                      <span className="tile-category">{p.category.split(' ')[0]}</span>
                      <span
                        className={`badge ${
                          out ? 'badge-danger' : low ? 'badge-warning' : 'badge-neutral'
                        }`}
                        style={{ fontSize: 10.5, padding: '2px 6px' }}
                      >
                        {out ? 'Out' : `${p.stock} left`}
                      </span>
                    </div>
                    <div className="tile-name">{p.name}</div>
                    <div className="tile-bottom">
                      <div>
                        <div className="tile-price">
                          {settings.displayCurrency === 'ZiG'
                            ? formatZig(p.priceUsd, rate)
                            : formatUsd(p.priceUsd)}
                        </div>
                        {settings.displayCurrency === 'BOTH' && (
                          <div className="tile-zig">{formatZig(p.priceUsd, rate)}</div>
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          color: 'var(--text-muted)',
                        }}
                      >
                        /{p.unit}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Mobile Cart Backdrop */}
        {mobileCartOpen && (
          <div
            className="mobile-cart-backdrop"
            onClick={() => setMobileCartOpen(false)}
          />
        )}

        {/* Cart & Checkout Panel */}
        <aside className={`cart-panel ${mobileCartOpen ? 'mobile-open' : ''}`} aria-label="Current sale ticket">
          <div className="cart-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShoppingCart size={18} style={{ color: 'var(--accent)' }} />
              <h2 className="card-title">
                Current Ticket ({totalItems})
              </h2>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {cart.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setCart([])}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMobileCartOpen(false)}
                aria-label="Close cart drawer"
                style={{ display: mobileCartOpen ? 'inline-flex' : 'none' }}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="cart-items">
            {cart.length === 0 ? (
              <div className="empty-state" style={{ padding: '32px 12px' }}>
                <ShoppingCart size={24} />
                <h3>Ticket is empty</h3>
                <p>Tap products on the left to add them to this sale.</p>
              </div>
            ) : (
              cart.map((line) => (
                <div className="cart-item" key={line.key}>
                  <div style={{ minWidth: 0 }}>
                    <div className="cart-item-title">{line.name}</div>
                    <div className="cart-item-price">
                      {formatUsd(line.unitPriceUsd)} × {line.qty} ={' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatUsd(line.unitPriceUsd * line.qty)}
                      </strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <div className="qty-stepper">
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.key, -1)}
                        aria-label={`Decrease quantity of ${line.name}`}
                      >
                        <Minus size={13} />
                      </button>
                      <span>{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.key, 1)}
                        aria-label={`Increase quantity of ${line.name}`}
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => removeLine(line.key)}
                      aria-label={`Remove ${line.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="cart-checkout">
            {/* Discount row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', width: 64 }}>
                Discount
              </span>
              <input
                type="number"
                step="0.05"
                min="0"
                className="input mono"
                style={{ padding: '6px 9px', fontSize: 13 }}
                placeholder="0.00"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
              />
              <div className="segmented" style={{ flexShrink: 0 }}>
                <button
                  type="button"
                  className={discountType === 'usd' ? 'active' : ''}
                  onClick={() => setDiscountType('usd')}
                >
                  $
                </button>
                <button
                  type="button"
                  className={discountType === 'pct' ? 'active' : ''}
                  onClick={() => setDiscountType('pct')}
                >
                  %
                </button>
              </div>
            </div>

            {/* Totals */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {discountUsd > 0 && (
                <div className="totals-line">
                  <span>Subtotal / Discount</span>
                  <span className="mono">
                    {formatUsd(subtotalUsd)} − {formatUsd(discountUsd)}
                  </span>
                </div>
              )}
              <div className="totals-line grand">
                <span>Total Due</span>
                <span className="mono">{formatUsd(totalUsd)}</span>
              </div>
              <div className="totals-line" style={{ fontSize: 12 }}>
                <span>ZiG Equivalent</span>
                <span className="mono">{formatZigDirect(totalZig)}</span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="field" style={{ gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label>Payment</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={currencyPaid === 'USD' ? 'active' : ''}
                    onClick={() => {
                      setCurrencyPaid('USD');
                      setTenderedInput('');
                      setSplitPaidInput('');
                    }}
                  >
                    USD
                  </button>
                  <button
                    type="button"
                    className={currencyPaid === 'ZiG' ? 'active' : ''}
                    onClick={() => {
                      setCurrencyPaid('ZiG');
                      setTenderedInput('');
                      setSplitPaidInput('');
                    }}
                  >
                    ZiG
                  </button>
                </div>
              </div>
              <div className="method-grid">
                {(
                  [
                    ['cash', 'Cash'],
                    ['ecocash', 'EcoCash'],
                    ['bank', 'Bank'],
                    ['credit', 'Credit'],
                    ['split', 'Split'],
                  ] as [PaymentMethod, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`method-btn ${paymentMethod === key ? 'active' : ''}`}
                    onClick={() => setPaymentMethod(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Split paid now */}
            {paymentMethod === 'split' && (
              <div className="field" style={{ gap: 4 }}>
                <label htmlFor="pos-split-paid">
                  Paid Now ({currencyPaid})
                </label>
                <input
                  id="pos-split-paid"
                  type="number"
                  step="0.01"
                  min="0"
                  className="input mono"
                  style={{ padding: '7px 10px' }}
                  placeholder={currencyPaid === 'USD' ? 'e.g. 2.00' : 'e.g. 50.00'}
                  value={splitPaidInput}
                  onChange={(e) => setSplitPaidInput(e.target.value)}
                />
                <span className="field-hint">
                  Added to customer tab: <strong className="mono">{formatUsd(creditAddedUsd)}</strong> ({formatZig(creditAddedUsd, rate)})
                </span>
              </div>
            )}

            {/* Cash tendered & change */}
            {paymentMethod === 'cash' && totalUsd > 0 && (
              <div className="field" style={{ gap: 4 }}>
                <label htmlFor="pos-tendered">Cash Received ({currencyPaid})</label>
                <input
                  id="pos-tendered"
                  type="number"
                  step="0.01"
                  min="0"
                  className="input mono"
                  style={{ padding: '7px 10px' }}
                  placeholder={dueInPaidCurrency.toFixed(2)}
                  value={tenderedInput}
                  onChange={(e) => setTenderedInput(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {quickTenderOptions.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="chip"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => setTenderedInput(String(amt))}
                    >
                      {currencyPaid === 'USD' ? `$${amt}` : `${amt}`}
                    </button>
                  ))}
                </div>
                {cashShort ? (
                  <span className="field-hint" style={{ color: 'var(--danger)', fontWeight: 600 }}>
                    Short by {currencyPaid === 'USD' ? formatUsd(dueInPaidCurrency - tenderedRaw) : formatZigDirect(dueInPaidCurrency - tenderedRaw)}
                  </span>
                ) : changeUsd > 0 ? (
                  <div className="callout info" style={{ padding: '7px 10px', fontSize: 12.5 }}>
                    <strong>
                      Change: {formatUsd(changeUsd)} ({formatZig(changeUsd, rate)})
                    </strong>
                  </div>
                ) : null}
              </div>
            )}

            {/* Customer picker for credit/split (or optional) */}
            {(paymentMethod === 'credit' || paymentMethod === 'split') && (
              <div className="field" style={{ gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label htmlFor="pos-customer">Customer *</label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontSize: 11.5, color: 'var(--accent)' }}
                    onClick={() => setNewCustOpen(true)}
                  >
                    <UserPlus size={12} /> New
                  </button>
                </div>
                <select
                  id="pos-customer"
                  className="select"
                  style={{ padding: '7px 10px', fontSize: 13 }}
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (owes {formatUsd(c.balanceUsd)} / limit {formatUsd(c.creditLimitUsd)})
                    </option>
                  ))}
                </select>
                {creditExceedsLimit && selectedCustomer && (
                  <div className="callout warning" style={{ padding: '7px 10px', fontSize: 12 }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Will exceed {selectedCustomer.name}&apos;s limit ({formatUsd(selectedCustomer.creditLimitUsd)}). New balance: {formatUsd(selectedCustomer.balanceUsd + creditAddedUsd)}.
                    </span>
                  </div>
                )}
              </div>
            )}

            <input
              type="text"
              className="input"
              style={{ padding: '7px 10px', fontSize: 12.5 }}
              placeholder="Optional note (e.g. ref # or promise date)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              disabled={cart.length === 0 || cashShort}
              onClick={handleCheckout}
            >
              <CheckCircle2 size={18} />
              Complete Sale · {formatUsd(totalUsd)}
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Floating Cart Bar */}
      {cart.length > 0 && !mobileCartOpen && (
        <button
          type="button"
          className="mobile-cart-bar"
          onClick={() => setMobileCartOpen(true)}
        >
          <span>
            {totalItems} item{totalItems === 1 ? '' : 's'} · View Ticket
          </span>
          <span className="mono">{formatUsd(totalUsd)}</span>
        </button>
      )}

      {/* Custom Item Modal */}
      {customOpen && (
        <div className="backdrop" onClick={() => setCustomOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAddCustom}>
            <div className="modal-header">
              <h2>Add Custom / One-Off Item</h2>
              <button type="button" className="icon-btn" onClick={() => setCustomOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="custom-name">Item Name *</label>
                  <input
                    id="custom-name"
                    className="input"
                    placeholder="e.g. Fresh Tomatoes Bundle"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    autoFocus
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="custom-price">Selling Price (USD) *</label>
                  <input
                    id="custom-price"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="input mono"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="custom-cost">Cost Price (USD)</label>
                  <input
                    id="custom-cost"
                    type="number"
                    step="0.01"
                    min="0"
                    className="input mono"
                    placeholder="0.00"
                    value={customCost}
                    onChange={(e) => setCustomCost(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="custom-qty">Quantity</label>
                  <input
                    id="custom-qty"
                    type="number"
                    min="1"
                    className="input mono"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setCustomOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Add to Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {newCustOpen && (
        <div className="backdrop" onClick={() => setNewCustOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateQuickCustomer}>
            <div className="modal-header">
              <h2>Quick Add Customer</h2>
              <button type="button" className="icon-btn" onClick={() => setNewCustOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="qc-name">Full Name *</label>
                  <input
                    id="qc-name"
                    className="input"
                    placeholder="e.g. Tatenda Banda"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    autoFocus
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="qc-phone">Phone / WhatsApp</label>
                  <input
                    id="qc-phone"
                    className="input"
                    placeholder="+263 77 ..."
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="qc-limit">Credit Limit (USD)</label>
                  <input
                    id="qc-limit"
                    type="number"
                    step="1"
                    min="1"
                    className="input mono"
                    value={newCustLimit}
                    onChange={(e) => setNewCustLimit(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setNewCustOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save &amp; Select
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
