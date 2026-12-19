import {
  BookOpen,
  Download,
  Gauge,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsBar } from './components/AnalyticsBar';
import { ArchitectureModal } from './components/ArchitectureModal';
import { ArchitecturePipeline3D } from './components/ArchitecturePipeline3D';
import { AuditTrailPanel } from './components/AuditTrailPanel';
import { EntityVolumeChart } from './components/EntityVolumeChart';
import { FpiDetailDrawer } from './components/FpiDetailDrawer';
import { FpiRegistryView } from './components/FpiRegistryView';
import { GuidedDemoTourBanner, type TourOutcome } from './components/GuidedDemoTourBanner';
import { useAuth } from './components/AuthContext';
import { KpiCard3D } from './components/KpiCard3D';
import { LiveToastFeed, type ComplianceToast } from './components/LiveToastFeed';
import { NoticeScannerView } from './components/NoticeScannerView';
import { OrderDetailDrawer } from './components/OrderDetailDrawer';
import { RiskTopology3D, type PulseEvent } from './components/RiskTopology3D';
import { RulebookView } from './components/RulebookView';
import { Sidebar, type NavPageId } from './components/Sidebar';
import { SignInGate } from './components/SignInGate';
import { SignInModal } from './components/SignInModal';
import { SystemHealthModal } from './components/SystemHealthModal';
import { TopHeaderBar } from './components/TopHeaderBar';
import { TradeSubmitPanel } from './components/TradeSubmitPanel';
import {
  clearAuditTrail,
  fetchAuditTrail,
  fetchFpis,
  fetchRules,
  fetchScanHistory,
  scanCorporateNotice,
  submitBatchOrders,
  submitOrder,
  toggleRule,
  updateMergerStatus,
} from './lib/api';
import {
  DEMO_MERGER_NOTICE_TEXT,
  buildMergerBreach64Orders,
  buildStressTest200Orders,
  buildValidTradeOrder,
} from './lib/scenarios';
import type {
  AuditEntry,
  ComplianceStats,
  ComplianceStatus,
  FpiEntity,
  MergerStatus,
  NoticeScanRecord,
  OrderInput,
  OverrideRecord,
  RuleId,
  RuleMetric,
  ValidateBatchResponse,
} from './types/compliance';

const EMPTY_STATS: ComplianceStats = {
  total_orders: 0,
  approved_trades: 0,
  blocked_trades: 0,
  flagged_trades: 0,
  avg_latency_ms: 0,
  max_latency_ms: 0,
  p95_latency_ms: 0,
  active_frozen_entities: 0,
  inactive_or_expired_entities: 0,
  group_cap_inr: 500_000_000,
  rule_counts: { R01: 0, R02: 0, R03: 0, R04: 0, PASS: 0 },
  per_entity_stats: [],
};

