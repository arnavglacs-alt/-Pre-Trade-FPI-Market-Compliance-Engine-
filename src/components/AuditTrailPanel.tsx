import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Search } from 'lucide-react';
import { formatINR, formatTimestampIST } from '../lib/format';
import type { AuditEntry, ComplianceStatus } from '../types/compliance';
import { RuleTag, StatusBadge, TraceOutcomeLabel } from './StatusBadge';

type FilterStatus = 'ALL' | ComplianceStatus;

interface AuditTrailPanelProps {
  entries: AuditEntry[];
  loading?: boolean;
  expanded?: boolean;
  title?: string;
  highlightedOrderId?: string | null;
  highlightedBatchId?: string | null;
  externalSearch?: string;
  onSelectOrder?: (entry: AuditEntry) => void;
}

export function AuditTrailPanel({
  entries,
  loading,
  expanded = false,
  title = 'Live Audit Trail',
  highlightedOrderId = null,
  highlightedBatchId = null,
  externalSearch = '',
  onSelectOrder,
}: AuditTrailPanelProps) {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL');
  const [query, setQuery] = useState('');
  const [openRowId, setOpenRowId] = useState<string | null>(null);

  useEffect(() => {
    if (externalSearch) {
      setQuery(externalSearch);
    }
  }, [externalSearch]);

  useEffect(() => {
    if (highlightedOrderId) {
      setStatusFilter('ALL');
      setQuery('');
      setOpenRowId(onSelectOrder ? null : highlightedOrderId);
    }
  }, [highlightedOrderId, onSelectOrder]);

  useEffect(() => {
    if (highlightedBatchId) {
      setStatusFilter('ALL');
      setQuery('');
      setOpenRowId(null);
    }
  }, [highlightedBatchId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'ALL' && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.order_id.toLowerCase().includes(q) ||
        entry.fpi_name.toLowerCase().includes(q) ||
        entry.ticker.toLowerCase().includes(q) ||
        (entry.triggered_rule ?? '').toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q)
      );
    });
  }, [entries, statusFilter, query]);

  const counts = useMemo(() => {
    let approved = 0;
    let rejected = 0;
    let flagged = 0;
    for (const e of entries) {
      if (e.status === 'APPROVED') approved += 1;
      else if (e.status === 'REJECTED') rejected += 1;
      else flagged += 1;
    }
    return { all: entries.length, approved, rejected, flagged };
  }, [entries]);

  const handleExportRegulatoryCsv = () => {
    const anchor = document.createElement('a');
    anchor.href = '/api/audit-trail/export';
    anchor.download = `sebi-regulatory-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const tabs: { id: FilterStatus; label: string; count: number }[] = [
    { id: 'ALL', label: 'All', count: counts.all },
    { id: 'REJECTED', label: 'Rejected', count: counts.rejected },
    { id: 'FLAGGED', label: 'Flagged', count: counts.flagged },
    { id: 'APPROVED', label: 'Approved', count: counts.approved },
  ];

  return (
    <section
      aria-label={title}
      className="bg-[#111827] border border-[#1E293B] rounded-xl flex flex-col min-w-0 overflow-hidden"
    >
      {/* Panel Header */}
      <div className="px-5 py-4 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="font-display text-sm font-semibold text-[#E5EDF7] whitespace-nowrap">
            {title}
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filtered.length} of {entries.length}
          </span>
          {onSelectOrder && (
            <span className="hidden sm:inline text-[11px] text-[#64748B]">
              Click any row to inspect waterfall &amp; JSON
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportRegulatoryCsv}
          disabled={entries.length === 0}
          className="h-8 px-3 rounded-lg bg-[#090D16] border border-[#1E293B] hover:border-[#22D3EE]/60 hover:text-[#22D3EE] disabled:opacity-40 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Export Regulatory Audit CSV
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="px-5 py-3 border-b border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1322]">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-[#1E293B] overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === tab.id
                  ? 'bg-[#0E2438] text-[#22D3EE]'
                  : 'text-slate-400 hover:text-[#E5EDF7]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="relative flex-1 sm:max-w-[240px]">
          <Search
            className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter ID, FPI, ticker..."
            aria-label="Filter audit trail"
            className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#090D16] border border-[#1E293B] text-xs text-[#E5EDF7] placeholder:text-slate-500 focus:outline-none focus:border-[#22D3EE] transition-colors"
          />
        </div>
      </div>

      {/* Table Container */}
      <div
        className={`overflow-x-auto overflow-y-auto ${
          expanded ? 'max-h-[680px]' : 'max-h-[520px]'
        }`}
      >
        <table className="w-full text-left border-collapse min-w-[660px]">
          <thead className="sticky top-0 z-10 bg-[#0F172A] border-b border-[#1E293B]">
            <tr className="text-[11px] font-medium text-slate-400 tracking-wide">
              <th className="py-2.5 pl-4 pr-2 w-[104px]">Order ID</th>
              <th className="py-2.5 px-2 w-[164px]">FPI Name</th>
              <th className="py-2.5 px-2 w-[112px]">Status</th>
              <th className="py-2.5 px-2 w-[68px]">Rule</th>
              <th className="py-2.5 px-2">Reason</th>
              <th className="py-2.5 pl-2 pr-4 text-right w-[90px]">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A2431]">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-3.5 pl-4 pr-2">
                    <div className="h-3.5 w-16 bg-[#1C2635] rounded" />
                  </td>
                  <td className="py-3.5 px-2">
                    <div className="h-3.5 w-28 bg-[#1C2635] rounded" />
                  </td>
                  <td className="py-3.5 px-2">
                    <div className="h-4 w-20 bg-[#1C2635] rounded" />
                  </td>
                  <td className="py-3.5 px-2">
                    <div className="h-4 w-9 bg-[#1C2635] rounded" />
                  </td>
                  <td className="py-3.5 px-2">
                    <div className="h-3.5 w-full max-w-[200px] bg-[#1C2635] rounded" />
                  </td>
                  <td className="py-3.5 pl-2 pr-4">
                    <div className="h-3.5 w-14 bg-[#1C2635] rounded ml-auto" />
                  </td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-14 px-6 text-center">
                  <p className="text-sm text-slate-300 font-medium">
                    {entries.length === 0
                      ? 'No compliance checks recorded yet'
                      : 'No orders match the current filter'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {entries.length === 0
                      ? 'Submit a simulated trade or run the 2026 Merger Breach stress test to populate the trail.'
                      : 'Clear the search box or switch the status filter to see all evaluated trades.'}
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((entry) => {
                const isOpen = openRowId === entry.order_id;
                const isHighlighted =
                  (highlightedOrderId !== null && entry.order_id === highlightedOrderId) ||
                  (highlightedBatchId !== null && entry.batch_id === highlightedBatchId);
                return (
                  <Fragment key={entry.order_id}>
                    <tr
                      onClick={() => {
                        if (onSelectOrder) {
                          onSelectOrder(entry);
                        } else {
                          setOpenRowId(isOpen ? null : entry.order_id);
                        }
                      }}
                      className={`text-xs transition-colors cursor-pointer ${
                        isHighlighted
                          ? entry.status === 'APPROVED'
                            ? 'bg-emerald-950/35 hover:bg-emerald-950/50'
                            : entry.status === 'REJECTED'
                            ? 'bg-rose-950/30 hover:bg-rose-950/45'
                            : 'bg-amber-950/30 hover:bg-amber-950/45'
                          : isOpen
                          ? 'bg-[#172033]'
                          : 'hover:bg-[#172033]/65'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 align-top">
                        <div className="flex items-center gap-1.5">
                          {isOpen ? (
                            <ChevronDown
                              className="w-3 h-3 text-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronRight
                              className="w-3 h-3 text-slate-600 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <div className="flex flex-col">
                            <span className="font-mono text-[#E6ECF2] font-medium tabular-nums whitespace-nowrap">
                              {entry.order_id}
                            </span>
                            {entry.batch_id && (
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
                                {entry.batch_id}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-2 align-top">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[#E6ECF2] font-medium truncate max-w-[156px]">
                            {entry.fpi_name}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap tabular-nums">
                            <span
                              className={
                                entry.side === 'BUY' ? 'text-emerald-400/90' : 'text-rose-400/90'
                              }
                            >
                              {entry.side}
                            </span>{' '}
                            {entry.ticker} · {entry.order_time} IST
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-2 align-top">
                        <StatusBadge status={entry.status} />
                      </td>

                      <td className="py-3 px-2 align-top">
                        <RuleTag ruleId={entry.triggered_rule} />
                      </td>

                      <td className="py-3 px-2 align-top">
                        <p className="text-slate-300 leading-relaxed line-clamp-2">
                          {entry.reason}
                        </p>
                      </td>

                      <td className="py-3 pl-2 pr-4 align-top text-right font-mono text-sky-300 tabular-nums whitespace-nowrap">
                        {entry.latency_ms.toFixed(3)} ms
                      </td>
                    </tr>

                    {!onSelectOrder && isOpen && (
                      <tr className="bg-[#0D131C]">
                        <td colSpan={6} className="px-6 py-4 border-t border-[#1F2A38]/80">
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400 tabular-nums">
                              <span>
                                Entity: <strong className="text-slate-200">{entry.entity_id}</strong> ({entry.group_id})
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Order: <strong className="text-slate-200">{entry.quantity.toLocaleString('en-IN')} × ₹{entry.price.toLocaleString('en-IN')}</strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Value: <strong className="text-slate-200">{formatINR(entry.order_value)}</strong> ({entry.value_multiple}× 30d avg)
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>Checked: {formatTimestampIST(entry.evaluated_at)} IST</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                              {entry.rule_trace.map((step) => (
                                <div
                                  key={step.rule_id}
                                  className="rounded-md bg-[#111720] border border-[#1F2A38] px-3 py-2.5 flex flex-col gap-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-medium text-[#E6ECF2]">
                                      <span className="font-mono text-slate-400 mr-1.5">
                                        {step.rule_id}
                                      </span>
                                      {step.rule_name}
                                    </span>
                                    <TraceOutcomeLabel outcome={step.outcome} />
                                  </div>
                                  <p className="text-[11px] text-slate-400 leading-relaxed">
                                    {step.detail}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
