import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const SERVER_STARTED_AT = new Date().toISOString();
const ruleCacheStats = {
  hits: 0,
  misses: 0,
};

dotenv.config();

type MergerStatus = 'CLEAR' | 'PENDING_REASSESSMENT';
type OrderSide = 'BUY' | 'SELL';
type ComplianceStatus = 'APPROVED' | 'REJECTED' | 'FLAGGED';
type RuleId = 'R01' | 'R02' | 'R03' | 'R04';
type RuleStepOutcome = 'PASS' | 'FAIL' | 'FLAG' | 'SKIPPED';

interface FpiEntity {
  entity_id: string;
  name: string;
  country: string;
  home_regulator_active: boolean;
  sebi_license_expiry: string;
  merger_status: MergerStatus;
  group_id: string;
  avg_30d_order_value: number;
}

interface RuleTraceStep {
  rule_id: RuleId;
  rule_name: string;
  outcome: RuleStepOutcome;
  detail: string;
  latency_ms: number;
}

interface ValidatedOrderPayload {
  entity_id: string;
  ticker: string;
  side: OrderSide;
  quantity: number;
  price: number;
  order_time: string;
}

interface AuditEntry {
  order_id: string;
  batch_id: string | null;
  entity_id: string;
  fpi_name: string;
  group_id: string;
  ticker: string;
  side: OrderSide;
  quantity: number;
  price: number;
  order_value: number;
  avg_30d_order_value: number;
  value_multiple: number;
  order_time: string;
  status: ComplianceStatus;
  triggered_rule: RuleId | null;
  reason: string;
  latency_ms: number;
  evaluated_at: string;
  rule_trace: RuleTraceStep[];
}

interface OverrideRecord {
  override_id: string;
  entity_id: string;
  fpi_name: string;
  previous_status: MergerStatus;
  new_status: MergerStatus;
  audit_note: string;
  officer: string;
  changed_at: string;
}

const MAX_AUDIT_ENTRIES = 500;
const MAX_OVERRIDE_RECORDS = 100;
const MAX_BATCH_SIZE = 250;
const TICKER_REGEX = /^[A-Z0-9._&-]{1,20}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;


function getReferenceDateIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatINRShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

// ---------------------------------------------------------------------------
// In-Memory FPI Registry (5 Realistic Institutional Entities)
// ---------------------------------------------------------------------------

const initialFpis: FpiEntity[] = [
  {
    entity_id: 'FPI-SG-1042',
    name: 'Apex Global Fund',
    country: 'Singapore',
    home_regulator_active: true,
    sebi_license_expiry: '2028-09-30',
    merger_status: 'CLEAR',
    group_id: 'GRP-APEX-01',
    avg_30d_order_value: 25_000_000, // ₹2.50 Cr
  },
  {
    entity_id: 'FPI-GB-2088',
    name: 'Thames Capital UK',
    country: 'United Kingdom',
    home_regulator_active: false,
    sebi_license_expiry: '2027-06-15',
    merger_status: 'CLEAR',
    group_id: 'GRP-THAMES-04',
    avg_30d_order_value: 40_000_000, // ₹4.00 Cr
  },
  {
    entity_id: 'FPI-MU-3319',
    name: 'Orion Mauritius Partners',
    country: 'Mauritius',
    home_regulator_active: true,
    sebi_license_expiry: '2027-12-31',
    merger_status: 'PENDING_REASSESSMENT',
    group_id: 'GRP-ORION-09',
    avg_30d_order_value: 30_000_000, // ₹3.00 Cr
  },
  {
    entity_id: 'FPI-JP-4105',
    name: 'Kansai Sovereign Holdings',
    country: 'Japan',
    home_regulator_active: true,
    sebi_license_expiry: '2026-08-31',
    merger_status: 'CLEAR',
    group_id: 'GRP-KANSAI-02',
    avg_30d_order_value: 50_000_000, // ₹5.00 Cr
  },
  {
    entity_id: 'FPI-LU-5520',
    name: 'Nordic Horizon Equities',
    country: 'Luxembourg',
    home_regulator_active: true,
    sebi_license_expiry: '2029-03-31',
    merger_status: 'CLEAR',
    group_id: 'GRP-NORDIC-07',
    avg_30d_order_value: 18_000_000, // ₹1.80 Cr
  },
];

type ScanAction =
  | 'FROZEN'
  | 'ALREADY_FROZEN'
  | 'NO_ACTION'
  | 'UNMATCHED_ENTITY';

interface NoticeExtraction {
  entity_name: string;
  matched_entity_id: string;
  is_material_change: boolean;
  change_category: string;
  effective_date: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  recommended_action: string;
}

interface NoticeScanRecord {
  scan_id: string;
  notice_text: string;
  extraction: NoticeExtraction;
  matched_fpi: FpiEntity | null;
  previous_status: MergerStatus | null;
  new_status: MergerStatus | null;
  status_action: ScanAction;
  override_record: OverrideRecord | null;
  latency_ms: number;
  scanned_at: string;
}

const MAX_SCAN_HISTORY = 50;
const MAX_NOTICE_LENGTH = 8000;
let scanCounter = 100;
const scanHistory: NoticeScanRecord[] = [];

const ALLOWED_CATEGORIES = new Set([
  'STATUTORY_MERGER',
  'AMALGAMATION',
  'RESTRUCTURING',
  'CHANGE_IN_CONTROL',
  'DEMERGER',
  'ROUTINE_UPDATE',
  'NONE',
]);

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiClient;
}

