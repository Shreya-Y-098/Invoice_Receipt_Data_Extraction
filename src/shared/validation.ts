import {
  ExtractedInvoiceData,
  ValidationIssue,
  ValidationResult,
} from './invoiceSchema';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isValidCalendarDate(dateStr: string | null | undefined): boolean {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  if (!trimmed) return false;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const utc = new Date(Date.UTC(year, month - 1, day));
    return (
      utc.getUTCFullYear() === year &&
      utc.getUTCMonth() === month - 1 &&
      utc.getUTCDate() === day
    );
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return false;
  const d = new Date(parsed);
  const y = d.getUTCFullYear();
  return y >= 1990 && y <= 2100;
}

function toTimestamp(dateStr: string | null | undefined): number | null {
  if (!isValidCalendarDate(dateStr)) return null;
  const ts = Date.parse(dateStr!.trim());
  return Number.isNaN(ts) ? null : ts;
}

export function validateInvoiceData(
  data: ExtractedInvoiceData,
  options?: { tolerance?: number; confidenceThreshold?: number }
): ValidationResult {
  const tolerance = options?.tolerance ?? 0.02;
  const confidenceThreshold = options?.confidenceThreshold ?? 0.75;
  const issues: ValidationIssue[] = [];

  // 1. Required fields check
  const requiredChecks: Array<{ path: string; label: string; present: boolean }> = [
    {
      path: 'vendor.name',
      label: 'Vendor name',
      present: Boolean(data.vendor.name && data.vendor.name.trim().length > 0),
    },
    {
      path: 'invoice.invoiceNumber',
      label: 'Invoice number',
      present: Boolean(data.invoice.invoiceNumber && data.invoice.invoiceNumber.trim().length > 0),
    },
    {
      path: 'invoice.invoiceDate',
      label: 'Invoice date',
      present: Boolean(data.invoice.invoiceDate && data.invoice.invoiceDate.trim().length > 0),
    },
    {
      path: 'invoice.currency',
      label: 'Currency',
      present: Boolean(data.invoice.currency && data.invoice.currency.trim().length > 0),
    },
    {
      path: 'lineItems',
      label: 'Line items',
      present: data.lineItems.length > 0,
    },
    {
      path: 'subtotal',
      label: 'Subtotal',
      present: data.subtotal !== null && !Number.isNaN(data.subtotal),
    },
    {
      path: 'grandTotal',
      label: 'Grand total',
      present: data.grandTotal !== null && !Number.isNaN(data.grandTotal),
    },
  ];

  for (const check of requiredChecks) {
    if (!check.present) {
      issues.push({
        id: `missing-${check.path}`,
        severity: 'warning',
        rule: 'missing_required_field',
        field: check.path,
        message: `Missing required field: ${check.label}.`,
      });
    }
  }

  // 2. Date validation
  if (data.invoice.invoiceDate && !isValidCalendarDate(data.invoice.invoiceDate)) {
    issues.push({
      id: 'invalid-invoice-date',
      severity: 'warning',
      rule: 'invalid_date',
      field: 'invoice.invoiceDate',
      message: `Invoice date "${data.invoice.invoiceDate}" is not a valid calendar date.`,
    });
  }

  if (data.invoice.dueDate && !isValidCalendarDate(data.invoice.dueDate)) {
    issues.push({
      id: 'invalid-due-date',
      severity: 'warning',
      rule: 'invalid_date',
      field: 'invoice.dueDate',
      message: `Due date "${data.invoice.dueDate}" is not a valid calendar date.`,
    });
  }

  const invTs = toTimestamp(data.invoice.invoiceDate);
  const dueTs = toTimestamp(data.invoice.dueDate);
  if (invTs !== null && dueTs !== null && dueTs < invTs) {
    issues.push({
      id: 'due-before-invoice',
      severity: 'warning',
      rule: 'date_order',
      field: 'invoice.dueDate',
      message: `Due date (${data.invoice.dueDate}) is earlier than invoice date (${data.invoice.invoiceDate}).`,
    });
  }

  // 3. Line item math: quantity * unitPrice === amount
  let lineItemsSumAccumulator = 0;
  let hasAnyItemAmount = false;

  data.lineItems.forEach((item, index) => {
    if (!item.description || item.description.trim().length === 0) {
      issues.push({
        id: `item-desc-${item.id}`,
        severity: 'warning',
        rule: 'missing_required_field',
        field: `lineItems[${index}].description`,
        message: `Line item #${index + 1} is missing a description.`,
      });
    }

    if (item.amount !== null && !Number.isNaN(item.amount)) {
      lineItemsSumAccumulator += item.amount;
      hasAnyItemAmount = true;
    } else if (item.quantity !== null && item.unitPrice !== null) {
      lineItemsSumAccumulator += item.quantity * item.unitPrice;
      hasAnyItemAmount = true;
    }

    if (
      item.quantity !== null &&
      item.unitPrice !== null &&
      item.amount !== null &&
      !Number.isNaN(item.quantity) &&
      !Number.isNaN(item.unitPrice) &&
      !Number.isNaN(item.amount)
    ) {
      const expectedItemAmount = round2(item.quantity * item.unitPrice);
      const diff = Math.abs(expectedItemAmount - item.amount);
      if (diff > tolerance) {
        issues.push({
          id: `item-math-${item.id}`,
          severity: 'mismatch',
          rule: 'line_item_math',
          field: `lineItems[${index}].amount`,
          message: `Line item "${item.description || `#${index + 1}`}" math mismatch (${item.quantity} × ${item.unitPrice.toFixed(2)} = ${expectedItemAmount.toFixed(2)}, extracted ${item.amount.toFixed(2)}).`,
          expectedAmount: expectedItemAmount,
          extractedAmount: item.amount,
        });
      }
    } else if (item.amount === null) {
      issues.push({
        id: `item-amount-missing-${item.id}`,
        severity: 'warning',
        rule: 'missing_required_field',
        field: `lineItems[${index}].amount`,
        message: `Line item "${item.description || `#${index + 1}`}" is missing an item amount.`,
      });
    }
  });

  const lineItemsSum = hasAnyItemAmount ? round2(lineItemsSumAccumulator) : null;

  // 4. Sum of line items against subtotal
  if (lineItemsSum !== null && data.subtotal !== null && !Number.isNaN(data.subtotal)) {
    const diff = Math.abs(lineItemsSum - data.subtotal);
    if (diff > tolerance) {
      issues.push({
        id: 'subtotal-sum-mismatch',
        severity: 'mismatch',
        rule: 'subtotal_sum',
        field: 'subtotal',
        message: `Sum of line items (${lineItemsSum.toFixed(2)}) does not match extracted subtotal (${data.subtotal.toFixed(2)}).`,
        expectedAmount: lineItemsSum,
        extractedAmount: data.subtotal,
      });
    }
  }

  const taxAmount = data.tax.amount !== null && !Number.isNaN(data.tax.amount) ? data.tax.amount : 0;
  const discountAmount =
    data.discount !== null && !Number.isNaN(data.discount) ? data.discount : 0;

  // 5. Subtotal + tax - discount against grand total
  const expectedGrandTotalFromSubtotal =
    data.subtotal !== null && !Number.isNaN(data.subtotal)
      ? round2(data.subtotal + taxAmount - discountAmount)
      : null;

  if (
    expectedGrandTotalFromSubtotal !== null &&
    data.grandTotal !== null &&
    !Number.isNaN(data.grandTotal)
  ) {
    const diff = Math.abs(expectedGrandTotalFromSubtotal - data.grandTotal);
    if (diff > tolerance) {
      issues.push({
        id: 'subtotal-tax-discount-mismatch',
        severity: 'mismatch',
        rule: 'subtotal_tax_discount_total',
        field: 'grandTotal',
        message: `Subtotal (${data.subtotal!.toFixed(2)}) + Tax (${taxAmount.toFixed(2)}) − Discount (${discountAmount.toFixed(2)}) = ${expectedGrandTotalFromSubtotal.toFixed(2)}, which differs from extracted Grand Total (${data.grandTotal.toFixed(2)}).`,
        expectedAmount: expectedGrandTotalFromSubtotal,
        extractedAmount: data.grandTotal,
      });
    }
  }

  // 6. Extracted grand total against calculated total from line items
  const calculatedGrandTotalFromItems =
    lineItemsSum !== null ? round2(lineItemsSum + taxAmount - discountAmount) : null;

  if (
    calculatedGrandTotalFromItems !== null &&
    data.grandTotal !== null &&
    !Number.isNaN(data.grandTotal)
  ) {
    const diff = Math.abs(calculatedGrandTotalFromItems - data.grandTotal);
    if (diff > tolerance) {
      issues.push({
        id: 'extracted-vs-calculated-total',
        severity: 'mismatch',
        rule: 'extracted_vs_calculated_total',
        field: 'grandTotal',
        message: `Calculated total from line items (${calculatedGrandTotalFromItems.toFixed(2)}) does not match extracted Grand Total (${data.grandTotal.toFixed(2)}).`,
        expectedAmount: calculatedGrandTotalFromItems,
        extractedAmount: data.grandTotal,
      });
    }
  }

  // 7. Tax missing check (explicit 0 is valid; null means tax info was absent)
  if (data.tax.amount === null || Number.isNaN(data.tax.amount)) {
    issues.push({
      id: 'missing-tax-amount',
      severity: 'warning',
      rule: 'missing_required_field',
      field: 'tax.amount',
      message: 'Tax amount is not specified on the document (null).',
    });
  }

  // 8. Extraction confidence check
  if (data.extractionConfidence < confidenceThreshold) {
    issues.push({
      id: 'low-confidence',
      severity: 'warning',
      rule: 'low_confidence',
      field: 'extractionConfidence',
      message: `Extraction confidence is ${Math.round(data.extractionConfidence * 100)}%, below the ${Math.round(confidenceThreshold * 100)}% review threshold.`,
    });
  }

  const hasMismatch = issues.some((i) => i.severity === 'mismatch');
  const hasWarning = issues.some((i) => i.severity === 'warning');

  let status: ValidationResult['status'] = 'valid';
  let statusLabel: ValidationResult['statusLabel'] = 'Valid Invoice';

  if (hasMismatch) {
    status = 'mismatch';
    statusLabel = 'Total Mismatch';
  } else if (hasWarning) {
    status = 'warning';
    statusLabel = 'Missing or Uncertain Information';
  }

  return {
    status,
    statusLabel,
    issues,
    computed: {
      lineItemsSum,
      expectedGrandTotalFromSubtotal,
      calculatedGrandTotalFromItems,
    },
  };
}
