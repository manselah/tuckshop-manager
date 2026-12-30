import type { CurrencyCode, DisplayCurrencyMode } from '../types';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}$${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatZig(amountUsd: number, rate: number): string {
  const safeUsd = Number.isFinite(amountUsd) ? amountUsd : 0;
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  const zig = safeUsd * safeRate;
  const sign = zig < 0 ? '-' : '';
  return `${sign}ZiG ${Math.abs(zig).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatZigDirect(amountZig: number): string {
  const safe = Number.isFinite(amountZig) ? amountZig : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}ZiG ${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function usdToZig(amountUsd: number, rate: number): number {
  return roundMoney(amountUsd * (rate > 0 ? rate : 1));
}

export function zigToUsd(amountZig: number, rate: number): number {
  return roundMoney(amountZig / (rate > 0 ? rate : 1));
}

export function formatPrimaryMoney(
  amountUsd: number,
  rate: number,
  mode: DisplayCurrencyMode
): string {
  if (mode === 'ZiG') {
    return formatZig(amountUsd, rate);
  }
  return formatUsd(amountUsd);
}

export function formatSecondaryMoney(
  amountUsd: number,
  rate: number,
  mode: DisplayCurrencyMode
): string | null {
  if (mode === 'BOTH') {
    return formatZig(amountUsd, rate);
  }
  return null;
}

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  return currency === 'USD' ? formatUsd(amount) : formatZigDirect(amount);
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('0') && digits.length === 10) {
    // Zimbabwe local mobile format 077... -> 26377...
    return `263${digits.slice(1)}`;
  }
  return digits.replace(/\+/g, '');
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysDateKey(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateKey(d);
}

export function isOverdue(nextDueDate: string | null, balanceUsd: number): boolean {
  if (!nextDueDate || balanceUsd <= 0.009) return false;
  const today = toLocalDateKey(new Date());
  return nextDueDate < today;
}

export function daysOverdue(nextDueDate: string | null): number {
  if (!nextDueDate) return 0;
  const today = new Date(toLocalDateKey(new Date()) + 'T00:00:00');
  const due = new Date(nextDueDate + 'T00:00:00');
  const diff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatReceiptNumber(seq: number): string {
  return `DK-${String(seq).padStart(4, '0')}`;
}
