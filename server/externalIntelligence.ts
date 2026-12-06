import dns from 'dns/promises';
import net from 'net';
import {
  ExternalConnectorStatus,
  ExternalIdentityRecord,
  ExternalImportRowInput,
  ExternalImportSummary,
  ExternalOrgConnector,
  ExternalProviderCheckResult,
  ExternalProviderConfig,
  ExternalProviderStatus,
} from '../src/types/identra';

export interface ServerUserLite {
  id: string;
  userId: string;
  name: string;
  organization: string;
  department: string;
  environment: 'college' | 'office' | 'hospital' | 'security';
  consentStatus: 'CONSENTED' | 'PENDING' | 'WITHDRAWN';
  hasTemplate: boolean;
}

export interface AuditInput {
  actor: string;
  actorRole: string;
  action: string;
  resource: string;
  outcome: 'SUCCESS' | 'DENIED' | 'FLAGGED';
  details: string;
  source: 'DEMO_DATASET' | 'LIVE_AI_ANALYSIS' | 'MANUAL_REVIEW';
}

const ENV_VAR_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/;

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fe80:') || norm.startsWith('fc') || norm.startsWith('fd')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(norm.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export async function validateSafeHttpsEndpoint(
  rawUrl: string,
  verifyDns = false
): Promise<{ valid: true; url: URL } | { valid: false; reason: string }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Endpoint URL cannot be empty.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Malformed endpoint URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'External API connectors require HTTPS transport.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credentials must not be embedded in endpoint URLs.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { valid: false, reason: 'Internal or loopback hostnames are not permitted.' };
  }

  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    return { valid: false, reason: 'Private, loopback, or metadata IP addresses are blocked.' };
  }

  if (verifyDns && !net.isIP(host)) {
    try {
      const resolved = await dns.lookup(host, { all: true });
      for (const entry of resolved) {
        if (isPrivateOrBlockedIp(entry.address)) {
          return {
            valid: false,
            reason: 'Endpoint hostname resolves to a restricted private or loopback network.',
          };
        }
      }
    } catch {
      return { valid: false, reason: `Unable to resolve hostname "${host}".` };
    }
  }

  return { valid: true, url: parsed };
}

export function isValidEnvVarName(name: string): boolean {
  return ENV_VAR_PATTERN.test(name.trim());
}

function readServerEnvSecret(envVarName: string): string | null {
  if (!envVarName || !isValidEnvVarName(envVarName)) return null;
  const val = process.env[envVarName];
  return val && val.trim().length > 0 ? val.trim() : null;
}

// Initial seeded connectors (clearly labeled DEMO_DATASET / DEMO_SEED)
const orgConnectors: ExternalOrgConnector[] = [
  {
    id: 'conn-college-sis',
    name: 'Northbridge Student Information System (SIS)',
    organization: 'Northbridge Institute of Technology',
    environment: 'college',
    integrationType: 'REST_API',
    endpointUrl: '',
    authMethod: 'BEARER_ENV_SECRET',
    envSecretKey: 'EXT_REGISTRAR_API_KEY',
    secretConfiguredOnServer: false,
    status: 'DEMO_SEED',
    lastSyncAt: '2026-12-05 08:30',
    recordCount: 3,
    consentPolicyVerified: true,
    retentionDays: 90,
    notes: 'DEMO connector seeded with sample academic records. Configure HTTPS endpoint and EXT_REGISTRAR_API_KEY to enable live sync.',
    source: 'DEMO_DATASET',
  },
  {
    id: 'conn-office-hris',
    name: 'Vanguard Enterprise HRIS Directory',
    organization: 'Vanguard Systems Corp',
    environment: 'office',
    integrationType: 'REST_API',
    endpointUrl: '',
    authMethod: 'API_KEY_ENV_HEADER',
    envSecretKey: 'EXT_HRIS_API_KEY',
    secretConfiguredOnServer: false,
    status: 'DEMO_SEED',
    lastSyncAt: '2026-12-05 08:45',
    recordCount: 2,
    consentPolicyVerified: true,
    retentionDays: 180,
    notes: 'DEMO employee directory feed. Configure HTTPS endpoint and EXT_HRIS_API_KEY on server for live employee verification.',
    source: 'DEMO_DATASET',
  },
  {
    id: 'conn-hospital-cred',
    name: 'St. Jude Clinical Credentialing Vault',
    organization: 'St. Jude Regional Medical Center',
    environment: 'hospital',
    integrationType: 'CSV_EXCEL_IMPORT',
    endpointUrl: '',
    authMethod: 'FILE_IMPORT_ONLY',
    envSecretKey: 'EXT_CLINICAL_CREDENTIAL_KEY',
    secretConfiguredOnServer: false,
    status: 'DEMO_SEED',
    lastSyncAt: '2026-12-05 07:40',
    recordCount: 2,
    consentPolicyVerified: true,
    retentionDays: 365,
    notes: 'DEMO hospital staff roster. Supports encrypted CSV/Excel roster import or optional REST API bridge.',
    source: 'DEMO_DATASET',
  },
];

