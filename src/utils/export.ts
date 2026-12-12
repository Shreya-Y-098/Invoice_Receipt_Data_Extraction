import { InvoiceRecord } from '../shared/invoiceSchema';

function triggerDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getSafeBaseName(record: InvoiceRecord): string {
  const raw =
    record.data.invoice.invoiceNumber ||
    record.fileName.replace(/\.[^.]+$/, '') ||
    record.id;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function downloadInvoiceJson(record: InvoiceRecord) {
  const payload = {
    fileName: record.fileName,
    extractedAt: record.createdAt,
    validationStatus: record.validation.statusLabel,
    validationIssues: record.validation.issues,
    ...record.data,
  };
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `${getSafeBaseName(record)}.json`,
    'application/json;charset=utf-8'
  );
}

export function downloadInvoiceCsv(record: InvoiceRecord) {
  const d = record.data;
  const rows: string[][] = [
    [
      'Vendor Name',
      'Vendor Tax ID',
      'Invoice Number',
      'Invoice Date',
      'Due Date',
      'Currency',
      'Validation Status',
      'Line Item #',
      'Item Description',
      'Quantity',
      'Unit Price',
      'Item Amount',
      'Subtotal',
      'Tax Rate (%)',
      'Tax Amount',
      'Discount',
      'Grand Total',
    ],
  ];

  if (d.lineItems.length === 0) {
    rows.push([
      d.vendor.name ?? '',
      d.vendor.taxId ?? '',
      d.invoice.invoiceNumber ?? '',
      d.invoice.invoiceDate ?? '',
      d.invoice.dueDate ?? '',
      d.invoice.currency ?? '',
      record.validation.statusLabel,
      '',
      '',
      '',
      '',
      '',
      d.subtotal !== null ? String(d.subtotal) : '',
      d.tax.rate !== null ? String(d.tax.rate) : '',
      d.tax.amount !== null ? String(d.tax.amount) : '',
      d.discount !== null ? String(d.discount) : '',
      d.grandTotal !== null ? String(d.grandTotal) : '',
    ]);
  } else {
    d.lineItems.forEach((item, idx) => {
      rows.push([
        d.vendor.name ?? '',
        d.vendor.taxId ?? '',
        d.invoice.invoiceNumber ?? '',
        d.invoice.invoiceDate ?? '',
        d.invoice.dueDate ?? '',
        d.invoice.currency ?? '',
        record.validation.statusLabel,
        String(idx + 1),
        item.description,
        item.quantity !== null ? String(item.quantity) : '',
        item.unitPrice !== null ? String(item.unitPrice) : '',
        item.amount !== null ? String(item.amount) : '',
        idx === 0 && d.subtotal !== null ? String(d.subtotal) : '',
        idx === 0 && d.tax.rate !== null ? String(d.tax.rate) : '',
        idx === 0 && d.tax.amount !== null ? String(d.tax.amount) : '',
        idx === 0 && d.discount !== null ? String(d.discount) : '',
        idx === 0 && d.grandTotal !== null ? String(d.grandTotal) : '',
      ]);
    });
  }

  const csvContent = rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
  triggerDownload(csvContent, `${getSafeBaseName(record)}.csv`, 'text/csv;charset=utf-8');
}

export function downloadHistoryCsv(records: InvoiceRecord[]) {
  const rows: string[][] = [
    [
      'Record ID',
      'File Name',
      'Vendor Name',
      'Invoice Number',
      'Invoice Date',
      'Due Date',
      'Currency',
      'Subtotal',
      'Tax Amount',
      'Discount',
      'Grand Total',
      'Confidence (%)',
      'Validation Status',
      'Issues Count',
      'Processed At',
    ],
    ...records.map((r) => [
      r.id,
      r.fileName,
      r.data.vendor.name ?? '',
      r.data.invoice.invoiceNumber ?? '',
      r.data.invoice.invoiceDate ?? '',
      r.data.invoice.dueDate ?? '',
      r.data.invoice.currency ?? '',
      r.data.subtotal !== null ? String(r.data.subtotal) : '',
      r.data.tax.amount !== null ? String(r.data.tax.amount) : '',
      r.data.discount !== null ? String(r.data.discount) : '',
      r.data.grandTotal !== null ? String(r.data.grandTotal) : '',
      String(Math.round(r.data.extractionConfidence * 100)),
      r.validation.statusLabel,
      String(r.validation.issues.length),
      r.createdAt,
    ]),
  ];

  const csvContent = rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
  triggerDownload(csvContent, 'invoice-extraction-history.csv', 'text/csv;charset=utf-8');
}
