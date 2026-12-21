import type {
  AuditEntry,
  AuditTrailResponse,
  ComplianceStats,
  FpiEntity,
  FpisResponse,
  MergerStatus,
  OrderInput,
  OverrideRecord,
  RuleId,
  RulesResponse,
  ScanHistoryResponse,
  ScanNoticeResponse,
  TelemetryResponse,
  ValidateBatchResponse,
} from '../types/compliance';

async function parseResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    let message: string;
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      message = data.error;
    } else if (res.status === 502 || res.status === 504) {
      message = `The server timed out or returned a gateway error (HTTP ${res.status}). Please retry in a moment.`;
    } else {
      message = `Request failed with status ${res.status}`;
    }
    throw new Error(message);
  }
  return data as T;
}

export async function fetchFpis(): Promise<FpisResponse> {
  const res = await fetch('/api/fpis');
  return parseResponse<FpisResponse>(res);
}

export async function fetchAuditTrail(): Promise<AuditTrailResponse> {
  const res = await fetch('/api/audit-trail');
  return parseResponse<AuditTrailResponse>(res);
}

export async function submitOrder(
  order: OrderInput
): Promise<{ entry: AuditEntry; stats: ComplianceStats }> {
  const res = await fetch('/api/validate-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
  });
  return parseResponse<{ entry: AuditEntry; stats: ComplianceStats }>(res);
}

export async function submitBatchOrders(
  orders: OrderInput[]
): Promise<ValidateBatchResponse> {
  const res = await fetch('/api/validate-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orders }),
  });
  return parseResponse<ValidateBatchResponse>(res);
}

export async function updateMergerStatus(
  entityId: string,
  merger_status: MergerStatus,
  audit_note: string,
  officer = 'Compliance Officer'
): Promise<{ fpi: FpiEntity; override: OverrideRecord; stats: ComplianceStats }> {
  const res = await fetch(`/api/fpis/${encodeURIComponent(entityId)}/merger-status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ merger_status, audit_note, officer }),
  });
  return parseResponse<{ fpi: FpiEntity; override: OverrideRecord; stats: ComplianceStats }>(res);
}

export async function clearAuditTrail(): Promise<AuditTrailResponse> {
  const res = await fetch('/api/audit-trail', {
    method: 'DELETE',
  });
  return parseResponse<AuditTrailResponse>(res);
}

export async function fetchScanHistory(): Promise<ScanHistoryResponse> {
  const res = await fetch('/api/scan-history');
  return parseResponse<ScanHistoryResponse>(res);
}

export async function scanCorporateNotice(
  notice_text: string
): Promise<ScanNoticeResponse> {
  const res = await fetch('/api/scan-notice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notice_text }),
  });
  return parseResponse<ScanNoticeResponse>(res);
}

export async function fetchRules(): Promise<RulesResponse> {
  const res = await fetch('/api/rules');
  return parseResponse<RulesResponse>(res);
}

export async function toggleRule(
  ruleId: RuleId,
  enabled: boolean
): Promise<RulesResponse> {
  const res = await fetch(`/api/rules/${encodeURIComponent(ruleId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  return parseResponse<RulesResponse>(res);
}

export async function fetchTelemetry(): Promise<TelemetryResponse> {
  const res = await fetch('/api/telemetry');
  return parseResponse<TelemetryResponse>(res);
}
