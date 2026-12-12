import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  InvoiceRecord,
} from '../shared/invoiceSchema';
import { AggregateAccuracyReport } from '../shared/accuracy';

const HISTORY_KEY = 'invoicelens_history_v1';
const SETTINGS_KEY = 'invoicelens_settings_v1';
const ACCURACY_KEY = 'invoicelens_accuracy_report_v1';

export function loadHistory(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(records: InvoiceRecord[]): void {
  try {
    // Strip transient blob URLs before persisting
    const clean = records.slice(0, 100).map((r) => ({
      ...r,
      sourcePreviewUrl:
        r.sourcePreviewUrl && r.sourcePreviewUrl.startsWith('blob:')
          ? undefined
          : r.sourcePreviewUrl,
    }));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearHistoryStorage(): void {
  localStorage.removeItem(HISTORY_KEY);
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadAccuracyReport(): AggregateAccuracyReport | null {
  try {
    const raw = localStorage.getItem(ACCURACY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AggregateAccuracyReport;
  } catch {
    return null;
  }
}

export function saveAccuracyReport(report: AggregateAccuracyReport | null): void {
  if (!report) {
    localStorage.removeItem(ACCURACY_KEY);
    return;
  }
  localStorage.setItem(ACCURACY_KEY, JSON.stringify(report));
}
