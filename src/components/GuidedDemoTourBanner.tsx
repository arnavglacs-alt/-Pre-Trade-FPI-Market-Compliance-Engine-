import { CheckCircle2, FileSearch, Loader2, Play, X, Zap } from 'lucide-react';

export interface TourOutcome {
  step: 1 | 2 | 3;
  title: string;
  summary: string;
  tone: 'success' | 'alert' | 'info' | 'error';
}

interface GuidedDemoTourBannerProps {
  busyStep: 1 | 2 | 3 | null;
  outcome: TourOutcome | null;
  onRunValidTrade: () => void;
  onRunMergerBreach: () => void;
  onRunGeminiScan: () => void;
  onDismiss: () => void;
}

export function GuidedDemoTourBanner({
  busyStep,
  outcome,
  onRunValidTrade,
  onRunMergerBreach,
  onRunGeminiScan,
  onDismiss,
}: GuidedDemoTourBannerProps) {
  const toneClasses: Record<TourOutcome['tone'], string> = {
    success: 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200',
    alert: 'bg-rose-950/50 border-rose-700/50 text-rose-200',
    info: 'bg-sky-950/50 border-sky-700/50 text-sky-200',
    error: 'bg-amber-950/50 border-amber-700/50 text-amber-200',
  };

  return (
    <section
      aria-label="Guided Demo Tour"
      className="bg-[#111827] border border-[#1E293B] rounded-xl px-5 py-4 flex flex-col gap-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-[#E5EDF7]">
              Guided Demo Tour
            </h2>
            <span className="text-[11px] text-[#94A3B8]">
              Try the full compliance engine in 30 seconds
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyStep !== null}
            onClick={onRunValidTrade}
            className="h-9 px-3 rounded-lg bg-[#090D16] hover:bg-emerald-950/50 border border-[#1E293B] hover:border-emerald-500/50 disabled:opacity-50 text-xs font-medium text-[#E5EDF7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {busyStep === 1 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            )}
            1) Test Valid Trade
          </button>

          <button
            type="button"
            disabled={busyStep !== null}
            onClick={onRunMergerBreach}
            className="h-9 px-3 rounded-lg bg-[#090D16] hover:bg-rose-950/50 border border-[#1E293B] hover:border-rose-500/50 disabled:opacity-50 text-xs font-medium text-[#E5EDF7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {busyStep === 2 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300 shrink-0" aria-hidden="true" />
            ) : (
              <Zap className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
            )}
            2) Replay 2026 Merger Breach (64 Orders)
          </button>

          <button
            type="button"
            disabled={busyStep !== null}
            onClick={onRunGeminiScan}
            className="h-9 px-3 rounded-lg bg-[#090D16] hover:bg-[#0E2438] border border-[#1E293B] hover:border-[#22D3EE]/50 disabled:opacity-50 text-xs font-medium text-[#E5EDF7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {busyStep === 3 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE] shrink-0" aria-hidden="true" />
            ) : (
              <FileSearch className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
            )}
            3) Scan Merger Notice with Gemini AI
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss Guided Demo Tour"
            className="h-9 w-8 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-[#172033] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {outcome && (
        <div
          role="status"
          className={`rounded-md border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${toneClasses[outcome.tone]}`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-semibold">{outcome.title}</span>
            <p className="opacity-90 leading-relaxed">{outcome.summary}</p>
          </div>
        </div>
      )}
    </section>
  );
}
