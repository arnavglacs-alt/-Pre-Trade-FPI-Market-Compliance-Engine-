export type MergerStatus = 'CLEAR' | 'PENDING_REASSESSMENT';
export type OrderSide = 'BUY' | 'SELL';
export type ComplianceStatus = 'APPROVED' | 'REJECTED' | 'FLAGGED';
export type RuleId = 'R01' | 'R02' | 'R03' | 'R04';
export type RuleStepOutcome = 'PASS' | 'FAIL' | 'FLAG' | 'SKIPPED';

export interface FpiEntity {
  entity_id: string;
  name: string;
  country: string;
  home_regulator_active: boolean;
  sebi_license_expiry: string; // YYYY-MM-DD
  merger_status: MergerStatus;
  group_id: string;
  avg_30d_order_value: number; // INR
}

export interface RuleTraceStep {
  rule_id: RuleId;
  rule_name: string;
  outcome: RuleStepOutcome;
  detail: string;
  latency_ms: number;
}

export interface OrderInput {
  entity_id: string;
  ticker: string;
  side: OrderSide;
  quantity: number;
  price: number;
  order_time: string; // HH:MM IST
}

export interface AuditEntry {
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
  evaluated_at: string; // ISO string
  rule_trace: RuleTraceStep[];
}

export interface OverrideRecord {
  override_id: string;
  entity_id: string;
  fpi_name: string;
  previous_status: MergerStatus;
  new_status: MergerStatus;
  audit_note: string;
  officer: string;
  changed_at: string;
}

export interface EntityVolumeStat {
  entity_id: string;
  name: string;
  short_name: string;
  group_id: string;
  approved_count: number;
  blocked_count: number;
  flagged_count: number;
  approved_volume: number;
  blocked_volume: number;
  group_approved_buy_exposure: number;
}

export interface ComplianceStats {
  total_orders: number;
  approved_trades: number;
  blocked_trades: number;
  flagged_trades: number;
  avg_latency_ms: number;
  max_latency_ms: number;
  p95_latency_ms: number;
  active_frozen_entities: number;
  inactive_or_expired_entities: number;
  group_cap_inr: number;
  rule_counts: Record<RuleId | 'PASS', number>;
  per_entity_stats: EntityVolumeStat[];
}

export interface FpisResponse {
  fpis: FpiEntity[];
  overrides: OverrideRecord[];
  reference_date_ist: string;
  stats: ComplianceStats;
}

export interface AuditTrailResponse {
  entries: AuditEntry[];
  stats: ComplianceStats;
}

export interface ValidateBatchResponse {
  batch_id: string;
  total_orders: number;
  approved: number;
  rejected: number;
  flagged: number;
  total_elapsed_ms: number;
  avg_order_latency_ms: number;
  p95_latency_ms: number;
  max_latency_ms: number;
  catch_rate_pct: number;
  rule_counts: Record<RuleId | 'PASS', number>;
  entries: AuditEntry[];
  stats: ComplianceStats;
}

export type ScanAction =
  | 'FROZEN'
  | 'ALREADY_FROZEN'
  | 'NO_ACTION'
  | 'UNMATCHED_ENTITY';

export interface NoticeExtraction {
  entity_name: string;
  matched_entity_id: string;
  is_material_change: boolean;
  change_category: string;
  effective_date: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  recommended_action: string;
}

export interface NoticeScanRecord {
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

export interface ScanNoticeResponse {
  scan: NoticeScanRecord;
  fpis: FpiEntity[];
  overrides: OverrideRecord[];
  stats: ComplianceStats;
}

export interface ScanHistoryResponse {
  scans: NoticeScanRecord[];
}

export type RuleConfig = Record<RuleId, boolean>;

export interface RuleMetric {
  rule_id: RuleId;
  rule_name: string;
  category: string;
  sebi_reference: string;
  description: string;
  action_type: 'HARD_REJECT' | 'SOFT_FLAG';
  enabled: boolean;
  evaluated: number;
  triggered: number;
  skipped: number;
  avg_latency_ms: number;
  trigger_rate_pct: number;
  last_updated_at: string | null;
}

export interface RulesResponse {
  rules: RuleMetric[];
  config: RuleConfig;
}

export interface TelemetryChecksumItem {
  order_id: string;
  fpi_name: string;
  status: ComplianceStatus;
  triggered_rule: RuleId | null;
  latency_ms: number;
  evaluated_at: string;
  prev_hash_short: string;
  hash: string;
  hash_short: string;
}

export interface TelemetryResponse {
  uptime_pct: number;
  process_uptime_seconds: number;
  started_at: string;
  checked_at: string;
  total_evaluated: number;
  latency_percentiles: {
    min_ms: number;
    avg_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    max_ms: number;
  };
  latency_buckets: { label: string; count: number }[];
  rule_cache: {
    hits: number;
    misses: number;
    hit_rate_pct: number;
    cached_entities: number;
    active_rules: number;
  };
  chain_verified: boolean;
  merkle_root: string;
  checksums: TelemetryChecksumItem[];
}
