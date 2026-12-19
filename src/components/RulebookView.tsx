import { formatINR, isLicenseExpired } from '../lib/format';
import type { EntityVolumeStat, FpiEntity } from '../types/compliance';
import { MergerStatusBadge, RuleTag } from './StatusBadge';

interface RulebookViewProps {
  fpis: FpiEntity[];
  entityStats: EntityVolumeStat[];
  groupCapInr: number;
  referenceDate: string;
}

const RULES = [
  {
    id: 'R01' as const,
    title: 'License Gate',
    action: 'Hard Reject',
    basis: 'SEBI (FPI) Regulations, 2019 — Reg. 4 Eligibility Criteria',
    condition: 'home_regulator_active === false OR sebi_license_expiry < current IST date',
    effect:
      'Blocks both BUY and SELL orders immediately and short-circuits subsequent rule checks.',
  },
  {
    id: 'R02' as const,
    title: 'Merger Freeze',
    action: 'Hard Reject (BUY only)',
    basis: 'SEBI Type I Material Change & Amalgamation Disclosure Rule',
    condition: 'side === "BUY" AND merger_status === "PENDING_REASSESSMENT"',
    effect:
      'Freezes new BUY exposure while parent or entity group awaits reassessment. SELL orders remain permitted for risk reduction.',
  },
  {
    id: 'R04' as const,
    title: 'Investor Group Concentration Cap',
    action: 'Hard Reject (BUY only)',
    basis: 'Investor Group Aggregate Exposure Limit (₹50 Crore INR)',
    condition:
      'side === "BUY" AND (approved BUY sum for group_id + order_value) > ₹50,00,00,000',
    effect:
      'Aggregates all approved BUY order values by group_id and rejects any new BUY order that pushes total group exposure above ₹50.00 Cr.',
  },
  {
    id: 'R03' as const,
    title: 'Closing Auction Guard',
    action: 'Flag for Manual Review',
    basis: 'NSE Closing Session Market Manipulation Surveillance Window',
    condition:
      'order_time between 15:15 and 15:30 IST (inclusive) AND (quantity × price) > 3 × avg_30d_order_value',
    effect:
      'Evaluated after hard-reject gates (R01, R02, R04). Routes oversized closing-session orders for manual compliance review.',
  },
];

export function RulebookView({
  fpis,
  entityStats,
  groupCapInr,
  referenceDate,
}: RulebookViewProps) {
  return (
    <div className="flex flex-col gap-6">
      <section className="bg-[#111720] border border-[#1F2A38] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1F2A38] flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
            Sequential Pre-Trade Rule Specification
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Reference Date: {referenceDate} (IST)
          </span>
        </div>

        <div className="divide-y divide-[#1A2431]">
          {RULES.map((rule, idx) => (
            <div key={rule.id} className="px-5 py-5 grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-3 flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <RuleTag ruleId={rule.id} />
                  <span className="text-sm font-semibold text-[#E6ECF2]">
                    {idx + 1}. {rule.title}
                  </span>
                </div>
                <span className="text-xs text-slate-400">{rule.action}</span>
              </div>

              <div className="md:col-span-5 flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-500">Condition</span>
                <code className="font-mono text-xs text-sky-200 bg-[#0B0F14] border border-[#1F2A38] rounded px-3 py-2 leading-relaxed">
                  {rule.condition}
                </code>
              </div>

              <div className="md:col-span-4 flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-500">{rule.basis}</span>
                <p className="text-xs text-slate-300 leading-relaxed">{rule.effect}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#111720] border border-[#1F2A38] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1F2A38]">
          <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
            Live FPI Eligibility Matrix
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead className="bg-[#141B26] border-b border-[#1F2A38]">
              <tr className="text-[11px] font-medium text-slate-400 tracking-wide">
                <th className="py-2.5 pl-5 pr-3">Entity</th>
                <th className="py-2.5 px-3">R01 License Gate</th>
                <th className="py-2.5 px-3">R02 Merger Status</th>
                <th className="py-2.5 px-3 text-right">R04 Group Exposure</th>
                <th className="py-2.5 px-3 text-right">30d Avg Value</th>
                <th className="py-2.5 pl-3 pr-5 text-right">R03 Flag Threshold (3×)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2431] text-xs">
              {fpis.map((fpi) => {
                const expired = isLicenseExpired(fpi.sebi_license_expiry, referenceDate);
                const r01Pass = fpi.home_regulator_active && !expired;
                const exposure =
                  entityStats.find((s) => s.entity_id === fpi.entity_id)
                    ?.group_approved_buy_exposure ?? 0;
                return (
                  <tr key={fpi.entity_id} className="hover:bg-[#141C27]">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-medium text-[#E6ECF2]">{fpi.name}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {fpi.entity_id} · {fpi.country} · {fpi.group_id}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {r01Pass ? (
                        <span className="text-emerald-300 font-medium">
                          Pass{' '}
                          <span className="font-mono text-[11px] text-slate-500">
                            (exp {fpi.sebi_license_expiry})
                          </span>
                        </span>
                      ) : (
                        <span className="text-rose-300 font-medium">
                          Reject{' '}
                          <span className="font-mono text-[11px] text-rose-400/90">
                            (
                            {!fpi.home_regulator_active
                              ? 'regulator inactive'
                              : `expired ${fpi.sebi_license_expiry}`}
                            )
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <MergerStatusBadge status={fpi.merger_status} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">
                      {formatINR(exposure)}
                      <span className="text-slate-500"> / {formatINR(groupCapInr)}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums">
                      {formatINR(fpi.avg_30d_order_value)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-amber-300 tabular-nums">
                      &gt; {formatINR(fpi.avg_30d_order_value * 3)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
