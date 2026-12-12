import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  ExtractedInvoiceData,
  ExtractedInvoiceSchema,
  GeminiModelId,
} from '../src/shared/invoiceSchema';

const SYSTEM_INSTRUCTION = `You are an expert financial document parser specializing in invoice and receipt data extraction.

Your task is to extract structured fields from the provided invoice/receipt PDF, image, or text and return valid JSON matching the requested schema.

STRICT ACCURACY RULES:
1. NEVER invent, guess, or fabricate missing information. If a field is not present on the document, return null for that field and include its dot-path (e.g. "invoice.invoiceNumber", "invoice.dueDate", "tax.amount", "vendor.taxId") in "missingFields".
2. NEVER automatically fix or recalculate printed arithmetic errors. Extract the EXACT printed numbers from the document for each line item (quantity, unitPrice, amount), subtotal, tax amount, discount, and grandTotal — even if they do not add up mathematically.
3. For dates (invoiceDate, dueDate): convert valid dates to ISO 8601 YYYY-MM-DD format. If the printed date is clearly an invalid calendar date (such as "2026-02-30"), preserve the exact printed string so downstream validation can flag it.
4. For currency: return the 3-letter ISO 4217 currency code (e.g., "USD", "EUR", "GBP", "INR", "CAD"). Infer from currency symbols only when unambiguous (e.g. € -> EUR, £ -> GBP, ₹ -> INR, $ -> USD unless CAD/AUD is stated).
5. For discount: if a discount is shown, return it as a positive number (e.g. 120.00 for a -$120.00 discount). If no discount is listed on the invoice, return 0 or null.
6. Set extractionConfidence between 0.0 and 1.0 reflecting document legibility and certainty.
7. Generate sequential IDs ("li-1", "li-2", ...) for line items.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    vendor: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, nullable: true },
        address: { type: Type.STRING, nullable: true },
        taxId: { type: Type.STRING, nullable: true },
        email: { type: Type.STRING, nullable: true },
        phone: { type: Type.STRING, nullable: true },
      },
      required: ['name'],
    },
    invoice: {
      type: Type.OBJECT,
      properties: {
        invoiceNumber: { type: Type.STRING, nullable: true },
        invoiceDate: { type: Type.STRING, nullable: true },
        dueDate: { type: Type.STRING, nullable: true },
        currency: { type: Type.STRING, nullable: true },
        paymentTerms: { type: Type.STRING, nullable: true },
      },
      required: ['invoiceNumber', 'invoiceDate', 'dueDate', 'currency'],
    },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          description: { type: Type.STRING },
          quantity: { type: Type.NUMBER, nullable: true },
          unitPrice: { type: Type.NUMBER, nullable: true },
          amount: { type: Type.NUMBER, nullable: true },
        },
        required: ['id', 'description', 'quantity', 'unitPrice', 'amount'],
      },
    },
    tax: {
      type: Type.OBJECT,
      properties: {
        rate: { type: Type.NUMBER, nullable: true },
        amount: { type: Type.NUMBER, nullable: true },
        label: { type: Type.STRING, nullable: true },
      },
      required: ['rate', 'amount'],
    },
    subtotal: { type: Type.NUMBER, nullable: true },
    discount: { type: Type.NUMBER, nullable: true },
    grandTotal: { type: Type.NUMBER, nullable: true },
    extractionConfidence: { type: Type.NUMBER },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'vendor',
    'invoice',
    'lineItems',
    'tax',
    'subtotal',
    'discount',
    'grandTotal',
    'extractionConfidence',
    'missingFields',
  ],
};

export interface GeminiErrorDetails {
  httpStatus: number;
  quotaType: 'daily' | 'rate_limit' | 'auth' | 'transient' | 'unknown';
  model: string;
  retryAfterSeconds?: number;
  quotaId?: string;
  quotaMetric?: string;
  quotaLimit?: string;
  rawMessage?: string;
}

export class GeminiExtractionError extends Error {
  details: GeminiErrorDetails;

  constructor(message: string, details: GeminiErrorDetails) {
    super(message);
    this.name = 'GeminiExtractionError';
    this.details = details;
  }
}

export const ALLOWED_GEMINI_MODELS: ReadonlySet<GeminiModelId> = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

export function resolveModel(requested?: string): GeminiModelId {
  if (requested && ALLOWED_GEMINI_MODELS.has(requested as GeminiModelId)) {
    return requested as GeminiModelId;
  }
  return 'gemini-3.5-flash-lite';
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiExtractionError(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
      { httpStatus: 503, quotaType: 'auth', model: 'none' }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseRetryDelaySeconds(rawDelay: unknown): number | undefined {
  if (typeof rawDelay !== 'string') return undefined;
  const match = /^(\d+(?:\.\d+)?)s$/i.exec(rawDelay.trim());
  if (match) {
    return Math.ceil(Number(match[1]));
  }
  const num = Number(rawDelay);
  return Number.isFinite(num) && num > 0 ? Math.ceil(num) : undefined;
}

function formatDurationHuman(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`;
  if (seconds < 3600) {
    const mins = Math.ceil(seconds / 60);
    return `${mins} minute${mins === 1 ? '' : 's'}`;
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.ceil((seconds % 3600) / 60);
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs} hour${hrs === 1 ? '' : 's'}`;
}

export function inspectGeminiError(err: unknown, model: string): GeminiExtractionError {
  if (err instanceof GeminiExtractionError) return err;

  const errObj = err as {
    status?: number;
    message?: string;
    headers?: Record<string, string>;
  };
  const rawMessage = err instanceof Error ? err.message : String(err);
  let httpStatus = typeof errObj?.status === 'number' ? errObj.status : 500;
  let parsedMessage = rawMessage;
  let retryAfterSeconds: number | undefined;
  let quotaId: string | undefined;
  let quotaMetric: string | undefined;
  let quotaLimit: string | undefined;

  // Check Retry-After header if exposed on SDK error
  const headerRetry =
    errObj?.headers?.['retry-after'] || errObj?.headers?.['Retry-After'];
  if (headerRetry) {
    const parsedHeader = Number(headerRetry);
    if (Number.isFinite(parsedHeader) && parsedHeader > 0) {
      retryAfterSeconds = Math.ceil(parsedHeader);
    }
  }

  // Parse structured JSON payload inside GoogleGenAI ApiError message
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const payload = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          message?: string;
          status?: string;
          details?: Array<Record<string, unknown>>;
        };
      };
      if (payload.error) {
        if (typeof payload.error.code === 'number') {
          httpStatus = payload.error.code;
        }
        if (typeof payload.error.message === 'string') {
          parsedMessage = payload.error.message;
        }
        if (Array.isArray(payload.error.details)) {
          for (const detail of payload.error.details) {
            if (detail.retryDelay) {
              retryAfterSeconds =
                parseRetryDelaySeconds(detail.retryDelay) ?? retryAfterSeconds;
            }
            if (Array.isArray(detail.violations) && detail.violations[0]) {
              const v = detail.violations[0] as Record<string, unknown>;
              if (typeof v.quotaId === 'string') quotaId = v.quotaId;
              if (typeof v.quotaMetric === 'string') quotaMetric = v.quotaMetric;
              if (typeof v.quotaValue === 'string') quotaLimit = v.quotaValue;
            }
          }
        }
      }
    } catch {
      // Fall back to string inspection
    }
  }

  // Fallback regex for "Please retry in 3h50m..." or "retry in 24s"
  if (retryAfterSeconds === undefined) {
    const secMatch = /retry in\s+(\d+(?:\.\d+)?)s/i.exec(parsedMessage);
    if (secMatch) {
      retryAfterSeconds = Math.ceil(Number(secMatch[1]));
    }
  }

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('API key not valid')
  ) {
    return new GeminiExtractionError(
      'Gemini API key is invalid or unauthorized. Please check Settings > Secrets.',
      { httpStatus: httpStatus === 403 ? 403 : 401, quotaType: 'auth', model }
    );
  }

  const isRateOrQuota =
    httpStatus === 429 ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    rawMessage.includes('429');

  if (isRateOrQuota) {
    const isDaily =
      (quotaId && /perday/i.test(quotaId)) ||
      /requests per day/i.test(parsedMessage) ||
      (retryAfterSeconds !== undefined && retryAfterSeconds > 180);

    if (isDaily) {
      const resetHint = retryAfterSeconds
        ? ` Quota resets in approximately ${formatDurationHuman(retryAfterSeconds)}.`
        : ' Waiting a few seconds will not resolve this until the daily quota resets.';
      const limitHint = quotaLimit ? ` (limit: ${quotaLimit}/day)` : '';
      return new GeminiExtractionError(
        `Daily Gemini API quota exhausted for model "${model}"${limitHint}.${resetHint} You can switch to another model in Settings or use a billed API key.`,
        {
          httpStatus: 429,
          quotaType: 'daily',
          model,
          retryAfterSeconds,
          quotaId,
          quotaMetric,
          quotaLimit,
          rawMessage: parsedMessage,
        }
      );
    }

    const waitHint = retryAfterSeconds
      ? ` Retry after ${retryAfterSeconds}s.`
      : ' Please wait a few seconds before retrying.';
    return new GeminiExtractionError(
      `Gemini API rate limit reached for model "${model}".${waitHint}`,
      {
        httpStatus: 429,
        quotaType: 'rate_limit',
        model,
        retryAfterSeconds,
        quotaId,
        quotaMetric,
        quotaLimit,
        rawMessage: parsedMessage,
      }
    );
  }

  const isTransient =
    httpStatus === 503 ||
    httpStatus === 504 ||
    rawMessage.includes('UNAVAILABLE') ||
    rawMessage.includes('DEADLINE_EXCEEDED') ||
    rawMessage.includes('ECONNRESET');

  return new GeminiExtractionError(
    parsedMessage || 'Unexpected Gemini extraction error.',
    {
      httpStatus,
      quotaType: isTransient ? 'transient' : 'unknown',
      model,
      rawMessage: parsedMessage,
    }
  );
}

const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 5000;
const MAX_RETRY_WAIT_MS = 65000;

async function callWithRetry<T>(
  fn: () => Promise<T>,
  model: string
): Promise<T> {
  let lastErr: GeminiExtractionError | undefined;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const inspected = inspectGeminiError(err, model);
      lastErr = inspected;

      // Never retry daily quota exhaustion, auth failures, or non-transient 4xx errors
      if (
        inspected.details.quotaType === 'daily' ||
        inspected.details.quotaType === 'auth' ||
        inspected.details.quotaType === 'unknown'
      ) {
        throw inspected;
      }

      if (attempt === MAX_RETRIES) {
        throw inspected;
      }

      // Exponential backoff for HTTP 429 rate-limit & 503 transient errors,
      // respecting API retry-after / retryDelay when provided
      const expDelayMs =
        inspected.details.quotaType === 'rate_limit'
          ? BASE_BACKOFF_MS * Math.pow(2, attempt) // 5s, 10s, 20s
          : 1500 * Math.pow(2, attempt); // 1.5s, 3s, 6s

      const apiRetryMs = inspected.details.retryAfterSeconds
        ? inspected.details.retryAfterSeconds * 1000
        : 0;

      // If API asks to wait longer than our max safe request timeout, stop retrying
      if (apiRetryMs > MAX_RETRY_WAIT_MS) {
        throw inspected;
      }

      const waitMs = Math.min(MAX_RETRY_WAIT_MS, Math.max(expDelayMs, apiRetryMs));
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  throw lastErr;
}

export type ExtractionInput =
  | { kind: 'file'; buffer: Buffer; mimeType: string; fileName: string }
  | { kind: 'text'; text: string };

export async function extractInvoiceWithGemini(
  input: ExtractionInput,
  requestedModel?: string
): Promise<{ data: ExtractedInvoiceData; latencyMs: number; model: GeminiModelId }> {
  const model = resolveModel(requestedModel);
  const ai = getClient();
  const startTime = Date.now();

  const promptText =
    input.kind === 'text'
      ? `Extract all invoice/receipt fields from the following raw invoice text. Return null for any field not present.\n\n---\n${input.text}\n---`
      : `Extract all invoice/receipt fields from this attached document (${input.fileName}). Return null for any field not present and preserve exact printed numeric amounts without altering arithmetic mismatches.`;

  const contents =
    input.kind === 'text'
      ? promptText
      : {
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.buffer.toString('base64'),
              },
            },
            { text: promptText },
          ],
        };

  const response = await callWithRetry(
    () =>
      ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      }),
    model
  );

  const rawJsonText = (response.text ?? '').trim();
  if (!rawJsonText) {
    throw new Error('Gemini returned an empty response for this document.');
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJsonText);
  } catch {
    throw new Error('Gemini response was not valid JSON. Please try again.');
  }

  // Normalize missing optional arrays/ids cleanly before Zod validation
  if (parsedRaw && typeof parsedRaw === 'object') {
    const obj = parsedRaw as Record<string, unknown>;
    if (!Array.isArray(obj.missingFields)) obj.missingFields = [];
    if (Array.isArray(obj.lineItems)) {
      obj.lineItems = obj.lineItems.map((item, idx) => {
        if (item && typeof item === 'object') {
          const row = item as Record<string, unknown>;
          return {
            ...row,
            id: typeof row.id === 'string' && row.id ? row.id : `li-${idx + 1}`,
            description: typeof row.description === 'string' ? row.description : '',
          };
        }
        return item;
      });
    }
    if (typeof obj.extractionConfidence !== 'number' || Number.isNaN(obj.extractionConfidence)) {
      obj.extractionConfidence = 0.85;
    } else {
      obj.extractionConfidence = Math.max(0, Math.min(1, obj.extractionConfidence));
    }
  }

  const zodResult = ExtractedInvoiceSchema.safeParse(parsedRaw);
  if (!zodResult.success) {
    const firstIssue = zodResult.error.issues[0];
    throw new Error(
      `Extracted JSON failed schema validation (${firstIssue?.path.join('.')}: ${firstIssue?.message}).`
    );
  }

  return {
    data: zodResult.data,
    latencyMs: Date.now() - startTime,
    model,
  };
}
