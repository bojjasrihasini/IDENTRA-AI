import {
  AdaptiveThresholds,
  AdaptiveVerificationResult,
  AuditLogEntry,
  ConsentStatus,
  EnrolledUser,
  ExternalAuthMethod,
  ExternalIdentityRecord,
  ExternalImportRowInput,
  ExternalImportSummary,
  ExternalIntegrationType,
  ExternalOrgConnector,
  ExternalProviderCheckResult,
  ExternalProviderConfig,
  FaceDetectionResult,
  LivenessAnalysisResult,
  MaskDetectionResult,
  OperatorRole,
  OperatorSession,
  SystemSettings,
} from '../types/identra';

export interface SystemHealthResponse {
  status: string;
  service: string;
  visionModel: string;
  apiConfigured: boolean;
  vaultEncryption: string;
  vaultedTemplatesCount: number;
  rateLimiter: {
    limitPerMinute: number;
    activeClients: number;
    blockedRequests: number;
  };
  architecture: string;
  timestamp: string;
}

function resolveApiBase(settings: SystemSettings): string {
  if (settings.engineMode === 'python-fastapi' && settings.fastApiBaseUrl.trim()) {
    return settings.fastApiBaseUrl.replace(/\/+$/, '');
  }
  return '';
}

export async function imageUrlToBase64(url: string): Promise<{ base64: string; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load image asset (${res.status}).`);
  }
  const blob = await res.blob();
  const mimeType = blob.type || 'image/jpeg';
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image as base64.'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error while encoding image.'));
    reader.readAsDataURL(blob);
  });
  return { base64, mimeType };
}

export async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  const mimeType = file.type || 'image/jpeg';
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read uploaded file.'));
      }
    };
    reader.onerror = () => reject(new Error('File reading failed.'));
    reader.readAsDataURL(file);
  });
  return { base64, mimeType };
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  sessionToken?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const response = await fetch(url, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMsg =
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed with HTTP ${response.status}`;
    throw new Error(errorMsg);
  }
  return payload as T;
}

export async function createOperatorSession(
  settings: SystemSettings,
  operatorName: string,
  role: OperatorRole
): Promise<OperatorSession> {
  const base = resolveApiBase(settings);
  return requestJson<OperatorSession>(`${base}/api/auth/session`, {
    method: 'POST',
    body: JSON.stringify({ operatorName, role }),
  });
}

export async function fetchSystemHealth(settings: SystemSettings): Promise<SystemHealthResponse> {
  const base = resolveApiBase(settings);
  return requestJson<SystemHealthResponse>(`${base}/api/health`);
}

export async function fetchEnrolledUsers(settings: SystemSettings): Promise<EnrolledUser[]> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ users: EnrolledUser[] }>(`${base}/api/users`);
  return res.users;
}

export async function createEnrolledUser(
  settings: SystemSettings,
  token: string,
  payload: {
    userId: string;
    name: string;
    organization: string;
    department: string;
    category: EnrolledUser['category'];
    environment: EnrolledUser['environment'];
    consentStatus: ConsentStatus;
    accessPermissions: string[];
    referenceImageBase64?: string;
    referenceMimeType?: string;
  }
): Promise<EnrolledUser> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ user: EnrolledUser }>(
    `${base}/api/users`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return res.user;
}

export async function updateEnrolledUser(
  settings: SystemSettings,
  token: string,
  id: string,
  payload: Partial<EnrolledUser> & {
    referenceImageBase64?: string;
    referenceMimeType?: string;
  }
): Promise<EnrolledUser> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ user: EnrolledUser }>(
    `${base}/api/users/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token
  );
  return res.user;
}

export async function deleteEnrolledUser(
  settings: SystemSettings,
  token: string,
  id: string
): Promise<void> {
  const base = resolveApiBase(settings);
  await requestJson<{ deletedUserId: string }>(
    `${base}/api/users/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    token
  );
}

