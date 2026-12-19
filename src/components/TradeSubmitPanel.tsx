import { useMemo, useState } from 'react';
import { Play, Zap } from 'lucide-react';
import { formatINR, isLicenseExpired } from '../lib/format';
import type {
  AuditEntry,
  EntityVolumeStat,
  FpiEntity,
  OrderInput,
  OrderSide,
  ValidateBatchResponse,
} from '../types/compliance';

const QUICK_TICKERS = [
  { symbol: 'RELIANCE', price: 2840 },
  { symbol: 'TCS', price: 4120 },
  { symbol: 'HDFCBANK', price: 1715 },
  { symbol: 'INFY', price: 1860 },
  { symbol: 'ICICIBANK', price: 1295 },
];

const BREACH_TICKERS = [
  { symbol: 'RELIANCE', price: 2840 },
  { symbol: 'TCS', price: 4120 },
  { symbol: 'HDFCBANK', price: 1715 },
  { symbol: 'INFY', price: 1860 },
  { symbol: 'ICICIBANK', price: 1295 },
  { symbol: 'BHARTIARTL', price: 1640 },
  { symbol: 'ITC', price: 478 },
  { symbol: 'LT', price: 3690 },
  { symbol: 'SBIN', price: 842 },
  { symbol: 'AXISBANK', price: 1185 },
  { symbol: 'KOTAKBANK', price: 1810 },
  { symbol: 'WIPRO', price: 562 },
  { symbol: 'SUNPHARMA', price: 1895 },
  { symbol: 'TATAMOTORS', price: 938 },
  { symbol: 'BAJFINANCE', price: 7120 },
  { symbol: 'MARUTI', price: 12350 },
];

interface TradeSubmitPanelProps {
  fpis: FpiEntity[];
  entityStats: EntityVolumeStat[];
  groupCapInr: number;
  referenceDate: string;
  onSubmitOrder: (order: OrderInput) => Promise<AuditEntry>;
  onSimulateBreach: (orders: OrderInput[]) => Promise<ValidateBatchResponse>;
}

