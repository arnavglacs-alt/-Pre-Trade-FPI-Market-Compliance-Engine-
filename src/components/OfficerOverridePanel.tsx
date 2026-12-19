import { useState } from 'react';
import { formatDateTimeIST, formatINR, isLicenseExpired } from '../lib/format';
import type { FpiEntity, MergerStatus, OverrideRecord } from '../types/compliance';
import { MergerStatusBadge } from './StatusBadge';

interface OfficerOverridePanelProps {
  fpis: FpiEntity[];
  overrides: OverrideRecord[];
  referenceDate: string;
  onToggleStatus: (
    entityId: string,
    nextStatus: MergerStatus,
    auditNote: string
  ) => Promise<void>;
  expanded?: boolean;
}

export function OfficerOverridePanel({
  fpis,
  overrides,
  referenceDate,
  onToggleStatus,
  expanded = false,
}: OfficerOverridePanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetStatus, setTargetStatus] = useState<MergerStatus>('CLEAR');
  const [auditNote, setAuditNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openEditor = (entity: FpiEntity) => {
    const next: MergerStatus =
      entity.merger_status === 'PENDING_REASSESSMENT' ? 'CLEAR' : 'PENDING_REASSESSMENT';
    setEditingId(entity.entity_id);
    setTargetStatus(next);
    setAuditNote(
      next === 'CLEAR'
        ? 'Type I material change filing reviewed and cleared.'
        : 'Flagged for reassessment following corporate action disclosure.'
    );
    setError(null);
  };

  const handleConfirm = async (entityId: string) => {
    if (auditNote.trim().length < 4) {
      setError('Audit note must be at least 4 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onToggleStatus(entityId, targetStatus, auditNote.trim());
      setEditingId(null);
      setAuditNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save override.');
    } finally {
      setSaving(false);
    }
  };

  const visibleOverrides = expanded ? overrides : overrides.slice(0, 4);

  return (
    <section
      aria-label="Compliance Officer Override"
      className="bg-[#111720] border border-[#1F2A38] rounded-lg flex flex-col min-w-0"
    >
      <div className="px-5 py-4 border-b border-[#1F2A38] flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
          Compliance Officer Override
        </h2>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
          {fpis.length} FPIs
        </span>
      </div>

      {/* Entity Override Table */}
      <div className="overflow-x-auto">
        {expanded ? (
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead className="bg-[#141B26] border-b border-[#1F2A38]">
              <tr className="text-[11px] font-medium text-slate-400 tracking-wide">
                <th className="py-2.5 pl-5 pr-3">Entity</th>
                <th className="py-2.5 px-3">Jurisdiction</th>
                <th className="py-2.5 px-3">Home Reg.</th>
                <th className="py-2.5 px-3">License Expiry</th>
                <th className="py-2.5 px-3 text-right">30d Avg Value</th>
                <th className="py-2.5 px-3">Merger Status</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2431]">
              {fpis.map((fpi) => {
                const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
                const isEditing = editingId === fpi.entity_id;
                return (
                  <tr key={fpi.entity_id} className="text-xs hover:bg-[#141C27]">
                    <td className="py-3 pl-5 pr-3">
                      <div className="flex flex-col">
                        <span className="font-medium text-[#E6ECF2]">{fpi.name}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {fpi.entity_id} · {fpi.group_id}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-300">{fpi.country}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[11px] font-medium ${
                          fpi.home_regulator_active ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {fpi.home_regulator_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">
                      <span className={expired ? 'text-rose-300' : 'text-slate-300'}>
                        {fpi.sebi_license_expiry}
                      </span>
                      {expired && (
                        <span className="ml-1.5 text-[10px] text-rose-400">Expired</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums">
                      {formatINR(fpi.avg_30d_order_value)}
                    </td>
                    <td className="py-3 px-3">
                      <MergerStatusBadge status={fpi.merger_status} />
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      {!isEditing ? (
                        <button
                          type="button"
                          onClick={() => openEditor(fpi)}
                          className="h-7 px-2.5 rounded border border-[#263344] bg-[#0B0F14] hover:border-sky-500/60 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          {fpi.merger_status === 'PENDING_REASSESSMENT'
                            ? 'Mark CLEAR'
                            : 'Freeze Entity'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-sky-300 font-medium">Editing below</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <ul className="divide-y divide-[#1A2431]">
            {fpis.map((fpi) => {
              const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
              const isEditing = editingId === fpi.entity_id;
              return (
                <li key={fpi.entity_id} className="px-5 py-3.5 flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#E6ECF2] truncate">
                        {fpi.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                        {fpi.entity_id} · {fpi.country}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : openEditor(fpi))}
                      className="h-7 px-2.5 rounded border border-[#263344] bg-[#0B0F14] hover:border-sky-500/60 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      {isEditing
                        ? 'Cancel'
                        : fpi.merger_status === 'PENDING_REASSESSMENT'
                        ? 'Set Clear'
                        : 'Freeze'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <MergerStatusBadge status={fpi.merger_status} />
                    <span className="font-mono text-slate-400 tabular-nums">
                      {!fpi.home_regulator_active ? (
                        <span className="text-rose-300">Reg. Inactive</span>
                      ) : expired ? (
                        <span className="text-rose-300">Exp {fpi.sebi_license_expiry}</span>
                      ) : (
                        <span>Exp {fpi.sebi_license_expiry}</span>
                      )}
                    </span>
                  </div>

                  {isEditing && (
                    <div className="rounded-md bg-[#0B0F14] border border-[#263344] p-3 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400">New status</span>
                        <MergerStatusBadge status={targetStatus} />
                      </div>
                      <textarea
                        value={auditNote}
                        onChange={(e) => setAuditNote(e.target.value)}
                        rows={2}
                        maxLength={280}
                        placeholder="Enter compliance audit note..."
                        aria-label={`Audit note for ${fpi.name}`}
                        className="w-full rounded bg-[#111720] border border-[#263344] px-2.5 py-1.5 text-xs text-[#E6ECF2] placeholder:text-slate-600 focus:outline-none focus:border-sky-500 resize-none"
                      />
                      {error && <p className="text-[11px] text-rose-300">{error}</p>}
                      <button
                        type="button"
                        onClick={() => handleConfirm(fpi.entity_id)}
                        disabled={saving}
                        className="h-8 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        {saving ? 'Saving...' : 'Confirm Status Override'}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Expanded inline editor */}
      {expanded && editingId && (
        <div className="px-5 py-4 border-t border-[#1F2A38] bg-[#0E131B] flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">
                Override for{' '}
                <strong className="text-[#E6ECF2]">
                  {fpis.find((f) => f.entity_id === editingId)?.name}
                </strong>{' '}
                →
              </span>
              <MergerStatusBadge status={targetStatus} />
            </div>
            <input
              type="text"
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              maxLength={280}
              placeholder="Mandatory compliance audit note..."
              className="h-9 rounded-md bg-[#0B0F14] border border-[#263344] px-3 text-xs text-[#E6ECF2] focus:outline-none focus:border-sky-500"
            />
            {error && <p className="text-[11px] text-rose-300">{error}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="h-9 px-3 rounded-md border border-[#263344] bg-[#0B0F14] text-xs font-medium text-slate-300 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleConfirm(editingId)}
              disabled={saving}
              className="h-9 px-4 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Confirm Override'}
            </button>
          </div>
        </div>
      )}

      {/* Override Audit Log */}
      <div className="px-5 py-4 border-t border-[#1F2A38] bg-[#0E131B] rounded-b-lg flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-300">Override Audit Notes</span>
          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
            {overrides.length} logged
          </span>
        </div>

        {visibleOverrides.length === 0 ? (
          <p className="text-[11px] text-slate-500">No officer overrides recorded.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {visibleOverrides.map((rec) => (
              <li
                key={rec.override_id}
                className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3 py-2 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-slate-200 truncate">{rec.fpi_name}</span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {formatDateTimeIST(rec.changed_at)} IST
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-400">
                  {rec.previous_status} →{' '}
                  <span
                    className={
                      rec.new_status === 'CLEAR' ? 'text-emerald-300' : 'text-rose-300'
                    }
                  >
                    {rec.new_status}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">{rec.audit_note}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