export async function fetchAuditLogs(settings: SystemSettings): Promise<AuditLogEntry[]> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ logs: AuditLogEntry[] }>(`${base}/api/audit-logs`);
  return res.logs;
}

export async function appendServerAuditLog(
  settings: SystemSettings,
  token: string,
  entry: { action: string; resource: string; outcome: 'SUCCESS' | 'DENIED' | 'FLAGGED'; details: string }
): Promise<AuditLogEntry> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ log: AuditLogEntry }>(
    `${base}/api/audit-logs`,
    { method: 'POST', body: JSON.stringify(entry) },
    token
  );
  return res.log;
}

export async function updateServerRateLimit(
  settings: SystemSettings,
  token: string,
  rateLimitPerMinute: number
): Promise<void> {
  const base = resolveApiBase(settings);
  await requestJson(
    `${base}/api/settings/rate-limit`,
    { method: 'POST', body: JSON.stringify({ rateLimitPerMinute }) },
    token
  );
}

export async function detectFaces(
  settings: SystemSettings,
  imageBase64: string,
  mimeType = 'image/jpeg'
): Promise<FaceDetectionResult> {
  const base = resolveApiBase(settings);
  return requestJson<FaceDetectionResult>(`${base}/api/vision/detect-faces`, {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType }),
  });
}

export async function detectMasks(
  settings: SystemSettings,
  imageBase64: string,
  mimeType = 'image/jpeg',
  uncertaintyThreshold = 72
): Promise<MaskDetectionResult> {
  const base = resolveApiBase(settings);
  return requestJson<MaskDetectionResult>(`${base}/api/vision/detect-masks`, {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType, uncertaintyThreshold }),
  });
}

export async function analyzeLiveness(
  settings: SystemSettings,
  imageBase64: string,
  mimeType: string,
  challengePrompt: string
): Promise<LivenessAnalysisResult> {
  const base = resolveApiBase(settings);
  return requestJson<LivenessAnalysisResult>(`${base}/api/vision/liveness`, {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType, challengePrompt }),
  });
}

export async function runAdaptiveVerification(
  settings: SystemSettings,
  probeImageBase64: string,
  probeMimeType: string,
  targetUserId?: string
): Promise<AdaptiveVerificationResult> {
  const base = resolveApiBase(settings);
  return requestJson<AdaptiveVerificationResult>(`${base}/api/vision/adaptive-verify`, {
    method: 'POST',
    body: JSON.stringify({
      probeImageBase64,
      probeMimeType,
      targetUserId: targetUserId || undefined,
      thresholds: settings.thresholds,
    }),
  });
}

