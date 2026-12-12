import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Download,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { normalizeFileName } from '../utils/format';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasPreviewProps {
  src: string;
  file?: File | null;
  fileName: string;
  heightClass?: string;
}

export function PdfCanvasPreview({
  src,
  file,
  fileName,
  heightClass = 'h-[420px]',
}: PdfCanvasPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  const cleanName = normalizeFileName(fileName);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function renderPdf() {
      setLoading(true);
      setRenderError(null);
      setNumPages(0);

      const container = containerRef.current;
      if (container) {
        container.innerHTML = '';
      }

      try {
        let bytes: ArrayBuffer;
        if (file) {
          bytes = await file.arrayBuffer();
        } else {
          const response = await fetch(src);
          if (!response.ok) {
            throw new Error(`Unable to load PDF preview (HTTP ${response.status}).`);
          }
          bytes = await response.arrayBuffer();
        }

        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }

        setNumPages(pdfDoc.numPages);
        const host = containerRef.current;
        if (!host) return;
        host.innerHTML = '';

        const deviceScale = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale });

          const wrapper = document.createElement('div');
          wrapper.className =
            'bg-white border border-slate-200 rounded-md shadow-xs overflow-hidden mx-auto';
          wrapper.style.width = `${Math.floor(viewport.width)}px`;

          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (!context) continue;

          canvas.width = Math.floor(viewport.width * deviceScale);
          canvas.height = Math.floor(viewport.height * deviceScale);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = 'block';

          context.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
          wrapper.appendChild(canvas);
          host.appendChild(wrapper);

          await page.render({
            canvasContext: context,
            canvas,
            viewport,
          }).promise;
        }

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Failed to render PDF preview in browser.'
          );
          setLoading(false);
        }
      }
    }

    void renderPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [src, file, scale]);

  return (
    <div className="w-full flex flex-col bg-slate-50">
      {/* Toolbar */}
      <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
          <span>{numPages > 0 ? `${numPages} page${numPages === 1 ? '' : 's'}` : 'PDF'}</span>
          <span aria-hidden="true">·</span>
          <span>{Math.round(scale * 100)}%</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.65, Math.round((s - 0.15) * 100) / 100))}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
            title="Zoom out"
            aria-label="Zoom out PDF"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Math.round((s + 0.15) * 100) / 100))}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
            title="Zoom in"
            aria-label="Zoom in PDF"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <a
            href={src}
            download={cleanName}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>Download</span>
          </a>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap"
          >
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
            <span>Open</span>
          </a>
        </div>
      </div>

      {/* Scrollable Canvas Viewport */}
      <div className={`w-full ${heightClass} overflow-auto p-4 relative`}>
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50/90 z-10">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" aria-hidden="true" />
            <span className="text-xs text-slate-600">Rendering PDF pages...</span>
          </div>
        )}

        {renderError ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8 gap-3">
            <AlertCircle className="w-6 h-6 text-amber-600" aria-hidden="true" />
            <div className="text-sm font-medium text-slate-800">
              Inline preview unavailable for this PDF
            </div>
            <p className="text-xs text-slate-500 max-w-xs">{renderError}</p>
            <div className="flex items-center gap-2">
              <a
                href={src}
                download={cleanName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PDF</span>
              </a>
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open in New Tab</span>
              </a>
            </div>
          </div>
        ) : (
          <div ref={containerRef} className="space-y-4" />
        )}
      </div>
    </div>
  );
}