const PAGE_TITLES: Record<NavPageId, string> = {
  command: 'Command Center',
  simulator: 'Trade Simulator & Stress Lab',
  registry: 'FPI Registry & Entity Vault',
  scanner: 'AI Merger Notice Scanner',
  ledger: 'Regulatory Audit Ledger',
  architecture: '3D Architecture & Rule Engine',
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('command');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [fpis, setFpis] = useState<FpiEntity[]>([]);
  const [overrides, setOverrides] = useState<OverrideRecord[]>([]);
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [scans, setScans] = useState<NoticeScanRecord[]>([]);
  const [rules, setRules] = useState<RuleMetric[]>([]);
  const [stats, setStats] = useState<ComplianceStats>(EMPTY_STATS);
  const [referenceDate, setReferenceDate] = useState<string>('2026-12-19');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [globalQuery, setGlobalQuery] = useState('');

  const [showTour, setShowTour] = useState(false);
  const [tourBusyStep, setTourBusyStep] = useState<1 | 2 | 3 | null>(null);
  const [tourOutcome, setTourOutcome] = useState<TourOutcome | null>(null);

  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [highlightedBatchId, setHighlightedBatchId] = useState<string | null>(null);

  const [stressTesting, setStressTesting] = useState(false);
  const [breachRunning, setBreachRunning] = useState(false);
  const [stressResult, setStressResult] = useState<ValidateBatchResponse | null>(null);
  const [breachResult, setBreachResult] = useState<ValidateBatchResponse | null>(null);
  const [togglingRule, setTogglingRule] = useState<RuleId | null>(null);

  const { user, authReady } = useAuth();
  const [selectedOrder, setSelectedOrder] = useState<AuditEntry | null>(null);
  const [selectedFpiId, setSelectedFpiId] = useState<string | null>(null);
  const [archModalOpen, setArchModalOpen] = useState(false);
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [toasts, setToasts] = useState<ComplianceToast[]>([]);

  const [pulseEvent, setPulseEvent] = useState<PulseEvent | null>(null);
  const pulseCounter = useRef(0);
  const toastCounter = useRef(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ComplianceToast, 'id'>) => {
    toastCounter.current += 1;
    const id = `toast-${toastCounter.current}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);
  }, []);

  const emitPulse = useCallback((status: ComplianceStatus, count = 1, hubHint?: string) => {
    pulseCounter.current += 1;
    setPulseEvent({ id: pulseCounter.current, status, count, hubHint });
  }, []);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const refreshRules = useCallback(async () => {
    try {
      const res = await fetchRules();
      setRules(res.rules);
    } catch {
      // Keep previous rules snapshot silently on transient refresh
    }
  }, []);

  const loadInitialState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [fpiRes, trailRes, scanRes, rulesRes] = await Promise.all([
        fetchFpis(),
        fetchAuditTrail(),
        fetchScanHistory(),
        fetchRules(),
      ]);
      setFpis(fpiRes.fpis);
      setOverrides(fpiRes.overrides);
      setReferenceDate(fpiRes.reference_date_ist);
      setEntries(trailRes.entries);
      setStats(trailRes.stats);
      setScans(scanRes.scans);
      setRules(rulesRes.rules);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to reach compliance engine API.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    void loadInitialState();
  }, [authReady, user, loadInitialState]);

  const selectedFpi = useMemo(
    () => (selectedFpiId ? fpis.find((f) => f.entity_id === selectedFpiId) ?? null : null),
    [fpis, selectedFpiId]
  );

  const orderEntity = useMemo(
    () =>
      selectedOrder
        ? fpis.find((f) => f.entity_id === selectedOrder.entity_id) ?? null
        : null,
    [fpis, selectedOrder]
  );

  const activeRuleCount = useMemo(
    () => rules.filter((r) => r.enabled).length,
    [rules]
  );

  const handleSubmitOrder = async (order: OrderInput): Promise<AuditEntry> => {
    const res = await submitOrder(order);
    setEntries((prev) => [res.entry, ...prev].slice(0, 500));
    setStats(res.stats);
    emitPulse(res.entry.status, 2, res.entry.fpi_name);
    if (res.entry.triggered_rule && (res.entry.status === 'REJECTED' || res.entry.status === 'FLAGGED')) {
      pushToast({
        ruleId: res.entry.triggered_rule,
        fpiName: res.entry.fpi_name,
        latencyMs: res.entry.latency_ms,
        tone: res.entry.status === 'FLAGGED' ? 'flagged' : 'blocked',
        message: `${res.entry.order_id} · ${res.entry.side} ${res.entry.ticker} ${res.entry.status === 'FLAGGED' ? 'flagged for review' : 'blocked'}`,
        order: res.entry,
      });
    }
    void refreshRules();
    showNotice(
      `${res.entry.order_id} evaluated: ${res.entry.status} in ${res.entry.latency_ms.toFixed(3)} ms`
    );
    return res.entry;
  };

  const handleSimulateBreach = async (
    orders: OrderInput[]
  ): Promise<ValidateBatchResponse> => {
    const res = await submitBatchOrders(orders);
    const refreshed = await fetchAuditTrail();
    setEntries(refreshed.entries);
    setStats(refreshed.stats);
    emitPulse(res.rejected > 0 ? 'REJECTED' : 'APPROVED', 8, 'Mauritius');
    // Emit one concise toast summarizing the highest-count triggered rule in the batch
    const sampleBlocked = res.entries.find(
      (e) => e.triggered_rule && (e.status === 'REJECTED' || e.status === 'FLAGGED')
    );
    if (sampleBlocked && sampleBlocked.triggered_rule) {
      pushToast({
        ruleId: sampleBlocked.triggered_rule,
        fpiName: sampleBlocked.fpi_name,
        latencyMs: res.avg_order_latency_ms,
        tone: sampleBlocked.status === 'FLAGGED' ? 'flagged' : 'blocked',
        message: `Batch ${res.batch_id}: ${res.rejected} blocked, ${res.flagged} flagged (${res.total_elapsed_ms.toFixed(2)} ms total)`,
        order: sampleBlocked,
      });
    }
    void refreshRules();
    showNotice(
      `Batch ${res.batch_id}: ${res.rejected}/${res.total_orders} blocked in ${res.total_elapsed_ms.toFixed(2)} ms`
    );
    return res;
  };

  const handleToggleMergerStatus = async (
    entityId: string,
    nextStatus: MergerStatus,
    auditNote: string
  ) => {
    const officerLabel = user?.displayName || user?.email || 'Compliance Officer';
    const res = await updateMergerStatus(entityId, nextStatus, auditNote, officerLabel);
    setFpis((prev) =>
      prev.map((item) => (item.entity_id === res.fpi.entity_id ? res.fpi : item))
    );
    setOverrides((prev) => [res.override, ...prev].slice(0, 100));
    setStats(res.stats);
    showNotice(`${res.fpi.name} updated to ${res.fpi.merger_status}`);
  };

  const handleToggleRule = async (ruleId: RuleId, enabled: boolean) => {
    setTogglingRule(ruleId);
    setLoadError(null);
    try {
      const res = await toggleRule(ruleId, enabled);
      setRules(res.rules);
      showNotice(
        `Rule ${ruleId} ${enabled ? 'enabled' : 'bypassed'} live across pre-trade pipeline.`
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : `Failed to toggle ${ruleId}.`);
    } finally {
      setTogglingRule(null);
    }
  };

  const handleScanNotice = async (noticeText: string): Promise<NoticeScanRecord> => {
    const res = await scanCorporateNotice(noticeText);
    setFpis(res.fpis);
    setOverrides(res.overrides);
    setStats(res.stats);
    setScans((prev) => [res.scan, ...prev].slice(0, 50));

    if (res.scan.status_action === 'FROZEN' && res.scan.matched_fpi) {
      pushToast({
        ruleId: 'AI-FREEZE',
        fpiName: res.scan.matched_fpi.name,
        latencyMs: res.scan.latency_ms,
        tone: 'freeze',
        message: `Entity frozen (PENDING_REASSESSMENT) after ${res.scan.extraction.change_category.replace(/_/g, ' ')} detection.`,
      });
      showNotice(
        `${res.scan.matched_fpi.name} frozen (PENDING_REASSESSMENT) by AI Notice Scanner`
      );
      emitPulse('REJECTED', 4, res.scan.matched_fpi.name);
    } else if (res.scan.status_action === 'ALREADY_FROZEN' && res.scan.matched_fpi) {
      pushToast({
        ruleId: 'AI-FREEZE',
        fpiName: res.scan.matched_fpi.name,
        latencyMs: res.scan.latency_ms,
        tone: 'freeze',
        message: `Material change confirmed (${res.scan.extraction.change_category.replace(/_/g, ' ')}). R02 freeze remains active.`,
      });
      showNotice(`${res.scan.matched_fpi.name} confirmed under active merger freeze`);
    } else if (res.scan.status_action === 'NO_ACTION') {
      showNotice('Notice classified as non-material; no registry freeze applied.');
    }
    return res.scan;
  };

  const handleRunBreach64Card = async () => {
    const targetEntity =
      fpis.find((f) => f.entity_id === 'FPI-MU-3319') ??
      fpis.find((f) => f.merger_status === 'PENDING_REASSESSMENT') ??
      fpis[0];
    if (!targetEntity) return;
    setBreachRunning(true);
    setLoadError(null);
    try {
      const orders = buildMergerBreach64Orders(targetEntity.entity_id);
      const res = await handleSimulateBreach(orders);
      setBreachResult(res);
      setHighlightedOrderId(null);
      setHighlightedBatchId(res.batch_id);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '64-order breach replay failed.');
    } finally {
      setBreachRunning(false);
    }
  };

  const handleRunStressTest200 = async () => {
    setStressTesting(true);
    setLoadError(null);
    try {
      const orders = buildStressTest200Orders();
      const res = await submitBatchOrders(orders);
      const refreshed = await fetchAuditTrail();
      setEntries(refreshed.entries);
      setStats(refreshed.stats);
      setStressResult(res);
      setHighlightedOrderId(null);
      setHighlightedBatchId(res.batch_id);
      emitPulse('REJECTED', 6);
      emitPulse('APPROVED', 4);
      emitPulse('FLAGGED', 2);
      // Surface up to 2 rule-trigger notifications from the 200-order stress test
      const seenRules = new Set<RuleId>();
      for (const e of res.entries) {
        if (e.triggered_rule && !seenRules.has(e.triggered_rule) && seenRules.size < 2) {
          seenRules.add(e.triggered_rule);
          pushToast({
            ruleId: e.triggered_rule,
            fpiName: e.fpi_name,
            latencyMs: res.p95_latency_ms,
            tone: e.status === 'FLAGGED' ? 'flagged' : 'blocked',
            message: `${res.batch_id}: ${res.rule_counts[e.triggered_rule]} orders hit ${e.triggered_rule} (p95 ${res.p95_latency_ms.toFixed(3)} ms)`,
            order: e,
          });
        }
      }
      void refreshRules();
      showNotice(
        `Stress Test: ${res.total_orders} orders in ${res.total_elapsed_ms.toFixed(2)} ms · p95 ${res.p95_latency_ms.toFixed(3)} ms · ${res.catch_rate_pct}% caught`
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Stress test failed.');
    } finally {
      setStressTesting(false);
    }
  };

  const handleTourValidTrade = async () => {
    setTourBusyStep(1);
    setLoadError(null);
    try {
      const order = buildValidTradeOrder(fpis, referenceDate);
      const entry = await handleSubmitOrder(order);
      setHighlightedBatchId(null);
      setHighlightedOrderId(entry.order_id);
      setActivePage('command');
      setSelectedOrder(entry);
      const verdict =
        entry.status === 'APPROVED'
          ? 'passed all active compliance checks and was APPROVED'
          : `was evaluated as ${entry.status}${entry.triggered_rule ? ` (${entry.triggered_rule})` : ''} — ${entry.reason}`;
      setTourOutcome({
        step: 1,
        title: `Step 1 complete · ${entry.order_id} opened in Inspector`,
        summary: `A compliant BUY order of ${entry.quantity.toLocaleString('en-IN')} ${entry.ticker} shares for ${entry.fpi_name} ${verdict} in ${entry.latency_ms.toFixed(3)} ms.`,
        tone: entry.status === 'APPROVED' ? 'success' : 'info',
      });
    } catch (err) {
      setTourOutcome({
        step: 1,
        title: 'Step 1 could not complete',
        summary: err instanceof Error ? err.message : 'Unable to submit valid trade.',
        tone: 'error',
      });
    } finally {
      setTourBusyStep(null);
    }
  };

  const handleTourMergerBreach = async () => {
    setTourBusyStep(2);
    setLoadError(null);
    try {
      const targetEntity =
        fpis.find((f) => f.entity_id === 'FPI-MU-3319') ??
        fpis.find((f) => f.merger_status === 'PENDING_REASSESSMENT') ??
        fpis[0];
      if (!targetEntity) throw new Error('No FPI entities available.');
      const orders = buildMergerBreach64Orders(targetEntity.entity_id);
      const res = await handleSimulateBreach(orders);
      setBreachResult(res);
      setHighlightedOrderId(null);
      setHighlightedBatchId(res.batch_id);
      setActivePage('command');
      setTourOutcome({
        step: 2,
        title: `Step 2 complete · Batch ${res.batch_id} highlighted in Audit Stream`,
        summary: `Fired 64 rapid BUY orders from ${targetEntity.name}. The engine rejected ${res.rejected} orders and flagged ${res.flagged} orders (${res.approved} approved) in ${res.total_elapsed_ms.toFixed(2)} ms total (p95 ${res.p95_latency_ms.toFixed(3)} ms).`,
        tone: res.rejected > 0 ? 'alert' : 'info',
      });
    } catch (err) {
      setTourOutcome({
        step: 2,
        title: 'Step 2 could not complete',
        summary: err instanceof Error ? err.message : 'Unable to run 64-order breach replay.',
        tone: 'error',
      });
    } finally {
      setTourBusyStep(null);
    }
  };

  const handleTourGeminiScan = async () => {
    setTourBusyStep(3);
    setLoadError(null);
    setActivePage('scanner');
    try {
      const scan = await handleScanNotice(DEMO_MERGER_NOTICE_TEXT);
      const summaryMap: Record<NoticeScanRecord['status_action'], string> = {
        FROZEN: `Gemini identified "${scan.extraction.entity_name}" as a SEBI Type I ${scan.extraction.change_category.replace(/_/g, ' ')} and automatically flipped its merger_status to PENDING_REASSESSMENT in ${scan.latency_ms.toFixed(0)} ms.`,
        ALREADY_FROZEN: `Gemini confirmed "${scan.extraction.entity_name}" is undergoing a SEBI Type I ${scan.extraction.change_category.replace(/_/g, ' ')}. It remains frozen under PENDING_REASSESSMENT.`,
        NO_ACTION: `Gemini analyzed the notice in ${scan.latency_ms.toFixed(0)} ms and classified it as non-material.`,
        UNMATCHED_ENTITY: `Gemini flagged a material change for "${scan.extraction.entity_name}", which is not in the registered FPI vault.`,
      };
      setTourOutcome({
        step: 3,
        title: `Step 3 complete · ${scan.scan_id} analyzed by Gemini AI`,
        summary: summaryMap[scan.status_action],
        tone: scan.status_action === 'FROZEN' ? 'alert' : 'info',
      });
    } catch (err) {
      setTourOutcome({
        step: 3,
        title: 'Step 3 · Gemini AI Scanner unavailable',
        summary:
          err instanceof Error
            ? err.message
            : 'Unable to reach Gemini API. Verify GEMINI_API_KEY in Settings > Secrets.',
        tone: 'error',
      });
    } finally {
      setTourBusyStep(null);
    }
  };

  const handleResetTrail = async () => {
    setResetting(true);
    try {
      const res = await clearAuditTrail();
      setEntries(res.entries);
      setStats(res.stats);
      setSelectedOrder(null);
      setBreachResult(null);
      setStressResult(null);
      void refreshRules();
      showNotice('Audit ledger and group exposures cleared.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to clear audit trail.');
    } finally {
      setResetting(false);
    }
  };

  const mapLegacyTab = (tab: 'dashboard' | 'scanner' | 'audit' | 'rulebook' | 'overrides') => {
    if (tab === 'dashboard') setActivePage('command');
    else if (tab === 'scanner') setActivePage('scanner');
    else if (tab === 'audit') setActivePage('ledger');
    else if (tab === 'rulebook') setActivePage('architecture');
    else setActivePage('registry');
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#090D16] text-[#E5EDF7]">
        <Loader2 className="h-6 w-6 animate-spin text-[#22D3EE]" />
        <p className="font-mono text-xs text-[#94A3B8]">Checking authentication session...</p>
      </div>
    );
  }

  if (!user) {
    return <SignInGate />;
  }

  return (
    <div className="flex min-h-screen bg-[#090D16] text-[#E5EDF7]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenSignIn={() => setSignInOpen(true)}
        badges={{
          ledgerCount: entries.length,
          frozenCount: stats.active_frozen_entities,
          fpiCount: fpis.length,
          activeRules: activeRuleCount || 4,
          scanCount: scans.length,
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeaderBar
          pageTitle={PAGE_TITLES[activePage]}
          avgLatencyMs={stats.avg_latency_ms}
          entries={entries}
          fpis={fpis}
          tourOpen={showTour}
          onToggleTour={() => setShowTour((v) => !v)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenHealthModal={() => setHealthModalOpen(true)}
          onOpenSignIn={() => setSignInOpen(true)}
          onSelectOrder={(ord) => setSelectedOrder(ord)}
          onSelectFpi={(fpi) => setSelectedFpiId(fpi.entity_id)}
          globalQuery={globalQuery}
          onChangeGlobalQuery={setGlobalQuery}
        />

        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 px-4 py-5 lg:px-6">
          {/* Optional Guided Demo Tour Banner */}
          {showTour && (
            <GuidedDemoTourBanner
              busyStep={tourBusyStep}
              outcome={tourOutcome}
              onRunValidTrade={() => void handleTourValidTrade()}
              onRunMergerBreach={() => void handleTourMergerBreach()}
              onRunGeminiScan={() => void handleTourGeminiScan()}
              onDismiss={() => setShowTour(false)}
            />
          )}

          {/* Status Toast & API Error */}
          {notice && (
            <div
              role="status"
              className="self-start rounded-lg border border-[#22D3EE]/35 bg-[#0E2438] px-3.5 py-2 font-mono text-xs text-[#BAE6FD]"
            >
              {notice}
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadInitialState()}
                className="shrink-0 rounded-lg bg-rose-900/70 px-3 py-1 font-medium text-white hover:bg-rose-800"
              >
                Retry
              </button>
            </div>
          )}

          {/* Page 1: Command Center */}
          {activePage === 'command' && (
            <div className="flex flex-col gap-5">
              <KpiCard3D stats={stats} entries={entries} />

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="min-w-0 xl:col-span-8">
                  <RiskTopology3D
                    pulseEvent={pulseEvent}
                    approvedCount={stats.approved_trades}
                    blockedCount={stats.blocked_trades}
                    flaggedCount={stats.flagged_trades}
                    frozenCount={stats.active_frozen_entities}
                  />
                </div>
                <div className="min-w-0 xl:col-span-4">
                  <EntityVolumeChart data={stats.per_entity_stats} />
                </div>
              </div>

              <AuditTrailPanel
                title="Real-Time Order Stream"
                entries={entries}
                loading={loading}
                highlightedOrderId={highlightedOrderId}
                highlightedBatchId={highlightedBatchId}
                externalSearch={globalQuery}
                onSelectOrder={(entry) => setSelectedOrder(entry)}
              />
            </div>
          )}

          {/* Page 2: Trade Simulator & Stress Lab */}
          {activePage === 'simulator' && (
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
              <div className="min-w-0 xl:col-span-5">
                <TradeSubmitPanel
                  fpis={fpis}
                  entityStats={stats.per_entity_stats}
                  groupCapInr={stats.group_cap_inr}
                  referenceDate={referenceDate}
                  onSubmitOrder={handleSubmitOrder}
                  onSimulateBreach={handleSimulateBreach}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-5 xl:col-span-7">
                {/* 64-Order 2026 Merger Breach Replay Card */}
                <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold tracking-[0.12em] text-rose-400 uppercase">
                        Incident Replay
                      </p>
                      <h2 className="mt-1 font-display text-base font-semibold text-white">
                        2026 Merger Breach Replay (64 Orders)
                      </h2>
                      <p className="mt-1 text-xs text-[#94A3B8]">
                        Fires 64 rapid BUY orders from Orion Mauritius Partners to prove Rule R02 blocks frozen entities in milliseconds.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={breachRunning || stressTesting || fpis.length === 0}
                      onClick={() => void handleRunBreach64Card()}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      {breachRunning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                      {breachRunning ? 'Replaying...' : 'Run 64-Order Breach'}
                    </button>
                  </div>

                  {breachResult && (
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <StatCell label="Batch ID" value={breachResult.batch_id} />
                      <StatCell label="Blocked" value={`${breachResult.rejected}/${breachResult.total_orders}`} tone="rose" />
                      <StatCell label="Total Time" value={`${breachResult.total_elapsed_ms.toFixed(2)} ms`} tone="cyan" />
                      <StatCell label="p95 Latency" value={`${breachResult.p95_latency_ms.toFixed(3)} ms`} tone="emerald" />
                    </div>
                  )}
                </section>

                {/* 200-Order Mixed Stress Test Card */}
                <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold tracking-[0.12em] text-[#22D3EE] uppercase">
                        Load Benchmark
                      </p>
                      <h2 className="mt-1 font-display text-base font-semibold text-white">
                        200-Order Mixed Stress Test
                      </h2>
                      <p className="mt-1 text-xs text-[#94A3B8]">
                        Dispatches valid trades, expired licenses, merged entities, and 15:20 IST closing auction spikes in one batch (&lt;2s target).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={stressTesting || breachRunning || loading}
                      onClick={() => void handleRunStressTest200()}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#06B6D4] px-4 py-2 text-xs font-semibold text-[#090D16] transition hover:bg-[#22D3EE] disabled:opacity-50"
                    >
                      {stressTesting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Gauge className="h-3.5 w-3.5" />
                      )}
                      {stressTesting ? 'Running 200...' : 'Run Stress Test (200)'}
                    </button>
                  </div>

                  {stressResult && (
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <StatCell label="Elapsed" value={`${stressResult.total_elapsed_ms.toFixed(2)} ms`} tone="cyan" />
                      <StatCell label="p95 Latency" value={`${stressResult.p95_latency_ms.toFixed(3)} ms`} tone="emerald" />
                      <StatCell label="Catch Rate" value={`${stressResult.catch_rate_pct.toFixed(1)}%`} tone="amber" />
                      <StatCell label="Approved" value={String(stressResult.approved)} />
                      <StatCell label="R01 License" value={String(stressResult.rule_counts.R01)} tone="rose" />
                      <StatCell label="R02 Merger" value={String(stressResult.rule_counts.R02)} tone="rose" />
                      <StatCell label="R04 Cap" value={String(stressResult.rule_counts.R04)} tone="amber" />
                      <StatCell label="R03 Auction" value={String(stressResult.rule_counts.R03)} tone="amber" />
                    </div>
                  )}
                </section>

                {/* Warning if any rule bypassed */}
                {rules.some((r) => !r.enabled) && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Note: Rules currently bypassed in 3D Pipeline:{' '}
                      <strong className="font-mono">
                        {rules
                          .filter((r) => !r.enabled)
                          .map((r) => r.rule_id)
                          .join(', ')}
                      </strong>
                      . Simulated orders will skip them until re-enabled.
                    </span>
                  </div>
                )}

                <AuditTrailPanel
                  title="Recent Simulation Output"
                  entries={entries.slice(0, 40)}
                  loading={loading}
                  highlightedOrderId={highlightedOrderId}
                  highlightedBatchId={highlightedBatchId}
                  onSelectOrder={(entry) => setSelectedOrder(entry)}
                />
              </div>
            </div>
          )}

          {/* Page 3: FPI Registry & Entity Vault */}
          {activePage === 'registry' && (
            <FpiRegistryView
              fpis={fpis}
              referenceDate={referenceDate}
              groupCapInr={stats.group_cap_inr}
              entityStats={stats.per_entity_stats}
              onSelectFpi={(fpi) => setSelectedFpiId(fpi.entity_id)}
            />
          )}

          {/* Page 4: AI Merger Notice Scanner */}
          {activePage === 'scanner' && (
            <NoticeScannerView
              fpis={fpis}
              scans={scans}
              onScanNotice={handleScanNotice}
              onNavigateTab={mapLegacyTab}
            />
          )}

          {/* Page 5: Regulatory Audit Ledger */}
          {activePage === 'ledger' && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#111827] px-5 py-3.5">
                <div className="text-xs text-[#94A3B8]">
                  Showing full regulatory evaluation history across all FPI groups. Click any order row to inspect rule waterfall and JSON.
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/api/audit-trail/export"
                    download={`sebi-regulatory-audit-log-${referenceDate}.csv`}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#090D16] px-3 text-xs font-medium text-[#E5EDF7] transition hover:border-[#22D3EE]/60 hover:text-[#22D3EE] ${
                      entries.length === 0 ? 'pointer-events-none opacity-40' : ''
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleResetTrail()}
                    disabled={resetting || entries.length === 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#090D16] px-3 text-xs font-medium text-[#CBD5E1] transition hover:border-rose-500/50 hover:text-rose-200 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {resetting ? 'Clearing...' : 'Reset Ledger'}
                  </button>
                </div>
              </div>

              <AnalyticsBar stats={stats} />
              <AuditTrailPanel
                title="Regulatory Audit Ledger"
                entries={entries}
                loading={loading}
                expanded
                highlightedOrderId={highlightedOrderId}
                highlightedBatchId={highlightedBatchId}
                externalSearch={globalQuery}
                onSelectOrder={(entry) => setSelectedOrder(entry)}
              />
            </div>
          )}

          {/* Page 6: 3D Architecture & Rule Engine */}
          {activePage === 'architecture' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#94A3B8]">
                    Select any 3D gate node to view live latency metrics or toggle rules ON/BYPASSED in real time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setArchModalOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 text-xs font-medium text-[#CBD5E1] transition hover:border-[#22D3EE]/50 hover:text-white"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#22D3EE]" />
                  SEBI Regulatory Mapping Sheet
                </button>
              </div>

              <ArchitecturePipeline3D
                rules={rules}
                avgLatencyMs={stats.avg_latency_ms}
                totalOrders={stats.total_orders}
                approvedOrders={stats.approved_trades}
                togglingRule={togglingRule}
                onToggleRule={(ruleId, enabled) => void handleToggleRule(ruleId, enabled)}
              />

              <RulebookView
                fpis={fpis}
                entityStats={stats.per_entity_stats}
                groupCapInr={stats.group_cap_inr}
                referenceDate={referenceDate}
              />
            </div>
          )}
        </main>
      </div>

      {/* Right-hand Slide-Over Drawers */}
      <OrderDetailDrawer
        entry={selectedOrder}
        fpi={orderEntity}
        onClose={() => setSelectedOrder(null)}
        onOverrideStatus={handleToggleMergerStatus}
      />

      <FpiDetailDrawer
        fpi={selectedFpi}
        referenceDate={referenceDate}
        groupCapInr={stats.group_cap_inr}
        entityStat={
          selectedFpi
            ? stats.per_entity_stats.find((s) => s.entity_id === selectedFpi.entity_id) ?? null
            : null
        }
        entries={entries}
        overrides={overrides}
        onClose={() => setSelectedFpiId(null)}
        onSelectOrder={(ord) => {
          setSelectedFpiId(null);
          setSelectedOrder(ord);
        }}
        onOverrideStatus={handleToggleMergerStatus}
      />

      <ArchitectureModal open={archModalOpen} onClose={() => setArchModalOpen(false)} />

      <SystemHealthModal open={healthModalOpen} onClose={() => setHealthModalOpen(false)} />

      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onSignedIn={(name) => showNotice(`Signed in as ${name}`)}
      />

      <LiveToastFeed
        toasts={toasts}
        onDismiss={dismissToast}
        onInspectOrder={(entry) => setSelectedOrder(entry)}
      />
    </div>
  );
}

function StatCell({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'cyan' | 'emerald' | 'rose' | 'amber';
}) {
  const colorMap = {
    default: 'text-white',
    cyan: 'text-[#22D3EE]',
    emerald: 'text-emerald-300',
    rose: 'text-rose-300',
    amber: 'text-amber-300',
  };
  return (
    <div className="rounded-lg border border-[#1E293B] bg-[#0B1220] px-3 py-2.5">
      <p className="text-[11px] text-[#64748B]">{label}</p>
      <p className={`mt-1 font-mono text-sm font-semibold tabular-nums ${colorMap[tone]}`}>
        {value}
      </p>
    </div>
  );
}
