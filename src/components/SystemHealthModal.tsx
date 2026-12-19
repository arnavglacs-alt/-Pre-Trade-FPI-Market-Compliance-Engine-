import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Database,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchTelemetry } from '../lib/api';
import { formatTimestampIST } from '../lib/format';
import type { TelemetryResponse } from '../types/compliance';

interface SystemHealthModalProps {
  open: boolean;
  onClose: () => void;
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function SystemHealthModal({ open, onClose }: SystemHealthModalProps) {
  const [data, setData] = useState<TelemetryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedRoot, setCopiedRoot] = useState(false);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTelemetry();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadTelemetry();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, loadTelemetry]);

  if (!open) return null;

  const handleCopyRoot = async () => {
    if (!data?.merkle_root) return;
    try {
      await navigator.clipboard.writeText(data.merkle_root);
      setCopiedRoot(true);
      setTimeout(() => setCopiedRoot(false), 1600);
    } catch {
      setCopiedRoot(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Inspect System Health and SLA"
    >
      <div
        className="animate-backdrop-in fixed inset-0 bg-[#05080F]/80 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#1E293B] bg-[#0D1322] shadow-2xl shadow-black/70">
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-[#1E293B] bg-[#111827] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Activity className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-semibold text-white">
                System Health &amp; SLA Telemetry
              </h2>
              <p className="truncate font-mono text-[11px] text-[#94A3B8]">
                GET /api/telemetry · Real-time rule engine SLA &amp; SHA-256 chain
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadTelemetry()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#22D3EE]/50 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close telemetry modal"
              className="rounded-lg border border-[#1E293B] bg-[#090D16] p-1.5 text-[#94A3B8] transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loading && !data ? (
            <div className="py-16 text-center text-xs text-[#94A3B8]">
              Loading live engine telemetry...
            </div>
          ) : data ? (
            <>
              {/* Top SLA Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <TelemetryTile
                  label="API Uptime SLA"
                  value={`${data.uptime_pct.toFixed(2)}%`}
                  sub={`Session ${formatUptime(data.process_uptime_seconds)}`}
                  accent="emerald"
                />
                <TelemetryTile
                  label="p50 Latency"
                  value={`${data.latency_percentiles.p50_ms.toFixed(3)} ms`}
                  sub={`Min ${data.latency_percentiles.min_ms.toFixed(3)} ms`}
                  accent="cyan"
                />
                <TelemetryTile
                  label="p95 Latency"
                  value={`${data.latency_percentiles.p95_ms.toFixed(3)} ms`}
                  sub={`Avg ${data.latency_percentiles.avg_ms.toFixed(3)} ms`}
                  accent="cyan"
                />
                <TelemetryTile
                  label="p99 Latency"
                  value={`${data.latency_percentiles.p99_ms.toFixed(3)} ms`}
                  sub={`Max ${data.latency_percentiles.max_ms.toFixed(3)} ms`}
                  accent="amber"
                />
              </div>

              {/* Rule Cache + Latency Histogram */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {/* Rule Cache Hit Rate Card */}
                <section className="flex flex-col justify-between rounded-xl border border-[#1E293B] bg-[#111827] p-4 md:col-span-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.08em] text-[#22D3EE] uppercase">
                        <Database className="h-3.5 w-3.5" />
                        Rule Cache Hit Rate
                      </span>
                      <span className="font-mono text-xs text-emerald-300">
                        {data.rule_cache.active_rules}/4 Rules
                      </span>
                    </div>
                    <p className="mt-3 font-display text-3xl font-bold text-white tabular-nums">
                      {data.rule_cache.hit_rate_pct.toFixed(2)}%
                    </p>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#1E293B]">
                      <div
                        className="h-full rounded-full bg-[#06B6D4] transition-all"
                        style={{ width: `${Math.min(100, data.rule_cache.hit_rate_pct)}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#1E293B] pt-3 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="block text-[#64748B]">Hits</span>
                      <span className="text-white">{data.rule_cache.hits}</span>
                    </div>
                    <div>
                      <span className="block text-[#64748B]">Invalidations</span>
                      <span className="text-amber-300">{data.rule_cache.misses}</span>
                    </div>
                    <div>
                      <span className="block text-[#64748B]">Entities</span>
                      <span className="text-[#22D3EE]">{data.rule_cache.cached_entities}</span>
                    </div>
                  </div>
                </section>

                {/* Latency Histogram */}
                <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 md:col-span-7">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-[0.08em] text-[#CBD5E1] uppercase">
                      Latency Distribution ({data.total_evaluated} orders)
                    </span>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      Target &lt; 10.000 ms
                    </span>
                  </div>
                  <div className="h-[145px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.latency_buckets}
                        margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke="#64748B"
                          fontSize={10}
                          tickLine={false}
                          axisLine={{ stroke: '#1E293B' }}
                        />
                        <YAxis
                          stroke="#64748B"
                          fontSize={10}
                          allowDecimals={false}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                          contentStyle={{
                            backgroundColor: '#090D16',
                            border: '1px solid #1E293B',
                            borderRadius: '8px',
                            fontSize: '11px',
                            color: '#E5EDF7',
                          }}
                        />
                        <Bar
                          dataKey="count"
                          name="Orders"
                          fill="#06B6D4"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={36}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              {/* Audit Integrity Checksums */}
              <section className="space-y-2.5 rounded-xl border border-[#1E293B] bg-[#111827] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-xs font-semibold tracking-[0.08em] text-white uppercase">
                      Audit Integrity Checksums (SHA-256 Chain)
                    </h3>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      {data.chain_verified ? 'VERIFIED' : 'CHECK'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyRoot}
                    className="inline-flex items-center gap-1 rounded-md border border-[#1E293B] bg-[#090D16] px-2 py-1 font-mono text-[10px] text-[#CBD5E1] transition hover:border-[#22D3EE]/50 hover:text-white"
                  >
                    {copiedRoot ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedRoot ? 'Root Copied' : `Root ${data.merkle_root.slice(0, 12)}…`}
                  </button>
                </div>

                {data.checksums.length === 0 ? (
                  <p className="rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-4 text-center text-xs text-[#64748B]">
                    No audit records available to hash.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-x-auto overflow-y-auto rounded-lg border border-[#1E293B] bg-[#090D16]">
                    <table className="w-full min-w-[540px] text-left font-mono text-[11px]">
                      <thead className="sticky top-0 border-b border-[#1E293B] bg-[#0F172A] text-[10px] text-[#94A3B8] uppercase">
                        <tr>
                          <th className="px-3 py-2">Order</th>
                          <th className="px-3 py-2">Verdict</th>
                          <th className="px-3 py-2">Prev Hash</th>
                          <th className="px-3 py-2">SHA-256 Checksum</th>
                          <th className="px-3 py-2 text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B]/70 tabular-nums">
                        {data.checksums.map((row) => (
                          <tr key={row.order_id} className="hover:bg-[#111827]/70">
                            <td className="px-3 py-2 font-semibold text-white">{row.order_id}</td>
                            <td className="px-3 py-2">
                              <span
                                className={
                                  row.status === 'APPROVED'
                                    ? 'text-emerald-300'
                                    : row.status === 'REJECTED'
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                                }
                              >
                                {row.status}
                                {row.triggered_rule ? ` (${row.triggered_rule})` : ''}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[#64748B]">{row.prev_hash_short}…</td>
                            <td className="px-3 py-2 text-[#22D3EE]" title={row.hash}>
                              {row.hash_short}
                            </td>
                            <td className="px-3 py-2 text-right text-[#94A3B8]">
                              {formatTimestampIST(row.evaluated_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TelemetryTile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  accent: 'emerald' | 'cyan' | 'amber';
}) {
  const color =
    accent === 'emerald'
      ? 'text-emerald-300'
      : accent === 'amber'
      ? 'text-amber-300'
      : 'text-[#22D3EE]';
  return (
    <div className="rounded-xl border border-[#1E293B] bg-[#111827] px-3.5 py-3">
      <p className="text-[11px] font-medium text-[#94A3B8]">{label}</p>
      <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${color}`}>{value}</p>
      <p className="mt-0.5 font-mono text-[10px] text-[#64748B]">{sub}</p>
    </div>
  );
}
