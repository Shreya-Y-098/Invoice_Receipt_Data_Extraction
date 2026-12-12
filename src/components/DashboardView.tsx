import {
  Upload,
  ArrowRight,
  FileText,
  CheckCircle2,
  AlertOctagon,
  BarChart3,
} from 'lucide-react';
import { InvoiceRecord } from '../shared/invoiceSchema';
import { AggregateAccuracyReport } from '../shared/accuracy';
import { StatusIndicator } from './StatusIndicator';
import { NavSection } from './Sidebar';
import { normalizeFileName } from '../utils/format';

interface DashboardViewProps {
  records: InvoiceRecord[];
  accuracyReport: AggregateAccuracyReport | null;
  onNavigate: (section: NavSection) => void;
  onSelectRecord: (record: InvoiceRecord) => void;
}

function formatAmount(amount: number | null, currency: string | null): string {
  if (amount === null || Number.isNaN(amount)) return '—';
  const cur = currency || 'USD';
  return `${cur} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function DashboardView({
  records,
  accuracyReport,
  onNavigate,
  onSelectRecord,
}: DashboardViewProps) {
  const totalProcessed = records.length;
  const validCount = records.filter((r) => r.validation.status === 'valid').length;
  const mismatchCount = records.filter((r) => r.validation.status === 'mismatch').length;
  const warningCount = records.filter((r) => r.validation.status === 'warning').length;

  const recentRecords = records.slice(0, 8);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-600">
            <span>Generative AI Document Pipeline</span>
            <span aria-hidden="true">·</span>
            <span>Multimodal Extraction &amp; Rule Validation</span>
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight font-display">
            Invoice &amp; Receipt Data Extraction
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Upload PDF invoices, scanned receipts, or raw billing text to extract structured
            line-item JSON, verify arithmetic totals, and benchmark field-level accuracy.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('accuracy')}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Accuracy Report
          </button>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Extract Invoice</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Total Invoices Processed</span>
            <FileText className="w-4 h-4 text-blue-600" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {totalProcessed}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {totalProcessed === 0
              ? 'No invoices extracted yet'
              : `${records.filter((r) => r.fileType === 'pdf').length} PDF · ${
                  records.filter((r) => r.fileType === 'image').length
                } Image · ${records.filter((r) => r.fileType === 'text').length} Text`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Successful Extractions</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-emerald-700 font-mono tabular-nums">
            {validCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {totalProcessed > 0
              ? `${Math.round((validCount / totalProcessed) * 100)}% passed all validation rules`
              : 'All arithmetic & date checks passed'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Invoices with Mismatches</span>
            <AlertOctagon className="w-4 h-4 text-red-600" aria-hidden="true" />
          </div>
          <div className="mt-3 text-3xl font-semibold text-red-700 font-mono tabular-nums">
            {mismatchCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {warningCount > 0
              ? `${warningCount} additional with missing/uncertain fields`
              : 'Subtotal, tax, or line-item discrepancies'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Average Extraction Accuracy</span>
            <BarChart3 className="w-4 h-4 text-blue-600" aria-hidden="true" />
          </div>
          {accuracyReport ? (
            <>
              <div className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                {(accuracyReport.overallAccuracy * 100).toFixed(1)}%
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                Measured across {accuracyReport.totalTested} ground-truth sample
                {accuracyReport.totalTested === 1 ? '' : 's'}
              </div>
            </>
          ) : (
            <>
              <div className="mt-3 text-xl font-semibold text-slate-800">
                Not Tested Yet
              </div>
              <button
                type="button"
                onClick={() => onNavigate('accuracy')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                <span>Run benchmark on 15 samples</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Recent Invoice History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Recent Invoice History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any record to inspect side-by-side extraction results, edit fields, or export JSON/CSV.
            </p>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              View All ({records.length})
            </button>
          )}
        </div>

        {recentRecords.length === 0 ? (
          <div className="px-6 py-12 text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <FileText className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No invoices processed yet
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Upload a PDF or image invoice, paste raw text, or run one of the 15 synthetic sample invoices.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                Upload Invoice
              </button>
              <button
                type="button"
                onClick={() => onNavigate('accuracy')}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Benchmark Samples
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Vendor</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4 text-right">Grand Total</th>
                  <th className="py-3 px-4">Validation</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {recentRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => onSelectRecord(rec)}
                    className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6 font-medium text-slate-900 max-w-[220px] truncate">
                      {rec.data.vendor.name || 'Unknown Vendor'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      {rec.data.invoice.invoiceNumber || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {rec.data.invoice.invoiceDate || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      <span className="uppercase">{rec.fileType}</span>
                      <span className="mx-1" aria-hidden="true">·</span>
                      <span className="truncate max-w-[140px] inline-block align-bottom">
                        {normalizeFileName(rec.fileName)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-900 font-medium tabular-nums">
                      {formatAmount(rec.data.grandTotal, rec.data.invoice.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={rec.validation.status} compact />
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectRecord(rec);
                        }}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
