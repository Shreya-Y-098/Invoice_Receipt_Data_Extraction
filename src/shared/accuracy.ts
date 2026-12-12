import { ExtractedInvoiceData } from './invoiceSchema';

export interface FieldComparison {
  field: 'vendor' | 'invoiceNumber' | 'date' | 'lineItems' | 'tax' | 'total';
  label: string;
  score: number; // 0 to 1
  matched: boolean;
  expected: string;
  extracted: string;
}

export interface InvoiceAccuracyResult {
  sampleId: string;
  sampleTitle: string;
  overallAccuracy: number; // 0 to 1
  fields: FieldComparison[];
  latencyMs?: number;
}

export interface AggregateAccuracyReport {
  totalTested: number;
  overallAccuracy: number;
  byField: Array<{
    field: FieldComparison['field'];
    label: string;
    accuracy: number;
    passedCount: number;
    totalCount: number;
  }>;
  results: InvoiceAccuracyResult[];
  executedAt: string;
}

function normalizeText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCode(value: string | null | undefined): string {
  if (!value) return '';
  return value.toLowerCase().replace(/\s+/g, '').trim();
}

function numbersMatch(a: number | null | undefined, b: number | null | undefined, tol = 0.02): boolean {
  if (a === null || a === undefined) {
    return b === null || b === undefined;
  }
  if (b === null || b === undefined) return false;
  return Math.abs(a - b) <= tol;
}

function tokenOverlap(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const tokensA = new Set(na.split(' '));
  const tokensB = new Set(nb.split(' '));
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  return (2 * intersection) / (tokensA.size + tokensB.size);
}

export function compareInvoiceToGroundTruth(
  sampleId: string,
  sampleTitle: string,
  extracted: ExtractedInvoiceData,
  groundTruth: ExtractedInvoiceData,
  latencyMs?: number
): InvoiceAccuracyResult {
  // 1. Vendor
  const expVendor = normalizeText(groundTruth.vendor.name);
  const extVendor = normalizeText(extracted.vendor.name);
  const vendorScore =
    expVendor === extVendor ? 1 : tokenOverlap(expVendor, extVendor) >= 0.8 ? 1 : 0;

  // 2. Invoice Number
  const expInvNo = normalizeCode(groundTruth.invoice.invoiceNumber);
  const extInvNo = normalizeCode(extracted.invoice.invoiceNumber);
  const invNoMatch = expInvNo === extInvNo;

  // 3. Date
  const expDate = (groundTruth.invoice.invoiceDate ?? '').trim();
  const extDate = (extracted.invoice.invoiceDate ?? '').trim();
  const dateMatch = expDate === extDate;

  // 4. Line items
  let lineItemsScore = 0;
  const expItems = groundTruth.lineItems;
  const extItems = extracted.lineItems;
  if (expItems.length === 0 && extItems.length === 0) {
    lineItemsScore = 1;
  } else if (expItems.length > 0 && extItems.length > 0) {
    const maxLen = Math.max(expItems.length, extItems.length);
    let itemScoreSum = 0;
    for (let i = 0; i < expItems.length; i++) {
      const exp = expItems[i];
      // Find best matching extracted item by description similarity
      let bestScore = 0;
      for (const ext of extItems) {
        const descSim = tokenOverlap(exp.description, ext.description);
        const qtyMatch = numbersMatch(exp.quantity, ext.quantity, 0.01) ? 1 : 0;
        const unitMatch = numbersMatch(exp.unitPrice, ext.unitPrice, 0.02) ? 1 : 0;
        const amtMatch = numbersMatch(exp.amount, ext.amount, 0.02) ? 1 : 0;
        const combined = descSim * 0.4 + qtyMatch * 0.2 + unitMatch * 0.2 + amtMatch * 0.2;
        if (combined > bestScore) bestScore = combined;
      }
      itemScoreSum += bestScore;
    }
    lineItemsScore = Math.min(1, itemScoreSum / maxLen);
  }

  // 5. Tax
  const taxMatch = numbersMatch(groundTruth.tax.amount, extracted.tax.amount, 0.02);

  // 6. Total
  const totalMatch = numbersMatch(groundTruth.grandTotal, extracted.grandTotal, 0.02);

  const fields: FieldComparison[] = [
    {
      field: 'vendor',
      label: 'Vendor',
      score: vendorScore,
      matched: vendorScore === 1,
      expected: groundTruth.vendor.name ?? 'null',
      extracted: extracted.vendor.name ?? 'null',
    },
    {
      field: 'invoiceNumber',
      label: 'Invoice Number',
      score: invNoMatch ? 1 : 0,
      matched: invNoMatch,
      expected: groundTruth.invoice.invoiceNumber ?? 'null',
      extracted: extracted.invoice.invoiceNumber ?? 'null',
    },
    {
      field: 'date',
      label: 'Invoice Date',
      score: dateMatch ? 1 : 0,
      matched: dateMatch,
      expected: groundTruth.invoice.invoiceDate ?? 'null',
      extracted: extracted.invoice.invoiceDate ?? 'null',
    },
    {
      field: 'lineItems',
      label: 'Line Items',
      score: Math.round(lineItemsScore * 100) / 100,
      matched: lineItemsScore >= 0.85,
      expected: `${expItems.length} item(s)`,
      extracted: `${extItems.length} item(s)`,
    },
    {
      field: 'tax',
      label: 'Tax Amount',
      score: taxMatch ? 1 : 0,
      matched: taxMatch,
      expected: groundTruth.tax.amount !== null ? String(groundTruth.tax.amount) : 'null',
      extracted: extracted.tax.amount !== null ? String(extracted.tax.amount) : 'null',
    },
    {
      field: 'total',
      label: 'Grand Total',
      score: totalMatch ? 1 : 0,
      matched: totalMatch,
      expected: groundTruth.grandTotal !== null ? String(groundTruth.grandTotal) : 'null',
      extracted: extracted.grandTotal !== null ? String(extracted.grandTotal) : 'null',
    },
  ];

  const overallAccuracy =
    fields.reduce((sum, f) => sum + f.score, 0) / fields.length;

  return {
    sampleId,
    sampleTitle,
    overallAccuracy,
    fields,
    latencyMs,
  };
}

export function buildAggregateAccuracyReport(
  results: InvoiceAccuracyResult[]
): AggregateAccuracyReport {
  const fieldDefs: Array<{ field: FieldComparison['field']; label: string }> = [
    { field: 'vendor', label: 'Vendor' },
    { field: 'invoiceNumber', label: 'Invoice Number' },
    { field: 'date', label: 'Invoice Date' },
    { field: 'lineItems', label: 'Line Items' },
    { field: 'tax', label: 'Tax Amount' },
    { field: 'total', label: 'Grand Total' },
  ];

  const byField = fieldDefs.map(({ field, label }) => {
    if (results.length === 0) {
      return { field, label, accuracy: 0, passedCount: 0, totalCount: 0 };
    }
    let scoreSum = 0;
    let passedCount = 0;
    for (const r of results) {
      const f = r.fields.find((item) => item.field === field);
      if (f) {
        scoreSum += f.score;
        if (f.matched) passedCount++;
      }
    }
    return {
      field,
      label,
      accuracy: scoreSum / results.length,
      passedCount,
      totalCount: results.length,
    };
  });

  const overallAccuracy =
    results.length > 0
      ? results.reduce((sum, r) => sum + r.overallAccuracy, 0) / results.length
      : 0;

  return {
    totalTested: results.length,
    overallAccuracy,
    byField,
    results,
    executedAt: new Date().toISOString(),
  };
}