export function TradeSubmitPanel({
  fpis,
  entityStats,
  groupCapInr,
  referenceDate,
  onSubmitOrder,
  onSimulateBreach,
}: TradeSubmitPanelProps) {
  const [entityId, setEntityId] = useState<string>('FPI-SG-1042');
  const [ticker, setTicker] = useState<string>('RELIANCE');
  const [side, setSide] = useState<OrderSide>('BUY');
  const [quantity, setQuantity] = useState<string>('5000');
  const [price, setPrice] = useState<string>('2840');
  const [orderTime, setOrderTime] = useState<string>('14:15');
  const [submitting, setSubmitting] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AuditEntry | null>(null);
  const [lastBatch, setLastBatch] = useState<ValidateBatchResponse | null>(null);

  const selectedEntity = useMemo(
    () => fpis.find((f) => f.entity_id === entityId) ?? fpis[0],
    [fpis, entityId]
  );

  const mergedEntity = useMemo(
    () =>
      fpis.find((f) => f.entity_id === 'FPI-MU-3319') ??
      fpis.find((f) => f.merger_status === 'PENDING_REASSESSMENT') ??
      fpis[0],
    [fpis]
  );

  const numericQty = Number(quantity) || 0;
  const numericPrice = Number(price) || 0;
  const orderValue = numericQty * numericPrice;
  const threshold = selectedEntity ? selectedEntity.avg_30d_order_value * 3 : 0;
  const valueMultiple =
    selectedEntity && selectedEntity.avg_30d_order_value > 0
      ? orderValue / selectedEntity.avg_30d_order_value
      : 0;
  const inClosingWindow = orderTime >= '15:15' && orderTime <= '15:30';
  const currentGroupExposure =
    entityStats.find((s) => s.entity_id === selectedEntity?.entity_id)
      ?.group_approved_buy_exposure ?? 0;
  const projectedGroupExposure =
    side === 'BUY' ? currentGroupExposure + orderValue : currentGroupExposure;
  const breachesGroupCap = side === 'BUY' && projectedGroupExposure > groupCapInr;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity) return;
    setError(null);
    setSubmitting(true);
    try {
      const entry = await onSubmitOrder({
        entity_id: selectedEntity.entity_id,
        ticker: ticker.trim().toUpperCase(),
        side,
        quantity: Math.round(Number(quantity)),
        price: Number(price),
        order_time: orderTime.trim(),
      });
      setLastResult(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to validate order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBreachSimulation = async () => {
    if (!mergedEntity) return;
    setError(null);
    setSimulating(true);
    setLastResult(null);
    try {
      const orders: OrderInput[] = Array.from({ length: 64 }, (_, idx) => {
        const pick = BREACH_TICKERS[idx % BREACH_TICKERS.length];
        const qtyBase = 800 + (idx % 8) * 250;
        const minute = 10 + Math.floor(idx / 3);
        const hour = 10 + Math.floor(minute / 60);
        const mm = minute % 60;
        return {
          entity_id: mergedEntity.entity_id,
          ticker: pick.symbol,
          side: 'BUY',
          quantity: qtyBase,
          price: Number((pick.price + (idx % 5) * 2.5).toFixed(2)),
          order_time: `${String(hour).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        };
      });
      const res = await onSimulateBreach(orders);
      setLastBatch(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch breach simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  return (
    <section
      aria-label="Submit Simulated Trade"
      className="bg-[#111827] border border-[#1E293B] rounded-xl flex flex-col overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-[#E5EDF7]">
          Submit Simulated Trade
        </h2>
        <span className="font-mono text-[11px] text-[#22D3EE] whitespace-nowrap shrink-0">
          IST Desk
        </span>
      </div>

      <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
        {/* Entity Select */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="fpi-select" className="text-xs font-medium text-slate-400">
            FPI Entity
          </label>
          <select
            id="fpi-select"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            className="w-full h-9 rounded-md bg-[#0B0F14] border border-[#263344] px-3 text-sm text-[#E6ECF2] focus:outline-none focus:border-sky-500 transition-colors"
          >
            {fpis.map((fpi) => (
              <option key={fpi.entity_id} value={fpi.entity_id}>
                {fpi.name} ({fpi.country})
              </option>
            ))}
          </select>

          {selectedEntity && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono pt-0.5">
              <span>{selectedEntity.entity_id}</span>
              <span aria-hidden="true">·</span>
              <span>30d Avg {formatINR(selectedEntity.avg_30d_order_value)}</span>
              {!selectedEntity.home_regulator_active && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-400">Regulator Inactive</span>
                </>
              )}
              {isLicenseExpired(selectedEntity.sebi_license_expiry, referenceDate) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-400">License Expired</span>
                </>
              )}
              {selectedEntity.merger_status === 'PENDING_REASSESSMENT' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">Merger Freeze</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Ticker */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticker-input" className="text-xs font-medium text-slate-400">
            Stock Ticker (NSE)
          </label>
          <input
            id="ticker-input"
            type="text"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            placeholder="RELIANCE"
            maxLength={20}
            required
            className="w-full h-9 rounded-md bg-[#0B0F14] border border-[#263344] px-3 font-mono text-sm text-[#E6ECF2] placeholder:text-slate-600 focus:outline-none focus:border-sky-500 transition-colors"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {QUICK_TICKERS.map((t) => (
              <button
                key={t.symbol}
                type="button"
                onClick={() => {
                  setTicker(t.symbol);
                  setPrice(String(t.price));
                }}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors whitespace-nowrap shrink-0 ${
                  ticker === t.symbol
                    ? 'bg-sky-950/60 border-sky-600/60 text-sky-200'
                    : 'bg-[#0B0F14] border-[#1F2A38] text-slate-400 hover:text-[#E6ECF2] hover:border-[#2B394C]'
                }`}
              >
                {t.symbol}
              </button>
            ))}
          </div>
        </div>

        {/* Side Segmented Toggle */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-400">Order Side</span>
          <div
            role="group"
            aria-label="Order Side"
            className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#0B0F14] border border-[#1F2A38]"
          >
            {(['BUY', 'SELL'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSide(s)}
                className={`h-8 rounded text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                  side === s
                    ? s === 'BUY'
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                      : 'bg-rose-950/80 text-rose-300 border border-rose-700/60'
                    : 'text-slate-400 hover:text-[#E6ECF2] border border-transparent'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Quantity & Price */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="qty-input" className="text-xs font-medium text-slate-400">
              Quantity
            </label>
            <input
              id="qty-input"
              type="number"
              min={1}
              max={10000000}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              className="w-full h-9 rounded-md bg-[#0B0F14] border border-[#263344] px-3 font-mono text-sm text-[#E6ECF2] tabular-nums focus:outline-none focus:border-sky-500 transition-colors"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="price-input" className="text-xs font-medium text-slate-400">
              Price (₹)
            </label>
            <input
              id="price-input"
              type="number"
              min={0.01}
              max={10000000}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
              className="w-full h-9 rounded-md bg-[#0B0F14] border border-[#263344] px-3 font-mono text-sm text-[#E6ECF2] tabular-nums focus:outline-none focus:border-sky-500 transition-colors"
            />
          </div>
        </div>

        {/* Order Value Readout */}
        <div className="flex flex-col gap-1.5 bg-[#0B0F14] border border-[#1F2A38] rounded-md px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Notional Value</span>
            <span className="font-mono font-medium text-[#E6ECF2] tabular-nums">
              {formatINR(orderValue)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500">vs. 3x avg ({formatINR(threshold)})</span>
            <span
              className={`font-mono tabular-nums ${
                valueMultiple > 3 ? 'text-amber-300' : 'text-slate-400'
              }`}
            >
              {valueMultiple.toFixed(2)}x avg
            </span>
          </div>
          <div className="h-1 w-full bg-[#161E29] rounded overflow-hidden mt-0.5">
            <div
              className={`h-full transition-all duration-150 ${
                valueMultiple > 3 ? 'bg-amber-400' : 'bg-sky-500'
              }`}
              style={{ width: `${Math.min(100, (valueMultiple / 4) * 100)}%` }}
            />
          </div>
          <div className="border-t border-[#1A2431] mt-1.5 pt-2 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500">
                R04 Group Cap ({selectedEntity?.group_id ?? 'Group'})
              </span>
              <span
                className={`font-mono tabular-nums ${
                  breachesGroupCap ? 'text-orange-300 font-medium' : 'text-slate-400'
                }`}
              >
                {formatINR(projectedGroupExposure)} / {formatINR(groupCapInr)}
              </span>
            </div>
            <div className="h-1 w-full bg-[#161E29] rounded overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  breachesGroupCap ? 'bg-orange-400' : 'bg-emerald-500/80'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    groupCapInr > 0 ? (projectedGroupExposure / groupCapInr) * 100 : 0
                  )}%`,
                }}
              />
            </div>
            {breachesGroupCap && (
              <span className="text-[11px] text-orange-300">
                Projected BUY exceeds ₹50.00 Cr investor group cap (Rule R04).
              </span>
            )}
          </div>
        </div>

        {/* Order Time (IST) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="time-input" className="text-xs font-medium text-slate-400">
              Order Time (IST)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOrderTime('10:30')}
                className="text-[11px] font-mono text-slate-400 hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
              >
                10:30 Regular
              </button>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setOrderTime('15:22')}
                className="text-[11px] font-mono text-amber-300/90 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0"
              >
                15:22 Auction
              </button>
            </div>
          </div>
          <input
            id="time-input"
            type="time"
            value={orderTime}
            onChange={(e) => setOrderTime(e.target.value)}
            required
            className="w-full h-9 rounded-md bg-[#0B0F14] border border-[#263344] px-3 font-mono text-sm text-[#E6ECF2] tabular-nums focus:outline-none focus:border-sky-500 transition-colors"
          />
          {inClosingWindow && (
            <span className="text-[11px] text-amber-300">
              Inside NSE closing auction guard window (15:15–15:30 IST)
            </span>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md bg-rose-950/50 border border-rose-800/60 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || simulating || !selectedEntity}
          className="h-10 w-full rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] disabled:opacity-50 text-[#090D16] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
          {submitting ? 'Checking Rules...' : 'Validate Order'}
        </button>

        {lastResult && (
          <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="font-mono text-slate-300">{lastResult.order_id}</span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
              <span
                className={
                  lastResult.status === 'APPROVED'
                    ? 'text-emerald-300 font-medium'
                    : lastResult.status === 'REJECTED'
                    ? 'text-rose-300 font-medium'
                    : 'text-amber-300 font-medium'
                }
              >
                {lastResult.status}
              </span>
              {lastResult.triggered_rule && (
                <>
                  <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono text-slate-400">{lastResult.triggered_rule}</span>
                </>
              )}
            </div>
            <span className="font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              {lastResult.latency_ms.toFixed(3)} ms
            </span>
          </div>
        )}
      </form>

      {/* Breach Simulation Scenario */}
      <div className="px-5 py-4 border-t border-[#1E293B] bg-[#0D1322] rounded-b-xl flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold text-[#E6ECF2]">
            Stress Test Scenario
          </span>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Fires 64 rapid BUY orders from{' '}
            <span className="text-slate-200 font-medium">
              {mergedEntity?.name ?? 'Orion Mauritius Partners'}
            </span>{' '}
            ({mergedEntity?.merger_status === 'PENDING_REASSESSMENT'
              ? 'currently frozen under R02'
              : 'currently cleared — R02 will allow'}
            ).
          </p>
        </div>

        <button
          type="button"
          onClick={handleBreachSimulation}
          disabled={simulating || submitting || !mergedEntity}
          className="h-10 w-full rounded-md bg-rose-950/70 hover:bg-rose-900/70 border border-rose-700/60 disabled:opacity-50 text-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 px-3"
        >
          <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {simulating ? 'Validating 64 Orders...' : 'Simulate 2026 Merger Breach (64 Orders)'}
        </button>

        {lastBatch && (
          <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3 py-2.5 flex flex-col gap-1 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-slate-300 font-medium">
                {lastBatch.batch_id} · {lastBatch.total_orders} orders
              </span>
              <span className="font-mono text-sky-300 tabular-nums">
                {lastBatch.total_elapsed_ms.toFixed(2)} ms total
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-slate-400 tabular-nums">
              <span className="text-rose-300">{lastBatch.rejected} rejected</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300">{lastBatch.approved} approved</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">{lastBatch.flagged} flagged</span>
            </div>
            <span className="text-slate-500 font-mono tabular-nums">
              Avg {lastBatch.avg_order_latency_ms.toFixed(3)} ms / order
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
