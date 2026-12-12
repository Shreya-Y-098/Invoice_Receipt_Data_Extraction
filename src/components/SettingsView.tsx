import { useState, useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Trash2, RotateCcw } from 'lucide-react';
import { AppSettings, DEFAULT_APP_SETTINGS } from '../shared/invoiceSchema';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onClearHistory: () => void;
  onClearAccuracyReport: () => void;
  historyCount: number;
  onNotify: (msg: string) => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onClearHistory,
  onClearAccuracyReport,
  historyCount,
  onNotify,
}: SettingsViewProps) {
  const [serverStatus, setServerStatus] = useState<{
    checked: boolean;
    ok: boolean;
    hasApiKey: boolean;
  }>({ checked: false, ok: false, hasApiKey: false });
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setServerStatus({
          checked: true,
          ok: Boolean(data.ok),
          hasApiKey: Boolean(data.hasApiKey),
        });
      })
      .catch(() => {
        setServerStatus({ checked: true, ok: false, hasApiKey: false });
      });
  }, []);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 font-display">Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure rule-based validation tolerances, local history storage, and verify backend readiness.
        </p>
      </div>

      {/* Validation Engine Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            Validation Rules
          </h2>
          <button
            type="button"
            onClick={() => {
              onSaveSettings(DEFAULT_APP_SETTINGS);
              onNotify('Restored default validation settings.');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="rounding-tolerance"
              className="block text-sm font-medium text-slate-800 mb-1"
            >
              Arithmetic Rounding Tolerance
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Maximum allowed difference between calculated and printed totals before flagging a mismatch.
            </p>
            <select
              id="rounding-tolerance"
              value={settings.roundingTolerance}
              onChange={(e) => {
                onSaveSettings({
                  ...settings,
                  roundingTolerance: Number(e.target.value),
                });
                onNotify('Updated rounding tolerance.');
              }}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={0}>0.00 (Strict exact match)</option>
              <option value={0.01}>0.01 (1 cent)</option>
              <option value={0.02}>0.02 (Recommended)</option>
              <option value={0.05}>0.05 (5 cents)</option>
              <option value={0.1}>0.10 (10 cents)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="confidence-threshold"
              className="block text-sm font-medium text-slate-800 mb-1"
            >
              Confidence Warning Threshold
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Invoices below this extraction confidence score are marked for manual review.
            </p>
            <select
              id="confidence-threshold"
              value={settings.confidenceThreshold}
              onChange={(e) => {
                onSaveSettings({
                  ...settings,
                  confidenceThreshold: Number(e.target.value),
                });
                onNotify('Updated confidence threshold.');
              }}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={0.6}>60%</option>
              <option value={0.7}>70%</option>
              <option value={0.75}>75% (Recommended)</option>
              <option value={0.85}>85%</option>
              <option value={0.9}>90%</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-800">
              Auto-Revalidate on Manual Edit
            </div>
            <div className="text-xs text-slate-500">
              Automatically re-run validation checks whenever you modify fields on the Extraction Results page.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoValidateOnEdit}
            onClick={() => {
              onSaveSettings({
                ...settings,
                autoValidateOnEdit: !settings.autoValidateOnEdit,
              });
              onNotify('Updated auto-revalidation setting.');
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              settings.autoValidateOnEdit ? 'bg-blue-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                settings.autoValidateOnEdit ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Server & AI Readiness */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 font-display">
          Backend &amp; Extraction Service
        </h2>
        <p className="text-xs text-slate-500">
          All Gemini API calls execute exclusively on the Node.js backend using your AI Studio Secret configuration. Uploaded documents are processed in memory and never stored on disk.
        </p>

        <div>
          <label
            htmlFor="gemini-model-select"
            className="block text-sm font-medium text-slate-800 mb-1"
          >
            Gemini Extraction Model
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Flash Lite is recommended for multi-sample benchmarks on free-tier API keys; Gemini 4 Flash has a stricter daily request limit on free tier.
          </p>
          <select
            id="gemini-model-select"
            value={settings.geminiModel}
            onChange={(e) => {
              onSaveSettings({
                ...settings,
                geminiModel: e.target.value as AppSettings['geminiModel'],
              });
              onNotify(`Switched extraction model to ${e.target.value}.`);
            }}
            className="w-full sm:w-96 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Recommended · Higher Free Quota)</option>
            <option value="gemini-4-hydrogen">gemini-4-hydrogen (Gemini 4 Flash · 20/day Free Tier Cap)</option>
          </select>
        </div>

        {serverStatus.checked && (
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              {serverStatus.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600" aria-hidden="true" />
              )}
              <span className="text-slate-700">
                Backend API: {serverStatus.ok ? 'Connected' : 'Unreachable'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {serverStatus.hasApiKey ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
              )}
              <span className="text-slate-700">
                Gemini Secret:{' '}
                {serverStatus.hasApiKey
                  ? 'Configured on server'
                  : 'Not detected (configure in Settings > Secrets)'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Local Data & Privacy */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 font-display">
          Local Session Data
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-800">
              Clear Extraction History ({historyCount} record{historyCount === 1 ? '' : 's'})
            </div>
            <div className="text-xs text-slate-500">
              Removes saved extracted records from browser localStorage.
            </div>
          </div>

          {!confirmClearHistory ? (
            <button
              type="button"
              disabled={historyCount === 0}
              onClick={() => setConfirmClearHistory(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear History</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClearHistory(false);
                  onNotify('Cleared extraction history.');
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearHistory(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-800">
              Reset Accuracy Benchmark Data
            </div>
            <div className="text-xs text-slate-500">
              Clears cached ground-truth evaluation metrics.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClearAccuracyReport();
              onNotify('Reset accuracy benchmark report.');
            }}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Reset Benchmark
          </button>
        </div>
      </div>
    </div>
  );
}
