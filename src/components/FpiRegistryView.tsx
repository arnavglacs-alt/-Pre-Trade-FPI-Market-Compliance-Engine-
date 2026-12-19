import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Globe2,
  LayoutGrid,
  List,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { formatINR, isLicenseExpired } from '../lib/format';
import type { EntityVolumeStat, FpiEntity } from '../types/compliance';

interface FpiRegistryViewProps {
  fpis: FpiEntity[];
  referenceDate: string;
  groupCapInr: number;
  entityStats: EntityVolumeStat[];
  onSelectFpi: (fpi: FpiEntity) => void;
}

type FilterMode = 'ALL' | 'CLEAR' | 'FROZEN' | 'LICENSE_GATED';

export function FpiRegistryView({
  fpis,
  referenceDate,
  groupCapInr,
  entityStats,
  onSelectFpi,
}: FpiRegistryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const statMap = useMemo(
    () => new Map(entityStats.map((s) => [s.entity_id, s])),
    [entityStats]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fpis.filter((fpi) => {
      const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
      const gated = !fpi.home_regulator_active || expired;

      if (filter === 'CLEAR' && (fpi.merger_status !== 'CLEAR' || gated)) return false;
      if (filter === 'FROZEN' && fpi.merger_status !== 'PENDING_REASSESSMENT') return false;
      if (filter === 'LICENSE_GATED' && !gated) return false;

      if (!q) return true;
      return (
        fpi.name.toLowerCase().includes(q) ||
        fpi.entity_id.toLowerCase().includes(q) ||
        fpi.country.toLowerCase().includes(q) ||
        fpi.group_id.toLowerCase().includes(q)
      );
    });
  }, [fpis, filter, search, referenceDate]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#1E293B] bg-[#111827] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by FPI name, ID, country, or group..."
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] py-2 pr-3 pl-9 text-xs text-white placeholder-[#64748B] focus:border-[#22D3EE] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([
            ['ALL', `All (${fpis.length})`],
            ['CLEAR', 'Compliant'],
            ['FROZEN', 'Merger Freeze'],
            ['LICENSE_GATED', 'License Gated'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                filter === key
                  ? 'border-[#22D3EE] bg-[#0E2438] text-[#22D3EE]'
                  : 'border-[#1E293B] bg-[#090D16] text-[#94A3B8] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}

          <div className="ml-1 inline-flex rounded-lg border border-[#1E293B] bg-[#090D16] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded-md p-1.5 transition ${
                viewMode === 'grid' ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#64748B] hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`rounded-md p-1.5 transition ${
                viewMode === 'table' ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#64748B] hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#1E293B] bg-[#111827] py-12 text-center text-sm text-[#94A3B8]">
          No FPI entities match the active search and filter criteria.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((fpi) => {
            const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
            const gated = !fpi.home_regulator_active || expired;
            const stat = statMap.get(fpi.entity_id);
            const exposure = stat?.group_approved_buy_exposure ?? 0;
            const pct = Math.min(100, groupCapInr > 0 ? (exposure / groupCapInr) * 100 : 0);

            return (
              <button
                key={fpi.entity_id}
                type="button"
                onClick={() => onSelectFpi(fpi)}
                className="group flex flex-col rounded-xl border border-[#1E293B] bg-[#111827] p-5 text-left transition hover:border-[#22D3EE]/70 hover:bg-[#141D30]"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-medium text-[#22D3EE]">
                      {fpi.entity_id}
                    </p>
                    <h3 className="mt-1 truncate font-display text-base font-semibold text-white group-hover:text-[#E0F2FE]">
                      {fpi.name}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      fpi.merger_status === 'PENDING_REASSESSMENT'
                        ? 'bg-rose-500/15 text-rose-300'
                        : gated
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {fpi.merger_status === 'PENDING_REASSESSMENT'
                      ? 'FROZEN'
                      : gated
                      ? 'R01 GATE'
                      : 'CLEAR'}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1">
                    <Globe2 className="h-3.5 w-3.5" />
                    {fpi.country}
                  </span>
                  <span className="font-mono text-[11px]">{fpi.group_id}</span>
                </div>

                <div className="mt-4 w-full space-y-1.5 border-t border-[#1E293B] pt-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#94A3B8]">Group BUY Exposure</span>
                    <span className="font-mono text-white tabular-nums">
                      {formatINR(exposure)} / {formatINR(groupCapInr)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 85 ? 'bg-rose-500' : pct >= 60 ? 'bg-amber-400' : 'bg-[#06B6D4]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3.5 flex w-full items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-medium text-[#CBD5E1]">
                    {gated ? (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                        {expired ? 'License Expired' : 'Regulator Inactive'}
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                        Exp: {fpi.sebi_license_expiry}
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-medium text-[#22D3EE]">
                    Inspect <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#1E293B] bg-[#111827]">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#0B1220] text-[11px] font-semibold tracking-[0.08em] text-[#94A3B8] uppercase">
              <tr>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Jurisdiction</th>
                <th className="px-4 py-3">License Expiry</th>
                <th className="px-4 py-3">Merger Status</th>
                <th className="px-4 py-3">Group Exposure</th>
                <th className="px-4 py-3 text-right">30d Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {filtered.map((fpi) => {
                const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
                const exposure = statMap.get(fpi.entity_id)?.group_approved_buy_exposure ?? 0;
                return (
                  <tr
                    key={fpi.entity_id}
                    onClick={() => onSelectFpi(fpi)}
                    className="cursor-pointer transition hover:bg-[#172033]/70"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{fpi.name}</p>
                      <p className="font-mono text-[11px] text-[#22D3EE]">{fpi.entity_id}</p>
                    </td>
                    <td className="px-4 py-3 text-[#CBD5E1]">
                      {fpi.country}
                      <span className="ml-2 text-[11px] text-[#64748B]">
                        ({fpi.home_regulator_active ? 'Active' : 'Inactive'})
                      </span>
                    </td>
                    <td className={`px-4 py-3 font-mono ${expired ? 'text-rose-400' : 'text-[#CBD5E1]'}`}>
                      {fpi.sebi_license_expiry}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          fpi.merger_status === 'CLEAR'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {fpi.merger_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#CBD5E1] tabular-nums">
                      {formatINR(exposure)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-white tabular-nums">
                      {formatINR(fpi.avg_30d_order_value)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