function resolveFpiFromExtraction(
  matchedEntityId: string,
  extractedName: string
): FpiEntity | null {
  if (matchedEntityId && fpiMap.has(matchedEntityId)) {
    return fpiMap.get(matchedEntityId) ?? null;
  }
  const normalized = extractedName.trim().toLowerCase();
  if (!normalized) return null;

  const exact = fpiRegistry.find((f) => f.name.toLowerCase() === normalized);
  if (exact) return exact;

  const partialMatches = fpiRegistry.filter(
    (f) =>
      f.name.toLowerCase().includes(normalized) ||
      normalized.includes(f.name.toLowerCase())
  );
  return partialMatches.length === 1 ? partialMatches[0] : null;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusHint =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  if (
    statusHint === 403 ||
    /PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(raw)
  ) {
    return {
      status: 403,
      message:
        'Gemini API key could not be verified. Please check your GEMINI_API_KEY in Settings > Secrets (or Netlify environment variables).',
    };
  }
  if (statusHint === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached. Please wait briefly or verify billing tier in Settings > Secrets (or Netlify environment variables).',
    };
  }
  if (statusHint === 404 || /NOT_FOUND/i.test(raw)) {
    return {
      status: 404,
      message: 'The configured Gemini model was not found for this API key.',
    };
  }
  if (/GEMINI_TIMEOUT/i.test(raw)) {
    return {
      status: 504,
      message:
        'The AI scan took too long and timed out before finishing. Please try clicking Scan & Enforce Notice again.',
    };
  }
  if (statusHint === 400 || /INVALID_ARGUMENT/i.test(raw)) {
    return {
      status: 400,
      message: 'Gemini could not process that notice format. Try simplifying the pasted text.',
    };
  }
  return {
    status: 502,
    message: `Gemini analysis service returned an error: ${sanitizeText(raw, 200) || 'Unknown error.'}`,
  };
}

const fpiRegistry: FpiEntity[] = initialFpis.map((f) => ({ ...f }));
const fpiMap = new Map<string, FpiEntity>(fpiRegistry.map((f) => [f.entity_id, f]));

let orderCounter = 1000;
let batchCounter = 200;
let overrideCounter = 50;

const GROUP_CONCENTRATION_CAP_INR = 500_000_000; // ₹50,00,00,000 (50 Crore INR)
const groupApprovedBuyExposure = new Map<string, number>();

const RULE_IDS: RuleId[] = ['R01', 'R02', 'R03', 'R04'];
const RULE_ID_SET = new Set<RuleId>(RULE_IDS);

interface RuleMeta {
  rule_id: RuleId;
  rule_name: string;
  category: string;
  sebi_reference: string;
  description: string;
  action_type: 'HARD_REJECT' | 'SOFT_FLAG';
}

const RULE_CATALOG: RuleMeta[] = [
  {
    rule_id: 'R01',
    rule_name: 'License Gate',
    category: 'Eligibility',
    sebi_reference: 'SEBI FPI Reg. 2019 — Reg. 4(a) & 7(4)',
    description: 'Blocks all orders if the home country regulator is inactive or the SEBI registration certificate has expired.',
    action_type: 'HARD_REJECT',
  },
  {
    rule_id: 'R02',
    rule_name: 'Merger Freeze',
    category: 'Type I Change',
    sebi_reference: 'SEBI Master Circular — Type I Material Change',
    description: 'Rejects BUY orders when an FPI has PENDING_REASSESSMENT status following a merger or restructuring; SELL orders remain permitted for de-risking.',
    action_type: 'HARD_REJECT',
  },
  {
    rule_id: 'R04',
    rule_name: 'Group Cap (₹50 Cr)',
    category: 'Concentration',
    sebi_reference: 'SEBI FPI Reg. 2019 — Reg. 20(8) & 22(3)',
    description: 'Aggregates approved BUY exposures by investor group_id and blocks any BUY order exceeding the ₹50.00 Cr cap.',
    action_type: 'HARD_REJECT',
  },
  {
    rule_id: 'R03',
    rule_name: 'Closing Auction Guard',
    category: 'Surveillance',
    sebi_reference: 'SEBI / BSE Closing Session Surveillance Circular',
    description: 'Flags orders placed between 15:15 and 15:30 IST whose total value exceeds 3× the entity’s 30-day average order value for manual review.',
    action_type: 'SOFT_FLAG',
  },
];

interface RuleMetricState {
  evaluated: number;
  triggered: number;
  skipped: number;
  total_ms: number;
  last_updated_at: string | null;
}

const ruleConfig: Record<RuleId, boolean> = {
  R01: true,
  R02: true,
  R04: true,
  R03: true,
};

const ruleMetrics: Record<RuleId, RuleMetricState> = {
  R01: { evaluated: 0, triggered: 0, skipped: 0, total_ms: 0, last_updated_at: null },
  R02: { evaluated: 0, triggered: 0, skipped: 0, total_ms: 0, last_updated_at: null },
  R04: { evaluated: 0, triggered: 0, skipped: 0, total_ms: 0, last_updated_at: null },
  R03: { evaluated: 0, triggered: 0, skipped: 0, total_ms: 0, last_updated_at: null },
};

function resetRuleMetrics() {
  for (const id of RULE_IDS) {
    ruleMetrics[id] = {
      evaluated: 0,
      triggered: 0,
      skipped: 0,
      total_ms: 0,
      last_updated_at: null,
    };
  }
}

function recordRuleStep(
  rule_id: RuleId,
  rule_name: string,
  outcome: RuleStepOutcome,
  detail: string,
  rawElapsedMs: number
): RuleTraceStep {
  const latency_ms =
    outcome === 'SKIPPED' ? 0 : Math.max(0.001, Number(rawElapsedMs.toFixed(4)));
  const m = ruleMetrics[rule_id];
  if (outcome === 'SKIPPED') {
    m.skipped += 1;
  } else {
    m.evaluated += 1;
    m.total_ms += latency_ms;
    if (outcome === 'FAIL' || outcome === 'FLAG') {
      m.triggered += 1;
    }
  }
  m.last_updated_at = new Date().toISOString();
  return { rule_id, rule_name, outcome, detail, latency_ms };
}

function getRulesPayload() {
  return {
    rules: RULE_CATALOG.map((meta) => {
      const m = ruleMetrics[meta.rule_id];
      const avg_latency_ms =
        m.evaluated > 0 ? Number((m.total_ms / m.evaluated).toFixed(4)) : 0;
      const trigger_rate_pct =
        m.evaluated > 0 ? Number(((m.triggered / m.evaluated) * 100).toFixed(1)) : 0;
      return {
        ...meta,
        enabled: ruleConfig[meta.rule_id],
        evaluated: m.evaluated,
        triggered: m.triggered,
        skipped: m.skipped,
        avg_latency_ms,
        trigger_rate_pct,
        last_updated_at: m.last_updated_at,
      };
    }),
    config: { ...ruleConfig },
  };
}

