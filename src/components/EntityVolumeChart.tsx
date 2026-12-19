import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR } from '../lib/format';
import type { EntityVolumeStat } from '../types/compliance';

interface EntityVolumeChartProps {
  data: EntityVolumeStat[];
}

type MetricMode = 'volume' | 'count';

export function EntityVolumeChart({ data }: EntityVolumeChartProps) {
  const [mode, setMode] = useState<MetricMode>('volume');

  const chartData = data.map((row) => ({
    entity: row.short_name,
    fullName: row.name,
    entityId: row.entity_id,
    groupId: row.group_id,
    approved:
      mode === 'volume'
        ? Number((row.approved_volume / 10_000_000).toFixed(2))
        : row.approved_count,
    blocked:
      mode === 'volume'
        ? Number((row.blocked_volume / 10_000_000).toFixed(2))
        : row.blocked_count,
    approvedRaw: row.approved_volume,
    blockedRaw: row.blocked_volume,
    approvedCount: row.approved_count,
    blockedCount: row.blocked_count,
  }));

  const hasData = data.some(
    (d) =>
      d.approved_volume > 0 ||
      d.blocked_volume > 0 ||
      d.approved_count > 0 ||
      d.blocked_count > 0
  );

  return (
    <section
      aria-label="Approved vs. Blocked Trade Volume by FPI Entity"
      className="bg-[#111827] border border-[#1E293B] rounded-xl px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-sm font-semibold text-[#E5EDF7]">
            Approved vs. Blocked Trade Volume by FPI Entity
          </h2>
          <span className="text-xs text-slate-400">
            {mode === 'volume'
              ? 'Notional value in INR Crores (₹ Cr) across evaluated orders'
              : 'Number of approved vs. rejected orders per entity'}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-[#1E293B]">
          <button
            type="button"
            onClick={() => setMode('volume')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'volume'
                ? 'bg-[#0E2438] text-[#22D3EE]'
                : 'text-slate-400 hover:text-[#E5EDF7]'
            }`}
          >
            Volume (₹ Cr)
          </button>
          <button
            type="button"
            onClick={() => setMode('count')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'count'
                ? 'bg-[#0E2438] text-[#22D3EE]'
                : 'text-slate-400 hover:text-[#E5EDF7]'
            }`}
          >
            Order Count
          </button>
        </div>
      </div>

      {!hasData ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-center border border-dashed border-[#1F2A38] rounded-md">
          <p className="text-sm text-slate-300 font-medium">No approved or blocked trades yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Submit a trade or run the merger breach simulation to compare entity volumes.
          </p>
        </div>
      ) : (
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
              barGap={6}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1C2635" vertical={false} />
              <XAxis
                dataKey="entity"
                stroke="#64748B"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#1F2A38' }}
              />
              <YAxis
                stroke="#64748B"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={mode === 'volume'}
                tickFormatter={(val: number) =>
                  mode === 'volume' ? `₹${val}` : String(val)
                }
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
                labelFormatter={(_label, payload) => {
                  const item = payload?.[0]?.payload as
                    | { fullName?: string; groupId?: string }
                    | undefined;
                  return item ? `${item.fullName} (${item.groupId})` : '';
                }}
                formatter={(value: unknown, name: unknown, props: { payload?: { approvedRaw?: number; blockedRaw?: number; approvedCount?: number; blockedCount?: number } }) => {
                  const num = Number(value) || 0;
                  const key = String(name);
                  if (mode === 'volume') {
                    const raw =
                      key === 'Approved'
                        ? props.payload?.approvedRaw ?? num * 10_000_000
                        : props.payload?.blockedRaw ?? num * 10_000_000;
                    const cnt =
                      key === 'Approved'
                        ? props.payload?.approvedCount ?? 0
                        : props.payload?.blockedCount ?? 0;
                    return [`${formatINR(raw)} (${cnt} orders)`, key];
                  }
                  return [`${num} orders`, key];
                }}
              />
              <Legend
                iconType="square"
                iconSize={10}
                wrapperStyle={{ fontSize: '12px', color: '#94A3B8', paddingTop: '8px' }}
              />
              <Bar
                dataKey="approved"
                name="Approved"
                fill="#10B981"
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                dataKey="blocked"
                name="Blocked"
                fill="#F43F5E"
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
