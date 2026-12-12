import zlib from 'zlib';
import { SampleInvoiceDefinition } from './sampleData';

// Minimal 5x7 crisp bitmap font for ASCII 32..126
const FONT_5X7: Record<string, number[]> = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '"': [10, 10, 10, 0, 0, 0, 0],
  '#': [10, 31, 10, 10, 31, 10, 0],
  '$': [4, 15, 20, 14, 5, 30, 4],
  '%': [24, 25, 2, 4, 8, 19, 3],
  '&': [12, 18, 20, 8, 21, 18, 13],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '*': [0, 4, 21, 14, 21, 4, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  ',': [0, 0, 0, 0, 4, 4, 8],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8],
  '<': [2, 4, 8, 16, 8, 4, 2],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '>': [8, 4, 2, 1, 2, 4, 8],
  '?': [14, 17, 1, 2, 4, 0, 4],
  '@': [14, 17, 23, 21, 23, 16, 14],
  'A': [14, 17, 17, 31, 17, 17, 17],
  'B': [30, 17, 17, 30, 17, 17, 30],
  'C': [14, 17, 16, 16, 16, 17, 14],
  'D': [28, 18, 17, 17, 17, 18, 28],
  'E': [31, 16, 16, 30, 16, 16, 31],
  'F': [31, 16, 16, 30, 16, 16, 16],
  'G': [14, 17, 16, 23, 17, 17, 15],
  'H': [17, 17, 17, 31, 17, 17, 17],
  'I': [14, 4, 4, 4, 4, 4, 14],
  'J': [7, 2, 2, 2, 2, 18, 12],
  'K': [17, 18, 20, 24, 20, 18, 17],
  'L': [16, 16, 16, 16, 16, 16, 31],
  'M': [17, 27, 21, 21, 17, 17, 17],
  'N': [17, 25, 21, 19, 17, 17, 17],
  'O': [14, 17, 17, 17, 17, 17, 14],
  'P': [30, 17, 17, 30, 16, 16, 16],
  'Q': [14, 17, 17, 17, 21, 18, 13],
  'R': [30, 17, 17, 30, 20, 18, 17],
  'S': [15, 16, 16, 14, 1, 1, 30],
  'T': [31, 4, 4, 4, 4, 4, 4],
  'U': [17, 17, 17, 17, 17, 17, 14],
  'V': [17, 17, 17, 17, 17, 10, 4],
  'W': [17, 17, 17, 21, 21, 27, 17],
  'X': [17, 17, 10, 4, 10, 17, 17],
  'Y': [17, 17, 10, 4, 4, 4, 4],
  'Z': [31, 1, 2, 4, 8, 16, 31],
  '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14],
  '_': [0, 0, 0, 0, 0, 0, 31],
  'a': [0, 0, 14, 1, 15, 17, 15],
  'b': [16, 16, 30, 17, 17, 17, 30],
  'c': [0, 0, 14, 17, 16, 17, 14],
  'd': [1, 1, 15, 17, 17, 17, 15],
  'e': [0, 0, 14, 17, 31, 16, 14],
  'f': [6, 9, 8, 28, 8, 8, 8],
  'g': [0, 0, 15, 17, 15, 1, 14],
  'h': [16, 16, 30, 17, 17, 17, 17],
  'i': [4, 0, 12, 4, 4, 4, 14],
  'j': [2, 0, 6, 2, 2, 18, 12],
  'k': [16, 16, 18, 20, 24, 20, 18],
  'l': [12, 4, 4, 4, 4, 4, 14],
  'm': [0, 0, 26, 21, 21, 21, 17],
  'n': [0, 0, 30, 17, 17, 17, 17],
  'o': [0, 0, 14, 17, 17, 17, 14],
  'p': [0, 0, 30, 17, 17, 30, 16],
  'q': [0, 0, 15, 17, 17, 15, 1],
  'r': [0, 0, 22, 25, 16, 16, 16],
  's': [0, 0, 15, 16, 14, 1, 30],
  't': [8, 8, 28, 8, 8, 9, 6],
  'u': [0, 0, 17, 17, 17, 19, 13],
  'v': [0, 0, 17, 17, 17, 10, 4],
  'w': [0, 0, 17, 17, 21, 21, 10],
  'x': [0, 0, 17, 10, 4, 10, 17],
  'y': [0, 0, 17, 17, 15, 1, 14],
  'z': [0, 0, 31, 2, 4, 8, 31],
};

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + stride)] = 0; // filter type 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(
      raw,
      y * (1 + stride) + 1
    );
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

class Canvas2D {
  width: number;
  height: number;
  data: Uint8Array;

