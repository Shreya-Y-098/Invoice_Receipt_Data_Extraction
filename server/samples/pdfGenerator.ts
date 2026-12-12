import PDFDocument from 'pdfkit';
import { SampleInvoiceDefinition } from './sampleData';

function formatMoney(amount: number | null | undefined, currency: string | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  const cur = currency || 'USD';
  return `${cur} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function generateSamplePdfBuffer(sample: SampleInvoiceDefinition): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const g = sample.groundTruth;
    const accent = sample.accentColor || '#1d4ed8';
    const curr = g.invoice.currency || 'USD';
    const isMinimal = sample.id === 'sample-04' || sample.id === 'sample-14';
    const isTwoColHeader = sample.id === 'sample-07' || sample.id === 'sample-06';

    // Top Header Banner or Clean Rule
    if (!isMinimal) {
      doc.rect(0, 0, doc.page.width, 96).fill(accent);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(20)
        .text(g.vendor.name || 'Vendor', 48, 28, { width: 340 });

      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#e2e8f0')
        .text(g.vendor.address || '', 48, 56, { width: 340 });

      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(22)
        .text('INVOICE', 400, 30, { width: 147, align: 'right' });

      if (g.invoice.invoiceNumber) {
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#e2e8f0')
          .text(`# ${g.invoice.invoiceNumber}`, 400, 58, { width: 147, align: 'right' });
      }
    } else {
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(22)
        .text(g.vendor.name || 'Vendor', 48, 48);

      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#475569')
        .text(g.vendor.address || '', 48, 76);

      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text('INVOICE STATEMENT', 360, 48, { width: 187, align: 'right' });

      if (g.invoice.invoiceNumber) {
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#475569')
          .text(`Reference: ${g.invoice.invoiceNumber}`, 360, 72, { width: 187, align: 'right' });
      }

      doc.moveTo(48, 108).lineTo(547, 108).strokeColor('#cbd5e1').lineWidth(1).stroke();
    }

    // Metadata block
    let y = 124;
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9.5).text('VENDOR DETAILS', 48, y);
    doc.text('INVOICE METADATA', 330, y);

    y += 16;
    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    const vendorMetaLines = [
      g.vendor.taxId ? `Tax / VAT ID: ${g.vendor.taxId}` : null,
      g.vendor.email ? `Email: ${g.vendor.email}` : null,
      g.vendor.phone ? `Phone: ${g.vendor.phone}` : null,
      isTwoColHeader ? `Layout: ${sample.layoutName}` : null,
    ].filter(Boolean) as string[];

    vendorMetaLines.forEach((line, idx) => {
      doc.text(line, 48, y + idx * 14);
    });

    const invMetaLines = [
      g.invoice.invoiceNumber ? `Invoice Number: ${g.invoice.invoiceNumber}` : null,
      g.invoice.invoiceDate ? `Invoice Date: ${g.invoice.invoiceDate}` : null,
      g.invoice.dueDate ? `Due Date: ${g.invoice.dueDate}` : null,
      g.invoice.paymentTerms ? `Payment Terms: ${g.invoice.paymentTerms}` : null,
      `Currency: ${curr}`,
    ].filter(Boolean) as string[];

    invMetaLines.forEach((line, idx) => {
      doc.text(line, 330, y + idx * 14);
    });

    y = Math.max(y + vendorMetaLines.length * 14, y + invMetaLines.length * 14) + 28;

    // Table Header
    doc.rect(48, y, 499, 24).fill('#f1f5f9');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
    doc.text('DESCRIPTION', 58, y + 7, { width: 250 });
    doc.text('QTY', 310, y + 7, { width: 50, align: 'right' });
    doc.text('UNIT PRICE', 370, y + 7, { width: 80, align: 'right' });
    doc.text('AMOUNT', 458, y + 7, { width: 80, align: 'right' });

    y += 30;
    doc.font('Helvetica').fontSize(9.5).fillColor('#1e293b');

    g.lineItems.forEach((item, index) => {
      if (index % 2 === 1) {
        doc.rect(48, y - 4, 499, 22).fill('#f8fafc');
      }
      doc.fillColor('#0f172a').text(item.description, 58, y, { width: 245 });
      doc.text(item.quantity !== null ? String(item.quantity) : '—', 310, y, {
        width: 50,
        align: 'right',
      });
      doc.text(
        item.unitPrice !== null ? formatMoney(item.unitPrice, curr) : '—',
        370,
        y,
        { width: 80, align: 'right' }
      );
      doc.text(item.amount !== null ? formatMoney(item.amount, curr) : '—', 458, y, {
        width: 80,
        align: 'right',
      });

      y += 24;
      doc.moveTo(48, y - 4).lineTo(547, y - 4).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
    });

    y += 18;

    // Totals block on the right
    const labelX = 330;
    const valX = 447;
    const valW = 92;

    doc.font('Helvetica').fontSize(10).fillColor('#475569');
    doc.text('Subtotal', labelX, y, { width: 110 });
    doc.fillColor('#0f172a').text(formatMoney(g.subtotal, curr), valX, y, {
      width: valW,
      align: 'right',
    });
    y += 18;

    if (g.tax.amount !== null) {
      const taxLabel = g.tax.label || (g.tax.rate !== null ? `Tax (${g.tax.rate}%)` : 'Tax');
      doc.fillColor('#475569').text(taxLabel, labelX, y, { width: 110 });
      doc.fillColor('#0f172a').text(formatMoney(g.tax.amount, curr), valX, y, {
        width: valW,
        align: 'right',
      });
      y += 18;
    }

    if (g.discount !== null && g.discount > 0) {
      doc.fillColor('#475569').text('Discount', labelX, y, { width: 110 });
      doc.fillColor('#0f172a').text(`-${formatMoney(g.discount, curr)}`, valX, y, {
        width: valW,
        align: 'right',
      });
      y += 18;
    }

    doc.moveTo(labelX, y + 2).lineTo(547, y + 2).strokeColor('#94a3b8').lineWidth(1).stroke();
    y += 10;

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a');
    doc.text('Grand Total', labelX, y, { width: 110 });
    doc.fillColor(accent).text(formatMoney(g.grandTotal, curr), valX, y, {
      width: valW,
      align: 'right',
    });

    // Footer note
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#64748b')
      .text(
        'Synthetic test invoice generated for AI Invoice & Receipt Extraction verification.',
        48,
        doc.page.height - 64,
        { width: 499, align: 'center' }
      );

    doc.end();
  });
}
