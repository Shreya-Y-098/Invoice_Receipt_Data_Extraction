import { z } from 'zod';

export const VendorDetailsSchema = z.object({
  name: z.string().nullable(),
  address: z.string().nullable().optional(),
  taxId: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
});

export const InvoiceDetailsSchema = z.object({
  invoiceNumber: z.string().nullable(),
  invoiceDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  currency: z.string().nullable(),
  paymentTerms: z.string().nullable().optional(),
});

export const LineItemSchema = z.object({
  id: z.string(),
  description: z.string(),
  quantity: z.number().nullable(),
  unitPrice: z.number().nullable(),
  amount: z.number().nullable(),
});

export const TaxDetailsSchema = z.object({
  rate: z.number().nullable(),
  amount: z.number().nullable(),
  label: z.string().nullable().optional(),
});

export const ExtractedInvoiceSchema = z.object({
  vendor: VendorDetailsSchema,
  invoice: InvoiceDetailsSchema,
  lineItems: z.array(LineItemSchema),
  tax: TaxDetailsSchema,
  subtotal: z.number().nullable(),
  discount: z.number().nullable(),
  grandTotal: z.number().nullable(),
  extractionConfidence: z.number().min(0).max(1),
  missingFields: z.array(z.string()),
});

export type VendorDetails = z.infer<typeof VendorDetailsSchema>;
export type InvoiceDetails = z.infer<typeof InvoiceDetailsSchema>;
export type LineItem = z.infer<typeof LineItemSchema>;
export type TaxDetails = z.infer<typeof TaxDetailsSchema>;
export type ExtractedInvoiceData = z.infer<typeof ExtractedInvoiceSchema>;

export type ValidationStatus = 'valid' | 'mismatch' | 'warning';

export type ValidationRuleId =
  | 'missing_required_field'
  | 'invalid_date'
  | 'date_order'
  | 'line_item_math'
  | 'subtotal_sum'
  | 'subtotal_tax_discount_total'
  | 'extracted_vs_calculated_total'
  | 'low_confidence';

export interface ValidationIssue {
  id: string;
  severity: 'mismatch' | 'warning';
  rule: ValidationRuleId;
  field: string;
  message: string;
  expectedAmount?: number;
  extractedAmount?: number;
}

export interface ValidationResult {
  status: ValidationStatus;
  statusLabel: 'Valid Invoice' | 'Total Mismatch' | 'Missing or Uncertain Information';
  issues: ValidationIssue[];
  computed: {
    lineItemsSum: number | null;
    expectedGrandTotalFromSubtotal: number | null;
    calculatedGrandTotalFromItems: number | null;
  };
}

export interface InvoiceRecord {
  id: string;
  fileName: string;
  fileType: 'pdf' | 'image' | 'text';
  sourcePreviewUrl?: string;
  rawText?: string;
  sampleId?: string;
  createdAt: string;
  updatedAt: string;
  data: ExtractedInvoiceData;
  validation: ValidationResult;
}

export interface SampleInvoiceMeta {
  id: string;
  title: string;
  category:
    | 'normal'
    | 'scanned'
    | 'missing_fields'
    | 'tax_rate'
    | 'discount'
    | 'incorrect_total';
  format: 'pdf' | 'png';
  layoutName: string;
  description: string;
  expectedStatus: ValidationStatus;
  groundTruth: ExtractedInvoiceData;
}

export type GeminiModelId = 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';

export interface AppSettings {
  roundingTolerance: number;
  confidenceThreshold: number;
  defaultCurrency: string;
  autoValidateOnEdit: boolean;
  geminiModel: GeminiModelId;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  roundingTolerance: 0.02,
  confidenceThreshold: 0.75,
  defaultCurrency: 'USD',
  autoValidateOnEdit: true,
  geminiModel: 'gemini-3.5-flash-lite',
};
