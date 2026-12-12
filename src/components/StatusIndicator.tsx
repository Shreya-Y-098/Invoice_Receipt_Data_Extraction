import { CheckCircle2, AlertOctagon, AlertTriangle } from 'lucide-react';
import { ValidationStatus } from '../shared/invoiceSchema';

interface StatusIndicatorProps {
  status: ValidationStatus;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  if (status === 'valid') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-medium text-emerald-700 ${
          compact ? 'text-xs' : 'text-sm'
        } whitespace-nowrap shrink-0`}
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
        <span>Valid Invoice</span>
      </span>
    );
  }

  if (status === 'mismatch') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-medium text-red-700 ${
          compact ? 'text-xs' : 'text-sm'
        } whitespace-nowrap shrink-0`}
      >
        <AlertOctagon className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
        <span>Total Mismatch</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium text-amber-700 ${
        compact ? 'text-xs' : 'text-sm'
      } whitespace-nowrap shrink-0`}
    >
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
      <span>Missing or Uncertain</span>
    </span>
  );
}
