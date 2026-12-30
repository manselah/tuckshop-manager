import type { AppState } from '../types';
import { createDemoState, DEFAULT_SETTINGS } from '../data/seed';

const STORAGE_KEY = 'dukaledger_state_v1';

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const demo = createDemoState();
      saveState(demo);
      return demo;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object') {
      return createDemoState();
    }
    return {
      version: 1,
      products: Array.isArray(parsed.products) ? parsed.products : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      creditTransactions: Array.isArray(parsed.creditTransactions)
        ? parsed.creditTransactions
        : [],
      stockLogs: Array.isArray(parsed.stockLogs) ? parsed.stockLogs : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      lastSavedAt: parsed.lastSavedAt ?? new Date().toISOString(),
    };
  } catch {
    return createDemoState();
  }
}

export function saveState(state: AppState): void {
  try {
    const serialized = JSON.stringify({
      ...state,
      lastSavedAt: new Date().toISOString(),
    });
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Quota exceeded or restricted storage; silently avoid crashing the UI
  }
}

export function getStorageSizeKb(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? '';
    return Math.round((new Blob([raw]).size / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}

export function validateBackupJson(raw: string): { ok: true; state: AppState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup file is not a valid JSON object.' };
    }
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.sales)) {
      return { ok: false, error: 'Missing required products or sales lists in backup file.' };
    }
    return {
      ok: true,
      state: {
        version: 1,
        products: parsed.products,
        customers: Array.isArray(parsed.customers) ? parsed.customers : [],
        sales: parsed.sales,
        creditTransactions: Array.isArray(parsed.creditTransactions)
          ? parsed.creditTransactions
          : [],
        stockLogs: Array.isArray(parsed.stockLogs) ? parsed.stockLogs : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
        },
        lastSavedAt: new Date().toISOString(),
      },
    };
  } catch {
    return { ok: false, error: 'Could not parse JSON. Make sure you selected a DukaLedger backup file.' };
  }
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}
