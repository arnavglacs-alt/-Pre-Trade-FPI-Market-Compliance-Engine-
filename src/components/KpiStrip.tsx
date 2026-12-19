import type { ComplianceStats } from '../types/compliance';

interface KpiStripProps {
  stats: ComplianceStats;
  loading?: boolean;
}

export function KpiStrip({ stats, loading }: KpiStripProps) {
  const blockRate =
    stats.total_orders > 0
      ? ((stats.blocked_trades / stats.total_orders) * 100).toFixed(1)
      : '0.0';

  const cards = [
    {
      label: 'Total Orders Checked',
      value: loading ? '—' : stats.total_orders.toLocaleString('en-IN'),
      meta: `${stats.approved_trades} approved · ${stats.flagged_trades} flagged`,
      accent: 'text-[#E6ECF2]',
    },
    {
      label: 'Blocked Trades',
      value: loading ? '—' : stats.blocked_trades.toLocaleString('en-IN'),
      meta: `${blockRate}% rejection rate across R01–R02`,
      accent: stats.blocked_trades > 0 ? 'text-rose-300' : 'text-[#E6ECF2]',
    },
    {
      label: 'Average Check Latency',
      value: loading ? '—' : `${stats.avg_latency_ms.toFixed(3)}`,
      unit: 'ms',
      meta: `p95 ${stats.p95_latency_ms.toFixed(3)} ms · max ${stats.max_latency_ms.toFixed(3)} ms`,
      accent: 'text-sky-300',
    },
    {
      label: 'Active Frozen Entities',
      value: loading ? '—' : String(stats.active_frozen_entities),
      meta: `${stats.inactive_or_expired_entities} license/regulator gated (R01)`,
      accent: stats.active_frozen_entities > 0 ? 'text-amber-300' : 'text-emerald-300',
    },
  ];

  return (
    <section
      aria-label="Key Compliance Metrics"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-[#111720] border border-[#1F2A38] rounded-lg px-5 py-4 flex flex-col justify-between gap-2 transition-colors hover:border-[#2B394C]"
        >
          <span className="text-xs font-medium text-slate-400 tracking-wide">
            {card.label}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${card.accent}`}
            >
              {card.value}
            </span>
            {card.unit && !loading && (
              <span className="font-mono text-xs text-slate-400">{card.unit}</span>
            )}
          </div>
          <span className="text-xs text-slate-500 tabular-nums truncate">
            {card.meta}
          </span>
        </div>
      ))}
    </section>
  );
}
