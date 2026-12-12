import { useState, useEffect } from 'react';
import { Menu, CheckCircle2, X } from 'lucide-react';
import {
  AppSettings,
  ExtractedInvoiceData,
  InvoiceRecord,
} from './shared/invoiceSchema';
import { validateInvoiceData } from './shared/validation';
import { AggregateAccuracyReport } from './shared/accuracy';
import { Sidebar, NavSection } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { UploadView, SampleListItem } from './components/UploadView';
import { ExtractionResultsView } from './components/ExtractionResultsView';
import { HistoryView } from './components/HistoryView';
import { AccuracyReportView } from './components/AccuracyReportView';
import { SettingsView } from './components/SettingsView';
import {
  clearHistoryStorage,
  loadAccuracyReport,
  loadHistory,
  loadSettings,
  saveAccuracyReport,
  saveHistory,
  saveSettings,
} from './utils/storage';
import { normalizeFileName } from './utils/format';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [records, setRecords] = useState<InvoiceRecord[]>(() => loadHistory());
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [accuracyReport, setAccuracyReport] = useState<AggregateAccuracyReport | null>(() =>
    loadAccuracyReport()
  );
  const [samples, setSamples] = useState<SampleListItem[]>([]);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractingLabel, setExtractingLabel] = useState('');
  const [extractError, setExtractError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/samples')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.samples)) {
          setSamples(data.samples);
        }
      })
      .catch(() => {
        // Non-fatal if samples list fails initially
      });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const notify = (msg: string) => {
    setToastMessage(msg);
  };

  const activeRecord =
    records.find((r) => r.id === activeRecordId) || records[0] || null;

  const prependRecord = (rec: InvoiceRecord) => {
    setRecords((prev) => {
      const next = [rec, ...prev];
      saveHistory(next);
      return next;
    });
    setActiveRecordId(rec.id);
    setActiveSection('results');
  };

  const handleExtractFile = async (file: File, previewUrl: string) => {
    setIsExtracting(true);
    setExtractingLabel('Extracting fields with Gemini...');
    setExtractError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('roundingTolerance', String(settings.roundingTolerance));
      formData.append('confidenceThreshold', String(settings.confidenceThreshold));
      formData.append('geminiModel', settings.geminiModel);

      const res = await fetch('/api/extract', {
        method: 'POST',
        body: formData,
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to extract invoice data.');
      }

      const now = new Date().toISOString();
      const recordPreviewUrl = previewUrl || URL.createObjectURL(file);
      const record: InvoiceRecord = {
        id: `inv-${Date.now()}`,
        fileName: normalizeFileName(body.fileName || file.name),
        fileType:
          body.fileType ||
          (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
            ? 'pdf'
            : 'image'),
        sourcePreviewUrl: recordPreviewUrl,
        createdAt: now,
        updatedAt: now,
        data: body.data,
        validation: body.validation,
      };

      prependRecord(record);
      notify(`Extracted "${record.fileName}" in ${body.latencyMs} ms.`);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setIsExtracting(false);
      setExtractingLabel('');
    }
  };

  const handleExtractText = async (text: string, fileName: string) => {
    setIsExtracting(true);
    setExtractingLabel('Parsing invoice text with Gemini...');
    setExtractError(null);

    try {
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          fileName,
          roundingTolerance: settings.roundingTolerance,
          confidenceThreshold: settings.confidenceThreshold,
          geminiModel: settings.geminiModel,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to extract invoice text.');
      }

      const now = new Date().toISOString();
      const record: InvoiceRecord = {
        id: `inv-${Date.now()}`,
        fileName: normalizeFileName(body.fileName || fileName),
        fileType: 'text',
        rawText: text,
        createdAt: now,
        updatedAt: now,
        data: body.data,
        validation: body.validation,
      };

      prependRecord(record);
      notify(`Extracted "${record.fileName}" in ${body.latencyMs} ms.`);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setIsExtracting(false);
      setExtractingLabel('');
    }
  };

  const handleExtractSample = async (sample: SampleListItem) => {
    setIsExtracting(true);
    setExtractingLabel(`Extracting ${sample.id}...`);
    setExtractError(null);

    try {
      const res = await fetch(`/api/samples/${sample.id}/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundingTolerance: settings.roundingTolerance,
          confidenceThreshold: settings.confidenceThreshold,
          geminiModel: settings.geminiModel,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || `Failed to extract ${sample.id}.`);
      }

      const now = new Date().toISOString();
      const record: InvoiceRecord = {
        id: `inv-${Date.now()}`,
        fileName: body.fileName,
        fileType: body.fileType,
        sampleId: sample.id,
        sourcePreviewUrl: `/api/samples/${sample.id}/file`,
        createdAt: now,
        updatedAt: now,
        data: body.data,
        validation: body.validation,
      };

      prependRecord(record);
      notify(
        `Extracted ${sample.id} (${Math.round(
          body.comparison.overallAccuracy * 100
        )}% match vs ground truth).`
      );
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Sample extraction failed.');
    } finally {
      setIsExtracting(false);
      setExtractingLabel('');
    }
  };

  const handleUpdateActiveRecord = async (
    updatedData: ExtractedInvoiceData,
    revalidate = true
  ) => {
    if (!activeRecord) return;

    let nextValidation = activeRecord.validation;
    if (revalidate) {
      try {
        const res = await fetch('/api/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            data: updatedData,
            roundingTolerance: settings.roundingTolerance,
            confidenceThreshold: settings.confidenceThreshold,
          }),
        });
        if (res.ok) {
          const body = await res.json();
          nextValidation = body.validation;
        } else {
          nextValidation = validateInvoiceData(updatedData, {
            tolerance: settings.roundingTolerance,
            confidenceThreshold: settings.confidenceThreshold,
          });
        }
      } catch {
        nextValidation = validateInvoiceData(updatedData, {
          tolerance: settings.roundingTolerance,
          confidenceThreshold: settings.confidenceThreshold,
        });
      }
    }

    const updatedRecord: InvoiceRecord = {
      ...activeRecord,
      updatedAt: new Date().toISOString(),
      data: updatedData,
      validation: nextValidation,
    };

    setRecords((prev) => {
      const next = prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r));
      saveHistory(next);
      return next;
    });
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveHistory(next);
      return next;
    });
    if (activeRecordId === id) {
      setActiveRecordId(null);
      if (activeSection === 'results') {
        setActiveSection('history');
      }
    }
    notify('Deleted invoice record.');
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    // Re-run validation locally on stored records so status stays consistent
    setRecords((prev) => {
      const updated = prev.map((r) => ({
        ...r,
        validation: validateInvoiceData(r.data, {
          tolerance: next.roundingTolerance,
          confidenceThreshold: next.confidenceThreshold,
        }),
      }));
      saveHistory(updated);
      return updated;
    });
  };

  const handleReportChange = (next: AggregateAccuracyReport | null) => {
    setAccuracyReport(next);
    saveAccuracyReport(next);
  };

  const sectionBreadcrumbs: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    upload: 'Upload Invoice',
    results: 'Extraction Results',
    history: 'Extraction History',
    accuracy: 'Accuracy Report',
    settings: 'Settings',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        hasActiveReview={Boolean(activeRecord)}
        historyCount={records.length}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 flex items-center gap-2 truncate">
              <span className="hidden sm:inline">Workspace</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900">
                {sectionBreadcrumbs[activeSection]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('upload')}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            New Extraction
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              records={records}
              accuracyReport={accuracyReport}
              onNavigate={setActiveSection}
              onSelectRecord={(rec) => {
                setActiveRecordId(rec.id);
                setActiveSection('results');
              }}
            />
          )}

          {activeSection === 'upload' && (
            <UploadView
              samples={samples}
              isExtracting={isExtracting}
              extractingLabel={extractingLabel}
              errorMessage={extractError}
              onClearError={() => setExtractError(null)}
              onExtractFile={handleExtractFile}
              onExtractText={handleExtractText}
              onExtractSample={handleExtractSample}
            />
          )}

          {activeSection === 'results' && activeRecord && (
            <ExtractionResultsView
              record={activeRecord}
              settings={settings}
              onUpdateRecord={handleUpdateActiveRecord}
              onBack={() => setActiveSection('history')}
              onNotify={notify}
            />
          )}

          {activeSection === 'history' && (
            <HistoryView
              records={records}
              onSelectRecord={(rec) => {
                setActiveRecordId(rec.id);
                setActiveSection('results');
              }}
              onDeleteRecord={handleDeleteRecord}
              onGoToUpload={() => setActiveSection('upload')}
            />
          )}

          {activeSection === 'accuracy' && (
            <AccuracyReportView
              samples={samples}
              settings={settings}
              report={accuracyReport}
              onReportChange={handleReportChange}
              onNotify={notify}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onClearHistory={() => {
                clearHistoryStorage();
                setRecords([]);
                setActiveRecordId(null);
              }}
              onClearAccuracyReport={() => handleReportChange(null)}
              historyCount={records.length}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Success Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-sm max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
