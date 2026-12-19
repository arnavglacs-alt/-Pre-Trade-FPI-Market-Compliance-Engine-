import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSearch,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { formatDateTimeIST } from '../lib/format';
import type { FpiEntity, NoticeScanRecord, ScanAction } from '../types/compliance';
import { MergerStatusBadge } from './StatusBadge';

const SAMPLE_NOTICES = [
  {
    label: 'Apex Merger (Flips Status)',
    text: 'Apex Global Fund has entered into a statutory merger effective today with Straits Multi-Strategy VCC. Under the scheme of amalgamation approved by the board, beneficial ownership and fund assets will be consolidated into a surviving Singapore VCC entity.',
  },
  {
    label: 'Orion Merger (Prompt Example)',
    text: 'Orion Mauritius Partners has entered into a statutory merger effective today.',
  },
  {
    label: 'Nordic Routine Update',
    text: 'Nordic Horizon Equities announced the appointment of an independent non-executive director to its Luxembourg audit committee and scheduled its annual investor briefing for Q1 2027. No restructuring or ownership changes are proposed.',
  },
];

interface NoticeScannerViewProps {
  fpis: FpiEntity[];
  scans: NoticeScanRecord[];
  onScanNotice: (noticeText: string) => Promise<NoticeScanRecord>;
  onNavigateTab: (tab: 'dashboard' | 'overrides') => void;
}

function ActionOutcomeBanner({ scan }: { scan: NoticeScanRecord }) {
  const styles: Record<
    ScanAction,
    { wrapper: string; title: string; detail: string; Icon: typeof ShieldAlert }
  > = {
    FROZEN: {
      wrapper: 'bg-rose-950/60 border-rose-700/60 text-rose-200',
      title: 'SEBI Type I Freeze Applied',
      detail: `${scan.matched_fpi?.name ?? scan.extraction.entity_name} automatically updated from ${scan.previous_status} to PENDING_REASSESSMENT in the live registry. BUY orders will now be blocked by Rule R02.`,
      Icon: ShieldAlert,
    },
    ALREADY_FROZEN: {
      wrapper: 'bg-amber-950/60 border-amber-700/60 text-amber-200',
      title: 'Type I Material Change Confirmed (Already Frozen)',
      detail: `${scan.matched_fpi?.name ?? scan.extraction.entity_name} is already marked PENDING_REASSESSMENT. Rule R02 remains actively enforced.`,
      Icon: AlertTriangle,
    },
    NO_ACTION: {
      wrapper: 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200',
      title: 'No Material Change Detected',
      detail:
        'Announcement does not meet SEBI Type I merger/restructuring criteria. Registry status remains unchanged.',
      Icon: CheckCircle2,
    },
    UNMATCHED_ENTITY: {
      wrapper: 'bg-amber-950/50 border-amber-700/50 text-amber-200',
      title: 'Material Change Detected — Entity Not in Registry',
      detail: `Extracted entity "${scan.extraction.entity_name}" did not match an active FPI record. Manual compliance review recommended.`,
      Icon: AlertTriangle,
    },
  };

  const config = styles[scan.status_action];
  const Icon = config.Icon;

  return (
    <div className={`rounded-md border px-4 py-3 flex items-start gap-3 ${config.wrapper}`}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-xs font-semibold tracking-wide">{config.title}</span>
        <p className="text-xs opacity-90 leading-relaxed">{config.detail}</p>
      </div>
    </div>
  );
}

