import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  extractInvoiceWithGemini,
  GeminiExtractionError,
  resolveModel,
} from './server/geminiExtractor';
import { validateInvoiceData } from './src/shared/validation';
import { ExtractedInvoiceSchema } from './src/shared/invoiceSchema';
import { compareInvoiceToGroundTruth } from './src/shared/accuracy';
import {
  SAMPLE_INVOICES,
  getSampleById,
  formatSampleAsPlainText,
} from './server/samples/sampleData';
import { generateSamplePdfBuffer } from './server/samples/pdfGenerator';
import { generateSamplePngBuffer } from './server/samples/pngGenerator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Unsupported file type "${file.mimetype}". Allowed formats: PDF, JPG, JPEG, PNG.`
        )
      );
    }
  },
});

function normalizeErrorResponse(err: unknown): {
  status: number;
  message: string;
  errorDetails?: GeminiExtractionError['details'];
} {
  if (err instanceof GeminiExtractionError) {
    return {
      status: err.details.httpStatus || 500,
      message: err.message,
      errorDetails: err.details,
    };
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('Unsupported file type') || raw.includes('File too large')) {
    return { status: 400, message: raw };
  }
  return { status: 500, message: raw || 'Unexpected extraction error.' };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    const key = process.env.GEMINI_API_KEY;
    res.json({
      ok: true,
      hasApiKey: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
      defaultModel: resolveModel(),
    });
  });

  // List all 15 synthetic samples
  app.get('/api/samples', (_req: Request, res: Response) => {
    const list = SAMPLE_INVOICES.map((s) => ({
      id: s.id,
      title: s.title,
      category: s.category,
      format: s.format,
      layoutName: s.layoutName,
      description: s.description,
      expectedStatus: s.expectedStatus,
      groundTruth: s.groundTruth,
      rawText: formatSampleAsPlainText(s),
    }));
    res.json({ samples: list });
  });

  // Stream generated PDF or PNG file for a sample invoice
  app.get('/api/samples/:id/file', async (req: Request, res: Response) => {
    try {
      const sampleId = String(req.params.id);
      const sample = getSampleById(sampleId);
      if (!sample) {
        res.status(404).json({ error: 'Sample invoice not found.' });
        return;
      }

      const isDownload = req.query.download === '1';
      if (sample.format === 'pdf') {
        const pdfBuf = await generateSamplePdfBuffer(sample);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `${isDownload ? 'attachment' : 'inline'}; filename="${sample.id}.pdf"`
        );
        res.send(pdfBuf);
      } else {
        const pngBuf = generateSamplePngBuffer(sample);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader(
          'Content-Disposition',
          `${isDownload ? 'attachment' : 'inline'}; filename="${sample.id}.png"`
        );
        res.send(pngBuf);
      }
    } catch (err) {
      const { status, message, errorDetails } = normalizeErrorResponse(err);
      res.status(status).json({ error: message, errorDetails });
    }
  });

  // Run real Gemini extraction on a sample invoice and compare with ground truth
  app.post('/api/samples/:id/extract', async (req: Request, res: Response) => {
    try {
      const sampleId = String(req.params.id);
      const sample = getSampleById(sampleId);
      if (!sample) {
        res.status(404).json({ error: 'Sample invoice not found.' });
        return;
      }

      const buffer =
        sample.format === 'pdf'
          ? await generateSamplePdfBuffer(sample)
          : generateSamplePngBuffer(sample);
      const mimeType = sample.format === 'pdf' ? 'application/pdf' : 'image/png';
      const requestedModel =
        typeof req.body?.geminiModel === 'string' ? req.body.geminiModel : undefined;

      const { data, latencyMs, model } = await extractInvoiceWithGemini(
        {
          kind: 'file',
          buffer,
          mimeType,
          fileName: `${sample.id}.${sample.format}`,
        },
        requestedModel
      );

      const tolerance =
        typeof req.body?.roundingTolerance === 'number'
          ? req.body.roundingTolerance
          : 0.02;
      const confidenceThreshold =
        typeof req.body?.confidenceThreshold === 'number'
          ? req.body.confidenceThreshold
          : 0.75;

      const validation = validateInvoiceData(data, { tolerance, confidenceThreshold });
      const comparison = compareInvoiceToGroundTruth(
        sample.id,
        sample.title,
        data,
        sample.groundTruth,
        latencyMs
      );

      res.json({
        sampleId: sample.id,
        fileName: `${sample.id}.${sample.format}`,
        fileType: sample.format === 'pdf' ? 'pdf' : 'image',
        model,
        data,
        validation,
        comparison,
        latencyMs,
      });
    } catch (err) {
      const { status, message, errorDetails } = normalizeErrorResponse(err);
      if (errorDetails?.retryAfterSeconds) {
        res.setHeader('Retry-After', String(errorDetails.retryAfterSeconds));
      }
      res.status(status).json({ error: message, errorDetails });
    }
  });

  // Extract uploaded file (multipart) or pasted text (JSON)
  app.post(
    '/api/extract',
    (req: Request, res: Response, next: NextFunction) => {
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('multipart/form-data')) {
        upload.single('file')(req, res, (err: unknown) => {
          if (err) {
            if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
              res.status(400).json({ error: 'File exceeds the 10 MB size limit.' });
              return;
            }
            const msg = err instanceof Error ? err.message : 'File upload error.';
            res.status(400).json({ error: msg });
            return;
          }
          next();
        });
      } else {
        next();
      }
    },
    async (req: Request, res: Response) => {
      try {
        const tolerance = Number(req.body?.roundingTolerance) || 0.02;
        const confidenceThreshold = Number(req.body?.confidenceThreshold) || 0.75;
        const requestedModel =
          typeof req.body?.geminiModel === 'string' ? req.body.geminiModel : undefined;

        if (req.file) {
          const normalizedMime =
            req.file.mimetype.toLowerCase() === 'image/jpg'
              ? 'image/jpeg'
              : req.file.mimetype.toLowerCase();
          const cleanFileName = req.file.originalname.replace(
            /(\.(pdf|png|jpe?g))+$/i,
            (m) => {
              const first = /\.(pdf|png|jpe?g)/i.exec(m);
              return first ? first[0].toLowerCase() : m;
            }
          );

          const { data, latencyMs, model } = await extractInvoiceWithGemini(
            {
              kind: 'file',
              buffer: req.file.buffer,
              mimeType: normalizedMime,
              fileName: cleanFileName,
            },
            requestedModel
          );

          const validation = validateInvoiceData(data, {
            tolerance,
            confidenceThreshold,
          });

          res.json({
            fileName: cleanFileName,
            fileType: normalizedMime === 'application/pdf' ? 'pdf' : 'image',
            model,
            data,
            validation,
            latencyMs,
          });
          return;
        }

        const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
        if (!rawText) {
          res.status(400).json({
            error: 'Please upload a PDF/image file or provide invoice text to extract.',
          });
          return;
        }
        if (rawText.length > 100000) {
          res.status(400).json({
            error: 'Pasted invoice text exceeds the 100,000 character limit.',
          });
          return;
        }

        const { data, latencyMs, model } = await extractInvoiceWithGemini(
          {
            kind: 'text',
            text: rawText,
          },
          requestedModel
        );

        const validation = validateInvoiceData(data, {
          tolerance,
          confidenceThreshold,
        });

        res.json({
          fileName:
            typeof req.body?.fileName === 'string' && req.body.fileName.trim()
              ? req.body.fileName.trim()
              : 'pasted-invoice.txt',
          fileType: 'text',
          model,
          data,
          validation,
          latencyMs,
        });
      } catch (err) {
        const { status, message, errorDetails } = normalizeErrorResponse(err);
        if (errorDetails?.retryAfterSeconds) {
          res.setHeader('Retry-After', String(errorDetails.retryAfterSeconds));
        }
        res.status(status).json({ error: message, errorDetails });
      }
    }
  );

  // Re-validate edited invoice JSON on server
  app.post('/api/validate', (req: Request, res: Response) => {
    const parsed = ExtractedInvoiceSchema.safeParse(req.body?.data);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid invoice payload.',
        details: parsed.error.issues,
      });
      return;
    }

    const tolerance =
      typeof req.body?.roundingTolerance === 'number'
        ? req.body.roundingTolerance
        : 0.02;
    const confidenceThreshold =
      typeof req.body?.confidenceThreshold === 'number'
        ? req.body.confidenceThreshold
        : 0.75;

    const validation = validateInvoiceData(parsed.data, {
      tolerance,
      confidenceThreshold,
    });
    res.json({ data: parsed.data, validation });
  });

  // Frontend serving (Vite dev middleware or built dist/)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Invoice & Receipt Extraction server listening on http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