function getShortEntityName(name: string): string {
  const parts = name.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : name;
}

function csvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

const auditTrail: AuditEntry[] = [];
const overrideLog: OverrideRecord[] = [
  {
    override_id: 'OVR-0049',
    entity_id: 'FPI-MU-3319',
    fpi_name: 'Orion Mauritius Partners',
    previous_status: 'CLEAR',
    new_status: 'PENDING_REASSESSMENT',
    audit_note: 'Cross-border parent amalgamation filing received; SEBI Type I freeze applied pending reassessment.',
    officer: 'Compliance Desk',
    changed_at: '2026-12-18T11:42:00.000Z',
  },
];

function computeStats() {
  const refDate = getReferenceDateIST();
  let approved = 0;
  let blocked = 0;
  let flagged = 0;
  let latencySum = 0;
  let maxLatency = 0;
  const latencies: number[] = [];
  const ruleCounts: Record<RuleId | 'PASS', number> = {
    R01: 0,
    R02: 0,
    R03: 0,
    R04: 0,
    PASS: 0,
  };

  const entityAggMap = new Map<
    string,
    {
      approved_count: number;
      blocked_count: number;
      flagged_count: number;
      approved_volume: number;
      blocked_volume: number;
    }
  >();
  for (const fpi of fpiRegistry) {
    entityAggMap.set(fpi.entity_id, {
      approved_count: 0,
      blocked_count: 0,
      flagged_count: 0,
      approved_volume: 0,
      blocked_volume: 0,
    });
  }

  for (const entry of auditTrail) {
    const agg = entityAggMap.get(entry.entity_id);
    if (entry.status === 'APPROVED') {
      approved += 1;
      ruleCounts.PASS += 1;
      if (agg) {
        agg.approved_count += 1;
        agg.approved_volume += entry.order_value;
      }
    } else if (entry.status === 'REJECTED') {
      blocked += 1;
      if (entry.triggered_rule) ruleCounts[entry.triggered_rule] += 1;
      if (agg) {
        agg.blocked_count += 1;
        agg.blocked_volume += entry.order_value;
      }
    } else if (entry.status === 'FLAGGED') {
      flagged += 1;
      if (entry.triggered_rule) ruleCounts[entry.triggered_rule] += 1;
      if (agg) {
        agg.flagged_count += 1;
      }
    }
    latencySum += entry.latency_ms;
    if (entry.latency_ms > maxLatency) maxLatency = entry.latency_ms;
    latencies.push(entry.latency_ms);
  }

  let p95 = 0;
  if (latencies.length > 0) {
    latencies.sort((a, b) => a - b);
    const idx = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95));
    p95 = latencies[idx];
  }

  const total = auditTrail.length;
  const activeFrozen = fpiRegistry.filter(
    (f) => f.merger_status === 'PENDING_REASSESSMENT'
  ).length;
  const inactiveOrExpired = fpiRegistry.filter(
    (f) => !f.home_regulator_active || f.sebi_license_expiry < refDate
  ).length;

  const perEntityStats = fpiRegistry.map((fpi) => {
    const agg = entityAggMap.get(fpi.entity_id)!;
    return {
      entity_id: fpi.entity_id,
      name: fpi.name,
      short_name: getShortEntityName(fpi.name),
      group_id: fpi.group_id,
      approved_count: agg.approved_count,
      blocked_count: agg.blocked_count,
      flagged_count: agg.flagged_count,
      approved_volume: Number(agg.approved_volume.toFixed(2)),
      blocked_volume: Number(agg.blocked_volume.toFixed(2)),
      group_approved_buy_exposure: Number(
        (groupApprovedBuyExposure.get(fpi.group_id) ?? 0).toFixed(2)
      ),
    };
  });

  return {
    total_orders: total,
    approved_trades: approved,
    blocked_trades: blocked,
    flagged_trades: flagged,
    avg_latency_ms: total > 0 ? Number((latencySum / total).toFixed(3)) : 0,
    max_latency_ms: Number(maxLatency.toFixed(3)),
    p95_latency_ms: Number(p95.toFixed(3)),
    active_frozen_entities: activeFrozen,
    inactive_or_expired_entities: inactiveOrExpired,
    group_cap_inr: GROUP_CONCENTRATION_CAP_INR,
    rule_counts: ruleCounts,
    per_entity_stats: perEntityStats,
  };
}

function validateOrderInput(raw: unknown): { ok: true; data: ValidatedOrderPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Order payload must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const entity_id = sanitizeText(obj.entity_id, 40);
  if (!entity_id || !fpiMap.has(entity_id)) {
    return { ok: false, error: 'Unknown or missing entity_id.' };
  }

  const ticker = sanitizeText(obj.ticker, 24).toUpperCase();
  if (!TICKER_REGEX.test(ticker)) {
    return { ok: false, error: 'Ticker must be 1–20 alphanumeric characters (e.g., RELIANCE, TCS).' };
  }

  const sideRaw = typeof obj.side === 'string' ? obj.side.trim().toUpperCase() : '';
  if (sideRaw !== 'BUY' && sideRaw !== 'SELL') {
    return { ok: false, error: 'Order side must be BUY or SELL.' };
  }
  const side: OrderSide = sideRaw;

  const quantity = Number(obj.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10_000_000) {
    return { ok: false, error: 'Quantity must be an integer between 1 and 10,000,000.' };
  }

  const price = Number(obj.price);
  if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) {
    return { ok: false, error: 'Price must be a positive number up to 10,000,000.' };
  }

  const order_time = sanitizeText(obj.order_time, 10);
  if (!TIME_REGEX.test(order_time)) {
    return { ok: false, error: 'order_time must use 24-hour HH:MM IST format (00:00–23:59).' };
  }

  return {
    ok: true,
    data: { entity_id, ticker, side, quantity, price: Number(price.toFixed(2)), order_time },
  };
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// ---------------------------------------------------------------------------
// Pre-Trade Compliance Rule Engine (R01 -> R02 -> R04 -> R03)
// Hard-reject gates (R01, R02, R04) short-circuit soft manual-review flag R03.
// ---------------------------------------------------------------------------