  constructor(width: number, height: number, bg: [number, number, number]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      this.data[i * 4] = bg[0];
      this.data[i * 4 + 1] = bg[1];
      this.data[i * 4 + 2] = bg[2];
      this.data[i * 4 + 3] = 255;
    }
  }

  setPixel(x: number, y: number, r: number, g: number, b: number) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    const idx = (iy * this.width + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = 255;
  }

  fillRect(x: number, y: number, w: number, h: number, rgb: [number, number, number]) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = (py * this.width + px) * 4;
        this.data[idx] = rgb[0];
        this.data[idx + 1] = rgb[1];
        this.data[idx + 2] = rgb[2];
      }
    }
  }

  drawRectBorder(
    x: number,
    y: number,
    w: number,
    h: number,
    thickness: number,
    rgb: [number, number, number]
  ) {
    this.fillRect(x, y, w, thickness, rgb);
    this.fillRect(x, y + h - thickness, w, thickness, rgb);
    this.fillRect(x, y, thickness, h, rgb);
    this.fillRect(x + w - thickness, y, thickness, h, rgb);
  }

  drawText(
    text: string,
    x: number,
    y: number,
    scale: number,
    rgb: [number, number, number],
    align: 'left' | 'right' = 'left'
  ) {
    const charStep = 6 * scale;
    const totalW = text.length * charStep;
    const startX = align === 'right' ? x - totalW : x;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const glyph = FONT_5X7[ch] || FONT_5X7[ch.toUpperCase()] || FONT_5X7[' '];
      const gx = startX + i * charStep;
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row];
        for (let col = 0; col < 5; col++) {
          if ((bits >> (4 - col)) & 1) {
            this.fillRect(gx + col * scale, y + row * scale, scale, scale, rgb);
          }
        }
      }
    }
  }

  applyScanArtifacts(noiseLevel: number, tiltDeg: number) {
    // Deterministic pseudo-random noise + gentle rotation for scanned realism
    const cx = this.width / 2;
    const cy = this.height / 2;
    const rad = (tiltDeg * Math.PI) / 180;
    const cos = Math.cos(-rad);
    const sin = Math.sin(-rad);
    const out = new Uint8Array(this.data.length);

    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const sx = Math.round(cx + dx * cos - dy * sin);
        const sy = Math.round(cy + dx * sin + dy * cos);

        let r = 236;
        let g = 234;
        let b = 228;
        if (sx >= 0 && sx < this.width && sy >= 0 && sy < this.height) {
          const sIdx = (sy * this.width + sx) * 4;
          r = this.data[sIdx];
          g = this.data[sIdx + 1];
          b = this.data[sIdx + 2];
        }

        if (noiseLevel > 0) {
          const delta = (nextRand() - 0.5) * 255 * noiseLevel;
          r = Math.max(0, Math.min(255, Math.round(r + delta)));
          g = Math.max(0, Math.min(255, Math.round(g + delta)));
          b = Math.max(0, Math.min(255, Math.round(b + delta)));
        }

        const oIdx = (y * this.width + x) * 4;
        out[oIdx] = r;
        out[oIdx + 1] = g;
        out[oIdx + 2] = b;
        out[oIdx + 3] = 255;
      }
    }
    this.data = out;
  }
}

