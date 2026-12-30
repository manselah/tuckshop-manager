import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpDown,
  Edit3,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type Product,
  type ProductCategory,
  type ShopSettings,
  type StockLog,
  type StockMovementType,
} from '../types';
import { formatDateTime, formatUsd, formatZig, roundMoney } from '../utils/currency';
import { downloadFile, toCsv } from '../utils/storage';
import { ConfirmModal } from '../components/ConfirmModal';

interface StockPageProps {
  products: Product[];
  stockLogs: StockLog[];
  settings: ShopSettings;
  initialFilter?: string;
  onSaveProduct: (data: Omit<Product, 'id' | 'updatedAt'>, editingId: string | null) => void;
  onAdjustStock: (productId: string, mode: 'add' | 'set' | 'damage', qty: number, note: string) => void;
  onDeleteProduct: (productId: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  externalRestockProduct?: Product | null;
  onClearExternalRestock?: () => void;
}

type StatusFilter = 'all' | 'in' | 'low' | 'out';
type SortKey = 'name' | 'stock' | 'price' | 'margin';

export function StockPage({
  products,
  stockLogs,
  settings,
  initialFilter = 'all',
  onSaveProduct,
  onAdjustStock,
  onDeleteProduct,
  onNotify,
  externalRestockProduct,
  onClearExternalRestock,
}: StockPageProps) {
  const rate = settings.exchangeRateZigPerUsd;
  const [tab, setTab] = useState<'inventory' | 'movements'>('inventory');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    initialFilter === 'low' ? 'low' : 'all'
  );
  const [sortBy, setSortBy] = useState<SortKey>('name');

