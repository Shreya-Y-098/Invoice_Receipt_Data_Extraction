import { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  RefreshCw,
  Download,
  ExternalLink,
  Code2,
  Save,
  ArrowLeft,
  CheckCircle2,
  AlertOctagon,
  AlertTriangle,
} from 'lucide-react';
import {
  AppSettings,
  ExtractedInvoiceData,
  InvoiceRecord,
  LineItem,
} from '../shared/invoiceSchema';
import { round2 } from '../shared/validation';
import { StatusIndicator } from './StatusIndicator';
import { PdfCanvasPreview } from './PdfCanvasPreview';
import { downloadInvoiceCsv, downloadInvoiceJson } from '../utils/export';
import { normalizeFileName } from '../utils/format';

interface ExtractionResultsViewProps {
  record: InvoiceRecord;
  settings: AppSettings;
  onUpdateRecord: (updatedData: ExtractedInvoiceData, revalidate?: boolean) => Promise<void>;
  onBack: () => void;
  onNotify: (message: string) => void;
}

function parseNullableNumber(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function ExtractionResultsView({
  record,
  settings,
  onUpdateRecord,
  onBack,
  onNotify,
}: ExtractionResultsViewProps) {
  const [draft, setDraft] = useState<ExtractedInvoiceData>(record.data);
  const [showRawJson, setShowRawJson] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);

  useEffect(() => {
    setDraft(record.data);
  }, [record.id, record.data]);

  const commitDraft = async (next: ExtractedInvoiceData, forceValidate = false) => {
    setDraft(next);
    if (settings.autoValidateOnEdit || forceValidate) {
      await onUpdateRecord(next, true);
    }
  };

  const handleVendorChange = (field: keyof ExtractedInvoiceData['vendor'], value: string) => {
    const next: ExtractedInvoiceData = {
      ...draft,
      vendor: { ...draft.vendor, [field]: value.trim() === '' ? null : value },
    };
    void commitDraft(next);
  };

  const handleInvoiceChange = (field: keyof ExtractedInvoiceData['invoice'], value: string) => {
    const next: ExtractedInvoiceData = {
      ...draft,
      invoice: { ...draft.invoice, [field]: value.trim() === '' ? null : value },
    };
    void commitDraft(next);
  };

  const handleLineItemChange = (
    idx: number,
    field: keyof LineItem,
    value: string
  ) => {
    const updatedItems = draft.lineItems.map((item, i) => {
      if (i !== idx) return item;
      if (field === 'description') {
        return { ...item, description: value };
      }
      return { ...item, [field]: parseNullableNumber(value) };
    });
    const next: ExtractedInvoiceData = { ...draft, lineItems: updatedItems };
    void commitDraft(next);
  };

  const handleAddLineItem = () => {
    const nextItem: LineItem = {
      id: `li-${Date.now()}`,
      description: '',
      quantity: 1,
      unitPrice: 0,
      amount: 0,
    };
    const next: ExtractedInvoiceData = {
      ...draft,
      lineItems: [...draft.lineItems, nextItem],
    };
    void commitDraft(next);
  };

  const handleDeleteLineItem = (idx: number) => {
    const next: ExtractedInvoiceData = {
      ...draft,
      lineItems: draft.lineItems.filter((_, i) => i !== idx),
    };
    void commitDraft(next);
  };

  const handleRevalidate = async () => {
    setIsRevalidating(true);
    try {
      await onUpdateRecord(draft, true);
      onNotify('Invoice revalidated against rule engine.');
    } finally {
      setIsRevalidating(false);
    }
  };

  const handleSave = async () => {
    await onUpdateRecord(draft, true);
    onNotify('Edited invoice saved to extraction history.');
  };

  const previewUrl =
    record.sourcePreviewUrl ||
    (record.sampleId ? `/api/samples/${record.sampleId}/file` : undefined);

  const validation = record.validation;
  const mismatchIssues = validation.issues.filter((i) => i.severity === 'mismatch');
  const warningIssues = validation.issues.filter((i) => i.severity === 'warning');

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-lg font-semibold text-slate-900 font-display truncate">
                {draft.vendor.name || normalizeFileName(record.fileName)}
              </h1>
              <StatusIndicator status={validation.status} />
            </div>
            <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{normalizeFileName(record.fileName)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Confidence {Math.round(draft.extractionConfidence * 100)}%
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {draft.lineItems.length} line item{draft.lineItems.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              showRawJson
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showRawJson ? 'Hide JSON' : 'View JSON'}</span>
          </button>

          <button
            type="button"
            onClick={handleRevalidate}
            disabled={isRevalidating}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRevalidating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Revalidate</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadInvoiceJson({ ...record, data: draft });
              onNotify('Downloaded structured JSON.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadInvoiceCsv({ ...record, data: draft });
              onNotify('Downloaded invoice CSV.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Validation Alert Panel (Green / Red / Orange) */}
      {validation.status === 'valid' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              <strong>Valid Invoice:</strong> All required fields, calendar dates, line-item math, subtotal, and grand total checks passed.
            </span>
          </div>
          {validation.computed.calculatedGrandTotalFromItems !== null && (
            <span className="text-xs font-mono tabular-nums text-emerald-800 whitespace-nowrap">
              Verified Total: {draft.invoice.currency || 'USD'}{' '}
              {validation.computed.calculatedGrandTotalFromItems.toFixed(2)}
            </span>
          )}
        </div>
      )}

      {mismatchIssues.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
            <AlertOctagon className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
            <span>Total Mismatch Detected ({mismatchIssues.length})</span>
          </div>
          <p className="text-xs text-red-800">
            Extracted invoice values are preserved as printed on the source document and have not been altered automatically.
          </p>
          <div className="space-y-2">
            {mismatchIssues.map((issue) => (
              <div
                key={issue.id}
                className="bg-white border border-red-200 rounded-lg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <span className="text-slate-800">{issue.message}</span>
                {issue.expectedAmount !== undefined && issue.extractedAmount !== undefined && (
                  <div className="flex items-center gap-4 font-mono tabular-nums shrink-0">
                    <span className="text-emerald-700 font-medium">
                      Expected: {issue.expectedAmount.toFixed(2)}
                    </span>
                    <span className="text-red-700 font-medium">
                      Extracted: {issue.extractedAmount.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {warningIssues.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>Missing or Uncertain Information ({warningIssues.length})</span>
          </div>
          <ul className="list-disc list-inside text-xs text-amber-900 space-y-1">
            {warningIssues.map((issue) => (
              <li key={issue.id}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Side-by-Side Split: Original Document vs Editable Structured Data */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Original Invoice Document */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden lg:sticky lg:top-4">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              Original Document
            </h2>
            <span className="text-xs text-slate-500 uppercase font-mono">
              {record.fileType}
            </span>
          </div>
          <div className="bg-slate-50 min-h-[520px] flex items-center justify-center">
            {previewUrl ? (
              record.fileType === 'pdf' ? (
                <PdfCanvasPreview
                  src={previewUrl}
                  fileName={record.fileName}
                  heightClass="h-[600px]"
                />
              ) : (
                <div className="w-full flex flex-col">
                  <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-end gap-2">
                    <a
                      href={previewUrl}
                      download={normalizeFileName(record.fileName)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      <span>Download</span>
                    </a>
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Open</span>
                    </a>
                  </div>
                  <div className="p-3 flex items-center justify-center">
                    <img
                      src={previewUrl}
                      alt={normalizeFileName(record.fileName)}
                      className="max-h-[600px] w-auto object-contain border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              )
            ) : record.rawText ? (
              <pre className="w-full h-[640px] p-4 text-xs font-mono text-slate-800 bg-white border border-slate-200 rounded-lg overflow-auto whitespace-pre-wrap m-3">
                {record.rawText}
              </pre>
            ) : (
              <div className="text-center px-6 py-12 max-w-xs">
                <p className="text-sm font-medium text-slate-700">
                  Document preview unavailable
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Uploaded file binaries are processed in memory and not stored in browser storage across reloads.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Editable Extracted Fields & Line Items */}
        <div className="lg:col-span-7 space-y-5">
          {showRawJson && (
            <div className="bg-slate-900 text-slate-100 rounded-xl p-4 overflow-auto max-h-[380px]">
              <div className="text-xs text-slate-400 mb-2 font-mono">
                Validated Structured JSON
              </div>
              <pre className="text-xs font-mono leading-relaxed">
                {JSON.stringify(draft, null, 2)}
              </pre>
            </div>
          )}

          {/* Vendor Information */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              Vendor Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Vendor Name
                </label>
                <input
                  type="text"
                  value={draft.vendor.name ?? ''}
                  onChange={(e) => handleVendorChange('name', e.target.value)}
                  placeholder="Missing (null)"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tax / VAT ID
                </label>
                <input
                  type="text"
                  value={draft.vendor.taxId ?? ''}
                  onChange={(e) => handleVendorChange('taxId', e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Email / Phone
                </label>
                <input
                  type="text"
                  value={draft.vendor.email ?? draft.vendor.phone ?? ''}
                  onChange={(e) => handleVendorChange('email', e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Vendor Address
                </label>
                <input
                  type="text"
                  value={draft.vendor.address ?? ''}
                  onChange={(e) => handleVendorChange('address', e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Invoice Details */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              Invoice Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Invoice Number
                </label>
                <input
                  type="text"
                  value={draft.invoice.invoiceNumber ?? ''}
                  onChange={(e) => handleInvoiceChange('invoiceNumber', e.target.value)}
                  placeholder="null"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Invoice Date
                </label>
                <input
                  type="text"
                  value={draft.invoice.invoiceDate ?? ''}
                  onChange={(e) => handleInvoiceChange('invoiceDate', e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Due Date
                </label>
                <input
                  type="text"
                  value={draft.invoice.dueDate ?? ''}
                  onChange={(e) => handleInvoiceChange('dueDate', e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  value={draft.invoice.currency ?? ''}
                  onChange={(e) => handleInvoiceChange('currency', e.target.value.toUpperCase())}
                  placeholder="USD"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Editable Line Items Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2 className="text-sm font-semibold text-slate-900 font-display">
                Line Items ({draft.lineItems.length})
              </h2>
              <button
                type="button"
                onClick={handleAddLineItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Line Item</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Description</th>
                    <th className="py-2.5 px-2 w-20 text-right">Qty</th>
                    <th className="py-2.5 px-2 w-28 text-right">Unit Price</th>
                    <th className="py-2.5 px-2 w-28 text-right">Amount</th>
                    <th className="py-2.5 px-3 w-12 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {draft.lineItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                        No line items extracted. Click &ldquo;Add Line Item&rdquo; to insert one manually.
                      </td>
                    </tr>
                  ) : (
                    draft.lineItems.map((item, idx) => {
                      const expectedRow =
                        item.quantity !== null && item.unitPrice !== null
                          ? round2(item.quantity * item.unitPrice)
                          : null;
                      const rowMismatch =
                        expectedRow !== null &&
                        item.amount !== null &&
                        Math.abs(expectedRow - item.amount) > settings.roundingTolerance;

                      return (
                        <tr
                          key={item.id}
                          className={rowMismatch ? 'bg-red-50/50' : undefined}
                        >
                          <td className="py-2 px-4">
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) =>
                                handleLineItemChange(idx, 'description', e.target.value)
                              }
                              placeholder="Item description"
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            {rowMismatch && expectedRow !== null && (
                              <div className="text-xs text-red-700 font-mono mt-1">
                                Expected {expectedRow.toFixed(2)} ({item.quantity} × {item.unitPrice})
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="any"
                              value={item.quantity ?? ''}
                              onChange={(e) =>
                                handleLineItemChange(idx, 'quantity', e.target.value)
                              }
                              className="w-full px-2 py-1.5 text-sm font-mono text-right tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              value={item.unitPrice ?? ''}
                              onChange={(e) =>
                                handleLineItemChange(idx, 'unitPrice', e.target.value)
                              }
                              className="w-full px-2 py-1.5 text-sm font-mono text-right tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              value={item.amount ?? ''}
                              onChange={(e) =>
                                handleLineItemChange(idx, 'amount', e.target.value)
                              }
                              className={`w-full px-2 py-1.5 text-sm font-mono text-right tabular-nums border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                                rowMismatch
                                  ? 'border-red-300 text-red-800 bg-white'
                                  : 'border-slate-200'
                              }`}
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteLineItem(idx)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                              aria-label={`Delete line item ${idx + 1}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals, Tax & Discount */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              Tax, Discount &amp; Totals
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Subtotal
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.subtotal ?? ''}
                  onChange={(e) =>
                    void commitDraft({
                      ...draft,
                      subtotal: parseNullableNumber(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {validation.computed.lineItemsSum !== null && (
                  <div className="text-xs text-slate-500 font-mono mt-1">
                    Line items sum: {validation.computed.lineItemsSum.toFixed(2)}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tax Amount
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.tax.amount ?? ''}
                  onChange={(e) =>
                    void commitDraft({
                      ...draft,
                      tax: { ...draft.tax, amount: parseNullableNumber(e.target.value) },
                    })
                  }
                  placeholder="null"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="text-xs text-slate-500 font-mono mt-1">
                  {draft.tax.rate !== null ? `Rate: ${draft.tax.rate}%` : 'Rate not specified'}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tax Rate (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.tax.rate ?? ''}
                  onChange={(e) =>
                    void commitDraft({
                      ...draft,
                      tax: { ...draft.tax, rate: parseNullableNumber(e.target.value) },
                    })
                  }
                  placeholder="null"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Discount
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.discount ?? ''}
                  onChange={(e) =>
                    void commitDraft({
                      ...draft,
                      discount: parseNullableNumber(e.target.value),
                    })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Grand Total
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.grandTotal ?? ''}
                  onChange={(e) =>
                    void commitDraft({
                      ...draft,
                      grandTotal: parseNullableNumber(e.target.value),
                    })
                  }
                  className={`w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    validation.status === 'mismatch'
                      ? 'border-red-300 bg-red-50/40 text-red-900'
                      : 'border-slate-200 text-slate-900'
                  }`}
                />
                {validation.computed.calculatedGrandTotalFromItems !== null && (
                  <div className="text-xs text-slate-500 font-mono mt-1">
                    Calculated (Items + Tax − Discount):{' '}
                    {validation.computed.calculatedGrandTotalFromItems.toFixed(2)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