const externalProviders: ExternalProviderConfig[] = [
  {
    id: 'prov-registrar',
    name: 'Academic Registrar Enrollment API',
    category: 'ACADEMIC_REGISTRAR',
    description: 'Verifies active semester enrollment and department standing via institutional REST API.',
    endpointUrl: '',
    authScheme: 'BEARER_TOKEN',
    secretEnvVar: 'EXT_REGISTRAR_API_KEY',
    secretPresentOnServer: false,
    configured: false,
    timeoutMs: 8000,
    status: 'UNCONFIGURED',
    lastCheckedAt: null,
    lastMessage: 'Unconfigured: set HTTPS endpoint URL and EXT_REGISTRAR_API_KEY on server.',
  },
  {
    id: 'prov-hris',
    name: 'Enterprise HRIS & Badge Status API',
    category: 'EMPLOYEE_DIRECTORY',
    description: 'Checks active employment and building badge authorization against corporate HRIS.',
    endpointUrl: '',
    authScheme: 'X_API_KEY',
    secretEnvVar: 'EXT_HRIS_API_KEY',
    secretPresentOnServer: false,
    configured: false,
    timeoutMs: 8000,
    status: 'UNCONFIGURED',
    lastCheckedAt: null,
    lastMessage: 'Unconfigured: set HTTPS endpoint URL and EXT_HRIS_API_KEY on server.',
  },
  {
    id: 'prov-clinical',
    name: 'Clinical Staff Credential & License Verifier',
    category: 'CLINICAL_CREDENTIAL',
    description: 'Confirms active hospital privileges and sterile wing clearance for clinical staff.',
    endpointUrl: '',
    authScheme: 'BEARER_TOKEN',
    secretEnvVar: 'EXT_CLINICAL_CREDENTIAL_KEY',
    secretPresentOnServer: false,
    configured: false,
    timeoutMs: 8000,
    status: 'UNCONFIGURED',
    lastCheckedAt: null,
    lastMessage: 'Unconfigured: set HTTPS endpoint URL and EXT_CLINICAL_CREDENTIAL_KEY on server.',
  },
  {
    id: 'prov-oidc',
    name: 'Authorized Institutional Identity Claim (OIDC / SCIM)',
    category: 'IDENTITY_CLAIM',
    description: 'Cross-checks consented institutional directory claims without biometric scraping.',
    endpointUrl: '',
    authScheme: 'BEARER_TOKEN',
    secretEnvVar: 'EXT_IDENTITY_PROVIDER_TOKEN',
    secretPresentOnServer: false,
    configured: false,
    timeoutMs: 8000,
    status: 'UNCONFIGURED',
    lastCheckedAt: null,
    lastMessage: 'Unconfigured: set HTTPS endpoint URL and EXT_IDENTITY_PROVIDER_TOKEN on server.',
  },
];