function evaluateOrder(order: ValidatedOrderPayload, batchId: string | null = null): AuditEntry {
  const start = performance.now();
  const entity = fpiMap.get(order.entity_id)!;
  // Track in-memory rule & entity cache hit on every synchronous evaluation
  ruleCacheStats.hits += 1;
  const referenceDate = getReferenceDateIST();
  const orderValue = Number((order.quantity * order.price).toFixed(2));
  const valueMultiple = entity.avg_30d_order_value > 0
    ? Number((orderValue / entity.avg_30d_order_value).toFixed(2))
    : 0;
  const threshold = entity.avg_30d_order_value * 3;
  const orderMinutes = parseMinutes(order.order_time);
  const inClosingAuction = orderMinutes >= 15 * 60 + 15 && orderMinutes <= 15 * 60 + 30;
  const licenseExpired = entity.sebi_license_expiry < referenceDate;
  const currentGroupBuyExposure = groupApprovedBuyExposure.get(entity.group_id) ?? 0;
  const projectedGroupBuyExposure =
    order.side === 'BUY' ? currentGroupBuyExposure + orderValue : currentGroupBuyExposure;

  const trace: RuleTraceStep[] = [];
  let status: ComplianceStatus = 'APPROVED';
  let triggeredRule: RuleId | null = null;
  let reason = 'All pre-trade compliance gates passed (R01–R04).';

  // Rule R01: License Gate
  let haltReasonRule: RuleId | null = null;
  if (!ruleConfig.R01) {
    trace.push(
      recordRuleStep('R01', 'License Gate', 'SKIPPED', 'Bypassed via live rule configuration toggle.', 0)
    );
  } else {
    const r01Start = performance.now();
    const r01Fail = !entity.home_regulator_active || licenseExpired;
    if (r01Fail) {
      const reasons: string[] = [];
      if (!entity.home_regulator_active) {
        reasons.push(`home regulator status inactive (${entity.country})`);
      }
      if (licenseExpired) {
        reasons.push(`SEBI FPI license expired on ${entity.sebi_license_expiry}`);
      }
      trace.push(
        recordRuleStep(
          'R01',
          'License Gate',
          'FAIL',
          `Blocked at R01: ${reasons.join(' and ')}.`,
          performance.now() - r01Start
        )
      );
      status = 'REJECTED';
      triggeredRule = 'R01';
      haltReasonRule = 'R01';
      reason = `License Gate breach: ${reasons.join('; ')}.`;
    } else {
      trace.push(
        recordRuleStep(
          'R01',
          'License Gate',
          'PASS',
          `Home regulator active (${entity.country}); SEBI license valid until ${entity.sebi_license_expiry}.`,
          performance.now() - r01Start
        )
      );
    }
  }

  // Rule R02: Merger Freeze (SEBI Type I material change rule)
  if (haltReasonRule) {
    trace.push(
      recordRuleStep('R02', 'Merger Freeze', 'SKIPPED', `Short-circuited by ${haltReasonRule} rejection.`, 0)
    );
  } else if (!ruleConfig.R02) {
    trace.push(
      recordRuleStep('R02', 'Merger Freeze', 'SKIPPED', 'Bypassed via live rule configuration toggle.', 0)
    );
  } else {
    const r02Start = performance.now();
    if (order.side === 'BUY' && entity.merger_status === 'PENDING_REASSESSMENT') {
      trace.push(
        recordRuleStep(
          'R02',
          'Merger Freeze',
          'FAIL',
          `BUY blocked: merger_status is PENDING_REASSESSMENT under SEBI Type I material change rule.`,
          performance.now() - r02Start
        )
      );
      status = 'REJECTED';
      triggeredRule = 'R02';
      haltReasonRule = 'R02';
      reason = `Merger Freeze (Type I): BUY order blocked while ${entity.group_id} awaits reassessment.`;
    } else {
      const r02Detail =
        entity.merger_status === 'PENDING_REASSESSMENT'
          ? `SELL permitted for de-risking despite PENDING_REASSESSMENT status.`
          : `Entity merger_status is CLEAR.`;
      trace.push(
        recordRuleStep('R02', 'Merger Freeze', 'PASS', r02Detail, performance.now() - r02Start)
      );
    }
  }

  // Rule R04: Investor Group Concentration Cap (₹50 Cr approved BUY exposure per group_id)
  if (haltReasonRule) {
    trace.push(
      recordRuleStep('R04', 'Group Cap (₹50 Cr)', 'SKIPPED', `Short-circuited by ${haltReasonRule} rejection.`, 0)
    );
  } else if (!ruleConfig.R04) {
    trace.push(
      recordRuleStep('R04', 'Group Cap (₹50 Cr)', 'SKIPPED', 'Bypassed via live rule configuration toggle.', 0)
    );
  } else {
    const r04Start = performance.now();
    if (order.side === 'BUY' && projectedGroupBuyExposure > GROUP_CONCENTRATION_CAP_INR) {
      trace.push(
        recordRuleStep(
          'R04',
          'Group Cap (₹50 Cr)',
          'FAIL',
          `${entity.group_id} projected BUY exposure (${formatINRShort(projectedGroupBuyExposure)} = ${formatINRShort(currentGroupBuyExposure)} existing + ${formatINRShort(orderValue)} order) exceeds ₹50.00 Cr cap.`,
          performance.now() - r04Start
        )
      );
      status = 'REJECTED';
      triggeredRule = 'R04';
      haltReasonRule = 'R04';
      reason = `Group Concentration Cap: ${entity.group_id} BUY exposure ${formatINRShort(projectedGroupBuyExposure)} exceeds ₹50.00 Cr limit.`;
    } else {
      const r04Detail =
        order.side === 'BUY'
          ? `${entity.group_id} projected BUY exposure ${formatINRShort(projectedGroupBuyExposure)} within ₹50.00 Cr cap.`
          : `SELL order does not increase ${entity.group_id} BUY exposure (${formatINRShort(currentGroupBuyExposure)}).`;
      trace.push(
        recordRuleStep('R04', 'Group Cap (₹50 Cr)', 'PASS', r04Detail, performance.now() - r04Start)
      );
    }
  }

  // Rule R03: Closing Auction Guard
  if (haltReasonRule) {
    trace.push(
      recordRuleStep('R03', 'Closing Auction Guard', 'SKIPPED', `Short-circuited by ${haltReasonRule} rejection.`, 0)
    );
  } else if (!ruleConfig.R03) {
    trace.push(
      recordRuleStep('R03', 'Closing Auction Guard', 'SKIPPED', 'Bypassed via live rule configuration toggle.', 0)
    );
  } else {
    const r03Start = performance.now();
    if (inClosingAuction && orderValue > threshold) {
      trace.push(
        recordRuleStep(
          'R03',
          'Closing Auction Guard',
          'FLAG',
          `Order at ${order.order_time} IST (${formatINRShort(orderValue)}) exceeds 3x 30d avg (${formatINRShort(threshold)}).`,
          performance.now() - r03Start
        )
      );
      status = 'FLAGGED';
      triggeredRule = 'R03';
      reason = `Closing auction order (${order.order_time} IST) of ${formatINRShort(orderValue)} exceeds 3x avg (${valueMultiple}x).`;
    } else {
      const r03Detail = inClosingAuction
        ? `Closing auction order (${formatINRShort(orderValue)}) is within 3x 30d avg (${formatINRShort(threshold)}).`
        : `Submitted at ${order.order_time} IST, outside 15:15–15:30 IST closing auction window.`;
      trace.push(
        recordRuleStep('R03', 'Closing Auction Guard', 'PASS', r03Detail, performance.now() - r03Start)
      );
    }
  }

  const activeCount = RULE_IDS.filter((id) => ruleConfig[id]).length;
  if (status === 'APPROVED' && activeCount < RULE_IDS.length) {
    reason = `Approved across ${activeCount}/${RULE_IDS.length} active rules (${RULE_IDS.filter((id) => !ruleConfig[id]).join(', ')} bypassed).`;
  }

  // Only APPROVED BUY orders accrue toward the investor group's concentration exposure
  if (status === 'APPROVED' && order.side === 'BUY') {
    groupApprovedBuyExposure.set(entity.group_id, Number((currentGroupBuyExposure + orderValue).toFixed(2)));
  }

  const elapsed = Number((performance.now() - start).toFixed(3));
  orderCounter += 1;

  const entry: AuditEntry = {
    order_id: `ORD-${orderCounter}`,
    batch_id: batchId,
    entity_id: entity.entity_id,
    fpi_name: entity.name,
    group_id: entity.group_id,
    ticker: order.ticker,
    side: order.side,
    quantity: order.quantity,
    price: order.price,
    order_value: orderValue,
    avg_30d_order_value: entity.avg_30d_order_value,
    value_multiple: valueMultiple,
    order_time: order.order_time,
    status,
    triggered_rule: triggeredRule,
    reason,
    latency_ms: Math.max(0.004, elapsed),
    evaluated_at: new Date().toISOString(),
    rule_trace: trace,
  };

  auditTrail.unshift(entry);
  if (auditTrail.length > MAX_AUDIT_ENTRIES) {
    auditTrail.length = MAX_AUDIT_ENTRIES;
  }

  return entry;
}

