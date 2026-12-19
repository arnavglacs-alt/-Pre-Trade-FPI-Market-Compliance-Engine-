import { useMemo, useRef, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { formatLatency } from '../lib/format';
import type { AuditEntry, ComplianceStats } from '../types/compliance';

interface KpiCard3DProps {
  stats: ComplianceStats;
  entries: AuditEntry[];
}

interface CardSpec {
  id: string;
  label: string;
  value: string;
  sublabel: string;
  accent: string;
  glowRgba: string;
  data: { v: number }[];
}

function buildSparkline(entries: AuditEntry[], mode: 'total' | 'blocked' | 'latency' | 'frozen', fallbackVal: number) {
  // Sample chronological order of recent up to 16 entries
  const slice = [...entries].slice(0, 16).reverse();
  if (slice.length === 0) {
    return [{ v: 0 }, { v: fallbackVal }, { v: fallbackVal }];
  }
  if (mode === 'latency') {
    return slice.map((e) => ({ v: Number(e.latency_ms.toFixed(3)) }));
  }
  let running = 0;
  return slice.map((e, i) => {
    if (mode === 'total') {
      running += 1;
      return { v: running };
    }
    if (mode === 'blocked') {
      if (e.status === 'REJECTED') running += 1;
      return { v: running };
    }
    // frozen trend reflects active entities calmly with tiny variation for shape
    return { v: Math.max(0, fallbackVal + (i === slice.length - 1 ? 0 : 0)) };
  });
}

function TiltCard({ card }: { card: CardSpec }) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 9,
      ry: (px - 0.5) * 9,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const gradientId = `spark-${card.id}`;

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transition: tilt.active ? 'transform 80ms ease-out' : 'transform 260ms ease-out',
      }}
      className="group relative overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827] p-4 shadow-lg shadow-black/25 hover:border-[#2E3D56]"
    >
      {/* Pointer-tracked glowing edge highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: tilt.active ? 1 : 0,
          background: `radial-gradient(240px circle at ${tilt.gx}% ${tilt.gy}%, ${card.glowRgba}, transparent 68%)`,
        }}
      />

      {/* Crisp top accent bar */}
      <div
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{ backgroundColor: card.accent, opacity: tilt.active ? 1 : 0.65 }}
      />

      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-[#94A3B8] uppercase">
            {card.label}
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
            {card.value}
          </p>
          <p className="mt-1 truncate text-xs text-[#64748B]">{card.sublabel}</p>
        </div>

        <div className="h-12 w-24 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={card.data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={card.accent} stopOpacity={0.38} />
                  <stop offset="95%" stopColor={card.accent} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke={card.accent}
                strokeWidth={1.75}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function KpiCard3D({ stats, entries }: KpiCard3DProps) {
  const cards = useMemo<CardSpec[]>(() => {
    const blockRate =
      stats.total_orders > 0
        ? `${((stats.blocked_trades / stats.total_orders) * 100).toFixed(1)}% block rate`
        : '0.0% block rate';
    return [
      {
        id: 'total',
        label: 'Orders Checked',
        value: stats.total_orders.toLocaleString('en-IN'),
        sublabel: `${stats.approved_trades} approved · ${stats.flagged_trades} flagged`,
        accent: '#06B6D4',
        glowRgba: 'rgba(6, 182, 212, 0.16)',
        data: buildSparkline(entries, 'total', stats.total_orders),
      },
      {
        id: 'blocked',
        label: 'Blocked Trades',
        value: stats.blocked_trades.toLocaleString('en-IN'),
        sublabel: blockRate,
        accent: '#F43F5E',
        glowRgba: 'rgba(244, 63, 94, 0.16)',
        data: buildSparkline(entries, 'blocked', stats.blocked_trades),
      },
      {
        id: 'latency',
        label: 'Avg Check Latency',
        value: formatLatency(stats.avg_latency_ms),
        sublabel: `p95 ${formatLatency(stats.p95_latency_ms)}`,
        accent: '#10B981',
        glowRgba: 'rgba(16, 185, 129, 0.16)',
        data: buildSparkline(entries, 'latency', stats.avg_latency_ms),
      },
      {
        id: 'frozen',
        label: 'Frozen Entities',
        value: String(stats.active_frozen_entities),
        sublabel: `${stats.inactive_or_expired_entities} license gated`,
        accent: '#F59E0B',
        glowRgba: 'rgba(245, 158, 11, 0.16)',
        data: buildSparkline(entries, 'frozen', stats.active_frozen_entities),
      },
    ];
  }, [stats, entries]);

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <TiltCard key={card.id} card={card} />
      ))}
    </div>
  );
}