const externalRecords: ExternalIdentityRecord[] = [
  {
    id: 'extrec-101',
    externalRecordId: 'SIS-NB-0412',
    orgConnectorId: 'conn-college-sis',
    orgName: 'Northbridge Student Information System (SIS)',
    environment: 'college',
    mappedUserId: 'STU-2026-0412',
    authorizedIdentifier: 'STU-2026-0412',
    fullName: 'Elena Rostova',
    department: 'Computer Vision & Robotics',
    roleTitle: 'M.Sc. Research Student',
    emailRef: 'e.rostova@northbridge.example',
    verificationStatus: 'VERIFIED_MATCH',
    matchConfidence: 96.4,
    reviewStatus: 'AUTO_MAPPED',
    consentVerified: true,
    validationIssues: [],
    duplicateOfId: null,
    lastVerifiedAt: '2026-12-05 08:42',
    createdAt: '2026-11-04',
    source: 'DEMO_DATASET',
  },
  {
    id: 'extrec-102',
    externalRecordId: 'SIS-NB-0891',
    orgConnectorId: 'conn-college-sis',
    orgName: 'Northbridge Student Information System (SIS)',
    environment: 'college',
    mappedUserId: 'STU-2026-0891',
    authorizedIdentifier: 'STU-2026-0891',
    fullName: 'Arjun Mehta',
    department: 'Biomedical Engineering',
    roleTitle: 'Undergraduate Fellow',
    emailRef: 'a.mehta@northbridge.example',
    verificationStatus: 'VERIFIED_MATCH',
    matchConfidence: 94.1,
    reviewStatus: 'AUTO_MAPPED',
    consentVerified: true,
    validationIssues: [],
    duplicateOfId: null,
    lastVerifiedAt: '2026-12-04 13:20',
    createdAt: '2026-11-11',
    source: 'DEMO_DATASET',
  },
  {
    id: 'extrec-103',
    externalRecordId: 'SIS-NB-1102',
    orgConnectorId: 'conn-college-sis',
    orgName: 'Northbridge Student Information System (SIS)',
    environment: 'college',
    mappedUserId: 'STU-2026-1102',
    authorizedIdentifier: 'STU-2026-1102',
    fullName: 'Hannah Kim',
    department: 'Applied Mathematics',
    roleTitle: 'Undergraduate Student',
    emailRef: 'h.kim@northbridge.example',
    verificationStatus: 'CONSENT_REQUIRED',
    matchConfidence: null,
    reviewStatus: 'NEEDS_REVIEW',
    consentVerified: false,
    validationIssues: ['Biometric enrollment consent is still PENDING'],
    duplicateOfId: null,
    lastVerifiedAt: null,
    createdAt: '2026-12-03',
    source: 'DEMO_DATASET',
  },
  {
    id: 'extrec-104',
    externalRecordId: 'HRIS-VG-8841',
    orgConnectorId: 'conn-office-hris',
    orgName: 'Vanguard Enterprise HRIS Directory',
    environment: 'office',
    mappedUserId: 'EMP-8841',
    authorizedIdentifier: 'EMP-8841',
    fullName: 'Marcus Vance',
    department: 'Platform Architecture',
    roleTitle: 'Principal Systems Architect',
    emailRef: 'm.vance@vanguard.example',
    verificationStatus: 'VERIFIED_MATCH',
    matchConfidence: 98.2,
    reviewStatus: 'AUTO_MAPPED',
    consentVerified: true,
    validationIssues: [],
    duplicateOfId: null,
    lastVerifiedAt: '2026-12-05 09:05',
    createdAt: '2026-10-19',
    source: 'DEMO_DATASET',
  },
  {
    id: 'extrec-105',
    externalRecordId: 'HRIS-VG-6193',
    orgConnectorId: 'conn-office-hris',
    orgName: 'Vanguard Enterprise HRIS Directory',
    environment: 'office',
    mappedUserId: 'EMP-6193',
    authorizedIdentifier: 'EMP-6193',
    fullName: 'Tariq Al-Mansoor',
    department: 'Hardware Systems',
    roleTitle: 'Staff Silicon Engineer',
    emailRef: 't.almansoor@vanguard.example',
    verificationStatus: 'PENDING_REVIEW',
    matchConfidence: 74.5,
    reviewStatus: 'NEEDS_REVIEW',
    consentVerified: true,
    validationIssues: ['Awaiting live HRIS endpoint confirmation'],
    duplicateOfId: null,
    lastVerifiedAt: '2026-12-04 17:40',
    createdAt: '2026-11-18',
    source: 'DEMO_DATASET',
  },
  {
    id: 'extrec-106',
    externalRecordId: 'CLN-SJ-3094',
    orgConnectorId: 'conn-hospital-cred',
    orgName: 'St. Jude Clinical Credentialing Vault',
    environment: 'hospital',
    mappedUserId: 'MED-3094',
    authorizedIdentifier: 'MED-3094',
    fullName: 'Dr. Sarah Jenkins',
    department: 'Cardiology Wing 4A',
    roleTitle: 'Attending Cardiologist',
    emailRef: 's.jenkins@stjude.example',
    verificationStatus: 'VERIFIED_MATCH',
    matchConfidence: 95.8,
    reviewStatus: 'AUTO_MAPPED',
    consentVerified: true,
    validationIssues: [],
    duplicateOfId: null,
    lastVerifiedAt: '2026-12-05 07:58',
    createdAt: '2026-09-28',
    source: 'DEMO_DATASET',
  },
  {
    id: 'extrec-107',
    externalRecordId: 'CLN-SJ-4118',
    orgConnectorId: 'conn-hospital-cred',
    orgName: 'St. Jude Clinical Credentialing Vault',
    environment: 'hospital',
    mappedUserId: 'MED-4118',
    authorizedIdentifier: 'MED-4118',
    fullName: 'Nurse David Okafor',
    department: 'Emergency Triage',
    roleTitle: 'Charge Nurse RN',
    emailRef: 'd.okafor@stjude.example',
    verificationStatus: 'VERIFIED_MATCH',
    matchConfidence: 92.3,
    reviewStatus: 'AUTO_MAPPED',
    consentVerified: true,
    validationIssues: [],
    duplicateOfId: null,
    lastVerifiedAt: '2026-12-05 06:50',
    createdAt: '2026-10-08',
    source: 'DEMO_DATASET',
  },
];

function computeConnectorState(conn: ExternalOrgConnector): ExternalOrgConnector {
  const count = externalRecords.filter((r) => r.orgConnectorId === conn.id).length;
  const secretPresent = Boolean(readServerEnvSecret(conn.envSecretKey));
  let status: ExternalConnectorStatus = conn.status;

  if (conn.integrationType === 'CSV_EXCEL_IMPORT') {
    status = conn.source === 'DEMO_DATASET' && !conn.lastSyncAt ? 'DEMO_SEED' : 'IMPORT_ONLY';
    if (conn.source === 'DEMO_DATASET' && conn.status === 'DEMO_SEED') {
      status = 'DEMO_SEED';
    }
  } else {
    if (conn.endpointUrl && secretPresent) {
      status = 'CONFIGURED_READY';
    } else if (conn.endpointUrl && !secretPresent) {
      status = 'MISSING_ENV_SECRET';
    } else if (conn.source === 'DEMO_DATASET') {
      status = 'DEMO_SEED';
    } else {
      status = 'UNCONFIGURED';
    }
  }

  return {
    ...conn,
    secretConfiguredOnServer: secretPresent,
    recordCount: count,
    status,
  };
}

function computeProviderState(prov: ExternalProviderConfig): ExternalProviderConfig {
  const secretPresent = Boolean(readServerEnvSecret(prov.secretEnvVar));
  const hasEndpoint = Boolean(prov.endpointUrl.trim());
  let status: ExternalProviderStatus = 'UNCONFIGURED';
  let configured = false;

  if (hasEndpoint && secretPresent) {
    status = 'READY';
    configured = true;
  } else if (hasEndpoint && !secretPresent) {
    status = 'MISSING_ENV_SECRET';
  } else {
    status = 'UNCONFIGURED';
  }

  return {
    ...prov,
    secretPresentOnServer: secretPresent,
    configured,
    status,
  };
}