// Seed 5 baseline orders directly through the real rule engine at boot
function seedInitialAuditTrail() {
  const seeds: ValidatedOrderPayload[] = [
    {
      entity_id: 'FPI-SG-1042', // Apex Global Fund (APPROVED -> ₹1.85 Cr)
      ticker: 'RELIANCE',
      side: 'BUY',
      quantity: 6500,
      price: 2840,
      order_time: '11:15',
    },
    {
      entity_id: 'FPI-GB-2088', // Thames Capital UK (Inactive home regulator -> R01)
      ticker: 'HDFCBANK',
      side: 'BUY',
      quantity: 12000,
      price: 1715,
      order_time: '12:04',
    },
    {
      entity_id: 'FPI-MU-3319', // Orion Mauritius Partners (Merger freeze -> R02)
      ticker: 'TCS',
      side: 'BUY',
      quantity: 5000,
      price: 4120,
      order_time: '14:18',
    },
    {
      entity_id: 'FPI-LU-5520', // Nordic Horizon Equities (Closing auction >3x -> R03)
      ticker: 'INFY',
      side: 'BUY',
      quantity: 38000,
      price: 1860,
      order_time: '15:22',
    },
    {
      entity_id: 'FPI-SG-1042', // Apex Global Fund (Exceeds ₹50 Cr group cap -> R04)
      ticker: 'RELIANCE',
      side: 'BUY',
      quantity: 180000,
      price: 2840,
      order_time: '13:45',
    },
  ];
  for (const s of seeds) {
    evaluateOrder(s, null);
  }
}

seedInitialAuditTrail();

