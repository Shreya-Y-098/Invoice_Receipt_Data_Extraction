import { useState } from 'react';
import { Search, Download, Trash2, FileText } from 'lucide-react';
import { InvoiceRecord, ValidationStatus } from '../shared/invoiceSchema';
import { StatusIndicator } from './StatusIndicator';
import { downloadHistoryCsv, downloadInvoiceCsv, downloadInvoiceJson } from '../utils/export';
import { normalizeFileName } from '../utils/format';

interface HistoryViewProps {
  records: InvoiceRecord[];
  onSelectRecord: (record: InvoiceRecord) => void;
  onDeleteRecord: (id: string) => void;
  onGoToUpload: () => void;
}

export function HistoryView({
  records,
  onSelectRecord,
  onDeleteRecord,
  onGoToUpload,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ValidationStatus>('all');

  const filtered = records.filter((r) => {
    if (statusFilter !== 'all' && r.validation.status !== statusFilter) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (r.data.vendor.name || '').toLowerCase().includes(q) ||
      (r.data.invoice.invoiceNumber || '').toLowerCase().includes(q) ||
      r.fileName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 font-display">
            Extraction History
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Review previously extracted invoices, check validation statuses, or export records.
          </p>
        </div>
        {records.length > 0 && (
          <button
            type="button"
            onClick={() => downloadHistoryCsv(filtered)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors self-start whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export History CSV</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by vendor, invoice #, or filename..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {[
            { id: 'all' as const, label: `All (${records.length})` },
            {
              id: 'valid' as const,
              label: `Valid (${records.filter((r) => r.validation.status === 'valid').length})`,
            },
            {
              id: 'mismatch' as const,
              label: `Mismatch (${records.filter((r) => r.validation.status === 'mismatch').length})`,
            },
            {
              id: 'warning' as const,
              label: `Missing / Uncertain (${
                records.filter((r) => r.validation.status === 'warning').length
              })`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center max-w-md mx-auto">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              {records.length === 0
                ? 'No extraction history yet'
                : 'No matching invoices found'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {records.length === 0
                ? 'Extract an invoice or run a sample document to populate your history.'
                : 'Try adjusting your search query or validation status filter.'}
            </p>
            {records.length === 0 && (
              <button
                type="button"
                onClick={onGoToUpload}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Upload Invoice
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Vendor &amp; File</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Confidence</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => onSelectRecord(rec)}
                        className="text-left font-medium text-slate-900 hover:text-blue-600 block truncate max-w-[240px]"
                      >
                        {rec.data.vendor.name || 'Unknown Vendor'}
                      </button>
                      <div className="text-xs text-slate-500 truncate max-w-[240px]">
                        {normalizeFileName(rec.fileName)} · {new Date(rec.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      {rec.data.invoice.invoiceNumber || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {rec.data.invoice.invoiceDate || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {rec.data.grandTotal !== null
                        ? `${rec.data.invoice.currency || 'USD'} ${rec.data.grandTotal.toFixed(2)}`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {Math.round(rec.data.extractionConfidence * 100)}%
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusIndicator status={rec.validation.status} compact />
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectRecord(rec)}
                          className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                        >
                          Edit / View
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoiceJson(rec)}
                          className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md"
                          title="Download JSON"
                        >
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoiceCsv(rec)}
                          className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md"
                          title="Download CSV"
                        >
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                          aria-label={`Delete ${rec.fileName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