// Track transient unreachable status without mutating config fields
const providerUnreachableIds = new Set<string>();

export function listConnectors(): ExternalOrgConnector[] {
  return orgConnectors.map(computeConnectorState);
}

export function listProviders(): ExternalProviderConfig[] {
  return externalProviders.map((prov) => {
    const base = computeProviderState(prov);
    if (providerUnreachableIds.has(prov.id) && base.configured) {
      return { ...base, status: 'UNREACHABLE' };
    }
    return base;
  });
}

export function listExternalRecords(filters?: {
  orgConnectorId?: string;
  environment?: string;
  query?: string;
  verificationStatus?: string;
}): ExternalIdentityRecord[] {
  return externalRecords.filter((rec) => {
    if (filters?.orgConnectorId && filters.orgConnectorId !== 'all' && rec.orgConnectorId !== filters.orgConnectorId) {
      return false;
    }
    if (filters?.environment && filters.environment !== 'all' && rec.environment !== filters.environment) {
      return false;
    }
    if (
      filters?.verificationStatus &&
      filters.verificationStatus !== 'all' &&
      rec.verificationStatus !== filters.verificationStatus
    ) {
      return false;
    }
    if (filters?.query?.trim()) {
      const q = filters.query.trim().toLowerCase();
      return (
        rec.authorizedIdentifier.toLowerCase().includes(q) ||
        rec.fullName.toLowerCase().includes(q) ||
        rec.externalRecordId.toLowerCase().includes(q) ||
        rec.department.toLowerCase().includes(q) ||
        rec.orgName.toLowerCase().includes(q)
      );
    }
    return true;
  });
}

export async function createOrUpdateConnector(
  input: {
    name: string;
    organization: string;
    environment: 'college' | 'office' | 'hospital' | 'security';
    integrationType: 'REST_API' | 'CSV_EXCEL_IMPORT';
    endpointUrl?: string;
    authMethod: 'BEARER_ENV_SECRET' | 'API_KEY_ENV_HEADER' | 'FILE_IMPORT_ONLY';
    envSecretKey?: string;
    consentPolicyVerified: boolean;
    retentionDays?: 30 | 90 | 180 | 365;
    notes?: string;
  },
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): Promise<{ connector?: ExternalOrgConnector; error?: string; statusCode?: number }> {
  if (!input.name?.trim() || !input.organization?.trim()) {
    return { error: 'Connector name and organization name are required.', statusCode: 400 };
  }
  if (!input.consentPolicyVerified) {
    return {
      error: 'Institutional data-sharing authorization & consent policy confirmation is required.',
      statusCode: 400,
    };
  }

  let cleanEndpoint = '';
  let cleanEnvVar = '';

  if (input.integrationType === 'REST_API') {
    if (input.endpointUrl?.trim()) {
      const check = await validateSafeHttpsEndpoint(input.endpointUrl, false);
      if (!check.valid) {
        return { error: check.reason, statusCode: 400 };
      }
      cleanEndpoint = check.url.toString();
    }
    if (input.envSecretKey?.trim()) {
      if (!isValidEnvVarName(input.envSecretKey)) {
        return {
          error: 'Environment secret reference must be an uppercase env variable name (e.g., EXT_CAMPUS_API_KEY), never a literal secret.',
          statusCode: 400,
        };
      }
      cleanEnvVar = input.envSecretKey.trim();
    }
  }

  const created: ExternalOrgConnector = {
    id: `conn-${Date.now()}`,
    name: input.name.trim(),
    organization: input.organization.trim(),
    environment: input.environment,
    integrationType: input.integrationType,
    endpointUrl: cleanEndpoint,
    authMethod: input.integrationType === 'CSV_EXCEL_IMPORT' ? 'FILE_IMPORT_ONLY' : input.authMethod,
    envSecretKey: cleanEnvVar,
    secretConfiguredOnServer: Boolean(readServerEnvSecret(cleanEnvVar)),
    status:
      input.integrationType === 'CSV_EXCEL_IMPORT'
        ? 'IMPORT_ONLY'
        : cleanEndpoint && readServerEnvSecret(cleanEnvVar)
        ? 'CONFIGURED_READY'
        : cleanEndpoint
        ? 'MISSING_ENV_SECRET'
        : 'UNCONFIGURED',
    lastSyncAt: null,
    recordCount: 0,
    consentPolicyVerified: true,
    retentionDays: input.retentionDays || 90,
    notes: input.notes?.trim() || 'Authorized organization database connector.',
    source: 'LIVE_CONFIGURED',
  };

  orgConnectors.unshift(created);
  appendAudit({
    actor: actor.name,
    actorRole: actor.role,
    action: 'EXT_CONNECTOR_CREATED',
    resource: created.name,
    outcome: 'SUCCESS',
    details: `${created.integrationType} connector added for ${created.organization} (env ref: ${created.envSecretKey || 'none'})`,
    source: 'LIVE_AI_ANALYSIS',
  });

  return { connector: computeConnectorState(created) };
}