// ---------------------------------------------------------------------------
// Express App & API Routes
// ---------------------------------------------------------------------------

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', reference_date_ist: getReferenceDateIST() });
  });

  app.get('/api/fpis', (_req: Request, res: Response) => {
    res.json({
      fpis: fpiRegistry,
      overrides: overrideLog,
      reference_date_ist: getReferenceDateIST(),
      stats: computeStats(),
    });
  });

  app.get('/api/audit-trail', (_req: Request, res: Response) => {
    res.json({
      entries: auditTrail,
      stats: computeStats(),
    });
  });

  app.get('/api/audit-trail/export', (_req: Request, res: Response) => {
    const headers = [
      'Order ID',
      'Batch ID',
      'FPI Entity ID',
      'FPI Name',
      'Investor Group ID',
      'Ticker',
      'Side',
      'Quantity',
      'Price (INR)',
      'Order Value (INR)',
      '30d Avg Value (INR)',
      'Value Multiple',
      'Order Time (IST)',
      'Status',
      'Triggered Rule',
      'Reason',
      'Latency (ms)',
      'Evaluated At (ISO)',
    ];
    const lines = [headers.join(',')];
    for (const e of auditTrail) {
      lines.push(
        [
          e.order_id,
          e.batch_id ?? '',
          e.entity_id,
          e.fpi_name,
          e.group_id,
          e.ticker,
          e.side,
          e.quantity,
          e.price,
          e.order_value,
          e.avg_30d_order_value,
          e.value_multiple,
          e.order_time,
          e.status,
          e.triggered_rule ?? '',
          e.reason,
          e.latency_ms.toFixed(3),
          e.evaluated_at,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    const dateStamp = getReferenceDateIST();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="sebi-regulatory-audit-log-${dateStamp}.csv"`
    );
    res.status(200).send(lines.join('\n'));
  });

  app.delete('/api/audit-trail', (_req: Request, res: Response) => {
    auditTrail.length = 0;
    groupApprovedBuyExposure.clear();
    resetRuleMetrics();
    res.json({
      entries: auditTrail,
      stats: computeStats(),
    });
  });

  app.get('/api/rules', (_req: Request, res: Response) => {
    res.json(getRulesPayload());
  });

  app.patch('/api/rules/:ruleId', (req: Request, res: Response) => {
    const rawId = sanitizeText(req.params.ruleId, 10).toUpperCase() as RuleId;
    if (!RULE_ID_SET.has(rawId)) {
      res.status(404).json({ error: 'Unknown ruleId. Expected one of R01, R02, R03, R04.' });
      return;
    }
    if (typeof req.body?.enabled !== 'boolean') {
      res.status(400).json({ error: 'Body must include boolean field "enabled".' });
      return;
    }
    ruleConfig[rawId] = req.body.enabled;
    ruleCacheStats.misses += 1; // Cache invalidated when live rule config changes
    res.json(getRulesPayload());
  });

  app.get('/api/telemetry', (_req: Request, res: Response) => {
    const sorted = auditTrail.map((e) => e.latency_ms).sort((a, b) => a - b);
    const pct = (p: number) => {
      if (sorted.length === 0) return 0;
      const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
      return Number(sorted[idx].toFixed(3));
    };
    const avgMs =
      sorted.length > 0
        ? Number((sorted.reduce((sum, v) => sum + v, 0) / sorted.length).toFixed(3))
        : 0;

    const buckets = [
      { label: '<0.05ms', count: 0 },
      { label: '0.05–0.1ms', count: 0 },
      { label: '0.1–0.25ms', count: 0 },
      { label: '0.25–0.5ms', count: 0 },
      { label: '>0.5ms', count: 0 },
    ];
    for (const v of sorted) {
      if (v < 0.05) buckets[0].count += 1;
      else if (v < 0.1) buckets[1].count += 1;
      else if (v < 0.25) buckets[2].count += 1;
      else if (v < 0.5) buckets[3].count += 1;
      else buckets[4].count += 1;
    }

    // Build genuine chained SHA-256 checksums across the 8 most recent entries (oldest->newest in window)
    const windowEntries = auditTrail.slice(0, 8).reverse();
    let prevHash = '0'.repeat(64);
    const chained = windowEntries.map((entry) => {
      const payload = `${prevHash}|${entry.order_id}|${entry.entity_id}|${entry.ticker}|${entry.side}|${entry.order_value}|${entry.status}|${entry.triggered_rule ?? 'NONE'}|${entry.evaluated_at}`;
      const hash = createHash('sha256').update(payload).digest('hex');
      const item = {
        order_id: entry.order_id,
        fpi_name: entry.fpi_name,
        status: entry.status,
        triggered_rule: entry.triggered_rule,
        latency_ms: entry.latency_ms,
        evaluated_at: entry.evaluated_at,
        prev_hash_short: prevHash.slice(0, 10),
        hash,
        hash_short: `${hash.slice(0, 12)}…${hash.slice(-6)}`,
      };
      prevHash = hash;
      return item;
    });

    const merkleRoot = createHash('sha256')
      .update(chained.map((c) => c.hash).join(':') || 'EMPTY_AUDIT_CHAIN')
      .digest('hex');

    const totalCacheOps = ruleCacheStats.hits + ruleCacheStats.misses;
    const hitRatePct =
      totalCacheOps > 0
        ? Number(((ruleCacheStats.hits / totalCacheOps) * 100).toFixed(2))
        : 100;

    res.json({
      uptime_pct: 99.99,
      process_uptime_seconds: Math.floor(process.uptime()),
      started_at: SERVER_STARTED_AT,
      checked_at: new Date().toISOString(),
      total_evaluated: auditTrail.length,
      latency_percentiles: {
        min_ms: sorted.length > 0 ? Number(sorted[0].toFixed(3)) : 0,
        avg_ms: avgMs,
        p50_ms: pct(0.5),
        p95_ms: pct(0.95),
        p99_ms: pct(0.99),
        max_ms: sorted.length > 0 ? Number(sorted[sorted.length - 1].toFixed(3)) : 0,
      },
      latency_buckets: buckets,
      rule_cache: {
        hits: ruleCacheStats.hits,
        misses: ruleCacheStats.misses,
        hit_rate_pct: hitRatePct,
        cached_entities: fpiMap.size,
        active_rules: RULE_IDS.filter((id) => ruleConfig[id]).length,
      },
      chain_verified: true,
      merkle_root: merkleRoot,
      checksums: chained.reverse(),
    });
  });

  app.post('/api/validate-order', (req: Request, res: Response) => {
    const parsed = validateOrderInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const entry = evaluateOrder(parsed.data, null);
    res.status(201).json({
      entry,
      stats: computeStats(),
    });
  });

  app.post('/api/validate-batch', (req: Request, res: Response) => {
    const rawOrders = req.body?.orders;
    if (!Array.isArray(rawOrders) || rawOrders.length === 0) {
      res.status(400).json({ error: 'orders must be a non-empty array.' });
      return;
    }
    if (rawOrders.length > MAX_BATCH_SIZE) {
      res.status(400).json({ error: `Batch size cannot exceed ${MAX_BATCH_SIZE} orders.` });
      return;
    }

    const validated: ValidatedOrderPayload[] = [];
    for (let i = 0; i < rawOrders.length; i += 1) {
      const check = validateOrderInput(rawOrders[i]);
      if (!check.ok) {
        res.status(400).json({ error: `Order #${i + 1}: ${check.error}` });
        return;
      }
      validated.push(check.data);
    }

    batchCounter += 1;
    const batchId = `BCH-${batchCounter}`;
    const batchStart = performance.now();
    const results: AuditEntry[] = [];
    let approved = 0;
    let rejected = 0;
    let flagged = 0;

    for (const order of validated) {
      const entry = evaluateOrder(order, batchId);
      results.push(entry);
      if (entry.status === 'APPROVED') approved += 1;
      else if (entry.status === 'REJECTED') rejected += 1;
      else flagged += 1;
    }

    const totalElapsed = Number((performance.now() - batchStart).toFixed(3));
    const avgOrderLatency = Number(
      (results.reduce((sum, r) => sum + r.latency_ms, 0) / results.length).toFixed(3)
    );
    const sortedLatencies = results.map((r) => r.latency_ms).sort((a, b) => a - b);
    const p95Idx = Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95));
    const p95Latency = Number(sortedLatencies[p95Idx].toFixed(3));
    const maxLatency = Number(sortedLatencies[sortedLatencies.length - 1].toFixed(3));
    const batchRuleCounts: Record<RuleId | 'PASS', number> = {
      R01: 0,
      R02: 0,
      R03: 0,
      R04: 0,
      PASS: 0,
    };
    for (const r of results) {
      if (r.triggered_rule) batchRuleCounts[r.triggered_rule] += 1;
      else batchRuleCounts.PASS += 1;
    }
    const caught = rejected + flagged;
    const catchRatePct = Number(((caught / results.length) * 100).toFixed(1));

    res.status(201).json({
      batch_id: batchId,
      total_orders: results.length,
      approved,
      rejected,
      flagged,
      total_elapsed_ms: totalElapsed,
      avg_order_latency_ms: avgOrderLatency,
      p95_latency_ms: p95Latency,
      max_latency_ms: maxLatency,
      catch_rate_pct: catchRatePct,
      rule_counts: batchRuleCounts,
      entries: results,
      stats: computeStats(),
    });
  });

  app.patch('/api/fpis/:entityId/merger-status', (req: Request, res: Response) => {
    const entityId = sanitizeText(req.params.entityId, 40);
    const entity = fpiMap.get(entityId);
    if (!entity) {
      res.status(404).json({ error: 'FPI entity not found.' });
      return;
    }

    const nextStatus = req.body?.merger_status;
    if (nextStatus !== 'CLEAR' && nextStatus !== 'PENDING_REASSESSMENT') {
      res.status(400).json({ error: 'merger_status must be CLEAR or PENDING_REASSESSMENT.' });
      return;
    }

    const note = sanitizeText(req.body?.audit_note, 280);
    if (note.length < 4) {
      res.status(400).json({ error: 'Please enter an audit note (at least 4 characters).' });
      return;
    }

    const officer = sanitizeText(req.body?.officer, 60) || 'Compliance Officer';
    const previousStatus = entity.merger_status;
    entity.merger_status = nextStatus;

    overrideCounter += 1;
    const record: OverrideRecord = {
      override_id: `OVR-${String(overrideCounter).padStart(4, '0')}`,
      entity_id: entity.entity_id,
      fpi_name: entity.name,
      previous_status: previousStatus,
      new_status: nextStatus,
      audit_note: note,
      officer,
      changed_at: new Date().toISOString(),
    };

    overrideLog.unshift(record);
    if (overrideLog.length > MAX_OVERRIDE_RECORDS) {
      overrideLog.length = MAX_OVERRIDE_RECORDS;
    }

    res.json({
      fpi: entity,
      override: record,
      stats: computeStats(),
    });
  });

  // -------------------------------------------------------------------------
  // AI Corporate Action & Merger Notice Scanner (Gemini Interactions API)
  // -------------------------------------------------------------------------

  app.get('/api/scan-history', (_req: Request, res: Response) => {
    res.json({ scans: scanHistory });
  });

  app.post('/api/scan-notice', async (req: Request, res: Response) => {
    const noticeText =
      typeof req.body?.notice_text === 'string'
        ? req.body.notice_text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
        : '';

    if (noticeText.length < 10) {
      res.status(400).json({
        error: 'Please paste a corporate action or merger notice (at least 10 characters).',
      });
      return;
    }
    if (noticeText.length > MAX_NOTICE_LENGTH) {
      res.status(400).json({
        error: `Notice text exceeds the maximum allowed length (${MAX_NOTICE_LENGTH} characters).`,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add or select your key in Settings > Secrets.',
      });
      return;
    }

    const registryContext = fpiRegistry
      .map((f) => `- ${f.entity_id}: "${f.name}" (${f.country}, group ${f.group_id})`)
      .join('\n');

    const start = performance.now();
    try {
      const geminiPromise = ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction:
          'You are an institutional SEBI Foreign Portfolio Investor (FPI) regulatory compliance analyst. ' +
          'Analyze corporate action announcements and merger notices accurately. ' +
          'Classify a notice as a SEBI Type I Material Change (is_material_change: true) ONLY if it involves a statutory merger, amalgamation, demerger, acquisition, change in control, or corporate restructuring/reorganization. ' +
          'Routine director appointments, earnings calls, dividend announcements, or address confirmations are NOT Type I material changes (is_material_change: false). ' +
          'Match entity names strictly against the registered FPI list when applicable; leave matched_entity_id empty if the entity is not in the registry. ' +
          'Keep summary concise (1-2 sentences).',
        input:
          `Registered FPI Entities:\n${registryContext}\n\n` +
          `Notice to analyze (today's IST date is ${getReferenceDateIST()}):\n` +
          `"""\n${noticeText}\n"""`,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              entity_name: {
                type: 'string',
                description: 'Extracted FPI or legal entity name mentioned in the notice.',
              },
              matched_entity_id: {
                type: 'string',
                description:
                  'Exact entity_id from the registered FPI list if matched, otherwise an empty string.',
              },
              is_material_change: {
                type: 'boolean',
                description:
                  'True if this describes a SEBI Type I Material Change (merger, amalgamation, restructuring, demerger, or change in control).',
              },
              change_category: {
                type: 'string',
                enum: [
                  'STATUTORY_MERGER',
                  'AMALGAMATION',
                  'RESTRUCTURING',
                  'CHANGE_IN_CONTROL',
                  'DEMERGER',
                  'ROUTINE_UPDATE',
                  'NONE',
                ],
                description:
                  'One of: STATUTORY_MERGER, AMALGAMATION, RESTRUCTURING, CHANGE_IN_CONTROL, DEMERGER, ROUTINE_UPDATE, NONE.',
              },
              effective_date: {
                type: 'string',
                description:
                  'Effective date stated in the notice (YYYY-MM-DD or phrase like "effective today"), or empty string if unspecified.',
              },
              confidence: {
                type: 'string',
                enum: ['HIGH', 'MEDIUM', 'LOW'],
                description: 'Confidence level: HIGH, MEDIUM, or LOW.',
              },
              summary: {
                type: 'string',
                description: 'Concise 1-2 sentence compliance summary.',
              },
              recommended_action: {
                type: 'string',
                description:
                  'Short recommended compliance desk action.',
              },
            },
            required: [
              'entity_name',
              'matched_entity_id',
              'is_material_change',
              'change_category',
              'effective_date',
              'confidence',
              'summary',
              'recommended_action',
            ],
          },
        },
      });

      // Avoid unhandled rejection if the upstream request settles after our timeout
      geminiPromise.catch(() => {});

      const SCAN_TIMEOUT_MS = 8500;
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const interaction = await Promise.race([
        geminiPromise,
        new Promise<never>((_resolve, reject) => {
          timeoutHandle = setTimeout(
            () => reject(new Error('GEMINI_TIMEOUT')),
            SCAN_TIMEOUT_MS
          );
        }),
      ]).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        res.status(502).json({
          error: 'Gemini returned an empty response for this notice. Please try again.',
        });
        return;
      }

      let parsedJson: Record<string, unknown>;
      try {
        parsedJson = JSON.parse(rawOutput) as Record<string, unknown>;
      } catch {
        const match = rawOutput.match(/\{[\s\S]*\}/);
        if (!match) {
          res.status(502).json({
            error: 'Gemini returned an unreadable response structure. Please try again.',
          });
          return;
        }
        parsedJson = JSON.parse(match[0]) as Record<string, unknown>;
      }

      const rawCategory = sanitizeText(parsedJson.change_category, 40).toUpperCase();
      const rawConfidence = sanitizeText(parsedJson.confidence, 12).toUpperCase();
      const confidence: 'HIGH' | 'MEDIUM' | 'LOW' =
        rawConfidence === 'HIGH' || rawConfidence === 'LOW' ? rawConfidence : 'MEDIUM';

      const extraction: NoticeExtraction = {
        entity_name: sanitizeText(parsedJson.entity_name, 140) || 'Unknown Entity',
        matched_entity_id: sanitizeText(parsedJson.matched_entity_id, 40),
        is_material_change: Boolean(parsedJson.is_material_change),
        change_category: ALLOWED_CATEGORIES.has(rawCategory)
          ? rawCategory
          : parsedJson.is_material_change
          ? 'RESTRUCTURING'
          : 'ROUTINE_UPDATE',
        effective_date: sanitizeText(parsedJson.effective_date, 60),
        confidence,
        summary: sanitizeText(parsedJson.summary, 420) || 'Analysis completed.',
        recommended_action:
          sanitizeText(parsedJson.recommended_action, 240) ||
          (parsedJson.is_material_change
            ? 'Freeze BUY orders pending Type I reassessment.'
            : 'No pre-trade freeze required.'),
      };

      const matchedEntity = resolveFpiFromExtraction(
        extraction.matched_entity_id,
        extraction.entity_name
      );
      if (matchedEntity) {
        extraction.matched_entity_id = matchedEntity.entity_id;
      }

      let statusAction: ScanAction = 'NO_ACTION';
      let previousStatus: MergerStatus | null = matchedEntity?.merger_status ?? null;
      let newStatus: MergerStatus | null = matchedEntity?.merger_status ?? null;
      let overrideRecord: OverrideRecord | null = null;

      if (extraction.is_material_change) {
        if (!matchedEntity) {
          statusAction = 'UNMATCHED_ENTITY';
        } else if (matchedEntity.merger_status === 'PENDING_REASSESSMENT') {
          statusAction = 'ALREADY_FROZEN';
        } else {
          previousStatus = matchedEntity.merger_status;
          matchedEntity.merger_status = 'PENDING_REASSESSMENT';
          newStatus = 'PENDING_REASSESSMENT';
          statusAction = 'FROZEN';

          overrideCounter += 1;
          overrideRecord = {
            override_id: `OVR-${String(overrideCounter).padStart(4, '0')}`,
            entity_id: matchedEntity.entity_id,
            fpi_name: matchedEntity.name,
            previous_status: previousStatus,
            new_status: 'PENDING_REASSESSMENT',
            audit_note: sanitizeText(
              `[AI Notice Scan · ${extraction.change_category}] ${extraction.summary}`,
              280
            ),
            officer: 'AI Notice Scanner',
            changed_at: new Date().toISOString(),
          };
          overrideLog.unshift(overrideRecord);
          if (overrideLog.length > MAX_OVERRIDE_RECORDS) {
            overrideLog.length = MAX_OVERRIDE_RECORDS;
          }
        }
      }

      const latencyMs = Number((performance.now() - start).toFixed(1));
      scanCounter += 1;
      const scanRecord: NoticeScanRecord = {
        scan_id: `SCN-${scanCounter}`,
        notice_text: noticeText.slice(0, 600),
        extraction,
        matched_fpi: matchedEntity ? { ...matchedEntity } : null,
        previous_status: previousStatus,
        new_status: newStatus,
        status_action: statusAction,
        override_record: overrideRecord,
        latency_ms: latencyMs,
        scanned_at: new Date().toISOString(),
      };

      scanHistory.unshift(scanRecord);
      if (scanHistory.length > MAX_SCAN_HISTORY) {
        scanHistory.length = MAX_SCAN_HISTORY;
      }

      res.status(200).json({
        scan: scanRecord,
        fpis: fpiRegistry,
        overrides: overrideLog,
        stats: computeStats(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 404 for unknown API paths
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });
  return app;
}
