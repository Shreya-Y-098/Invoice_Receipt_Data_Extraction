import { Fragment, useState, useRef } from 'react';
import {
  Play,
  Square,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FastForward,
} from 'lucide-react';
import { AppSettings } from '../shared/invoiceSchema';
import {
  AggregateAccuracyReport,
  InvoiceAccuracyResult,
  buildAggregateAccuracyReport,
} from '../shared/accuracy';
import { SampleListItem } from './UploadView';

interface AccuracyReportViewProps {
  samples: SampleListItem[];
  settings: AppSettings;
  report: AggregateAccuracyReport | null;
  onReportChange: (report: AggregateAccuracyReport | null) => void;
  onNotify: (msg: string) => void;
}

interface BenchmarkErrorState {
  sampleId: string;
  message: string;
  quotaType?: 'daily' | 'rate_limit' | 'auth' | 'transient' | 'unknown';
  model?: string;
  retryAfterSeconds?: number;
  quotaLimit?: string;
}

const INTER_REQUEST_DELAY_SEC = 5;

export function AccuracyReportView({
  samples,
  settings,
  report,
  onReportChange,
  onNotify,
}: AccuracyReportViewProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [statusNote, setStatusNote] = useState('');
  const [errorState, setErrorState] = useState<BenchmarkErrorState | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const stopFlagRef = useRef(false);

  const completedIds = new Set((report?.results ?? []).map((r) => r.sampleId));
  const pendingSamples = samples.filter((s) => !completedIds.has(s.id));
  const nextSample = pendingSamples[0] ?? null;

  const sleepWithCountdown = async (seconds: number, nextLabel: string) => {
    for (let rem = seconds; rem > 0; rem--) {
      if (stopFlagRef.current) return;
      setStatusNote(
        `Waiting ${rem}s before ${nextLabel} to respect API rate limits...`
      );
      await new Promise((r) => setTimeout(r, 1000));
    }
  };

  const runSequential = async (
    targetSamples: SampleListItem[],
    preserveExisting: boolean
  ) => {
    if (targetSamples.length === 0) return;

    setIsRunning(true);
    setErrorState(null);
    stopFlagRef.current = false;
    setTotalSteps(targetSamples.length);

    const resultsMap = new Map<string, InvoiceAccuracyResult>();
    if (preserveExisting && report) {
      for (const existing of report.results) {
        resultsMap.set(existing.sampleId, existing);
      }
    } else if (!preserveExisting) {
      onReportChange(null);
    }

    let completedInRun = 0;

    for (let i = 0; i < targetSamples.length; i++) {
      if (stopFlagRef.current) break;

      const sample = targetSamples[i];
      setCurrentStep(i + 1);
      setStatusNote(`Extracting ${sample.id} (${sample.title}) using ${settings.geminiModel}...`);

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
          const details = body.errorDetails as BenchmarkErrorState | undefined;
          setErrorState({
            sampleId: sample.id,
            message: body.error || `Failed on ${sample.id} (HTTP ${res.status}).`,
            quotaType: details?.quotaType,
            model: details?.model ?? settings.geminiModel,
            retryAfterSeconds: details?.retryAfterSeconds,
            quotaLimit: details?.quotaLimit,
          });
          break;
        }

        resultsMap.set(sample.id, body.comparison as InvoiceAccuracyResult);
        completedInRun++;

        // Persist immediately after every successful sample so completed samples are never lost
        const orderedResults = samples
          .map((s) => resultsMap.get(s.id))
          .filter((item): item is InvoiceAccuracyResult => Boolean(item));
        onReportChange(buildAggregateAccuracyReport(orderedResults));

        // 5-second delay between sequential requests (skip after the final sample)
        if (i < targetSamples.length - 1 && !stopFlagRef.current) {
          const next = targetSamples[i + 1];
          await sleepWithCountdown(INTER_REQUEST_DELAY_SEC, next.id);
        }
      } catch (err) {
        setErrorState({
          sampleId: sample.id,
          message: err instanceof Error ? err.message : 'Network error during sample extraction.',
          model: settings.geminiModel,
        });
        break;
      }
    }

    setIsRunning(false);
    setStatusNote('');

    if (!stopFlagRef.current && completedInRun > 0) {
      onNotify(
        `Saved ${resultsMap.size} of ${samples.length} sample benchmark result${
          resultsMap.size === 1 ? '' : 's'
        }.`
      );
    }
  };

  const stopBenchmark = () => {
    stopFlagRef.current = true;
    setStatusNote('Stopping after current step...');
  };

  const clearReport = () => {
    onReportChange(null);
    setErrorState(null);
    onNotify('Cleared benchmark results.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 font-display">
            Extraction Accuracy Report
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Processes sample invoices sequentially (one at a time with a 5-second delay) using{' '}
            <span className="font-mono text-xs text-slate-800">{settings.geminiModel}</span>{' '}
            and compares results against ground-truth JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              type="button"
              onClick={stopBenchmark}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              <span>Stop ({currentStep}/{totalSteps})</span>
            </button>
          ) : (
            <>
              {report && (
                <button
                  type="button"
                  onClick={clearReport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}

              {nextSample && (
                <button
                  type="button"
                  onClick={() => void runSequential([nextSample], true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Test 1 Sample ({nextSample.id})</span>
                </button>
              )}

              {pendingSamples.length > 0 && completedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => void runSequential(pendingSamples, true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FastForward className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Resume Testing ({pendingSamples.length} remaining from {pendingSamples[0].id})
                  </span>
                </button>
              )}

              {(completedIds.size === 0 || pendingSamples.length === 0) && (
                <button
                  type="button"
                  onClick={() => void runSequential(samples, false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {report ? 'Re-Run All 15 Samples' : `Run All ${samples.length} Sample Tests`}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isRunning && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Loader2 className="w-5 h-5 text-blue-600 animate-spin shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-blue-900">
                Sequential Run: Step {currentStep} of {totalSteps}
              </div>
              <div className="text-xs text-blue-700 truncate">{statusNote}</div>
            </div>
          </div>
          <div className="w-40 h-2 bg-blue-200 rounded-full overflow-hidden shrink-0">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{
                width: `${Math.round((currentStep / Math.max(1, totalSteps)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {errorState && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-2"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-red-900">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <div className="font-semibold">
                  {errorState.quotaType === 'daily'
                    ? `Daily Quota Exhausted at ${errorState.sampleId}`
                    : `Testing Stopped at ${errorState.sampleId}`}
                </div>
                <p className="text-xs text-red-800 leading-relaxed">{errorState.message}</p>
                {errorState.quotaType === 'daily' && (
                  <p className="text-xs text-red-800 font-medium">
                    Waiting a few seconds will not help until the daily quota resets. Completed
                    samples ({completedIds.size}/{samples.length}) have been saved—switch models in
                    Settings or use &ldquo;Resume Testing&rdquo; after the quota resets.
                  </p>
                )}
              </div>
            </div>

            {!isRunning && pendingSamples.length > 0 && (
              <button
                type="button"
                onClick={() => void runSequential(pendingSamples, true)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap shrink-0"
              >
                Resume from {errorState.sampleId}
              </button>
            )}
          </div>
        </div>
      )}

      {!report && !isRunning ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            No Accuracy Results Recorded Yet
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Accuracy percentages are calculated strictly from real Gemini API extractions
            compared against each sample&apos;s ground-truth JSON. Start by clicking
            &ldquo;Test 1 Sample (sample-01)&rdquo; to verify your quota, or run all{' '}
            {samples.length} samples sequentially.
          </p>
        </div>
      ) : (
        report && (
          <>
            {/* Summary Stats + Field-Level Accuracy Bar Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="text-sm font-medium text-slate-600">
                    Measured Overall Accuracy
                  </div>
                  <div className="mt-3 text-4xl font-semibold text-blue-600 font-mono tabular-nums">
                    {(report.overallAccuracy * 100).toFixed(1)}%
                  </div>
                  <div className="mt-2 text-xs text-slate-500">
                    Evaluated on {report.totalTested} of {samples.length} sample invoices
                    {pendingSamples.length > 0 ? ` (${pendingSamples.length} remaining)` : ''}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Last Saved</span>
                    <span className="font-mono text-slate-800">
                      {new Date(report.executedAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Average Latency</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {Math.round(
                        report.results.reduce((s, r) => s + (r.latencyMs ?? 0), 0) /
                          Math.max(1, report.results.length)
                      )}{' '}
                      ms
                    </span>
                  </div>
                </div>
              </div>

              {/* Field-Level Accuracy Chart */}
              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 font-display">
                    Field-Level Extraction Accuracy
                  </h2>
                  <span className="text-xs text-slate-500 font-mono">
                    % Matched vs Ground Truth
                  </span>
                </div>

                <div className="space-y-3.5">
                  {report.byField.map((f) => {
                    const pct = Math.round(f.accuracy * 100);
                    return (
                      <div key={f.field} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{f.label}</span>
                          <span className="font-mono tabular-nums text-slate-900">
                            {pct}% ({f.passedCount}/{f.totalCount})
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              pct >= 90
                                ? 'bg-blue-600'
                                : pct >= 70
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Per-Sample Results Breakdown */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-slate-900 font-display">
                  Per-Sample Evaluation Results ({report.results.length}/{samples.length})
                </h2>
                {pendingSamples.length > 0 && !isRunning && (
                  <span className="text-xs text-slate-500">
                    Next pending: <span className="font-mono">{pendingSamples[0].id}</span>
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 px-6">Sample Invoice</th>
                      <th className="py-3 px-3 text-center">Vendor</th>
                      <th className="py-3 px-3 text-center">Inv #</th>
                      <th className="py-3 px-3 text-center">Date</th>
                      <th className="py-3 px-3 text-center">Items</th>
                      <th className="py-3 px-3 text-center">Tax</th>
                      <th className="py-3 px-3 text-center">Total</th>
                      <th className="py-3 px-4 text-right">Score</th>
                      <th className="py-3 px-6 text-right">Diff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {report.results.map((r) => {
                      const isExpanded = expandedId === r.sampleId;
                      return (
                        <Fragment key={r.sampleId}>
                          <tr className="hover:bg-blue-50/30">
                            <td className="py-3 px-6">
                              <div className="font-medium text-slate-900">{r.sampleTitle}</div>
                              <div className="text-xs text-slate-500 font-mono">
                                {r.sampleId}
                                {r.latencyMs ? ` · ${r.latencyMs} ms` : ''}
                              </div>
                            </td>
                            {r.fields.map((f) => (
                              <td key={f.field} className="py-3 px-3 text-center">
                                {f.matched ? (
                                  <CheckCircle2
                                    className="w-4 h-4 text-emerald-600 inline-block"
                                    aria-label={`${f.label} matched`}
                                  />
                                ) : (
                                  <XCircle
                                    className="w-4 h-4 text-red-600 inline-block"
                                    aria-label={`${f.label} mismatched`}
                                  />
                                )}
                              </td>
                            ))}
                            <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                              {Math.round(r.overallAccuracy * 100)}%
                            </td>
                            <td className="py-3 px-6 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId(isExpanded ? null : r.sampleId)
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                              >
                                <span>{isExpanded ? 'Hide' : 'Details'}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50">
                              <td colSpan={9} className="px-6 py-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                  {r.fields.map((f) => (
                                    <div
                                      key={f.field}
                                      className={`p-3 rounded-lg border text-xs ${
                                        f.matched
                                          ? 'bg-white border-slate-200'
                                          : 'bg-red-50 border-red-200'
                                      }`}
                                    >
                                      <div className="font-semibold text-slate-800 mb-1">
                                        {f.label} ({Math.round(f.score * 100)}%)
                                      </div>
                                      <div className="text-slate-600 font-mono">
                                        Expected: <span className="text-slate-900">{f.expected}</span>
                                      </div>
                                      <div className="text-slate-600 font-mono">
                                        Extracted: <span className="text-slate-900">{f.extracted}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