export async function syncRestConnector(
  connectorId: string,
  serverUsers: ServerUserLite[],
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): Promise<{
  synced: boolean;
  connector: ExternalOrgConnector;
  message: string;
  importSummary?: ExternalImportSummary;
}> {
  const conn = orgConnectors.find((c) => c.id === connectorId);
  if (!conn) {
    throw new Error('Connector not found.');
  }

  if (conn.integrationType !== 'REST_API') {
    return {
      synced: false,
      connector: computeConnectorState(conn),
      message: 'Connector is configured for CSV/Excel file import only.',
    };
  }

  if (!conn.endpointUrl.trim()) {
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_CONNECTOR_SYNC_SKIPPED',
      resource: conn.name,
      outcome: 'FLAGGED',
      details: 'Sync skipped: HTTPS endpoint URL is not configured.',
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      synced: false,
      connector: computeConnectorState(conn),
      message: 'Unconfigured connector: add a valid HTTPS institutional endpoint URL before syncing.',
    };
  }

  const secret = readServerEnvSecret(conn.envSecretKey);
  if (!secret) {
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_CONNECTOR_SECRET_MISSING',
      resource: conn.name,
      outcome: 'FLAGGED',
      details: `Required server environment secret "${conn.envSecretKey || 'UNSET'}" is missing.`,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      synced: false,
      connector: computeConnectorState(conn),
      message: `API secret missing on server: set ${conn.envSecretKey || 'an env secret'} in server environment.`,
    };
  }

  const safeCheck = await validateSafeHttpsEndpoint(conn.endpointUrl, true);
  if (!safeCheck.valid) {
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_CONNECTOR_URL_BLOCKED',
      resource: conn.name,
      outcome: 'DENIED',
      details: safeCheck.reason,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      synced: false,
      connector: computeConnectorState(conn),
      message: safeCheck.reason,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (conn.authMethod === 'API_KEY_ENV_HEADER') {
      headers['x-api-key'] = secret;
    } else {
      headers.Authorization = `Bearer ${secret}`;
    }

    const res = await fetch(safeCheck.url.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: controller.signal,
    });
    if (!res.ok) {
      conn.status = 'UNREACHABLE';
      appendAudit({
        actor: actor.name,
        actorRole: actor.role,
        action: 'EXT_CONNECTOR_SYNC_ERROR',
        resource: conn.name,
        outcome: 'FLAGGED',
        details: `Upstream REST API returned HTTP ${res.status}`,
        source: 'LIVE_AI_ANALYSIS',
      });
      return {
        synced: false,
        connector: computeConnectorState(conn),
        message: `External API responded with HTTP ${res.status}. No records were fabricated.`,
      };
    }

    const payload = (await res.json()) as { records?: ExternalImportRowInput[] } | ExternalImportRowInput[];
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.records) ? payload.records : [];
    const importSummary = importRowsIntoConnector(
      conn.id,
      rows,
      serverUsers,
      'EXTERNAL_REST_API',
      actor,
      appendAudit
    );
    conn.lastSyncAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    conn.status = 'CONFIGURED_READY';
    return {
      synced: true,
      connector: computeConnectorState(conn),
      message: `Synchronized ${importSummary.importedCount} record(s) from ${conn.name}.`,
      importSummary,
    };
  } catch (err) {
    conn.status = 'UNREACHABLE';
    const msg = err instanceof Error ? err.message : 'Network error';
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_CONNECTOR_UNREACHABLE',
      resource: conn.name,
      outcome: 'FLAGGED',
      details: `REST sync failed: ${msg}`,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      synced: false,
      connector: computeConnectorState(conn),
      message: `External REST endpoint unreachable (${msg}).`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function importRowsIntoConnector(
  connectorId: string,
  rows: ExternalImportRowInput[],
  serverUsers: ServerUserLite[],
  source: 'CSV_EXCEL_IMPORT' | 'EXTERNAL_REST_API',
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): ExternalImportSummary {
  const conn = orgConnectors.find((c) => c.id === connectorId);
  if (!conn) {
    throw new Error('Selected organization connector was not found.');
  }

  let importedCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;
  let mappedToEnrolledCount = 0;
  const validationDetails: ExternalImportSummary['validationDetails'] = [];
  const batchSeen = new Set<string>();
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const todayStr = new Date().toISOString().slice(0, 10);

  rows.forEach((raw, idx) => {
    const rowNum = idx + 1;
    const rawId = String(raw.authorizedIdentifier || '').trim().toUpperCase();
    const fullName = String(raw.fullName || '').trim();
    const department = String(raw.department || '').trim();
    const roleTitle = String(raw.roleTitle || 'Authorized Member').trim();
    const emailRef = String(raw.emailRef || '').trim();

    if (!rawId || !/^[A-Z0-9._-]{3,48}$/.test(rawId) || fullName.length < 2 || department.length < 2) {
      invalidCount += 1;
      validationDetails.push({
        rowNumber: rowNum,
        authorizedIdentifier: rawId || '(missing)',
        status: 'INVALID',
        message: 'Requires valid authorizedIdentifier (3-48 chars), fullName, and department.',
      });
      return;
    }

    const dedupeKey = `${conn.id}::${rawId}`;
    const existing = externalRecords.find(
      (r) => r.orgConnectorId === conn.id && r.authorizedIdentifier.toUpperCase() === rawId
    );
    if (existing || batchSeen.has(dedupeKey)) {
      duplicateCount += 1;
      validationDetails.push({
        rowNumber: rowNum,
        authorizedIdentifier: rawId,
        status: 'DUPLICATE',
        message: existing
          ? `Duplicate of existing record ${existing.externalRecordId} in ${conn.name}.`
          : `Duplicate identifier "${rawId}" within the same import batch.`,
      });
      return;
    }
    batchSeen.add(dedupeKey);

    const matchedEnrolled = serverUsers.find((u) => u.userId.toUpperCase() === rawId);
    const consentOk = Boolean(raw.consentVerified) && (!matchedEnrolled || matchedEnrolled.consentStatus === 'CONSENTED');
    const issues: string[] = [];

    if (!raw.consentVerified) {
      issues.push('Institutional consent verification flag not set');
    }
    if (matchedEnrolled && matchedEnrolled.consentStatus !== 'CONSENTED') {
      issues.push(`Enrolled user consent status is ${matchedEnrolled.consentStatus}`);
    }
    if (!matchedEnrolled) {
      issues.push('Not yet enrolled in IDENTRA biometric vault');
    } else {
      mappedToEnrolledCount += 1;
    }

    const record: ExternalIdentityRecord = {
      id: `extrec-${Date.now()}-${rowNum}`,
      externalRecordId: `IMP-${conn.environment.slice(0, 3).toUpperCase()}-${rawId}`,
      orgConnectorId: conn.id,
      orgName: conn.name,
      environment: conn.environment,
      mappedUserId: matchedEnrolled ? matchedEnrolled.userId : null,
      authorizedIdentifier: rawId,
      fullName,
      department,
      roleTitle,
      emailRef: emailRef || 'not-provided',
      verificationStatus:
        !consentOk
          ? 'CONSENT_REQUIRED'
          : matchedEnrolled
          ? 'VERIFIED_MATCH'
          : 'PENDING_REVIEW',
      matchConfidence: matchedEnrolled && consentOk ? 95.0 : null,
      reviewStatus: matchedEnrolled && consentOk ? 'AUTO_MAPPED' : 'NEEDS_REVIEW',
      consentVerified: consentOk,
      validationIssues: issues,
      duplicateOfId: null,
      lastVerifiedAt: matchedEnrolled && consentOk ? nowStr : null,
      createdAt: todayStr,
      source,
    };

    externalRecords.unshift(record);
    importedCount += 1;
    validationDetails.push({
      rowNumber: rowNum,
      authorizedIdentifier: rawId,
      status: 'IMPORTED',
      message: matchedEnrolled
        ? `Mapped to enrolled user ${matchedEnrolled.userId}`
        : 'Imported and queued for review',
    });
  });

  conn.lastSyncAt = nowStr;
  if (conn.source === 'DEMO_DATASET') {
    conn.source = 'LIVE_CONFIGURED';
  }

  appendAudit({
    actor: actor.name,
    actorRole: actor.role,
    action: source === 'CSV_EXCEL_IMPORT' ? 'EXT_CSV_EXCEL_IMPORT' : 'EXT_REST_SYNC_IMPORT',
    resource: conn.name,
    outcome: invalidCount > 0 || duplicateCount > 0 ? 'FLAGGED' : 'SUCCESS',
    details: `Imported ${importedCount}, skipped ${duplicateCount} duplicate(s), rejected ${invalidCount} invalid row(s)`,
    source: 'LIVE_AI_ANALYSIS',
  });

  return {
    importedCount,
    duplicateCount,
    invalidCount,
    mappedToEnrolledCount,
    validationDetails,
  };
}

export async function updateProviderConfig(
  providerId: string,
  input: {
    endpointUrl?: string;
    authScheme?: 'BEARER_TOKEN' | 'X_API_KEY';
    secretEnvVar?: string;
    timeoutMs?: number;
  },
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): Promise<{ provider?: ExternalProviderConfig; error?: string; statusCode?: number }> {
  const prov = externalProviders.find((p) => p.id === providerId);
  if (!prov) {
    return { error: 'Provider not found.', statusCode: 404 };
  }

  if (input.endpointUrl !== undefined) {
    const trimmed = input.endpointUrl.trim();
    if (trimmed === '') {
      prov.endpointUrl = '';
    } else {
      const check = await validateSafeHttpsEndpoint(trimmed, false);
      if (!check.valid) {
        return { error: check.reason, statusCode: 400 };
      }
      prov.endpointUrl = check.url.toString();
    }
  }

  if (input.secretEnvVar !== undefined) {
    const cleanVar = input.secretEnvVar.trim();
    if (!isValidEnvVarName(cleanVar)) {
      return {
        error: 'Secret reference must be a valid uppercase environment variable name (e.g., EXT_REGISTRAR_API_KEY). Never paste raw secrets into UI forms.',
        statusCode: 400,
      };
    }
    prov.secretEnvVar = cleanVar;
  }

  if (input.authScheme) {
    prov.authScheme = input.authScheme;
  }
  if (typeof input.timeoutMs === 'number' && input.timeoutMs >= 1000 && input.timeoutMs <= 20000) {
    prov.timeoutMs = input.timeoutMs;
  }

  providerUnreachableIds.delete(prov.id);
  const updated = computeProviderState(prov);
  prov.lastMessage =
    updated.status === 'READY'
      ? 'Endpoint and server environment secret configured.'
      : updated.status === 'MISSING_ENV_SECRET'
      ? `Endpoint set, but server env secret "${updated.secretEnvVar}" is not configured.`
      : 'Unconfigured: set HTTPS endpoint URL and server env secret.';

  appendAudit({
    actor: actor.name,
    actorRole: actor.role,
    action: 'EXT_PROVIDER_UPDATED',
    resource: prov.name,
    outcome: 'SUCCESS',
    details: `Status=${updated.status}, EnvRef=${prov.secretEnvVar}`,
    source: 'LIVE_AI_ANALYSIS',
  });

  return { provider: updated };
}

export async function verifyWithExternalProvider(
  providerId: string,
  authorizedIdentifier: string,
  serverUsers: ServerUserLite[],
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): Promise<ExternalProviderCheckResult> {
  const prov = externalProviders.find((p) => p.id === providerId);
  if (!prov) {
    throw new Error('External verification provider not found.');
  }

  const cleanId = authorizedIdentifier.trim().toUpperCase();
  if (!cleanId || !/^[A-Z0-9._-]{3,48}$/.test(cleanId)) {
    throw new Error('Provide a valid authorized institutional identifier (3-48 chars).');
  }

  const checkedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');

  // 1. Consent & Authorization Check
  const enrolled = serverUsers.find((u) => u.userId.toUpperCase() === cleanId);
  const matchingExt = externalRecords.find((r) => r.authorizedIdentifier.toUpperCase() === cleanId);
  const consentVerified = Boolean(
    (enrolled && enrolled.consentStatus === 'CONSENTED') ||
      (!enrolled && matchingExt && matchingExt.consentVerified)
  );

  if (enrolled && enrolled.consentStatus !== 'CONSENTED') {
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_PROVIDER_CONSENT_BLOCKED',
      resource: `${prov.id} -> ${cleanId}`,
      outcome: 'DENIED',
      details: `External lookup blocked because user consent is ${enrolled.consentStatus}.`,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      executed: false,
      providerId: prov.id,
      providerName: prov.name,
      providerStatus: computeProviderState(prov).status,
      authorizedIdentifier: cleanId,
      consentChecked: true,
      consentVerified: false,
      httpStatus: null,
      message: `Consent gate blocked external verification: enrolled user ${cleanId} has consent status "${enrolled.consentStatus}".`,
      checkedAt,
      externalPayloadSummary: null,
    };
  }

  // 2. Configuration Check (NEVER fabricate external responses!)
  const state = computeProviderState(prov);
  if (!state.endpointUrl.trim()) {
    prov.lastCheckedAt = checkedAt;
    prov.lastMessage = 'Verification not executed: provider endpoint URL is unconfigured.';
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_PROVIDER_UNCONFIGURED',
      resource: `${prov.name} (${cleanId})`,
      outcome: 'FLAGGED',
      details: 'No external call made; provider endpoint is unconfigured.',
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      executed: false,
      providerId: prov.id,
      providerName: prov.name,
      providerStatus: 'UNCONFIGURED',
      authorizedIdentifier: cleanId,
      consentChecked: true,
      consentVerified,
      httpStatus: null,
      message: `Provider "${prov.name}" is unconfigured. Configure an authorized HTTPS endpoint and backend secret (${prov.secretEnvVar}) to run live verification. No response was fabricated.`,
      checkedAt,
      externalPayloadSummary: null,
    };
  }

  const secret = readServerEnvSecret(prov.secretEnvVar);
  if (!secret) {
    prov.lastCheckedAt = checkedAt;
    prov.lastMessage = `Verification not executed: server env variable ${prov.secretEnvVar} is not set.`;
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_PROVIDER_SECRET_MISSING',
      resource: `${prov.name} (${cleanId})`,
      outcome: 'FLAGGED',
      details: `Server env variable ${prov.secretEnvVar} missing.`,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      executed: false,
      providerId: prov.id,
      providerName: prov.name,
      providerStatus: 'MISSING_ENV_SECRET',
      authorizedIdentifier: cleanId,
      consentChecked: true,
      consentVerified,
      httpStatus: null,
      message: `Server API key "${prov.secretEnvVar}" is not set. Add it in server secrets before querying ${prov.name}.`,
      checkedAt,
      externalPayloadSummary: null,
    };
  }

  // 3. SSRF-validated outbound HTTPS request
  const safeCheck = await validateSafeHttpsEndpoint(prov.endpointUrl, true);
  if (!safeCheck.valid) {
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_PROVIDER_URL_BLOCKED',
      resource: prov.name,
      outcome: 'DENIED',
      details: safeCheck.reason,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      executed: false,
      providerId: prov.id,
      providerName: prov.name,
      providerStatus: 'UNCONFIGURED',
      authorizedIdentifier: cleanId,
      consentChecked: true,
      consentVerified,
      httpStatus: null,
      message: safeCheck.reason,
      checkedAt,
      externalPayloadSummary: null,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), prov.timeoutMs || 8000);
  try {
    const targetUrl = new URL(safeCheck.url.toString());
    targetUrl.searchParams.set('identifier', cleanId);

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (prov.authScheme === 'X_API_KEY') {
      headers['x-api-key'] = secret;
    } else {
      headers.Authorization = `Bearer ${secret}`;
    }

    const res = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: controller.signal,
    });

    prov.lastCheckedAt = checkedAt;
    if (!res.ok) {
      providerUnreachableIds.add(prov.id);
      prov.lastMessage = `HTTP ${res.status} received from provider.`;
      appendAudit({
        actor: actor.name,
        actorRole: actor.role,
        action: 'EXT_PROVIDER_HTTP_ERROR',
        resource: `${prov.name} (${cleanId})`,
        outcome: 'FLAGGED',
        details: `Provider returned HTTP ${res.status}`,
        source: 'LIVE_AI_ANALYSIS',
      });
      return {
        executed: true,
        providerId: prov.id,
        providerName: prov.name,
        providerStatus: 'UNREACHABLE',
        authorizedIdentifier: cleanId,
        consentChecked: true,
        consentVerified,
        httpStatus: res.status,
        message: `Provider returned HTTP ${res.status}. Verification could not be confirmed.`,
        checkedAt,
        externalPayloadSummary: null,
      };
    }

    providerUnreachableIds.delete(prov.id);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const summary: Record<string, string | number | boolean | null> = {};
    for (const key of Object.keys(json).slice(0, 8)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      const val = json[key];
      if (
        typeof val === 'string' ||
        typeof val === 'number' ||
        typeof val === 'boolean' ||
        val === null
      ) {
        summary[key] = val;
      }
    }

    prov.lastMessage = `Live verification completed (HTTP ${res.status}).`;
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_PROVIDER_VERIFIED',
      resource: `${prov.name} (${cleanId})`,
      outcome: 'SUCCESS',
      details: `Live external API returned HTTP ${res.status}`,
      source: 'LIVE_AI_ANALYSIS',
    });

    return {
      executed: true,
      providerId: prov.id,
      providerName: prov.name,
      providerStatus: 'READY',
      authorizedIdentifier: cleanId,
      consentChecked: true,
      consentVerified,
      httpStatus: res.status,
      message: `Live external provider responded with HTTP ${res.status}.`,
      checkedAt,
      externalPayloadSummary: summary,
    };
  } catch (err) {
    providerUnreachableIds.add(prov.id);
    const errMsg = err instanceof Error ? err.message : 'Request failed';
    prov.lastCheckedAt = checkedAt;
    prov.lastMessage = `Provider unreachable: ${errMsg}`;
    appendAudit({
      actor: actor.name,
      actorRole: actor.role,
      action: 'EXT_PROVIDER_UNREACHABLE',
      resource: `${prov.name} (${cleanId})`,
      outcome: 'FLAGGED',
      details: errMsg,
      source: 'LIVE_AI_ANALYSIS',
    });
    return {
      executed: true,
      providerId: prov.id,
      providerName: prov.name,
      providerStatus: 'UNREACHABLE',
      authorizedIdentifier: cleanId,
      consentChecked: true,
      consentVerified,
      httpStatus: null,
      message: `Provider unreachable (${errMsg}). No verification outcome was fabricated.`,
      checkedAt,
      externalPayloadSummary: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function reviewExternalRecord(
  recordId: string,
  decision: 'MANUAL_APPROVED' | 'REJECTED',
  consentConfirmed: boolean,
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): ExternalIdentityRecord | null {
  const rec = externalRecords.find((r) => r.id === recordId);
  if (!rec) return null;

  rec.reviewStatus = decision;
  if (consentConfirmed) {
    rec.consentVerified = true;
  }
  rec.lastVerifiedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
  if (decision === 'MANUAL_APPROVED' && rec.consentVerified) {
    rec.verificationStatus = 'VERIFIED_MATCH';
    rec.validationIssues = [];
  } else if (decision === 'REJECTED') {
    rec.verificationStatus = 'UNVERIFIED';
  }

  appendAudit({
    actor: actor.name,
    actorRole: actor.role,
    action: `EXT_RECORD_${decision}`,
    resource: rec.authorizedIdentifier,
    outcome: decision === 'REJECTED' ? 'FLAGGED' : 'SUCCESS',
    details: `Review status updated to ${decision}; consentVerified=${rec.consentVerified}`,
    source: 'MANUAL_REVIEW',
  });

  return rec;
}

export function deleteExternalRecord(
  recordId: string,
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): ExternalIdentityRecord | null {
  const idx = externalRecords.findIndex((r) => r.id === recordId);
  if (idx === -1) return null;
  const [removed] = externalRecords.splice(idx, 1);

  appendAudit({
    actor: actor.name,
    actorRole: actor.role,
    action: 'EXT_RECORD_DELETED',
    resource: removed.authorizedIdentifier,
    outcome: 'SUCCESS',
    details: `Deleted external intelligence record (${removed.externalRecordId}) from ${removed.orgName}`,
    source: 'MANUAL_REVIEW',
  });

  return removed;
}

export function purgeExternalRecordsByRetention(
  retentionDays: number,
  purgeUnconsented: boolean,
  actor: { name: string; role: string },
  appendAudit: (a: AuditInput) => void
): { purgedCount: number; remainingCount: number } {
  const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let purgedCount = 0;

  for (let i = externalRecords.length - 1; i >= 0; i -= 1) {
    const rec = externalRecords[i];
    const createdMs = Date.parse(rec.createdAt);
    const isExpired = !Number.isNaN(createdMs) && createdMs < cutoffMs;
    const isUnconsented = purgeUnconsented && !rec.consentVerified;
    if (isExpired || isUnconsented) {
      externalRecords.splice(i, 1);
      purgedCount += 1;
    }
  }

  appendAudit({
    actor: actor.name,
    actorRole: actor.role,
    action: 'EXT_RETENTION_PURGE',
    resource: `Policy ${retentionDays}d`,
    outcome: 'SUCCESS',
    details: `Purged ${purgedCount} expired/unconsented external record(s); ${externalRecords.length} remaining`,
    source: 'MANUAL_REVIEW',
  });

  return { purgedCount, remainingCount: externalRecords.length };
}
