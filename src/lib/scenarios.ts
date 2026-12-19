import type { FpiEntity, OrderInput } from '../types/compliance';

const NSE_UNIVERSE = [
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

export const DEMO_MERGER_NOTICE_TEXT =
  'Apex Global Fund has entered into a statutory merger effective today with Straits Multi-Strategy VCC. Under the scheme of amalgamation approved by the board, beneficial ownership and fund assets will be consolidated into a surviving Singapore VCC entity.';

export function buildValidTradeOrder(fpis: FpiEntity[], referenceDate: string): OrderInput {
  const compliant =
    fpis.find(
      (f) =>
        f.home_regulator_active &&
        f.sebi_license_expiry >= referenceDate &&
        f.merger_status === 'CLEAR'
    ) ??
    fpis[0];

  return {
    entity_id: compliant?.entity_id ?? 'FPI-SG-1042',
    ticker: 'RELIANCE',
    side: 'BUY',
    quantity: 1200,
    price: 2840,
    order_time: '11:20',
  };
}

export function buildMergerBreach64Orders(entityId: string): OrderInput[] {
  return Array.from({ length: 64 }, (_, idx) => {
    const pick = NSE_UNIVERSE[idx % NSE_UNIVERSE.length];
    const qtyBase = 800 + (idx % 8) * 250;
    const minute = 10 + Math.floor(idx / 3);
    const hour = 10 + Math.floor(minute / 60);
    const mm = minute % 60;
    return {
      entity_id: entityId,
      ticker: pick.symbol,
      side: 'BUY',
      quantity: qtyBase,
      price: Number((pick.price + (idx % 5) * 2.5).toFixed(2)),
      order_time: `${String(hour).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    };
  });
}

/**
 * Generates 200 mixed orders across 4 balanced cohorts (50 each):
 * 1. Valid trades from compliant entities (within auction & group cap rules)
 * 2. R01 breaches (expired license Kansai Sovereign Holdings + inactive regulator Thames Capital UK)
 * 3. R02 breaches (BUY orders from merged entity Orion Mauritius Partners)
 * 4. R03 closing auction spikes at 15:20 IST (>3x 30-day average order value)
 */
export function buildStressTest200Orders(): OrderInput[] {
  const orders: OrderInput[] = [];

  for (let i = 0; i < 200; i += 1) {
    const pick = NSE_UNIVERSE[i % NSE_UNIVERSE.length];
    const cohort = i % 4;

    if (cohort === 0) {
      // Valid compliant order (alternating SELL & small BUY to stay clean)
      const isSell = i % 8 === 0;
      const qty = Math.max(100, Math.round(6_000_000 / pick.price));
      orders.push({
        entity_id: i % 12 === 0 ? 'FPI-LU-5520' : 'FPI-SG-1042',
        ticker: pick.symbol,
        side: isSell ? 'SELL' : 'BUY',
        quantity: qty,
        price: Number((pick.price + (i % 7)).toFixed(2)),
        order_time: `${String(10 + (i % 4)).padStart(2, '0')}:${String((i * 3) % 55).padStart(2, '0')}`,
      });
    } else if (cohort === 1) {
      // Expired license (Kansai) or inactive home regulator (Thames) -> R01
      const expiredEntity = i % 8 === 1 ? 'FPI-JP-4105' : 'FPI-GB-2088';
      const qty = Math.max(500, Math.round(15_000_000 / pick.price));
      orders.push({
        entity_id: expiredEntity,
        ticker: pick.symbol,
        side: i % 3 === 0 ? 'SELL' : 'BUY',
        quantity: qty,
        price: pick.price,
        order_time: `${String(11 + (i % 3)).padStart(2, '0')}:${String((i * 7) % 55).padStart(2, '0')}`,
      });
    } else if (cohort === 2) {
      // Merged entity BUY -> R02
      const qty = Math.max(400, Math.round(18_000_000 / pick.price));
      orders.push({
        entity_id: 'FPI-MU-3319',
        ticker: pick.symbol,
        side: 'BUY',
        quantity: qty,
        price: Number((pick.price + (i % 4) * 1.5).toFixed(2)),
        order_time: `${String(12 + (i % 3)).padStart(2, '0')}:${String((i * 5) % 55).padStart(2, '0')}`,
      });
    } else {
      // 15:20 IST closing auction spike (>3x 30d avg; using SELL on Nordic LU so R03 flags cleanly without capping R04)
      const isBuySpike = i % 8 === 3;
      const targetAvg = isBuySpike ? 25_000_000 : 18_000_000;
      const targetNotional = targetAvg * 3.4; // ~₹6.12 Cr to ₹8.5 Cr
      const qty = Math.max(1000, Math.round(targetNotional / pick.price));
      orders.push({
        entity_id: isBuySpike ? 'FPI-SG-1042' : 'FPI-LU-5520',
        ticker: pick.symbol,
        side: isBuySpike ? 'BUY' : 'SELL',
        quantity: qty,
        price: pick.price,
        order_time: '15:20',
      });
    }
  }

  return orders;
}
