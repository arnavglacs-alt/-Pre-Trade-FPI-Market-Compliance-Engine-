import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ComplianceStats } from '../types/compliance';

interface AnalyticsBarProps {
  stats: ComplianceStats;
}

export function AnalyticsBar({ stats }: AnalyticsBarProps) {
  const data = [
    { name: 'R01 License', count: stats.rule_counts.R01, color: '#F43F5E' },
    { name: 'R02 Merger', count: stats.rule_counts.R02, color: '#FB7185' },
    { name: 'R04 Group Cap', count: stats.rule_counts.R04, color: '#F97316' },
    { name: 'R03 Auction', count: stats.rule_counts.R03, color: '#F59E0B' },
    { name: 'Passed', count: stats.rule_counts.PASS, color: '#10B981' },
  ];

  return (
    <section
      aria-label="Rule Evaluation Distribution"
      className="bg-[#111720] border border-[#1F2A38] rounded-lg px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
          Rule Outcome Distribution
        </h2>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {stats.total_orders} evaluated · avg {stats.avg_latency_ms.toFixed(3)} ms
        </span>
      </div>

      <div className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
            <XAxis
              dataKey="name"
              stroke="#64748B"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1F2A38' }}
            />
            <YAxis
              stroke="#64748B"
              fontSize={11}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.03)' }}
              contentStyle={{
                backgroundColor: '#0B0F14',
                border: '1px solid #263344',
                borderRadius: '6px',
                fontSize: '12px',
                color: '#E6ECF2',
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={56}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
