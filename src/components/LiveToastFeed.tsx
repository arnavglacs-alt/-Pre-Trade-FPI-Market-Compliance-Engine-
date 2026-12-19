import { AlertTriangle, Clock, ShieldAlert, Sparkles, X } from 'lucide-react';
import type { AuditEntry, RuleId } from '../types/compliance';

export interface ComplianceToast {
  id: string;
  ruleId: RuleId | 'AI-FREEZE';
  fpiName: string;
  latencyMs: number;
  tone: 'blocked' | 'flagged' | 'freeze';
  message: string;
  order?: AuditEntry;
}

interface LiveToastFeedProps {
  toasts: ComplianceToast[];
  onDismiss: (id: string) => void;
  onInspectOrder: (entry: AuditEntry) => void;
}

export function LiveToastFeed({
  toasts,
  onDismiss,
  onInspectOrder,
}: LiveToastFeedProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Live compliance notifications"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-[360px] flex-col gap-2.5"
    >
      {toasts.map((toast) => {
        const isFreeze = toast.tone === 'freeze';
        const isFlagged = toast.tone === 'flagged';

        const borderClass = isFreeze
          ? 'border-[#22D3EE]/50'
          : isFlagged
          ? 'border-amber-500/45'
          : 'border-rose-500/45';

        const badgeClass = isFreeze
          ? 'bg-[#0E2438] text-[#22D3EE] border-[#22D3EE]/35'
          : isFlagged
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
          : 'bg-rose-500/15 text-rose-300 border-rose-500/35';

        const barColor = isFreeze
          ? 'bg-[#22D3EE]'
          : isFlagged
          ? 'bg-amber-400'
          : 'bg-rose-500';

        const Icon = isFreeze ? Sparkles : isFlagged ? AlertTriangle : ShieldAlert;

        return (
          <div
            key={toast.id}
            role="status"
            onClick={() => {
              if (toast.order) {
                onInspectOrder(toast.order);
                onDismiss(toast.id);
              }
            }}
            className={`animate-toast-in pointer-events-auto relative overflow-hidden rounded-xl border bg-[#0D1322]/96 shadow-2xl shadow-black/60 backdrop-blur-md transition ${borderClass} ${
              toast.order ? 'cursor-pointer hover:bg-[#131C30]' : ''
            }`}
          >
            <div className="flex items-start gap-3 p-3.5">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${badgeClass}`}
              >
                <Icon className="h-4 w-4" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${badgeClass}`}
                    >
                      {toast.ruleId}
                    </span>
                    <span className="truncate text-xs font-semibold text-white">
                      {toast.fpiName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDismiss(toast.id);
                    }}
                    aria-label="Dismiss notification"
                    className="rounded p-0.5 text-[#64748B] transition hover:bg-[#1E293B] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#94A3B8]">
                  {toast.message}
                </p>

                <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
                  <span className="inline-flex items-center gap-1 text-[#CBD5E1]">
                    <Clock className="h-3 w-3 text-[#22D3EE]" />
                    {toast.latencyMs >= 10
                      ? `${toast.latencyMs.toFixed(1)} ms`
                      : `${toast.latencyMs.toFixed(3)} ms`}
                  </span>
                  {toast.order && (
                    <span className="text-[#22D3EE]">Inspect →</span>
                  )}
                </div>
              </div>
            </div>

            {/* Subtle auto-dismiss countdown strip */}
            <div className="h-[2px] w-full bg-[#1E293B]">
              <div className={`animate-toast-progress h-full ${barColor}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
