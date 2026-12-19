import { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  AlertTriangle,
} from 'lucide-react';
import { formatDateTimeIST, formatINR, formatINRFull } from '../lib/format';
import type { AuditEntry, FpiEntity, MergerStatus } from '../types/compliance';
import { SlideOverDrawer } from './SlideOverDrawer';
import { StatusBadge } from './StatusBadge';

interface OrderDetailDrawerProps {
  entry: AuditEntry | null;
  fpi: FpiEntity | null;
  onClose: () => void;
  onOverrideStatus: (entityId: string, nextStatus: MergerStatus, note: string) => Promise<void>;
}

export function OrderDetailDrawer({
  entry,
  fpi,
  onClose,
  onOverrideStatus,
}: OrderDetailDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!entry) return null;

  const maxStepMs = Math.max(
    0.005,
    ...entry.rule_trace.map((s) => s.latency_ms ?? 0)
  );
  const jsonText = JSON.stringify(entry, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleOverride = async (nextStatus: MergerStatus) => {
    if (!fpi) return;
    const trimmed = note.trim();
    if (trimmed.length < 4) {
      setError('Enter an audit note (at least 4 characters) before applying override.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onOverrideStatus(fpi.entity_id, nextStatus, trimmed);
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update entity status.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={Boolean(entry)}
      onClose={onClose}
      title={entry.order_id}
      subtitle={`${entry.fpi_name} · ${entry.entity_id} · ${entry.group_id}`}
      badge={<StatusBadge status={entry.status} />}
    >
      <div className="space-y-5">
        {/* Decision Reason Summary */}
        <div
          className={`rounded-xl border p-4 ${
            entry.status === 'APPROVED'
              ? 'border-emerald-500/30 bg-emerald-500/8'
              : entry.status === 'REJECTED'
              ? 'border-rose-500/30 bg-rose-500/8'
              : 'border-amber-500/30 bg-amber-500/8'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.1em] text-[#CBD5E1] uppercase">
              Compliance Verdict
            </span>
            <span className="font-mono text-xs text-[#94A3B8]">
              {entry.triggered_rule ? `Triggered: ${entry.triggered_rule}` : 'All Gates Passed'}
            </span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-white">{entry.reason}</p>
        </div>

        {/* Order Economics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <InfoTile label="Instrument" value={`${entry.side} ${entry.ticker}`} />
          <InfoTile label="Quantity" value={entry.quantity.toLocaleString('en-IN')} />
          <InfoTile label="Price" value={formatINRFull(entry.price)} />
          <InfoTile label="Order Value" value={formatINR(entry.order_value)} />
          <InfoTile label="30d Multiple" value={`${entry.value_multiple.toFixed(2)}×`} />
          <InfoTile label="Order Time" value={`${entry.order_time} IST`} />
        </div>

        {/* Rule Evaluation Waterfall */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#22D3EE] uppercase">
              Rule Evaluation Waterfall
            </h3>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3B8] tabular-nums">
              <Clock className="h-3 w-3" />
              Total: {entry.latency_ms.toFixed(3)} ms
            </span>
          </div>

          <div className="space-y-2 rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
            {entry.rule_trace.map((step) => {
              const stepMs = step.latency_ms ?? 0;
              const widthPct =
                step.outcome === 'SKIPPED' ? 0 : Math.max(8, Math.round((stepMs / maxStepMs) * 100));

              return (
                <div
                  key={step.rule_id}
                  className="rounded-lg border border-[#1E293B] bg-[#0B1220] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {step.outcome === 'PASS' && (
                        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                      {step.outcome === 'FAIL' && (
                        <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                      )}
                      {step.outcome === 'FLAG' && (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                      )}
                      {step.outcome === 'SKIPPED' && (
                        <SkipForward className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <span className="font-mono text-xs font-semibold text-[#22D3EE]">
                        {step.rule_id}
                      </span>
                      <span className="truncate text-xs font-medium text-white">
                        {step.rule_name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {step.outcome === 'SKIPPED' ? '0.000 ms' : `${stepMs.toFixed(4)} ms`}
                    </span>
                  </div>

                  {/* Proportional bar */}
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
                    <div
                      className={`h-full rounded-full ${
                        step.outcome === 'PASS'
                          ? 'bg-emerald-400'
                          : step.outcome === 'FAIL'
                          ? 'bg-rose-400'
                          : step.outcome === 'FLAG'
                          ? 'bg-amber-400'
                          : 'bg-slate-600'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">{step.detail}</p>
                </div>
              );
            })}
          </div>
          <p className="font-mono text-[11px] text-[#64748B]">
            Evaluated at {formatDateTimeIST(entry.evaluated_at)} IST
            {entry.batch_id ? ` · Batch ${entry.batch_id}` : ''}
          </p>
        </section>

        {/* Compliance Officer Override Action Panel */}
        {fpi && (
          <section className="space-y-3 rounded-xl border border-[#1E293B] bg-[#111827] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-[0.1em] text-[#E5EDF7] uppercase">
                Compliance Officer Override
              </h3>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  fpi.merger_status === 'CLEAR'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {fpi.merger_status}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Toggle merger freeze state for <span className="text-white">{fpi.name}</span>. Changes take effect immediately across R02.
            </p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Audit note (e.g., Verified Type I filing cleared by custodian)..."
              className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#22D3EE] focus:outline-none"
            />
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving || fpi.merger_status === 'CLEAR'}
                onClick={() => handleToggleOverride('CLEAR')}
                className="inline-flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
              >
                Set CLEAR
              </button>
              <button
                type="button"
                disabled={saving || fpi.merger_status === 'PENDING_REASSESSMENT'}
                onClick={() => handleToggleOverride('PENDING_REASSESSMENT')}
                className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
              >
                Freeze (PENDING_REASSESSMENT)
              </button>
            </div>
          </section>
        )}

        {/* Raw JSON Payload Inspection */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#94A3B8] uppercase">
              JSON Payload Inspector
            </h3>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1E293B] bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition hover:border-[#22D3EE] hover:text-white"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="max-h-72 overflow-auto rounded-xl border border-[#1E293B] bg-[#060911] p-3.5 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
            {jsonText}
          </pre>
        </section>
      </div>
    </SlideOverDrawer>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2.5">
      <p className="text-[11px] text-[#64748B]">{label}</p>
      <p className="mt-1 truncate font-mono text-xs font-semibold text-white tabular-nums">
        {value}
      </p>
    </div>
  );
}