export function NoticeScannerView({
  fpis,
  scans,
  onScanNotice,
  onNavigateTab,
}: NoticeScannerViewProps) {
  const [noticeText, setNoticeText] = useState<string>(SAMPLE_NOTICES[0].text);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<NoticeScanRecord | null>(scans[0] ?? null);
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    if (scans.length > 0) {
      setActiveScan((prev) => (prev?.scan_id === scans[0].scan_id ? prev : scans[0]));
    }
  }, [scans]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noticeText.trim();
    if (trimmed.length < 10) {
      setError('Paste a corporate action or merger notice (at least 10 characters).');
      return;
    }
    setScanning(true);
    setError(null);
    try {
      const result = await onScanNotice(trimmed);
      setActiveScan(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to analyze corporate notice right now.'
      );
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Input Form */}
        <section
          aria-label="Corporate Notice Input"
          className="lg:col-span-5 bg-[#111720] border border-[#1F2A38] rounded-lg flex flex-col"
        >
          <div className="px-5 py-4 border-b border-[#1F2A38] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
              AI Corporate Action &amp; Merger Notice Scanner
            </h2>
            <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
              Gemini Structured Output
            </span>
          </div>

          <form onSubmit={handleSubmit} className="p-5 flex-1 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-400">Sample Notices</span>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_NOTICES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setNoticeText(sample.text);
                      setError(null);
                    }}
                    className="px-2.5 py-1 rounded text-[11px] font-medium bg-[#0B0F14] border border-[#263344] text-slate-300 hover:border-sky-500/60 hover:text-sky-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="notice-textarea" className="text-xs font-medium text-slate-400">
                  Raw Corporate Announcement / Merger Notice
                </label>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {noticeText.length} / 8000
                </span>
              </div>
              <textarea
                id="notice-textarea"
                value={noticeText}
                onChange={(e) => setNoticeText(e.target.value)}
                rows={7}
                maxLength={8000}
                placeholder='e.g. "Orion Mauritius Partners has entered into a statutory merger effective today"'
                className="w-full flex-1 min-h-[168px] rounded-md bg-[#0B0F14] border border-[#263344] p-3 text-sm text-[#E6ECF2] placeholder:text-slate-600 leading-relaxed focus:outline-none focus:border-sky-500 transition-colors resize-y"
              />
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Extracts entity identity and SEBI Type I material change classification. Matched merger or restructuring notices automatically update the entity&apos;s{' '}
                <span className="font-mono text-slate-300">merger_status</span> to{' '}
                <span className="font-mono text-rose-300">PENDING_REASSESSMENT</span>.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md bg-rose-950/50 border border-rose-800/60 px-3 py-2.5 text-xs text-rose-200 leading-relaxed"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={scanning || noticeText.trim().length < 10}
              className="h-10 w-full rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  Analyzing Notice with Gemini...
                </>
              ) : (
                <>
                  <FileSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Scan &amp; Enforce Notice
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right: Structured Extraction Result */}
        <section
          aria-label="Structured Extraction Result"
          className="lg:col-span-7 bg-[#111720] border border-[#1F2A38] rounded-lg flex flex-col"
        >
          <div className="px-5 py-4 border-b border-[#1F2A38] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
              Structured Compliance Extraction
            </h2>
            {activeScan && (
              <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 tabular-nums">
                <span>{activeScan.scan_id}</span>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300">{activeScan.latency_ms.toFixed(0)} ms</span>
                <button
                  type="button"
                  onClick={() => setShowRawJson((prev) => !prev)}
                  className="text-slate-300 hover:text-sky-300 underline underline-offset-2 transition-colors"
                >
                  {showRawJson ? 'Formatted' : 'Raw JSON'}
                </button>
              </div>
            )}
          </div>

          <div className="p-5 flex-1 flex flex-col gap-4">
            {!activeScan ? (
              <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center px-6">
                <FileSearch className="w-8 h-8 text-slate-600 mb-3" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-300">
                  Ready to inspect a corporate announcement
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md leading-relaxed">
                  Select a sample notice or paste a real regulatory filing, then run Scan &amp; Enforce Notice to extract structured compliance fields and trigger automatic Rule R02 freezes.
                </p>
              </div>
            ) : (
              <>
                <ActionOutcomeBanner scan={activeScan} />

                {showRawJson ? (
                  <pre className="rounded-md bg-[#0B0F14] border border-[#1F2A38] p-4 font-mono text-xs text-sky-200 overflow-x-auto leading-relaxed">
                    {JSON.stringify(activeScan.extraction, null, 2)}
                  </pre>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5">
                      <span className="text-[11px] text-slate-500 block">Extracted Entity Name</span>
                      <span className="text-sm font-semibold text-[#E6ECF2] mt-0.5 block">
                        {activeScan.extraction.entity_name}
                      </span>
                    </div>

                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5">
                      <span className="text-[11px] text-slate-500 block">Matched Registry ID</span>
                      <span className="font-mono text-sm text-sky-300 mt-0.5 block">
                        {activeScan.matched_fpi
                          ? `${activeScan.matched_fpi.entity_id} (${activeScan.matched_fpi.country})`
                          : 'No match found'}
                      </span>
                    </div>

                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5">
                      <span className="text-[11px] text-slate-500 block">SEBI Type I Material Change</span>
                      <span
                        className={`text-sm font-semibold mt-0.5 block ${
                          activeScan.extraction.is_material_change
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {activeScan.extraction.is_material_change ? 'Yes — Material Change' : 'No — Non-Material'}
                      </span>
                    </div>

                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5">
                      <span className="text-[11px] text-slate-500 block">Category &amp; Confidence</span>
                      <div className="flex items-center gap-2 mt-0.5 text-xs font-mono text-slate-200">
                        <span>{activeScan.extraction.change_category}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-400">
                          {activeScan.extraction.confidence} confidence
                        </span>
                      </div>
                    </div>

                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5 sm:col-span-2">
                      <span className="text-[11px] text-slate-500 block">Regulatory Summary</span>
                      <p className="text-xs text-slate-200 leading-relaxed mt-1">
                        {activeScan.extraction.summary}
                      </p>
                    </div>

                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5">
                      <span className="text-[11px] text-slate-500 block">Effective Date</span>
                      <span className="font-mono text-xs text-slate-200 mt-1 block">
                        {activeScan.extraction.effective_date || 'Unspecified'}
                      </span>
                    </div>

                    <div className="rounded-md bg-[#0B0F14] border border-[#1F2A38] px-3.5 py-2.5">
                      <span className="text-[11px] text-slate-500 block">Recommended Action</span>
                      <span className="text-xs text-slate-200 mt-1 block">
                        {activeScan.extraction.recommended_action}
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-auto pt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('dashboard')}
                    className="h-8 px-3 rounded-md bg-[#161E29] hover:bg-[#1E2938] border border-[#2B394C] text-xs font-medium text-[#E6ECF2] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    Test Trade in Dashboard
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('overrides')}
                    className="h-8 px-3 rounded-md bg-[#0B0F14] hover:bg-[#141C27] border border-[#263344] text-xs font-medium text-slate-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    View Officer Override Log
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Live FPI Registry Status Snapshot */}
      <section className="bg-[#111720] border border-[#1F2A38] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1F2A38] flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
            Live FPI Registry Status
          </h2>
          <span className="text-[11px] text-slate-500">
            Updates automatically when a Type I change is confirmed
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#1F2A38]">
          {fpis.map((fpi) => (
            <div key={fpi.entity_id} className="px-4 py-3.5 flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#E6ECF2] truncate">
                {fpi.name}
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                {fpi.entity_id} · {fpi.country}
              </span>
              <div className="pt-0.5">
                <MergerStatusBadge status={fpi.merger_status} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Scan History */}
      {scans.length > 0 && (
        <section className="bg-[#111720] border border-[#1F2A38] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1F2A38] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#E6ECF2]">
              Recent Notice Scans
            </h2>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {scans.length} recorded
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead className="bg-[#141B26] border-b border-[#1F2A38]">
                <tr className="text-[11px] font-medium text-slate-400 tracking-wide">
                  <th className="py-2.5 pl-5 pr-3">Scan ID</th>
                  <th className="py-2.5 px-3">Entity</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Outcome</th>
                  <th className="py-2.5 px-3 text-right">Latency</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Scanned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A2431] text-xs">
                {scans.map((scan) => (
                  <tr
                    key={scan.scan_id}
                    onClick={() => setActiveScan(scan)}
                    className={`cursor-pointer transition-colors ${
                      activeScan?.scan_id === scan.scan_id
                        ? 'bg-[#16202E]'
                        : 'hover:bg-[#141C27]'
                    }`}
                  >
                    <td className="py-2.5 pl-5 pr-3 font-mono text-slate-300 tabular-nums">
                      {scan.scan_id}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#E6ECF2]">
                      {scan.matched_fpi?.name ?? scan.extraction.entity_name}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                      {scan.extraction.change_category}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[11px] font-medium ${
                          scan.status_action === 'FROZEN'
                            ? 'text-rose-300'
                            : scan.status_action === 'NO_ACTION'
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {scan.status_action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-sky-300 tabular-nums">
                      {scan.latency_ms.toFixed(0)} ms
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatDateTimeIST(scan.scanned_at)} IST
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