export function generateSamplePngBuffer(sample: SampleInvoiceDefinition): Buffer {
  const g = sample.groundTruth;
  const curr = g.invoice.currency || 'USD';
  const isThermal = sample.id === 'sample-02' || sample.id === 'sample-13';
  const width = isThermal ? 760 : 1040;
  const height = isThermal ? 980 : 1020;

  const paperBg: [number, number, number] =
    sample.category === 'scanned' ? [247, 245, 240] : [255, 255, 255];
  const ink: [number, number, number] =
    sample.id === 'sample-13' ? [52, 58, 66] : [18, 24, 38];
  const muted: [number, number, number] = [90, 102, 120];
  const lineCol: [number, number, number] = [205, 213, 224];

  const canvas = new Canvas2D(width, height, paperBg);

  // Outer paper border
  canvas.drawRectBorder(24, 24, width - 48, height - 48, 2, [215, 222, 232]);

  let y = 56;
  const left = 54;
  const right = width - 54;

  // Vendor Header
  canvas.drawText(g.vendor.name || 'VENDOR', left, y, 3, ink);
  y += 34;
  if (g.vendor.address) {
    canvas.drawText(g.vendor.address.slice(0, 52), left, y, 2, muted);
    y += 22;
  }
  if (g.vendor.phone) {
    canvas.drawText(`Tel: ${g.vendor.phone}`, left, y, 2, muted);
    y += 22;
  }
  if (g.vendor.taxId) {
    canvas.drawText(`Tax ID: ${g.vendor.taxId}`, left, y, 2, muted);
    y += 22;
  }

  // Scanned Stamp if scanned category
  if (sample.category === 'scanned') {
    canvas.drawRectBorder(right - 190, 52, 180, 42, 2, [180, 60, 60]);
    canvas.drawText('SCANNED COPY', right - 174, 65, 2, [180, 60, 60]);
  }

  y += 14;
  canvas.fillRect(left, y, right - left, 2, ink);
  y += 20;

  // Invoice Details
  const docTitle = isThermal ? 'RECEIPT' : 'INVOICE';
  canvas.drawText(docTitle, left, y, 3, ink);
  if (g.invoice.invoiceNumber) {
    canvas.drawText(`No: ${g.invoice.invoiceNumber}`, right, y + 4, 2, ink, 'right');
  }
  y += 34;

  if (g.invoice.invoiceDate) {
    canvas.drawText(`Date: ${g.invoice.invoiceDate}`, left, y, 2, ink);
  }
  if (g.invoice.dueDate) {
    canvas.drawText(`Due: ${g.invoice.dueDate}`, right, y, 2, ink, 'right');
  }
  y += 24;
  canvas.drawText(`Currency: ${curr}`, left, y, 2, muted);
  if (g.invoice.paymentTerms) {
    canvas.drawText(`Terms: ${g.invoice.paymentTerms}`, right, y, 2, muted, 'right');
  }

  y += 28;
  canvas.fillRect(left, y, right - left, 32, [238, 243, 250]);
  canvas.drawText('ITEM DESCRIPTION', left + 10, y + 9, 2, ink);
  canvas.drawText('QTY', right - 260, y + 9, 2, ink, 'right');
  canvas.drawText('PRICE', right - 140, y + 9, 2, ink, 'right');
  canvas.drawText('AMOUNT', right - 10, y + 9, 2, ink, 'right');
  y += 46;

  // Line items
  for (const li of g.lineItems) {
    const desc = li.description.slice(0, isThermal ? 28 : 38);
    canvas.drawText(desc, left + 10, y, 2, ink);
    canvas.drawText(li.quantity !== null ? String(li.quantity) : '-', right - 260, y, 2, ink, 'right');
    canvas.drawText(
      li.unitPrice !== null ? li.unitPrice.toFixed(2) : '-',
      right - 140,
      y,
      2,
      ink,
      'right'
    );
    canvas.drawText(
      li.amount !== null ? li.amount.toFixed(2) : '-',
      right - 10,
      y,
      2,
      ink,
      'right'
    );
    y += 28;
    canvas.fillRect(left, y - 6, right - left, 1, lineCol);
  }

  y += 24;

  // Totals
  const labelX = isThermal ? left + 20 : right - 340;
  canvas.drawText('Subtotal:', labelX, y, 2, muted);
  canvas.drawText(
    `${curr} ${g.subtotal !== null ? g.subtotal.toFixed(2) : 'N/A'}`,
    right - 10,
    y,
    2,
    ink,
    'right'
  );
  y += 28;

  if (g.tax.amount !== null) {
    const tLabel = g.tax.label || 'Tax';
    canvas.drawText(`${tLabel}:`, labelX, y, 2, muted);
    canvas.drawText(`${curr} ${g.tax.amount.toFixed(2)}`, right - 10, y, 2, ink, 'right');
    y += 28;
  }

  if (g.discount !== null && g.discount > 0) {
    canvas.drawText('Discount:', labelX, y, 2, muted);
    canvas.drawText(`-${curr} ${g.discount.toFixed(2)}`, right - 10, y, 2, ink, 'right');
    y += 28;
  }

  canvas.fillRect(labelX, y, right - labelX, 2, ink);
  y += 16;

  canvas.drawText('GRAND TOTAL:', labelX, y, 3, ink);
  canvas.drawText(
    `${curr} ${g.grandTotal !== null ? g.grandTotal.toFixed(2) : 'N/A'}`,
    right - 10,
    y,
    3,
    ink,
    'right'
  );

  // Apply realistic scan noise & tilt if specified
  if ((sample.scanNoise && sample.scanNoise > 0) || (sample.scanTiltDeg && sample.scanTiltDeg !== 0)) {
    canvas.applyScanArtifacts(sample.scanNoise ?? 0, sample.scanTiltDeg ?? 0);
  }

  return encodePngRgba(canvas.width, canvas.height, canvas.data);
}
