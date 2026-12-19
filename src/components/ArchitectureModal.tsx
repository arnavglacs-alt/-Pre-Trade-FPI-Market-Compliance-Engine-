import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { RuleTag } from './StatusBadge';

interface ArchitectureModalProps {
  open: boolean;
  onClose: () => void;
}

const ARCH_SECTIONS = [
  {
    id: 'pipeline',
    title: 'End-to-End Pre-Trade Pipeline',
    badge: 'Architecture',
    body: [
      'Order Entry & Batch Simulator (React) submits structured JSON payloads to the Express compliance gateway (/api/validate-order and /api/validate-batch).',
      'Every order runs sequentially through hard-reject gates (R01 License Gate → R02 Merger Freeze → R04 Investor Group Cap) before soft manual-review checks (R03 Closing Auction Guard).',
      'Only APPROVED BUY orders accrue toward the investor group’s cumulative ₹50 Cr concentration limit, ensuring rejected or flagged trades never distort headroom.',
      'All decisions, rule evaluation traces, and sub-millisecond latencies are appended to the in-memory audit trail and streamable as a regulatory CSV (/api/audit-trail/export).',
    ],
  },
  {
    id: 'r01',
    title: 'License Gate & Home Regulator Verification',
    ruleId: 'R01' as const,
    mapping: 'SEBI (FPI) Regulations, 2019 — Regulation 4 (Eligibility Criteria)',
    body: [
      'SEBI requires every Foreign Portfolio Investor to hold an active home-country securities/banking regulator registration and an unexpired Certificate of Registration issued via a Designated Depository Participant (DDP).',
      'Rule R01 checks both conditions first. If home_regulator_active is false OR sebi_license_expiry is earlier than the current IST date, BOTH BUY and SELL orders are hard-rejected immediately.',
    ],
  },
  {
    id: 'r02',
    title: 'Merger Freeze & Type I Material Change',
    ruleId: 'R02' as const,
    mapping: 'SEBI (FPI) Regulations, 2019 — Regulation 22(1)(c) & Master Circular Type I Changes',
    body: [
      'Statutory mergers, amalgamations, demergers, and changes in beneficial ownership control qualify as Type I material changes requiring mandatory DDP/SEBI disclosure and reassessment.',
      'While merger_status is PENDING_REASSESSMENT, Rule R02 blocks all new BUY exposure across the affected entity. SELL orders remain permitted so desks can de-risk existing positions.',
      'The Gemini AI Corporate Action Scanner ingests raw merger announcements, extracts structured entities and materiality flags, and flips matching entities directly to PENDING_REASSESSMENT.',
    ],
  },
  {
    id: 'r04',
    title: 'Investor Group Concentration Cap (₹50 Cr)',
    ruleId: 'R04' as const,
    mapping: 'SEBI Master Circular — Common Beneficial Ownership & Investor Group Aggregation',
    body: [
      'Under SEBI investor group clubbing rules, related FPIs sharing common ultimate beneficial owners or control share a single group_id so concentration limits cannot be bypassed by splitting orders across funds.',
      'Rule R04 sums all APPROVED BUY notional values by group_id. Any new BUY order that pushes projected cumulative group exposure above ₹50,00,00,000 (₹50 Cr) is hard-rejected prior to soft auction review.',
    ],
  },
  {
    id: 'r03',
    title: 'Closing Auction Guard (15:15–15:30 IST)',
    ruleId: 'R03' as const,
    mapping: 'BSE & NSE Closing Session Surveillance / VWAP Manipulation Controls',
    body: [
      'Indian cash equities compute the official closing price during the final trading window (15:00–15:30 IST, with heightened surveillance across the 15:15–15:30 IST closing auction / reference pricing period).',
      'Rule R03 flags any order submitted between 15:15 and 15:30 IST (inclusive) whose total value exceeds 3× the entity’s 30-day average order value, routing it for manual compliance officer review.',
    ],
  },
];

export function ArchitectureModal({ open, onClose }: ArchitectureModalProps) {
  const [openSectionIds, setOpenSectionIds] = useState<Set<string>>(
    () => new Set(['pipeline', 'r01', 'r02'])
  );

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggle = (id: string) => {
    setOpenSectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="arch-modal-title"
        className="w-full max-w-3xl max-h-[86vh] bg-[#111720] border border-[#263344] rounded-lg flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#1F2A38] flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 id="arch-modal-title" className="font-display text-base font-semibold text-[#E6ECF2]">
              System Architecture &amp; SEBI Rule Mapping
            </h2>
            <p className="text-xs text-slate-400">
              How pre-trade engine gates map to SEBI FPI Regulations and BSE/NSE Closing Auction rules
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close architecture modal"
            className="w-8 h-8 rounded-md bg-[#0B0F14] border border-[#263344] hover:border-slate-500 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Collapsible Sections */}
        <div className="overflow-y-auto divide-y divide-[#1A2431] flex-1">
          {ARCH_SECTIONS.map((sec) => {
            const isOpen = openSectionIds.has(sec.id);
            return (
              <div key={sec.id} className="bg-[#111720]">
                <button
                  type="button"
                  onClick={() => toggle(sec.id)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#151D29] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {sec.ruleId ? (
                      <RuleTag ruleId={sec.ruleId} />
                    ) : (
                      <span className="font-mono text-[11px] text-sky-300 border border-sky-800/60 bg-sky-950/40 rounded px-1.5 py-0.5 shrink-0">
                        {sec.badge}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-[#E6ECF2] truncate">
                      {sec.title}
                    </span>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-6 pb-4 pt-1 flex flex-col gap-2 bg-[#0D131C]">
                    {sec.mapping && (
                      <span className="font-mono text-[11px] text-sky-300/90">
                        {sec.mapping}
                      </span>
                    )}
                    <ul className="flex flex-col gap-1.5 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                      {sec.body.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#1F2A38] bg-[#0E131B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setOpenSectionIds(new Set(ARCH_SECTIONS.map((s) => s.id)))}
              className="text-slate-400 hover:text-sky-300 transition-colors"
            >
              Expand all
            </button>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setOpenSectionIds(new Set())}
              className="text-slate-400 hover:text-sky-300 transition-colors"
            >
              Collapse all
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
