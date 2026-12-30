export type CurrencyCode = 'USD' | 'ZiG';
export type DisplayCurrencyMode = 'BOTH' | 'USD' | 'ZiG';
export type PaymentMethod = 'cash' | 'ecocash' | 'bank' | 'credit' | 'split';
export type ThemeMode = 'light' | 'dark';

export type ProductCategory =
  | 'Groceries'
  | 'Drinks'
  | 'Bakery & Snacks'
  | 'Airtime & Data'
  | 'Household'
  | 'Personal Care'
  | 'Other';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Groceries',
  'Drinks',
  'Bakery & Snacks',
  'Airtime & Data',
  'Household',
  'Personal Care',
  'Other',
];

export const PRODUCT_UNITS = [
  'each',
  'pack',
  'loaf',
  'kg',
  'bottle',
  'can',
  'sachet',
  'box',
  'litre',
  'voucher',
];

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: ProductCategory;
  unit: string;
  costUsd: number;
  priceUsd: number;
  stock: number;
  reorderLevel: number;
  supplier: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  creditLimitUsd: number;
  balanceUsd: number; // positive means customer owes the shop
  defaultDueDays: number;
  nextDueDate: string | null; // ISO date string YYYY-MM-DD
  notes: string;
  createdAt: string;
  lastActivityAt: string;
}

export interface SaleItem {
  productId: string | null; // null for custom / ad-hoc items
  name: string;
  qty: number;
  unit: string;
  costUsd: number;
  unitPriceUsd: number;
  totalUsd: number;
}

export interface Sale {
  id: string;
  receiptNo: string;
  createdAt: string;
  items: SaleItem[];
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  totalCostUsd: number;
  profitUsd: number;
  paymentMethod: PaymentMethod;
  currencyPaid: CurrencyCode;
  exchangeRate: number; // ZiG per 1 USD at time of sale
  amountPaidNowUsd: number;
  creditAddedUsd: number;
  tenderedAmount: number; // in currencyPaid
  changeUsd: number;
  customerId: string | null;
  customerName: string | null;
  note: string;
  status: 'completed' | 'voided';
  voidedAt?: string;
}

export type CreditTxType = 'charge' | 'payment' | 'sale_credit' | 'void_reversal';

export interface CreditTransaction {
  id: string;
  customerId: string;
  type: CreditTxType;
  amountUsd: number; // positive increases debt, negative reduces debt
  balanceAfterUsd: number;
  currencyPaid: CurrencyCode;
  exchangeRate: number;
  originalAmount: number;
  method: 'cash' | 'ecocash' | 'bank' | 'tab';
  reference: string;
  note: string;
  saleId?: string;
  createdAt: string;
}

export type StockMovementType = 'restock' | 'sale' | 'adjust' | 'damage' | 'void_return' | 'initial';

export interface StockLog {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  delta: number; // + for additions, - for deductions
  stockAfter: number;
  note: string;
  createdAt: string;
}

export interface ShopSettings {
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  ecocashCode: string;
  receiptFooter: string;
  exchangeRateZigPerUsd: number;
  rateUpdatedAt: string;
  displayCurrency: DisplayCurrencyMode;
  defaultPosCurrency: CurrencyCode;
  theme: ThemeMode;
  nextReceiptSeq: number;
}

export interface AppState {
  version: number;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  creditTransactions: CreditTransaction[];
  stockLogs: StockLog[];
  settings: ShopSettings;
  lastSavedAt: string;
}

export type PageId = 'overview' | 'pos' | 'stock' | 'credit' | 'reports' | 'settings';
