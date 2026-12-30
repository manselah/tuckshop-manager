import type {
  AppState,
  CreditTransaction,
  Customer,
  Product,
  Sale,
  ShopSettings,
  StockLog,
} from '../types';
import { addDaysDateKey, roundMoney } from '../utils/currency';

export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: 'Sunrise Corner Tuckshop',
  tagline: 'Fresh Everyday Essentials',
  phone: '+263 77 412 8890',
  address: 'Stand 418, Kuwadzana 5, Harare',
  ecocashCode: '*151*2*2*0774128890#',
  receiptFooter: 'Thank you for supporting local! Goods sold in good condition.',
  exchangeRateZigPerUsd: 28.0,
  rateUpdatedAt: new Date().toISOString(),
  displayCurrency: 'BOTH',
  defaultPosCurrency: 'USD',
  theme: 'light',
  nextReceiptSeq: 1025,
};

function daysAgoIso(daysAgo: number, hour = 11, minute = 20): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function createEmptyState(): AppState {
  return {
    version: 1,
    products: [],
    customers: [],
    sales: [],
    creditTransactions: [],
    stockLogs: [],
    settings: {
      ...DEFAULT_SETTINGS,
      shopName: 'My Tuckshop',
      tagline: 'Stock & Credit Ledger',
      phone: '',
      address: '',
      ecocashCode: '',
      nextReceiptSeq: 1001,
      rateUpdatedAt: new Date().toISOString(),
    },
    lastSavedAt: new Date().toISOString(),
  };
}

