import type { Customer, Sale, ShopSettings } from '../types';
import {
  formatDateShort,
  formatDateTime,
  formatUsd,
  formatZig,
  normalizePhoneForWhatsApp,
} from './currency';

export function buildReceiptText(sale: Sale, settings: ShopSettings): string {
  const lines: string[] = [];
  lines.push(settings.shopName.toUpperCase());
  if (settings.address) lines.push(settings.address);
  if (settings.phone) lines.push(`Tel: ${settings.phone}`);
  lines.push('--------------------------------');
  lines.push(`Receipt: ${sale.receiptNo}`);
  lines.push(`Date: ${formatDateTime(sale.createdAt)}`);
  if (sale.customerName) lines.push(`Customer: ${sale.customerName}`);
  if (sale.status === 'voided') lines.push('*** VOIDED / REFUNDED ***');
  lines.push('--------------------------------');
  for (const item of sale.items) {
    lines.push(`${item.name}`);
    lines.push(`  ${item.qty} x ${formatUsd(item.unitPriceUsd)} = ${formatUsd(item.totalUsd)}`);
  }
  lines.push('--------------------------------');
  if (sale.discountUsd > 0) {
    lines.push(`Subtotal: ${formatUsd(sale.subtotalUsd)}`);
    lines.push(`Discount: -${formatUsd(sale.discountUsd)}`);
  }
  lines.push(`TOTAL: ${formatUsd(sale.totalUsd)}`);
  lines.push(`(${formatZig(sale.totalUsd, sale.exchangeRate)} @ ${sale.exchangeRate.toFixed(2)})`);
  lines.push(`Method: ${sale.paymentMethod.toUpperCase()} (${sale.currencyPaid})`);
  if (sale.amountPaidNowUsd > 0) {
    lines.push(`Paid now: ${formatUsd(sale.amountPaidNowUsd)}`);
  }
  if (sale.creditAddedUsd > 0) {
    lines.push(`Added to tab: ${formatUsd(sale.creditAddedUsd)}`);
  }
  if (sale.changeUsd > 0) {
    lines.push(`Change: ${formatUsd(sale.changeUsd)}`);
  }
  if (sale.note) lines.push(`Note: ${sale.note}`);
  lines.push('--------------------------------');
  if (settings.ecocashCode) {
    lines.push(`EcoCash: ${settings.ecocashCode}`);
  }
  if (settings.receiptFooter) {
    lines.push(settings.receiptFooter);
  }
  return lines.join('\n');
}

export function buildCreditReminderText(
  customer: Customer,
  settings: ShopSettings
): string {
  const rate = settings.exchangeRateZigPerUsd;
  const dueLine = customer.nextDueDate
    ? ` (due ${formatDateShort(customer.nextDueDate)})`
    : '';
  const ecocashLine = settings.ecocashCode
    ? `\nEcoCash: ${settings.ecocashCode}`
    : '';
  return `Hi ${customer.name}, friendly reminder from ${settings.shopName}. Your current balance is ${formatUsd(
    customer.balanceUsd
  )} (${formatZig(customer.balanceUsd, rate)})${dueLine}.${ecocashLine}\n\nThank you for your business!`;
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const normalized = normalizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(text);
  if (!normalized) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${normalized}?text=${encoded}`;
}
