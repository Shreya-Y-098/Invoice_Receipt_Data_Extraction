import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  Image as ImageIcon,
  Type as TypeIcon,
  Loader2,
  X,
  Download,
  ExternalLink,
  Play,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { SampleInvoiceMeta } from '../shared/invoiceSchema';
import { StatusIndicator } from './StatusIndicator';
import { PdfCanvasPreview } from './PdfCanvasPreview';
import { normalizeFileName } from '../utils/format';

export interface SampleListItem extends SampleInvoiceMeta {
  rawText: string;
}

interface UploadViewProps {
  samples: SampleListItem[];
  isExtracting: boolean;
  extractingLabel: string;
  errorMessage: string | null;
  onClearError: () => void;
  onExtractFile: (file: File, previewUrl: string) => void;
  onExtractText: (text: string, fileName: string) => void;
  onExtractSample: (sample: SampleListItem) => void;
}

const ACCEPTED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

export function UploadView({
  samples,
  isExtracting,
  extractingLabel,
  errorMessage,
  onClearError,
  onExtractFile,
  onExtractText,
  onExtractSample,
}: UploadViewProps) {
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [textDocName, setTextDocName] = useState('pasted-invoice.txt');
  const [sampleFilter, setSampleFilter] = useState<string>('all');
  const [previewSample, setPreviewSample] = useState<SampleListItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelected = (file: File) => {
    onClearError();
    setLocalValidationError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const validExt = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext);
    if (!ACCEPTED_MIME.has(file.type.toLowerCase()) && !validExt) {
      setLocalValidationError(
        `Unsupported file format "${file.name}". Please upload a PDF, JPG, JPEG, or PNG file.`
      );
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setLocalValidationError('File exceeds the maximum allowed size of 10 MB.');
      return;
    }

    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(url);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const clearSelectedFile = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setLocalValidationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleExtractClick = () => {
    onClearError();
    setLocalValidationError(null);
    if (mode === 'file') {
      if (!selectedFile || !previewUrl) {
        setLocalValidationError('Please select or drop a PDF or image invoice first.');
        return;
      }
      onExtractFile(selectedFile, previewUrl);
    } else {
      if (!pastedText.trim()) {
        setLocalValidationError('Please paste invoice text before running extraction.');
        return;
      }
      onExtractText(pastedText, textDocName.trim() || 'pasted-invoice.txt');
    }
  };

  const filteredSamples =
    sampleFilter === 'all'
      ? samples
      : samples.filter((s) => s.category === sampleFilter);

  const activeError = localValidationError || errorMessage;

  return (
    <div className="space-y-6">
      {/* Page Title & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 font-display">
            Upload Invoice or Receipt
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload PDF documents, JPG/PNG images, or paste raw invoice text for AI extraction.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setMode('file');
              setLocalValidationError(null);
            }}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'file'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload PDF / Image</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('text');
              setLocalValidationError(null);
            }}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'text'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TypeIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Paste Invoice Text</span>
          </button>
        </div>
      </div>

      {activeError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3 text-sm text-red-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{activeError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalValidationError(null);
              onClearError();
            }}
            className="text-red-600 hover:text-red-800 p-0.5"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Upload & Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Input Area */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          {mode === 'file' ? (
            <div className="space-y-4 flex-1 flex flex-col">
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                }}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex-1 min-h-[260px] border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-300 hover:border-blue-400 hover:bg-blue-50/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleFileSelected(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  Drag and drop your invoice here, or click to browse
                </p>
                <p className="text-xs text-slate-500 mt-1.5">
                  Supported formats: PDF, JPG, JPEG, PNG · Maximum size 10 MB
                </p>
              </div>

              {selectedFile && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-blue-50/60 border border-blue-200 rounded-lg">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedFile.type === 'application/pdf' ||
                    selectedFile.name.toLowerCase().endsWith('.pdf') ? (
                      <FileText className="w-5 h-5 text-blue-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-blue-600 shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {normalizeFileName(selectedFile.name)}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {(selectedFile.size / 1024).toFixed(1)} KB ·{' '}
                        {selectedFile.type ||
                          (selectedFile.name.toLowerCase().endsWith('.pdf')
                            ? 'application/pdf'
                            : 'document')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
                    aria-label="Remove selected file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="text-doc-name" className="text-xs font-medium text-slate-700">
                  Document Label
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (samples[0]) {
                      setPastedText(samples[0].rawText);
                      setTextDocName(`${samples[0].id}.txt`);
                    }
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  Load Example Invoice Text
                </button>
              </div>
              <input
                id="text-doc-name"
                type="text"
                value={textDocName}
                onChange={(e) => setTextDocName(e.target.value)}
                placeholder="e.g. vendor-invoice-march.txt"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste raw invoice or receipt text here (vendor, invoice #, date, line items, subtotal, tax, total)..."
                rows={11}
                className="w-full flex-1 px-3.5 py-3 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
              <div className="text-xs text-slate-500 font-mono tabular-nums text-right">
                {pastedText.length.toLocaleString()} characters
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">
              Processed securely on server · Documents are not persisted on disk
            </span>
            <button
              type="button"
              onClick={handleExtractClick}
              disabled={isExtracting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{extractingLabel || 'Extracting...'}</span>
                </>
              ) : (
                <span>Extract Invoice Data</span>
              )}
            </button>
          </div>
        </div>

        {/* Right: Document Preview */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              Document Preview
            </h2>
            {selectedFile && mode === 'file' && (
              <span className="text-xs text-slate-500 truncate max-w-[240px]">
                {normalizeFileName(selectedFile.name)}
              </span>
            )}
          </div>

          <div className="mt-4 flex-1 min-h-[320px] bg-slate-50 border border-slate-200 rounded-lg overflow-hidden flex items-center justify-center">
            {isExtracting ? (
              <div className="text-center px-6 py-10 space-y-3">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" aria-hidden="true" />
                <div className="text-sm font-medium text-slate-900">
                  {extractingLabel || 'Analyzing document with Gemini AI...'}
                </div>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Identifying vendor details, line items, tax rates, and running mathematical checks.
                </p>
              </div>
            ) : mode === 'file' && previewUrl && selectedFile ? (
              selectedFile.type === 'application/pdf' ||
              selectedFile.name.toLowerCase().endsWith('.pdf') ? (
                <PdfCanvasPreview
                  src={previewUrl}
                  file={selectedFile}
                  fileName={selectedFile.name}
                  heightClass="h-[380px]"
                />
              ) : (
                <div className="w-full flex flex-col">
                  <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-end gap-2">
                    <a
                      href={previewUrl}
                      download={normalizeFileName(selectedFile.name)}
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
                  <div className="p-2 flex items-center justify-center h-[380px] overflow-auto">
                    <img
                      src={previewUrl}
                      alt={normalizeFileName(selectedFile.name)}
                      className="max-h-[360px] w-auto object-contain"
                    />
                  </div>
                </div>
              )
            ) : mode === 'text' && pastedText.trim() ? (
              <pre className="w-full h-[380px] p-4 text-xs font-mono text-slate-700 overflow-auto whitespace-pre-wrap">
                {pastedText}
              </pre>
            ) : (
              <div className="text-center px-6 py-10 text-slate-400">
                <Eye className="w-8 h-8 mx-auto mb-2 text-slate-300" aria-hidden="true" />
                <p className="text-sm text-slate-500 font-medium">
                  No document loaded
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Select a file, paste invoice text, or test one of the 15 sample invoices below.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 15 Synthetic Sample Invoices Library */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Sample Invoices Test Library ({samples.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthetic multi-layout PDFs and scanned PNGs with ground-truth JSON covering normal, missing fields, tax rates, discounts, and deliberate errors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'normal', label: 'Normal' },
              { id: 'scanned', label: 'Scanned' },
              { id: 'missing_fields', label: 'Missing Fields' },
              { id: 'tax_rate', label: 'Tax Rates' },
              { id: 'discount', label: 'Discounts' },
              { id: 'incorrect_total', label: 'Incorrect Totals' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSampleFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  sampleFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Sample Invoice</th>
                <th className="py-3 px-4">Layout</th>
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Expected Validation</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredSamples.map((sample) => (
                <tr key={sample.id} className="hover:bg-blue-50/30 transition-colors">
                  <td className="py-3.5 px-6">
                    <div className="font-medium text-slate-900">{sample.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5 max-w-md">
                      {sample.description}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {sample.layoutName}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono uppercase text-slate-700">
                    {sample.format}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusIndicator status={sample.expectedStatus} compact />
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewSample(sample)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        Preview
                      </button>
                      <a
                        href={`/api/samples/${sample.id}/file?download=1`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>File</span>
                      </a>
                      <button
                        type="button"
                        disabled={isExtracting}
                        onClick={() => onExtractSample(sample)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Extract</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sample File & Ground-Truth Modal */}
      {previewSample && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setPreviewSample(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 font-display">
                  {previewSample.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {previewSample.layoutName} · {previewSample.format.toUpperCase()} · Ground-Truth Preview
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSample(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 flex-1 overflow-hidden">
              <div className="bg-slate-50 flex items-center justify-center overflow-auto min-h-[340px]">
                {previewSample.format === 'pdf' ? (
                  <PdfCanvasPreview
                    src={`/api/samples/${previewSample.id}/file`}
                    fileName={`${previewSample.id}.pdf`}
                    heightClass="h-[440px]"
                  />
                ) : (
                  <div className="p-4">
                    <img
                      src={`/api/samples/${previewSample.id}/file`}
                      alt={previewSample.title}
                      className="max-h-[480px] w-auto object-contain border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                )}
              </div>
              <div className="p-4 overflow-auto">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Ground-Truth Reference JSON
                </div>
                <pre className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-auto max-h-[450px]">
                  {JSON.stringify(previewSample.groundTruth, null, 2)}
                </pre>
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPreviewSample(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Close
              </button>
              <button
                type="button"
                disabled={isExtracting}
                onClick={() => {
                  const target = previewSample;
                  setPreviewSample(null);
                  onExtractSample(target);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Extract This Sample with Gemini
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