export async function evaluateAdaptiveCalibration(
  settings: SystemSettings,
  payload: {
    faceMatchScore: number;
    imageQualityScore: number;
    faceVisibilityScore: number;
    maskStatus: string;
    livenessStatus: string;
    livenessScore: number;
    modelReliabilityScore: number;
    hasConsentedMatchCandidate: boolean;
    thresholds: AdaptiveThresholds;
  }
): Promise<{
  decision: 'VERIFIED' | 'REVIEW REQUIRED' | 'NOT VERIFIED' | 'RETRY';
  calibratedEvidenceScore: number;
  insufficientFacialEvidence: boolean;
  alternativeVerificationSuggested: boolean;
  reason: string;
  recommendedAction: string;
}> {
  const base = resolveApiBase(settings);
  return requestJson(`${base}/api/adaptive/evaluate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ==================================================
// External Identity Intelligence Client API
// ==================================================
export interface ExternalOverviewResponse {
  connectors: ExternalOrgConnector[];
  providers: ExternalProviderConfig[];
  records: ExternalIdentityRecord[];
  auditLogs: AuditLogEntry[];
}

export async function fetchExternalOverview(
  settings: SystemSettings
): Promise<ExternalOverviewResponse> {
  const base = resolveApiBase(settings);
  return requestJson<ExternalOverviewResponse>(`${base}/api/external/overview`);
}

export async function createExternalConnector(
  settings: SystemSettings,
  token: string,
  payload: {
    name: string;
    organization: string;
    environment: 'college' | 'office' | 'hospital' | 'security';
    integrationType: ExternalIntegrationType;
    endpointUrl?: string;
    authMethod: ExternalAuthMethod;
    envSecretKey?: string;
    consentPolicyVerified: boolean;
    retentionDays: 30 | 90 | 180 | 365;
    notes?: string;
  }
): Promise<ExternalOrgConnector> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ connector: ExternalOrgConnector }>(
    `${base}/api/external/connectors`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return res.connector;
}

export async function syncExternalConnector(
  settings: SystemSettings,
  token: string,
  connectorId: string
): Promise<{
  synced: boolean;
  connector: ExternalOrgConnector;
  message: string;
  importSummary?: ExternalImportSummary;
}> {
  const base = resolveApiBase(settings);
  return requestJson(
    `${base}/api/external/connectors/${encodeURIComponent(connectorId)}/sync`,
    { method: 'POST' },
    token
  );
}

export async function importExternalRecords(
  settings: SystemSettings,
  token: string,
  connectorId: string,
  rows: ExternalImportRowInput[]
): Promise<{
  summary: ExternalImportSummary;
  connectors: ExternalOrgConnector[];
  records: ExternalIdentityRecord[];
}> {
  const base = resolveApiBase(settings);
  return requestJson(
    `${base}/api/external/import`,
    { method: 'POST', body: JSON.stringify({ connectorId, rows }) },
    token
  );
}

export async function updateExternalProviderConfig(
  settings: SystemSettings,
  token: string,
  providerId: string,
  payload: {
    endpointUrl?: string;
    authScheme?: 'BEARER_TOKEN' | 'X_API_KEY';
    secretEnvVar?: string;
    timeoutMs?: number;
  }
): Promise<ExternalProviderConfig> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ provider: ExternalProviderConfig }>(
    `${base}/api/external/providers/${encodeURIComponent(providerId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token
  );
  return res.provider;
}

export async function verifyExternalProviderQuery(
  settings: SystemSettings,
  token: string,
  providerId: string,
  authorizedIdentifier: string
): Promise<ExternalProviderCheckResult> {
  const base = resolveApiBase(settings);
  return requestJson<ExternalProviderCheckResult>(
    `${base}/api/external/providers/${encodeURIComponent(providerId)}/verify`,
    { method: 'POST', body: JSON.stringify({ authorizedIdentifier }) },
    token
  );
}

export async function reviewExternalIdentityRecord(
  settings: SystemSettings,
  token: string,
  recordId: string,
  decision: 'MANUAL_APPROVED' | 'REJECTED',
  consentConfirmed: boolean
): Promise<ExternalIdentityRecord> {
  const base = resolveApiBase(settings);
  const res = await requestJson<{ record: ExternalIdentityRecord }>(
    `${base}/api/external/records/${encodeURIComponent(recordId)}/review`,
    { method: 'PATCH', body: JSON.stringify({ decision, consentConfirmed }) },
    token
  );
  return res.record;
}

export async function deleteExternalIdentityRecord(
  settings: SystemSettings,
  token: string,
  recordId: string
): Promise<void> {
  const base = resolveApiBase(settings);
  await requestJson(
    `${base}/api/external/records/${encodeURIComponent(recordId)}`,
    { method: 'DELETE' },
    token
  );
}

export async function purgeExternalRetention(
  settings: SystemSettings,
  token: string,
  retentionDays: number,
  purgeUnconsented: boolean
): Promise<{
  purgedCount: number;
  remainingCount: number;
  connectors: ExternalOrgConnector[];
  records: ExternalIdentityRecord[];
}> {
  const base = resolveApiBase(settings);
  return requestJson(
    `${base}/api/external/retention/purge`,
    { method: 'POST', body: JSON.stringify({ retentionDays, purgeUnconsented }) },
    token
  );
}