export function createDemoState(): AppState {
  const now = new Date().toISOString();
  const rate = 28.0;

  const products: Product[] = [
    {
      id: 'p_bread',
      name: 'Lobels White Bread',
      sku: 'BAK-001',
      category: 'Bakery & Snacks',
      unit: 'loaf',
      costUsd: 0.85,
      priceUsd: 1.0,
      stock: 18,
      reorderLevel: 8,
      supplier: 'Lobels Bakery',
      updatedAt: daysAgoIso(0, 7, 15),
    },
    {
      id: 'p_oil',
      name: 'ZimGold Cooking Oil 2L',
      sku: 'GRO-001',
      category: 'Groceries',
      unit: 'bottle',
      costUsd: 2.9,
      priceUsd: 3.5,
      stock: 14,
      reorderLevel: 6,
      supplier: 'Surface Wilmar',
      updatedAt: daysAgoIso(1, 9, 0),
    },
    {
      id: 'p_sugar',
      name: 'Huletts Brown Sugar 2kg',
      sku: 'GRO-002',
      category: 'Groceries',
      unit: 'pack',
      costUsd: 2.1,
      priceUsd: 2.5,
      stock: 4,
      reorderLevel: 6,
      supplier: 'National Foods',
      updatedAt: daysAgoIso(1, 10, 30),
    },
    {
      id: 'p_maize',
      name: 'Red Seal Roller Meal 10kg',
      sku: 'GRO-003',
      category: 'Groceries',
      unit: 'pack',
      costUsd: 5.5,
      priceUsd: 6.5,
      stock: 9,
      reorderLevel: 4,
      supplier: 'National Foods',
      updatedAt: daysAgoIso(2, 14, 0),
    },
    {
      id: 'p_milk',
      name: 'Lacto Sour Milk 500ml',
      sku: 'DRK-001',
      category: 'Drinks',
      unit: 'pack',
      costUsd: 0.65,
      priceUsd: 0.85,
      stock: 3,
      reorderLevel: 10,
      supplier: 'Dairibord',
      updatedAt: daysAgoIso(0, 8, 0),
    },
    {
      id: 'p_coke',
      name: 'Coca-Cola PET 500ml',
      sku: 'DRK-002',
      category: 'Drinks',
      unit: 'bottle',
      costUsd: 0.42,
      priceUsd: 0.6,
      stock: 32,
      reorderLevel: 12,
      supplier: 'Delta Beverages',
      updatedAt: daysAgoIso(0, 8, 10),
    },
    {
      id: 'p_cascade',
      name: 'Cascade Orange 500ml',
      sku: 'DRK-003',
      category: 'Drinks',
      unit: 'bottle',
      costUsd: 0.35,
      priceUsd: 0.5,
      stock: 22,
      reorderLevel: 10,
      supplier: 'Dairibord',
      updatedAt: daysAgoIso(2, 12, 0),
    },
    {
      id: 'p_zapnax',
      name: 'ZapNax BBQ 45g',
      sku: 'BAK-002',
      category: 'Bakery & Snacks',
      unit: 'pack',
      costUsd: 0.16,
      priceUsd: 0.25,
      stock: 46,
      reorderLevel: 15,
      supplier: 'Willards',
      updatedAt: daysAgoIso(3, 15, 0),
    },
    {
      id: 'p_eggs',
      name: 'Fresh Farm Eggs (Crate 30)',
      sku: 'GRO-004',
      category: 'Groceries',
      unit: 'box',
      costUsd: 3.4,
      priceUsd: 4.2,
      stock: 5,
      reorderLevel: 3,
      supplier: 'Irvines',
      updatedAt: daysAgoIso(1, 16, 40),
    },
    {
      id: 'p_econet',
      name: 'Econet Airtime $1 Voucher',
      sku: 'AIR-001',
      category: 'Airtime & Data',
      unit: 'voucher',
      costUsd: 0.92,
      priceUsd: 1.0,
      stock: 55,
      reorderLevel: 20,
      supplier: 'Econet Dealer',
      updatedAt: daysAgoIso(0, 7, 50),
    },
    {
      id: 'p_soap',
      name: 'Sunlight Washing Bar',
      sku: 'HOU-001',
      category: 'Household',
      unit: 'each',
      costUsd: 0.72,
      priceUsd: 1.0,
      stock: 2,
      reorderLevel: 8,
      supplier: 'Unilever Wholesaler',
      updatedAt: daysAgoIso(3, 11, 20),
    },
    {
      id: 'p_colgate',
      name: 'Colgate Toothpaste 100ml',
      sku: 'PER-001',
      category: 'Personal Care',
      unit: 'each',
      costUsd: 0.95,
      priceUsd: 1.25,
      stock: 0,
      reorderLevel: 5,
      supplier: 'Metro Wholesale',
      updatedAt: daysAgoIso(4, 13, 0),
    },
    {
      id: 'p_salt',
      name: 'Iodised Table Salt 500g',
      sku: 'GRO-005',
      category: 'Groceries',
      unit: 'pack',
      costUsd: 0.3,
      priceUsd: 0.5,
      stock: 19,
      reorderLevel: 6,
      supplier: 'Metro Wholesale',
      updatedAt: daysAgoIso(5, 10, 0),
    },
    {
      id: 'p_candles',
      name: 'White Household Candles (6s)',
      sku: 'HOU-002',
      category: 'Household',
      unit: 'pack',
      costUsd: 0.75,
      priceUsd: 1.0,
      stock: 11,
      reorderLevel: 5,
      supplier: 'Metro Wholesale',
      updatedAt: daysAgoIso(4, 14, 15),
    },
  ];

  const customers: Customer[] = [
    {
      id: 'c_tendai',
      name: 'Tendai Moyo',
      phone: '+263 77 321 4401',
      address: 'House 422, Kuwadzana 5',
      creditLimitUsd: 35,
      balanceUsd: 14.5,
      defaultDueDays: 7,
      nextDueDate: addDaysDateKey(-3), // overdue by 3 days!
      notes: 'Regular morning bread & milk customer',
      createdAt: daysAgoIso(42),
      lastActivityAt: daysAgoIso(3, 18, 10),
    },
    {
      id: 'c_nyasha',
      name: 'Nyasha Ncube',
      phone: '+263 71 890 2214',
      address: '15th Crescent, Kuwadzana',
      creditLimitUsd: 25,
      balanceUsd: 8.75,
      defaultDueDays: 14,
      nextDueDate: addDaysDateKey(4),
      notes: 'Pays via EcoCash on Fridays',
      createdAt: daysAgoIso(28),
      lastActivityAt: daysAgoIso(1, 17, 5),
    },
    {
      id: 'c_farai',
      name: 'Farai Chikwanda',
      phone: '+263 78 511 9033',
      address: 'Next to the salon',
      creditLimitUsd: 40,
      balanceUsd: 22.0,
      defaultDueDays: 7,
      nextDueDate: addDaysDateKey(-1), // overdue by 1 day!
      notes: 'Takes groceries for family end of week',
      createdAt: daysAgoIso(60),
      lastActivityAt: daysAgoIso(2, 13, 30),
    },
    {
      id: 'c_rudo',
      name: 'Rudo Mutasa',
      phone: '+263 77 904 1152',
      address: 'House 412',
      creditLimitUsd: 20,
      balanceUsd: 0,
      defaultDueDays: 7,
      nextDueDate: null,
      notes: 'Always settles promptly',
      createdAt: daysAgoIso(35),
      lastActivityAt: daysAgoIso(4, 16, 0),
    },
  ];

  const makeSale = (
    id: string,
    seq: number,
    daysAgo: number,
    hour: number,
    minute: number,
    items: Sale['items'],
    method: Sale['paymentMethod'],
    currencyPaid: Sale['currencyPaid'],
    opts?: {
      discountUsd?: number;
      customer?: Customer;
      amountPaidNowUsd?: number;
      note?: string;
    }
  ): Sale => {
    const subtotalUsd = roundMoney(items.reduce((s, i) => s + i.totalUsd, 0));
    const discountUsd = roundMoney(opts?.discountUsd ?? 0);
    const totalUsd = roundMoney(Math.max(0, subtotalUsd - discountUsd));
    const totalCostUsd = roundMoney(items.reduce((s, i) => s + i.costUsd * i.qty, 0));
    const profitUsd = roundMoney(totalUsd - totalCostUsd);
    const amountPaidNowUsd =
      method === 'credit'
        ? 0
        : method === 'split'
        ? roundMoney(opts?.amountPaidNowUsd ?? 0)
        : totalUsd;
    const creditAddedUsd = roundMoney(Math.max(0, totalUsd - amountPaidNowUsd));
    const tenderedAmount =
      currencyPaid === 'USD' ? amountPaidNowUsd : roundMoney(amountPaidNowUsd * rate);

    return {
      id,
      receiptNo: `DK-${seq}`,
      createdAt: daysAgoIso(daysAgo, hour, minute),
      items,
      subtotalUsd,
      discountUsd,
      totalUsd,
      totalCostUsd,
      profitUsd,
      paymentMethod: method,
      currencyPaid,
      exchangeRate: rate,
      amountPaidNowUsd,
      creditAddedUsd,
      tenderedAmount,
      changeUsd: 0,
      customerId: opts?.customer?.id ?? null,
      customerName: opts?.customer?.name ?? null,
      note: opts?.note ?? '',
      status: 'completed',
    };
  };

  const sales: Sale[] = [
    makeSale('s_1024', 1024, 0, 10, 42, [
      { productId: 'p_bread', name: 'Lobels White Bread', qty: 2, unit: 'loaf', costUsd: 0.85, unitPriceUsd: 1.0, totalUsd: 2.0 },
      { productId: 'p_milk', name: 'Lacto Sour Milk 500ml', qty: 2, unit: 'pack', costUsd: 0.65, unitPriceUsd: 0.85, totalUsd: 1.7 },
      { productId: 'p_econet', name: 'Econet Airtime $1 Voucher', qty: 1, unit: 'voucher', costUsd: 0.92, unitPriceUsd: 1.0, totalUsd: 1.0 },
    ], 'cash', 'USD'),
    makeSale('s_1023', 1023, 0, 9, 15, [
      { productId: 'p_oil', name: 'ZimGold Cooking Oil 2L', qty: 1, unit: 'bottle', costUsd: 2.9, unitPriceUsd: 3.5, totalUsd: 3.5 },
      { productId: 'p_sugar', name: 'Huletts Brown Sugar 2kg', qty: 1, unit: 'pack', costUsd: 2.1, unitPriceUsd: 2.5, totalUsd: 2.5 },
      { productId: 'p_coke', name: 'Coca-Cola PET 500ml', qty: 2, unit: 'bottle', costUsd: 0.42, unitPriceUsd: 0.6, totalUsd: 1.2 },
    ], 'ecocash', 'ZiG'),
    makeSale('s_1022', 1022, 0, 8, 5, [
      { productId: 'p_maize', name: 'Red Seal Roller Meal 10kg', qty: 1, unit: 'pack', costUsd: 5.5, unitPriceUsd: 6.5, totalUsd: 6.5 },
      { productId: 'p_salt', name: 'Iodised Table Salt 500g', qty: 1, unit: 'pack', costUsd: 0.3, unitPriceUsd: 0.5, totalUsd: 0.5 },
    ], 'cash', 'USD'),
    makeSale('s_1021', 1021, 1, 17, 5, [
      { productId: 'p_eggs', name: 'Fresh Farm Eggs (Crate 30)', qty: 1, unit: 'box', costUsd: 3.4, unitPriceUsd: 4.2, totalUsd: 4.2 },
      { productId: 'p_bread', name: 'Lobels White Bread', qty: 2, unit: 'loaf', costUsd: 0.85, unitPriceUsd: 1.0, totalUsd: 2.0 },
      { productId: 'p_sugar', name: 'Huletts Brown Sugar 2kg', qty: 1, unit: 'pack', costUsd: 2.1, unitPriceUsd: 2.5, totalUsd: 2.5 },
    ], 'credit', 'USD', { customer: customers[1], note: 'Pay Friday via EcoCash' }),
    makeSale('s_1020', 1020, 1, 14, 25, [
      { productId: 'p_coke', name: 'Coca-Cola PET 500ml', qty: 6, unit: 'bottle', costUsd: 0.42, unitPriceUsd: 0.6, totalUsd: 3.6 },
      { productId: 'p_zapnax', name: 'ZapNax BBQ 45g', qty: 8, unit: 'pack', costUsd: 0.16, unitPriceUsd: 0.25, totalUsd: 2.0 },
    ], 'cash', 'USD'),
    makeSale('s_1019', 1019, 1, 11, 10, [
      { productId: 'p_oil', name: 'ZimGold Cooking Oil 2L', qty: 2, unit: 'bottle', costUsd: 2.9, unitPriceUsd: 3.5, totalUsd: 7.0 },
      { productId: 'p_candles', name: 'White Household Candles (6s)', qty: 2, unit: 'pack', costUsd: 0.75, unitPriceUsd: 1.0, totalUsd: 2.0 },
    ], 'bank', 'ZiG'),
    makeSale('s_1018', 1018, 2, 13, 30, [
      { productId: 'p_maize', name: 'Red Seal Roller Meal 10kg', qty: 2, unit: 'pack', costUsd: 5.5, unitPriceUsd: 6.5, totalUsd: 13.0 },
      { productId: 'p_oil', name: 'ZimGold Cooking Oil 2L', qty: 2, unit: 'bottle', costUsd: 2.9, unitPriceUsd: 3.5, totalUsd: 7.0 },
      { productId: 'p_soap', name: 'Sunlight Washing Bar', qty: 2, unit: 'each', costUsd: 0.72, unitPriceUsd: 1.0, totalUsd: 2.0 },
    ], 'credit', 'USD', { customer: customers[2], note: 'Weekly family groceries' }),
    makeSale('s_1017', 1017, 2, 9, 45, [
      { productId: 'p_cascade', name: 'Cascade Orange 500ml', qty: 5, unit: 'bottle', costUsd: 0.35, unitPriceUsd: 0.5, totalUsd: 2.5 },
      { productId: 'p_bread', name: 'Lobels White Bread', qty: 4, unit: 'loaf', costUsd: 0.85, unitPriceUsd: 1.0, totalUsd: 4.0 },
    ], 'ecocash', 'USD'),
    makeSale('s_1016', 1016, 3, 18, 10, [
      { productId: 'p_sugar', name: 'Huletts Brown Sugar 2kg', qty: 2, unit: 'pack', costUsd: 2.1, unitPriceUsd: 2.5, totalUsd: 5.0 },
      { productId: 'p_oil', name: 'ZimGold Cooking Oil 2L', qty: 1, unit: 'bottle', costUsd: 2.9, unitPriceUsd: 3.5, totalUsd: 3.5 },
      { productId: 'p_maize', name: 'Red Seal Roller Meal 10kg', qty: 1, unit: 'pack', costUsd: 5.5, unitPriceUsd: 6.5, totalUsd: 6.5 },
      { productId: 'p_bread', name: 'Lobels White Bread', qty: 3, unit: 'loaf', costUsd: 0.85, unitPriceUsd: 1.0, totalUsd: 3.0 },
    ], 'split', 'USD', { customer: customers[0], amountPaidNowUsd: 3.5, note: 'Paid $3.50 cash, balance on tab' }),
    makeSale('s_1015', 1015, 3, 12, 20, [
      { productId: 'p_econet', name: 'Econet Airtime $1 Voucher', qty: 5, unit: 'voucher', costUsd: 0.92, unitPriceUsd: 1.0, totalUsd: 5.0 },
      { productId: 'p_coke', name: 'Coca-Cola PET 500ml', qty: 4, unit: 'bottle', costUsd: 0.42, unitPriceUsd: 0.6, totalUsd: 2.4 },
    ], 'cash', 'USD'),
    makeSale('s_1014', 1014, 4, 15, 45, [
      { productId: 'p_eggs', name: 'Fresh Farm Eggs (Crate 30)', qty: 2, unit: 'box', costUsd: 3.4, unitPriceUsd: 4.2, totalUsd: 8.4 },
      { productId: 'p_bread', name: 'Lobels White Bread', qty: 3, unit: 'loaf', costUsd: 0.85, unitPriceUsd: 1.0, totalUsd: 3.0 },
      { productId: 'p_milk', name: 'Lacto Sour Milk 500ml', qty: 4, unit: 'pack', costUsd: 0.65, unitPriceUsd: 0.85, totalUsd: 3.4 },
    ], 'ecocash', 'USD'),
    makeSale('s_1013', 1013, 5, 13, 0, [
      { productId: 'p_maize', name: 'Red Seal Roller Meal 10kg', qty: 2, unit: 'pack', costUsd: 5.5, unitPriceUsd: 6.5, totalUsd: 13.0 },
      { productId: 'p_salt', name: 'Iodised Table Salt 500g', qty: 2, unit: 'pack', costUsd: 0.3, unitPriceUsd: 0.5, totalUsd: 1.0 },
    ], 'cash', 'USD'),
    makeSale('s_1012', 1012, 6, 10, 15, [
      { productId: 'p_oil', name: 'ZimGold Cooking Oil 2L', qty: 3, unit: 'bottle', costUsd: 2.9, unitPriceUsd: 3.5, totalUsd: 10.5 },
      { productId: 'p_zapnax', name: 'ZapNax BBQ 45g', qty: 10, unit: 'pack', costUsd: 0.16, unitPriceUsd: 0.25, totalUsd: 2.5 },
      { productId: 'p_cascade', name: 'Cascade Orange 500ml', qty: 6, unit: 'bottle', costUsd: 0.35, unitPriceUsd: 0.5, totalUsd: 3.0 },
    ], 'ecocash', 'ZiG'),
  ];

  const creditTransactions: CreditTransaction[] = [
    {
      id: 'ct_1',
      customerId: 'c_tendai',
      type: 'sale_credit',
      amountUsd: 14.5,
      balanceAfterUsd: 14.5,
      currencyPaid: 'USD',
      exchangeRate: rate,
      originalAmount: 14.5,
      method: 'tab',
      reference: 'DK-1016',
      note: 'Balance after $3.50 cash deposit',
      saleId: 's_1016',
      createdAt: daysAgoIso(3, 18, 10),
    },
    {
      id: 'ct_2',
      customerId: 'c_farai',
      type: 'sale_credit',
      amountUsd: 22.0,
      balanceAfterUsd: 22.0,
      currencyPaid: 'USD',
      exchangeRate: rate,
      originalAmount: 22.0,
      method: 'tab',
      reference: 'DK-1018',
      note: 'Weekly family groceries',
      saleId: 's_1018',
      createdAt: daysAgoIso(2, 13, 30),
    },
    {
      id: 'ct_3',
      customerId: 'c_nyasha',
      type: 'sale_credit',
      amountUsd: 8.75,
      balanceAfterUsd: 8.75,
      currencyPaid: 'USD',
      exchangeRate: rate,
      originalAmount: 8.75,
      method: 'tab',
      reference: 'DK-1021',
      note: 'Pay Friday via EcoCash',
      saleId: 's_1021',
      createdAt: daysAgoIso(1, 17, 5),
    },
    {
      id: 'ct_4',
      customerId: 'c_rudo',
      type: 'charge',
      amountUsd: 6.0,
      balanceAfterUsd: 6.0,
      currencyPaid: 'USD',
      exchangeRate: rate,
      originalAmount: 6.0,
      method: 'tab',
      reference: 'TAB-09',
      note: 'Bread, milk & cooking oil',
      createdAt: daysAgoIso(8, 10, 0),
    },
    {
      id: 'ct_5',
      customerId: 'c_rudo',
      type: 'payment',
      amountUsd: -6.0,
      balanceAfterUsd: 0,
      currencyPaid: 'USD',
      exchangeRate: rate,
      originalAmount: 6.0,
      method: 'ecocash',
      reference: 'EC241122',
      note: 'Settled in full',
      createdAt: daysAgoIso(4, 16, 0),
    },
  ];

  const stockLogs: StockLog[] = [
    {
      id: 'sl_1',
      productId: 'p_bread',
      productName: 'Lobels White Bread',
      type: 'restock',
      delta: 20,
      stockAfter: 20,
      note: 'Morning bakery delivery',
      createdAt: daysAgoIso(0, 7, 15),
    },
    {
      id: 'sl_2',
      productId: 'p_coke',
      productName: 'Coca-Cola PET 500ml',
      type: 'restock',
      delta: 24,
      stockAfter: 34,
      note: '1 case delivered',
      createdAt: daysAgoIso(1, 8, 20),
    },
    {
      id: 'sl_3',
      productId: 'p_milk',
      productName: 'Lacto Sour Milk 500ml',
      type: 'damage',
      delta: -2,
      stockAfter: 5,
      note: 'Spoiled pack write-off',
      createdAt: daysAgoIso(1, 15, 0),
    },
    {
      id: 'sl_4',
      productId: 'p_oil',
      productName: 'ZimGold Cooking Oil 2L',
      type: 'restock',
      delta: 12,
      stockAfter: 15,
      note: 'Wholesaler box (12 × 2L)',
      createdAt: daysAgoIso(2, 9, 30),
    },
    {
      id: 'sl_5',
      productId: 'p_bread',
      productName: 'Lobels White Bread',
      type: 'sale',
      delta: -2,
      stockAfter: 18,
      note: 'Sale DK-1024',
      createdAt: daysAgoIso(0, 10, 42),
    },
  ];

  return {
    version: 1,
    products,
    customers,
    sales,
    creditTransactions,
    stockLogs,
    settings: { ...DEFAULT_SETTINGS, rateUpdatedAt: now },
    lastSavedAt: now,
  };
}
