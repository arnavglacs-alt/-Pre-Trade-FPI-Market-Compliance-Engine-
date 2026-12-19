import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldOff } from 'lucide-react';
import type { ComplianceStatus, MergerStatus, RuleId, RuleStepOutcome } from '../types/compliance';

export function StatusBadge({ status }: { status: ComplianceStatus }) {
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium tracking-wide bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        APPROVED
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium tracking-wide bg-rose-950/70 text-rose-300 border border-rose-700/50 whitespace-nowrap shrink-0">
        <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
        REJECTED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium tracking-wide bg-amber-950/70 text-amber-300 border border-amber-700/50 whitespace-nowrap shrink-0">
      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
      FLAGGED
    </span>
  );
}

export function MergerStatusBadge({ status }: { status: MergerStatus }) {
  if (status === 'PENDING_REASSESSMENT') {
    return (
      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide bg-rose-950/60 text-rose-300 border border-rose-700/50 whitespace-nowrap shrink-0">
        <ShieldOff className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
        PENDING_REASSESSMENT
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide bg-emerald-950/60 text-emerald-300 border border-emerald-700/50 whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      CLEAR
    </span>
  );
}

export function RuleTag({ ruleId }: { ruleId: RuleId | null }) {
  if (!ruleId) {
    return <span className="font-mono text-xs text-slate-500">—</span>;
  }
  const colorMap: Record<RuleId, string> = {
    R01: 'text-rose-300 border-rose-800/60 bg-rose-950/40',
    R02: 'text-rose-300 border-rose-800/60 bg-rose-950/40',
    R03: 'text-amber-300 border-amber-800/60 bg-amber-950/40',
    R04: 'text-orange-300 border-orange-700/60 bg-orange-950/40',
  };
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] font-medium border whitespace-nowrap shrink-0 ${colorMap[ruleId]}`}
    >
      {ruleId}
    </span>
  );
}

export function TraceOutcomeLabel({ outcome }: { outcome: RuleStepOutcome }) {
  const styles: Record<RuleStepOutcome, string> = {
    PASS: 'text-emerald-400',
    FAIL: 'text-rose-400',
    FLAG: 'text-amber-400',
    SKIPPED: 'text-slate-500',
  };
  return (
    <span className={`font-mono text-[11px] font-semibold tracking-wide ${styles[outcome]}`}>
      {outcome}
    </span>
  );
}