  // Product modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Groceries' as ProductCategory,
    unit: 'each',
    costUsd: '',
    priceUsd: '',
    stock: '0',
    reorderLevel: '5',
    supplier: '',
  });

  // Adjust/Restock modal
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustMode, setAdjustMode] = useState<'add' | 'set' | 'damage'>('add');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustNote, setAdjustNote] = useState('');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const activeAdjustProduct = adjustTarget ?? externalRestockProduct ?? null;
  const closeAdjust = () => {
    setAdjustTarget(null);
    onClearExternalRestock?.();
    setAdjustNote('');
    setAdjustQty('10');
    setAdjustMode('add');
  };

  const summary = useMemo(() => {
    const costValue = products.reduce((s, p) => s + Math.max(0, p.stock) * p.costUsd, 0);
    const retailValue = products.reduce((s, p) => s + Math.max(0, p.stock) * p.priceUsd, 0);
    const lowCount = products.filter((p) => p.stock > 0 && p.stock <= p.reorderLevel).length;
    const outCount = products.filter((p) => p.stock <= 0).length;
    return { costValue, retailValue, potentialProfit: retailValue - costValue, lowCount, outCount };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (statusFilter === 'out' && p.stock > 0) return false;
      if (statusFilter === 'low' && p.stock > p.reorderLevel) return false;
      if (statusFilter === 'in' && p.stock <= p.reorderLevel) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'stock') return a.stock - b.stock;
      if (sortBy === 'price') return b.priceUsd - a.priceUsd;
      if (sortBy === 'margin') {
        const ma = a.priceUsd > 0 ? (a.priceUsd - a.costUsd) / a.priceUsd : 0;
        const mb = b.priceUsd > 0 ? (b.priceUsd - b.costUsd) / b.priceUsd : 0;
        return mb - ma;
      }
      return a.name.localeCompare(b.name);
    });
  }, [products, category, statusFilter, search, sortBy]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '',
      sku: '',
      category: 'Groceries',
      unit: 'each',
      costUsd: '',
      priceUsd: '',
      stock: '0',
      reorderLevel: '5',
      supplier: '',
    });
    setEditorOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category,
      unit: p.unit,
      costUsd: String(p.costUsd),
      priceUsd: String(p.priceUsd),
      stock: String(p.stock),
      reorderLevel: String(p.reorderLevel),
      supplier: p.supplier,
    });
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = parseFloat(form.costUsd);
    const price = parseFloat(form.priceUsd);
    const stock = parseInt(form.stock, 10);
    const reorder = parseInt(form.reorderLevel, 10);
    if (!form.name.trim()) {
      onNotify('Product name is required', true);
      return;
    }
    if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(price) || price <= 0) {
      onNotify('Enter valid cost and selling prices', true);
      return;
    }
    onSaveProduct(
      {
        name: form.name.trim(),
        sku: form.sku.trim() || `SKU-${Math.floor(100 + Math.random() * 900)}`,
        category: form.category,
        unit: form.unit,
        costUsd: roundMoney(cost),
        priceUsd: roundMoney(price),
        stock: Number.isFinite(stock) && stock >= 0 ? stock : 0,
        reorderLevel: Number.isFinite(reorder) && reorder >= 0 ? reorder : 5,
        supplier: form.supplier.trim(),
      },
      editing?.id ?? null
    );
    setEditorOpen(false);
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdjustProduct) return;
    const qty = parseInt(adjustQty, 10);
    if (!Number.isFinite(qty) || qty < 0 || (adjustMode !== 'set' && qty === 0)) {
      onNotify('Enter a valid quantity', true);
      return;
    }
    onAdjustStock(activeAdjustProduct.id, adjustMode, qty, adjustNote.trim());
    closeAdjust();
  };

  const handleExportCsv = () => {
    const csv = toCsv(
      ['SKU', 'Name', 'Category', 'Unit', 'Cost USD', 'Price USD', 'Price ZiG', 'Stock', 'Reorder Level', 'Supplier'],
      products.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.unit,
        p.costUsd.toFixed(2),
        p.priceUsd.toFixed(2),
        (p.priceUsd * rate).toFixed(2),
        p.stock,
        p.reorderLevel,
        p.supplier,
      ])
    );
    downloadFile(`dukaledger-stock-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('Stock sheet exported as CSV');
  };

  const previewCost = parseFloat(form.costUsd) || 0;
  const previewPrice = parseFloat(form.priceUsd) || 0;
  const previewMargin =
    previewPrice > 0 ? Math.round(((previewPrice - previewCost) / previewPrice) * 100) : 0;

  const movementBadge = (t: StockMovementType) => {
    switch (t) {
      case 'restock':
        return { cls: 'badge-success', label: 'Restock' };
      case 'sale':
        return { cls: 'badge-neutral', label: 'Sale' };
      case 'damage':
        return { cls: 'badge-danger', label: 'Write-off' };
      case 'void_return':
        return { cls: 'badge-info', label: 'Void Return' };
      case 'initial':
        return { cls: 'badge-neutral', label: 'Opening' };
      default:
        return { cls: 'badge-warning', label: 'Adjustment' };
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div className="page-title-block">
          <h1>Stock &amp; Inventory</h1>
          <p className="page-subtitle">
            Track stock levels, reorder alerts, supplier costs, and profit margins
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <ArrowDownToLine size={16} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </header>

      {/* Summary Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Products</span>
          <div className="kpi-value">{products.length}</div>
          <div className="kpi-foot">
            {summary.lowCount} low · {summary.outCount} out of stock
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Stock Value (Cost)</span>
          <div className="kpi-value">{formatUsd(summary.costValue)}</div>
          <div className="kpi-secondary">{formatZig(summary.costValue, rate)}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Retail Value</span>
          <div className="kpi-value">{formatUsd(summary.retailValue)}</div>
          <div className="kpi-secondary">{formatZig(summary.retailValue, rate)}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Potential Profit</span>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatUsd(summary.potentialProfit)}
          </div>
          <div className="kpi-foot">
            {summary.retailValue > 0
              ? `${Math.round((summary.potentialProfit / summary.retailValue) * 100)}% avg margin`
              : '—'}
          </div>
        </div>
      </section>

      {/* Tab switch */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div className="segmented">
          <button
            type="button"
            className={tab === 'inventory' ? 'active' : ''}
            onClick={() => setTab('inventory')}
          >
            Products ({products.length})
          </button>
          <button
            type="button"
            className={tab === 'movements' ? 'active' : ''}
            onClick={() => setTab('movements')}
          >
            Stock Movements ({stockLogs.length})
          </button>
        </div>

        {tab === 'inventory' && (
          <div className="segmented">
            {(
              [
                ['all', 'All'],
                ['in', 'Healthy'],
                ['low', 'Low/Out'],
                ['out', 'Out Only'],
              ] as [StatusFilter, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={statusFilter === k ? 'active' : ''}
                onClick={() => setStatusFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'inventory' ? (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div className="toolbar" style={{ width: '100%' }}>
              <div className="search-box">
                <Search size={16} className="search-icon" />
                <input
                  type="search"
                  className="input"
                  placeholder="Search by product, SKU, or supplier..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="select"
                style={{ width: 'auto', minWidth: 150 }}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="All">All Categories</option>
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ArrowUpDown size={15} style={{ color: 'var(--text-muted)' }} />
                <select
                  className="select"
                  style={{ width: 'auto', minWidth: 140 }}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                >
                  <option value="name">Sort: Name</option>
                  <option value="stock">Sort: Lowest Stock</option>
                  <option value="price">Sort: Highest Price</option>
                  <option value="margin">Sort: Best Margin</option>
                </select>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              <Package size={26} />
              <h3>No products found</h3>
              <p>Try clearing your filters or add a new item to stock.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                <Plus size={14} /> Add Product
              </button>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th className="num">Cost</th>
                    <th className="num">Sell Price</th>
                    <th className="num">Margin</th>
                    <th className="num">Stock</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const marginUsd = p.priceUsd - p.costUsd;
                    const marginPct = p.priceUsd > 0 ? Math.round((marginUsd / p.priceUsd) * 100) : 0;
                    const out = p.stock <= 0;
                    const low = !out && p.stock <= p.reorderLevel;
                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{p.name}</div>
                          <div className="row-sub">
                            <span className="mono">{p.sku}</span>
                            {p.supplier ? ` · ${p.supplier}` : ''}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-neutral">{p.category}</span>
                        </td>
                        <td className="num">{formatUsd(p.costUsd)}</td>
                        <td className="num">
                          <div style={{ fontWeight: 600 }}>{formatUsd(p.priceUsd)}</div>
                          <div className="row-sub">{formatZig(p.priceUsd, rate)}</div>
                        </td>
                        <td className="num">
                          <div style={{ color: marginUsd >= 0 ? 'var(--success)' : 'var(--danger)', fontWeight: 600 }}>
                            {marginPct}%
                          </div>
                          <div className="row-sub">{formatUsd(marginUsd)}</div>
                        </td>
                        <td className="num">
                          <span className={`badge ${out ? 'badge-danger' : low ? 'badge-warning' : 'badge-success'}`}>
                            {out ? 'Out (0)' : `${p.stock} ${p.unit}`}
                          </span>
                          <div className="row-sub">min {p.reorderLevel}</div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="action-group">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setAdjustTarget(p);
                                setAdjustMode('add');
                                setAdjustQty('10');
                              }}
                              title="Restock or adjust quantity"
                            >
                              <PackagePlus size={14} /> Restock
                            </button>
                            <button
                              type="button"
                              className="icon-btn bordered"
                              onClick={() => openEdit(p)}
                              aria-label={`Edit ${p.name}`}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn bordered"
                              onClick={() => setDeleteTarget(p)}
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Stock Movement History</h2>
              <p className="card-subtitle">Every restock, sale deduction, void return, and adjustment</p>
            </div>
          </div>
          {stockLogs.length === 0 ? (
            <div className="empty-state">
              <Package size={24} />
              <h3>No movements recorded yet</h3>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Product</th>
                    <th>Type</th>
                    <th className="num">Change</th>
                    <th className="num">Stock After</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {stockLogs.slice(0, 120).map((log) => {
                    const b = movementBadge(log.type);
                    return (
                      <tr key={log.id}>
                        <td className="row-sub" style={{ whiteSpace: 'nowrap' }}>
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td style={{ fontWeight: 600 }}>{log.productName}</td>
                        <td>
                          <span className={`badge ${b.cls}`}>{b.label}</span>
                        </td>
                        <td
                          className="num"
                          style={{
                            fontWeight: 700,
                            color: log.delta >= 0 ? 'var(--success)' : 'var(--danger)',
                          }}
                        >
                          {log.delta >= 0 ? `+${log.delta}` : log.delta}
                        </td>
                        <td className="num">{log.stockAfter}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{log.note || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {editorOpen && (
        <div className="backdrop" onClick={() => setEditorOpen(false)}>
          <form className="modal wide" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-header">
              <h2>{editing ? 'Edit Product' : 'Add New Product'}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditorOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="prod-name">Product Name *</label>
                  <input
                    id="prod-name"
                    className="input"
                    placeholder="e.g. Mazoe Orange Crush 2L"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    autoFocus
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="prod-sku">SKU / Barcode</label>
                  <input
                    id="prod-sku"
                    className="input mono"
                    placeholder="Auto-generated if blank"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="prod-cat">Category</label>
                  <select
                    id="prod-cat"
                    className="select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })}
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="prod-cost">Cost Price (USD) *</label>
                  <input
                    id="prod-cost"
                    type="number"
                    step="0.01"
                    min="0"
                    className="input mono"
                    value={form.costUsd}
                    onChange={(e) => setForm({ ...form, costUsd: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="prod-price">Selling Price (USD) *</label>
                  <input
                    id="prod-price"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="input mono"
                    value={form.priceUsd}
                    onChange={(e) => setForm({ ...form, priceUsd: e.target.value })}
                    required
                  />
                  {previewPrice > 0 && (
                    <span className="field-hint">
                      {formatZig(previewPrice, rate)} · Profit: {formatUsd(previewPrice - previewCost)} ({previewMargin}%)
                    </span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="prod-unit">Unit</label>
                  <select
                    id="prod-unit"
                    className="select"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="prod-reorder">Low-Stock Reorder Level</label>
                  <input
                    id="prod-reorder"
                    type="number"
                    min="0"
                    className="input mono"
                    value={form.reorderLevel}
                    onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                  />
                </div>
                {!editing && (
                  <div className="field">
                    <label htmlFor="prod-stock">Opening Stock Qty</label>
                    <input
                      id="prod-stock"
                      type="number"
                      min="0"
                      className="input mono"
                      value={form.stock}
                      onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    />
                  </div>
                )}
                <div className={`field ${editing ? 'full' : ''}`}>
                  <label htmlFor="prod-supplier">Supplier (optional)</label>
                  <input
                    id="prod-supplier"
                    className="input"
                    placeholder="e.g. Metro Wholesale"
                    value={form.supplier}
                    onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editing ? 'Save Changes' : 'Add Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust / Restock Modal */}
      {activeAdjustProduct && (
        <div className="backdrop" onClick={closeAdjust}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAdjustSubmit}>
            <div className="modal-header">
              <div>
                <h2>Adjust Stock</h2>
                <p className="card-subtitle">
                  {activeAdjustProduct.name} · Currently{' '}
                  <strong className="mono">{activeAdjustProduct.stock}</strong> {activeAdjustProduct.unit}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={closeAdjust} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  style={{ flex: 1 }}
                  className={adjustMode === 'add' ? 'active' : ''}
                  onClick={() => setAdjustMode('add')}
                >
                  + Restock
                </button>
                <button
                  type="button"
                  style={{ flex: 1 }}
                  className={adjustMode === 'set' ? 'active' : ''}
                  onClick={() => {
                    setAdjustMode('set');
                    setAdjustQty(String(activeAdjustProduct.stock));
                  }}
                >
                  Set Exact
                </button>
                <button
                  type="button"
                  style={{ flex: 1 }}
                  className={adjustMode === 'damage' ? 'active' : ''}
                  onClick={() => {
                    setAdjustMode('damage');
                    setAdjustQty('1');
                  }}
                >
                  − Damaged/Lost
                </button>
              </div>

              <div className="field">
                <label htmlFor="adj-qty">
                  {adjustMode === 'add'
                    ? 'Quantity Delivered'
                    : adjustMode === 'set'
                    ? 'Actual Count on Shelf'
                    : 'Quantity Written Off'}
                </label>
                <input
                  id="adj-qty"
                  type="number"
                  min={adjustMode === 'set' ? 0 : 1}
                  className="input mono"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  autoFocus
                  required
                />
                <span className="field-hint">
                  New stock will be:{' '}
                  <strong className="mono">
                    {adjustMode === 'add'
                      ? activeAdjustProduct.stock + (parseInt(adjustQty, 10) || 0)
                      : adjustMode === 'set'
                      ? Math.max(0, parseInt(adjustQty, 10) || 0)
                      : Math.max(0, activeAdjustProduct.stock - (parseInt(adjustQty, 10) || 0))}
                  </strong>{' '}
                  {activeAdjustProduct.unit}
                </span>
              </div>

              <div className="field">
                <label htmlFor="adj-note">Note / Reason</label>
                <input
                  id="adj-note"
                  className="input"
                  placeholder={
                    adjustMode === 'add'
                      ? 'e.g. Morning delivery from wholesaler'
                      : adjustMode === 'damage'
                      ? 'e.g. Expired / broken bottle'
                      : 'e.g. End-of-week stock count'
                  }
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={closeAdjust}>
                Cancel
              </button>
              <button type="submit" className={`btn ${adjustMode === 'damage' ? 'btn-danger' : 'btn-primary'}`}>
                Save Stock Update
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          title="Delete Product"
          message={`Remove "${deleteTarget.name}" from your inventory? Past sales history will keep the item record.`}
          confirmLabel="Delete Product"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            onDeleteProduct(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
}
