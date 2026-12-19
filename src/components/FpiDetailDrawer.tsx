import { useState } from 'react';
import { Calendar, Globe2, History, ShieldAlert, ShieldCheck } from 'lucide-react';
import { formatDateTimeIST, formatINR, isLicenseExpired } from '../lib/format';
import type {
  AuditEntry,
  EntityVolumeStat,
  FpiEntity,
  MergerStatus,
  OverrideRecord,
} from '../types/compliance';
import { SlideOverDrawer } from './SlideOverDrawer';
import { StatusBadge } from './StatusBadge';

interface FpiDetailDrawerProps {
  fpi: FpiEntity | null;
  referenceDate: string;
  groupCapInr: number;
  entityStat: EntityVolumeStat | null;
  entries: AuditEntry[];
  overrides: OverrideRecord[];
  onClose: () => void;
  onSelectOrder: (entry: AuditEntry) => void;
  onOverrideStatus: (entityId: string, nextStatus: MergerStatus, note: string) => Promise<void>;
}

export function FpiDetailDrawer({
  fpi,
  referenceDate,
  groupCapInr,
  entityStat,
  entries,
  overrides,
  onClose,
  onSelectOrder,
  onOverrideStatus,
}: FpiDetailDrawerProps) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!fpi) return null;

  const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
  const exposure = entityStat?.group_approved_buy_exposure ?? 0;
  const exposurePct = Math.min(100, groupCapInr > 0 ? (exposure / groupCapInr) * 100 : 0);
  const recentOrders = entries.filter((e) => e.entity_id === fpi.entity_id).slice(0, 8);
  const entityOverrides = overrides.filter((o) => o.entity_id === fpi.entity_id).slice(0, 6);

  const handleOverride = async (nextStatus: MergerStatus) => {
    const trimmed = note.trim();
    if (trimmed.length < 4) {
      setError('Please enter an audit note (at least 4 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onOverrideStatus(fpi.entity_id, nextStatus, trimmed);
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save override.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={Boolean(fpi)}
      onClose={onClose}
      title={fpi.name}
      subtitle={`${fpi.entity_id} · ${fpi.group_id}`}
      badge={
        <span
          className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
            fpi.merger_status === 'CLEAR'
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-rose-500/15 text-rose-300'
          }`}
        >
          {fpi.merger_status}
        </span>
      }
    >
      <div className="space-y-5">
        {/* License & Regulator Status Card */}
        <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-4">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-[#22D3EE] uppercase">
            License & Jurisdiction Vault
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-[#1E293B] bg-[#0B1220] p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <Globe2 className="h-3.5 w-3.5 text-[#22D3EE]" />
                Home Regulator
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                {fpi.home_regulator_active ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Active ({fpi.country})
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-4 w-4 text-rose-400" />
                    Inactive ({fpi.country})
                  </>
                )}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E293B] bg-[#0B1220] p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <Calendar className="h-3.5 w-3.5 text-[#22D3EE]" />
                SEBI License Expiry
              </p>
              <p
                className={`mt-1 font-mono text-sm font-semibold ${
                  expired ? 'text-rose-400' : 'text-emerald-300'
                }`}
              >
                {fpi.sebi_license_expiry}
                {expired ? ' (EXPIRED)' : ''}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#0B1220] px-3 py-2 text-xs">
            <span className="text-[#94A3B8]">30-Day Avg Order Value</span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {formatINR(fpi.avg_30d_order_value)}
            </span>
          </div>
        </section>

        {/* Group Concentration Exposure Bar (R04) */}
        <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#E5EDF7] uppercase">
              Group BUY Exposure (R04)
            </h3>
            <span className="font-mono text-xs text-[#94A3B8]">{fpi.group_id}</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
            <span className="text-lg font-bold text-white">{formatINR(exposure)}</span>
            <span className="text-xs text-[#94A3B8]">of {formatINR(groupCapInr)} cap</span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                exposurePct >= 85
                  ? 'bg-rose-500'
                  : exposurePct >= 60
                  ? 'bg-amber-400'
                  : 'bg-[#06B6D4]'
              }`}
              style={{ width: `${exposurePct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
            <span>{exposurePct.toFixed(1)}% utilized</span>
            <span>Headroom: {formatINR(Math.max(0, groupCapInr - exposure))}</span>
          </div>
        </section>

        {/* Compliance Officer Override Panel */}
        <section className="space-y-3 rounded-xl border border-[#1E293B] bg-[#111827] p-4">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-[#E5EDF7] uppercase">
            Compliance Officer Override
          </h3>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Mandatory audit note for SEBI Type I status override..."
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#22D3EE] focus:outline-none"
          />
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving || fpi.merger_status === 'CLEAR'}
              onClick={() => handleOverride('CLEAR')}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
            >
              Mark CLEAR
            </button>
            <button
              type="button"
              disabled={saving || fpi.merger_status === 'PENDING_REASSESSMENT'}
              onClick={() => handleOverride('PENDING_REASSESSMENT')}
              className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
            >
              Apply Merger Freeze
            </button>
          </div>
        </section>

        {/* Override Audit Notes */}
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.1em] text-[#94A3B8] uppercase">
            <History className="h-3.5 w-3.5" />
            Override History ({entityOverrides.length})
          </h3>
          {entityOverrides.length === 0 ? (
            <p className="rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-3 text-xs text-[#64748B]">
              No manual status overrides logged for this entity.
            </p>
          ) : (
            <div className="space-y-2">
              {entityOverrides.map((o) => (
                <div
                  key={o.override_id}
                  className="rounded-lg border border-[#1E293B] bg-[#111827] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#22D3EE]">{o.override_id}</span>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      {formatDateTimeIST(o.changed_at)} IST
                    </span>
                  </div>
                  <p className="mt-1 text-[#CBD5E1]">{o.audit_note}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#94A3B8]">
                    {o.previous_status} → {o.new_status} · {o.officer}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Entity Orders */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-[#94A3B8] uppercase">
            Recent Orders ({recentOrders.length})
          </h3>
          {recentOrders.length === 0 ? (
            <p className="rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-3 text-xs text-[#64748B]">
              No simulated trades submitted yet for this entity.
            </p>
          ) : (
            <div className="space-y-1.5">
              {recentOrders.map((ord) => (
                <button
                  key={ord.order_id}
                  type="button"
                  onClick={() => onSelectOrder(ord)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2.5 text-left transition hover:border-[#22D3EE]/60"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-white">
                      {ord.order_id} · {ord.side} {ord.ticker}
                    </p>
                    <p className="truncate text-[11px] text-[#94A3B8]">
                      {formatINR(ord.order_value)} · {ord.latency_ms.toFixed(3)} ms
                    </p>
                  </div>
                  <StatusBadge status={ord.status} />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </SlideOverDrawer>
  );
}
