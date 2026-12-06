import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  decryptBiometricTemplate,
  EncryptedTemplatePayload,
  encryptBiometricTemplate,
  signOperatorToken,
  verifyOperatorToken,
} from './server/cryptoVault';
import {
  apiRateLimiter,
  getRateLimiterStats,
  setRateLimitPerMinute,
} from './server/rateLimiter';
import {
  AdaptiveThresholdsConfig,
  evaluateAdaptiveDecision,
  LivenessClass,
  MaskClass,
} from './server/adaptiveEngine';
import {
  createOrUpdateConnector,
  deleteExternalRecord,
  importRowsIntoConnector,
  listConnectors,
  listExternalRecords,
  listProviders,
  purgeExternalRecordsByRetention,
  reviewExternalRecord,
  syncRestConnector,
  updateProviderConfig,
  verifyWithExternalProvider,
} from './server/externalIntelligence';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '16mb' }));
app.use('/api', apiRateLimiter);

// Server-side encrypted biometric template vault (never exposed to frontend responses)
const biometricVault = new Map<string, EncryptedTemplatePayload>();

interface ServerUserRecord {
  id: string;
  userId: string;
  name: string;
  organization: string;
  department: string;
  category: 'Student' | 'Employee' | 'Clinical Staff' | 'Authorized Visitor';
  environment: 'college' | 'office' | 'hospital' | 'security';
  enrolledDate: string;
  consentStatus: 'CONSENTED' | 'PENDING' | 'WITHDRAWN';
  consentTimestamp: string | null;
  templateId: string | null;
  templateEncryption: 'AES-256-GCM';
  hasTemplate: boolean;
  accessPermissions: string[];
  lastVerifiedAt: string | null;
  source: 'DEMO_DATASET' | 'LIVE_AI_ANALYSIS';
}

interface ServerAuditRecord {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  action: string;
  resource: string;
  outcome: 'SUCCESS' | 'DENIED' | 'FLAGGED';
  details: string;
  source: 'DEMO_DATASET' | 'LIVE_AI_ANALYSIS' | 'MANUAL_REVIEW';
}

const serverUsers: ServerUserRecord[] = [
  {
    id: 'usr-101',
    userId: 'STU-2026-0412',
    name: 'Elena Rostova',
    organization: 'Northbridge Institute of Technology',
    department: 'Computer Vision & Robotics',
    category: 'Student',
    environment: 'college',
    enrolledDate: '2026-11-04',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-11-04T09:15:00Z',
    templateId: 'TPL-AES-412A',
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['campus-labs', 'library-gates', 'attendance-kiosk'],
    lastVerifiedAt: '2026-12-05 08:42',
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-102',
    userId: 'EMP-8841',
    name: 'Marcus Vance',
    organization: 'Vanguard Systems Corp',
    department: 'Platform Architecture',
    category: 'Employee',
    environment: 'office',
    enrolledDate: '2026-10-19',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-10-19T14:30:00Z',
    templateId: 'TPL-AES-884B',
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['north-lobby', 'server-floor-3', 'office-attendance'],
    lastVerifiedAt: '2026-12-05 09:05',
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-103',
    userId: 'MED-3094',
    name: 'Dr. Sarah Jenkins',
    organization: 'St. Jude Regional Medical Center',
    department: 'Cardiology Wing 4A',
    category: 'Clinical Staff',
    environment: 'hospital',
    enrolledDate: '2026-09-28',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-09-28T07:50:00Z',
    templateId: 'TPL-AES-309C',
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['cardiology-icu', 'sterile-corridor', 'shift-terminal'],
    lastVerifiedAt: '2026-12-05 07:58',
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-104',
    userId: 'STU-2026-0891',
    name: 'Arjun Mehta',
    organization: 'Northbridge Institute of Technology',
    department: 'Biomedical Engineering',
    category: 'Student',
    environment: 'college',
    enrolledDate: '2026-11-11',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-11-11T10:12:00Z',
    templateId: null,
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['bio-lab-b', 'attendance-kiosk'],
    lastVerifiedAt: '2026-12-04 13:20',
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-105',
    userId: 'MED-4118',
    name: 'Nurse David Okafor',
    organization: 'St. Jude Regional Medical Center',
    department: 'Emergency Triage',
    category: 'Clinical Staff',
    environment: 'hospital',
    enrolledDate: '2026-10-08',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-10-08T06:20:00Z',
    templateId: null,
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['triage-bay', 'pharmacy-vault', 'shift-terminal'],
    lastVerifiedAt: '2026-12-05 06:50',
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-106',
    userId: 'VIS-4409',
    name: 'Daniel Brooks',
    organization: 'External Compliance Audit',
    department: 'Visiting Delegation',
    category: 'Authorized Visitor',
    environment: 'security',
    enrolledDate: '2026-12-04',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-12-04T16:40:00Z',
    templateId: 'TPL-AES-440F',
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['reception-turnstile-b', 'escorted-conference'],
    lastVerifiedAt: '2026-12-05 09:12',
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-107',
    userId: 'STU-2026-1102',
    name: 'Hannah Kim',
    organization: 'Northbridge Institute of Technology',
    department: 'Applied Mathematics',
    category: 'Student',
    environment: 'college',
    enrolledDate: '2026-12-03',
    consentStatus: 'PENDING',
    consentTimestamp: null,
    templateId: null,
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: [],
    lastVerifiedAt: null,
    source: 'DEMO_DATASET',
  },
  {
    id: 'usr-108',
    userId: 'EMP-6193',
    name: 'Tariq Al-Mansoor',
    organization: 'Vanguard Systems Corp',
    department: 'Hardware Systems',
    category: 'Employee',
    environment: 'office',
    enrolledDate: '2026-11-18',
    consentStatus: 'CONSENTED',
    consentTimestamp: '2026-11-18T08:45:00Z',
    templateId: null,
    templateEncryption: 'AES-256-GCM',
    hasTemplate: false,
    accessPermissions: ['rd-wing', 'office-attendance'],
    lastVerifiedAt: '2026-12-04 17:40',
    source: 'DEMO_DATASET',
  },
];

const serverAuditLogs: ServerAuditRecord[] = [
  {
    id: 'aud-1',
    timestamp: '2026-12-05 09:14',
    actor: 'IDENTRA Adaptive Engine',
    actorRole: 'System',
    action: 'CONSENTED_VERIFICATION',
    resource: 'VIS-4409 (Encrypted Template)',
    outcome: 'SUCCESS',
    details: 'Periocular + liveness verification completed at Turnstile B (91.4%)',
    source: 'DEMO_DATASET',
  },
  {
    id: 'aud-2',
    timestamp: '2026-12-05 08:33',
    actor: 'Supervisor R. Patel',
    actorRole: 'Clinical Supervisor',
    action: 'MANUAL_OVERRIDE_APPROVAL',
    resource: 'Alert sec-302',
    outcome: 'SUCCESS',
    details: 'Issued sterile mask at vestibule and verified physical staff badge',
    source: 'DEMO_DATASET',
  },
  {
    id: 'aud-3',
    timestamp: '2026-12-05 07:43',
    actor: 'Officer K. Sato',
    actorRole: 'Security Admin',
    action: 'SPOOF_ALERT_HELD',
    resource: 'Alert sec-304',
    outcome: 'FLAGGED',
    details: 'Requested physical government ID after screen-replay warning',
    source: 'DEMO_DATASET',
  },
];

function seedDemoTemplatesIntoVault() {
  const mapping: Array<{ userId: string; filename: string }> = [
    { userId: 'STU-2026-0412', filename: 'sample_masked_student_1796473637201.jpg' },
    { userId: 'EMP-8841', filename: 'sample_unmasked_engineer_1796473637079.jpg' },
    { userId: 'MED-3094', filename: 'sample_masked_clinician_1796473638670.jpg' },
    { userId: 'VIS-4409', filename: 'sample_lobby_visitors_1796473639586.jpg' },
  ];

  const imgDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
  for (const item of mapping) {
    const filePath = path.join(imgDir, item.filename);
    if (fs.existsSync(filePath)) {
      const b64 = fs.readFileSync(filePath).toString('base64');
      const encrypted = encryptBiometricTemplate(b64, 'image/jpeg');
      biometricVault.set(item.userId, encrypted);
      const user = serverUsers.find((u) => u.userId === item.userId);
      if (user) {
        user.templateId = encrypted.templateId;
        user.hasTemplate = true;
      }
    }
  }
}

seedDemoTemplatesIntoVault();

function appendAudit(entry: Omit<ServerAuditRecord, 'id' | 'timestamp'>) {
  serverAuditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    ...entry,
  });
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripDataUrlPrefix(base64OrDataUrl: string): { data: string; mimeType?: string } {
  const match = base64OrDataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { data: base64OrDataUrl };
}

function parseJsonSafe<T>(rawText: string | undefined, fallback: T): T {
  if (!rawText) return fallback;
  try {
    return JSON.parse(rawText) as T;
  } catch {
    return fallback;
  }
}

function formatVisionError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message:
        'Vision AI key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets or connect an external Python FastAPI service.',
    };
  }
  if (
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('403') ||
    msg.includes('400')
  ) {
    return {
      status: 400,
      message: `Vision API authentication error: ${msg}. Please verify your API key in Settings > Secrets.`,
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Vision API rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: `Vision analysis failed: ${msg}`,
  };
}

interface AuthedRequest extends Request {
  operator?: {
    operatorName: string;
    role: string;
    permissions: string[];
  };
}

function requireOperatorSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Operator Bearer session token required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const claims = verifyOperatorToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired operator session token.' });
    return;
  }
  req.operator = {
    operatorName: claims.operatorName,
    role: claims.role,
    permissions: claims.permissions,
  };
  next();
}

const ROLE_PERMISSIONS: Record<string, string[]> = {
  'Security Admin': ['enroll', 'delete', 'verify', 'override', 'settings', 'audit'],
  'Compliance Auditor': ['audit', 'reports', 'verify'],
  'Campus Coordinator': ['enroll', 'verify', 'attendance'],
  'Clinical Supervisor': ['enroll', 'verify', 'override', 'attendance'],
  Operator: ['verify', 'detect'],
};

// Issue signed RBAC session token (held in client React memory, never localStorage)
app.post('/api/auth/session', (req, res) => {
  const { operatorName = 'Authorized Operator', role = 'Security Admin' } = req.body as {
    operatorName?: string;
    role?: string;
  };
  const resolvedRole = ROLE_PERMISSIONS[role] ? role : 'Operator';
  const permissions = ROLE_PERMISSIONS[resolvedRole];
  const { token, issuedAt } = signOperatorToken({
    operatorName: String(operatorName).slice(0, 80),
    role: resolvedRole,
    permissions,
  });

  appendAudit({
    actor: operatorName,
    actorRole: resolvedRole,
    action: 'OPERATOR_SESSION_ISSUED',
    resource: 'RBAC Session',
    outcome: 'SUCCESS',
    details: `Active role permissions: ${permissions.join(', ')}`,
    source: 'LIVE_AI_ANALYSIS',
  });

  res.json({
    token,
    operatorName,
    role: resolvedRole,
    issuedAt,
    permissions,
  });
});

// System Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'IDENTRA AI Vision & Identity Gateway',
    visionModel: 'gemini-4-hydrogen',
    apiConfigured: Boolean(process.env.GEMINI_API_KEY),
    vaultEncryption: 'AES-256-GCM',
    vaultedTemplatesCount: biometricVault.size,
    rateLimiter: getRateLimiterStats(),
    architecture: 'Express Gateway (Python FastAPI + OpenCV/RetinaFace/ArcFace compatible)',
    timestamp: new Date().toISOString(),
  });
});

// Enrollment Registry CRUD (NEVER exposes raw biometric templates)
app.get('/api/users', (_req, res) => {
  res.json({ users: serverUsers });
});

app.post('/api/users', requireOperatorSession, (req: AuthedRequest, res) => {
  if (!req.operator?.permissions.includes('enroll')) {
    res.status(403).json({ error: `Role "${req.operator?.role}" lacks enrollment permission.` });
    return;
  }

  const {
    userId,
    name,
    organization,
    department,
    category,
    environment,
    consentStatus,
    accessPermissions = [],
    referenceImageBase64,
    referenceMimeType = 'image/jpeg',
  } = req.body as Partial<ServerUserRecord> & {
    referenceImageBase64?: string;
    referenceMimeType?: string;
  };

  if (!userId?.trim() || !name?.trim() || !department?.trim()) {
    res.status(400).json({ error: 'User ID, full name, and department are required.' });
    return;
  }

  const normalizedId = userId.trim().toUpperCase();
  if (serverUsers.some((u) => u.userId === normalizedId)) {
    res.status(409).json({ error: `User ID "${normalizedId}" already exists.` });
    return;
  }

  const consented = consentStatus === 'CONSENTED';
  let templateId: string | null = null;
  let hasTemplate = false;

  if (consented && referenceImageBase64) {
    const parsed = stripDataUrlPrefix(referenceImageBase64);
    const encrypted = encryptBiometricTemplate(parsed.data, parsed.mimeType || referenceMimeType);
    biometricVault.set(normalizedId, encrypted);
    templateId = encrypted.templateId;
    hasTemplate = true;
  }

  const newRecord: ServerUserRecord = {
    id: `usr-${Date.now()}`,
    userId: normalizedId,
    name: name.trim(),
    organization: organization?.trim() || 'IDENTRA Partner Organization',
    department: department.trim(),
    category: category || 'Employee',
    environment: environment || 'office',
    enrolledDate: new Date().toISOString().slice(0, 10),
    consentStatus: consented ? 'CONSENTED' : 'PENDING',
    consentTimestamp: consented ? new Date().toISOString() : null,
    templateId,
    templateEncryption: 'AES-256-GCM',
    hasTemplate,
    accessPermissions: Array.isArray(accessPermissions) ? accessPermissions : [],
    lastVerifiedAt: null,
    source: 'LIVE_AI_ANALYSIS',
  };

  serverUsers.unshift(newRecord);

  appendAudit({
    actor: req.operator.operatorName,
    actorRole: req.operator.role,
    action: 'USER_ENROLLED',
    resource: newRecord.userId,
    outcome: 'SUCCESS',
    details: `Consent: ${newRecord.consentStatus}; Encrypted template stored: ${hasTemplate}`,
    source: 'LIVE_AI_ANALYSIS',
  });

  res.status(201).json({ user: newRecord });
});

app.patch('/api/users/:id', requireOperatorSession, (req: AuthedRequest, res) => {
  const user = serverUsers.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User record not found.' });
    return;
  }

  const {
    name,
    organization,
    department,
    category,
    environment,
    consentStatus,
    accessPermissions,
    referenceImageBase64,
    referenceMimeType = 'image/jpeg',
  } = req.body as Partial<ServerUserRecord> & {
    referenceImageBase64?: string;
    referenceMimeType?: string;
  };

  if (name) user.name = name.trim();
  if (organization) user.organization = organization.trim();
  if (department) user.department = department.trim();
  if (category) user.category = category;
  if (environment) user.environment = environment;
  if (Array.isArray(accessPermissions)) user.accessPermissions = accessPermissions;

  if (consentStatus) {
    user.consentStatus = consentStatus;
    if (consentStatus === 'CONSENTED') {
      user.consentTimestamp = new Date().toISOString();
    } else if (consentStatus === 'WITHDRAWN') {
      // Immediately wipe encrypted biometric template upon consent withdrawal
      biometricVault.delete(user.userId);
      user.templateId = null;
      user.hasTemplate = false;
    }
  }

  if (user.consentStatus === 'CONSENTED' && referenceImageBase64) {
    const parsed = stripDataUrlPrefix(referenceImageBase64);
    const encrypted = encryptBiometricTemplate(parsed.data, parsed.mimeType || referenceMimeType);
    biometricVault.set(user.userId, encrypted);
    user.templateId = encrypted.templateId;
    user.hasTemplate = true;
  }

  appendAudit({
    actor: req.operator?.operatorName || 'Operator',
    actorRole: req.operator?.role || 'Operator',
    action: consentStatus === 'WITHDRAWN' ? 'CONSENT_WITHDRAWN_TEMPLATE_WIPED' : 'USER_UPDATED',
    resource: user.userId,
    outcome: 'SUCCESS',
    details: `Consent=${user.consentStatus}, HasTemplate=${user.hasTemplate}`,
    source: 'LIVE_AI_ANALYSIS',
  });

  res.json({ user });
});

app.delete('/api/users/:id', requireOperatorSession, (req: AuthedRequest, res) => {
  if (!req.operator?.permissions.includes('delete') && !req.operator?.permissions.includes('enroll')) {
    res.status(403).json({ error: `Role "${req.operator?.role}" cannot delete biometric records.` });
    return;
  }

  const idx = serverUsers.findIndex((u) => u.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'User record not found.' });
    return;
  }

  const [removed] = serverUsers.splice(idx, 1);
  biometricVault.delete(removed.userId);

  appendAudit({
    actor: req.operator.operatorName,
    actorRole: req.operator.role,
    action: 'BIOMETRIC_RECORD_DELETED',
    resource: removed.userId,
    outcome: 'SUCCESS',
    details: 'User profile and AES-256-GCM biometric template permanently purged',
    source: 'MANUAL_REVIEW',
  });

  res.json({ deletedUserId: removed.userId });
});

app.get('/api/audit-logs', (_req, res) => {
  res.json({ logs: serverAuditLogs });
});

app.post('/api/audit-logs', requireOperatorSession, (req: AuthedRequest, res) => {
  const { action, resource, outcome = 'SUCCESS', details } = req.body as {
    action?: string;
    resource?: string;
    outcome?: 'SUCCESS' | 'DENIED' | 'FLAGGED';
    details?: string;
  };
  if (!action || !resource) {
    res.status(400).json({ error: 'action and resource are required.' });
    return;
  }
  appendAudit({
    actor: req.operator?.operatorName || 'Operator',
    actorRole: req.operator?.role || 'Operator',
    action,
    resource,
    outcome,
    details: details || '',
    source: 'MANUAL_REVIEW',
  });
  res.status(201).json({ log: serverAuditLogs[0] });
});

app.post('/api/settings/rate-limit', requireOperatorSession, (req, res) => {
  const { rateLimitPerMinute } = req.body as { rateLimitPerMinute?: number };
  if (typeof rateLimitPerMinute === 'number') {
    setRateLimitPerMinute(rateLimitPerMinute);
  }
  res.json({ rateLimiter: getRateLimiterStats() });
});

// ==================================================
// External Identity Intelligence Module Routes
// ==================================================
app.get('/api/external/overview', (_req, res) => {
  res.json({
    connectors: listConnectors(),
    providers: listProviders(),
    records: listExternalRecords(),
    auditLogs: serverAuditLogs.filter(
      (l) => l.action.startsWith('EXT_') || l.resource.startsWith('EXT')
    ),
  });
});

app.get('/api/external/records', (req, res) => {
  const { orgConnectorId, environment, query, verificationStatus } = req.query as Record<
    string,
    string | undefined
  >;
  res.json({
    records: listExternalRecords({ orgConnectorId, environment, query, verificationStatus }),
  });
});

app.post('/api/external/connectors', requireOperatorSession, async (req: AuthedRequest, res) => {
  if (
    !req.operator?.permissions.includes('settings') &&
    !req.operator?.permissions.includes('enroll')
  ) {
    res.status(403).json({
      error: `Role "${req.operator?.role}" lacks permission to configure organization connectors.`,
    });
    return;
  }

  const result = await createOrUpdateConnector(
    req.body,
    { name: req.operator.operatorName, role: req.operator.role },
    appendAudit
  );

  if (result.error) {
    res.status(result.statusCode || 400).json({ error: result.error });
    return;
  }
  res.status(201).json({ connector: result.connector });
});

app.post(
  '/api/external/connectors/:id/sync',
  requireOperatorSession,
  async (req: AuthedRequest, res) => {
    if (
      !req.operator?.permissions.includes('verify') &&
      !req.operator?.permissions.includes('settings')
    ) {
      res.status(403).json({ error: `Role "${req.operator?.role}" cannot trigger connector sync.` });
      return;
    }
    try {
      const result = await syncRestConnector(
        req.params.id,
        serverUsers,
        { name: req.operator.operatorName, role: req.operator.role },
        appendAudit
      );
      res.json(result);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Connector sync failed.' });
    }
  }
);

app.post('/api/external/import', requireOperatorSession, (req: AuthedRequest, res) => {
  if (
    !req.operator?.permissions.includes('enroll') &&
    !req.operator?.permissions.includes('settings')
  ) {
    res.status(403).json({
      error: `Role "${req.operator?.role}" lacks permission to import external records.`,
    });
    return;
  }

  const { connectorId, rows } = req.body as {
    connectorId?: string;
    rows?: Array<{
      authorizedIdentifier: string;
      fullName: string;
      department: string;
      roleTitle?: string;
      emailRef?: string;
      consentVerified?: boolean;
    }>;
  };

  if (!connectorId || !Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'connectorId and a non-empty rows array are required.' });
    return;
  }
  if (rows.length > 500) {
    res.status(400).json({ error: 'Import batch limited to 500 rows per request.' });
    return;
  }

  try {
    const summary = importRowsIntoConnector(
      connectorId,
      rows,
      serverUsers,
      'CSV_EXCEL_IMPORT',
      { name: req.operator.operatorName, role: req.operator.role },
      appendAudit
    );
    res.json({
      summary,
      connectors: listConnectors(),
      records: listExternalRecords(),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed.' });
  }
});

app.patch('/api/external/providers/:id', requireOperatorSession, async (req: AuthedRequest, res) => {
  if (!req.operator?.permissions.includes('settings')) {
    res.status(403).json({
      error: `Role "${req.operator?.role}" requires settings permission to configure external providers.`,
    });
    return;
  }

  const result = await updateProviderConfig(
    req.params.id,
    req.body,
    { name: req.operator.operatorName, role: req.operator.role },
    appendAudit
  );

  if (result.error) {
    res.status(result.statusCode || 400).json({ error: result.error });
    return;
  }
  res.json({ provider: result.provider });
});

app.post(
  '/api/external/providers/:id/verify',
  requireOperatorSession,
  async (req: AuthedRequest, res) => {
    if (
      !req.operator?.permissions.includes('verify') &&
      !req.operator?.permissions.includes('audit')
    ) {
      res.status(403).json({ error: `Role "${req.operator?.role}" cannot run external verification.` });
      return;
    }

    const { authorizedIdentifier } = req.body as { authorizedIdentifier?: string };
    if (!authorizedIdentifier?.trim()) {
      res.status(400).json({ error: 'authorizedIdentifier is required.' });
      return;
    }

    try {
      const outcome = await verifyWithExternalProvider(
        req.params.id,
        authorizedIdentifier,
        serverUsers,
        { name: req.operator.operatorName, role: req.operator.role },
        appendAudit
      );
      res.json(outcome);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'External verification check failed.',
      });
    }
  }
);

app.patch('/api/external/records/:id/review', requireOperatorSession, (req: AuthedRequest, res) => {
  if (
    !req.operator?.permissions.includes('override') &&
    !req.operator?.permissions.includes('enroll')
  ) {
    res.status(403).json({ error: `Role "${req.operator?.role}" cannot approve or reject records.` });
    return;
  }

  const { decision, consentConfirmed = false } = req.body as {
    decision?: 'MANUAL_APPROVED' | 'REJECTED';
    consentConfirmed?: boolean;
  };
  if (decision !== 'MANUAL_APPROVED' && decision !== 'REJECTED') {
    res.status(400).json({ error: 'decision must be MANUAL_APPROVED or REJECTED.' });
    return;
  }

  const updated = reviewExternalRecord(
    req.params.id,
    decision,
    Boolean(consentConfirmed),
    { name: req.operator.operatorName, role: req.operator.role },
    appendAudit
  );
  if (!updated) {
    res.status(404).json({ error: 'External record not found.' });
    return;
  }
  res.json({ record: updated });
});

app.delete('/api/external/records/:id', requireOperatorSession, (req: AuthedRequest, res) => {
  if (
    !req.operator?.permissions.includes('delete') &&
    !req.operator?.permissions.includes('enroll')
  ) {
    res.status(403).json({ error: `Role "${req.operator?.role}" cannot delete external records.` });
    return;
  }

  const removed = deleteExternalRecord(
    req.params.id,
    { name: req.operator.operatorName, role: req.operator.role },
    appendAudit
  );
  if (!removed) {
    res.status(404).json({ error: 'External record not found.' });
    return;
  }
  res.json({ deletedRecordId: removed.id });
});

app.post('/api/external/retention/purge', requireOperatorSession, (req: AuthedRequest, res) => {
  if (
    !req.operator?.permissions.includes('settings') &&
    !req.operator?.permissions.includes('delete')
  ) {
    res.status(403).json({ error: `Role "${req.operator?.role}" cannot execute retention purge.` });
    return;
  }

  const { retentionDays = 90, purgeUnconsented = true } = req.body as {
    retentionDays?: number;
    purgeUnconsented?: boolean;
  };
  const result = purgeExternalRecordsByRetention(
    Number(retentionDays) || 90,
    Boolean(purgeUnconsented),
    { name: req.operator.operatorName, role: req.operator.role },
    appendAudit
  );
  res.json({
    ...result,
    connectors: listConnectors(),
    records: listExternalRecords(),
  });
});

// 1. Advanced Face Detection (Multi-face, Quality, Lighting, Blur, Pose)
app.post('/api/vision/detect-faces', async (req, res) => {
  const startedAt = Date.now();
  try {
    const { imageBase64, mimeType } = req.body as { imageBase64?: string; mimeType?: string };
    if (!imageBase64) {
      res.status(400).json({ error: 'imageBase64 is required.' });
      return;
    }

    const parsed = stripDataUrlPrefix(imageBase64);
    const resolvedMime = mimeType || parsed.mimeType || 'image/jpeg';
    const ai = getAiClient();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: resolvedMime, data: parsed.data } },
          {
            text:
              'Detect all visible human faces in this image. Do NOT attempt to identify or name any person. For each face return normalized bounding box (0..1000: ymin, xmin, ymax, xmax), faceConfidence (0..100), and detailed quality metrics: overallScore (0..100), qualityTier ("Excellent"|"Acceptable"|"Marginal"|"Poor"), lightingScore (0..100), lightingCondition ("Optimal"|"Low Light"|"Backlit"|"Harsh Glare"), blurScore (0..100 where 100 is sharpest), sharpnessStatus ("Sharp"|"Slight Motion Blur"|"Blurry"), poseYaw (e.g. "+2°", "-18°"), posePitch (e.g. "0°", "+8°"), headPosition ("Frontal"|"Slight Angle"|"Profile"|"Tilted"), visibilityPercentage (0..100), and occlusionNotes.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            faces: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  box: {
                    type: Type.OBJECT,
                    properties: {
                      ymin: { type: Type.NUMBER },
                      xmin: { type: Type.NUMBER },
                      ymax: { type: Type.NUMBER },
                      xmax: { type: Type.NUMBER },
                    },
                    required: ['ymin', 'xmin', 'ymax', 'xmax'],
                  },
                  faceConfidence: { type: Type.NUMBER },
                  quality: {
                    type: Type.OBJECT,
                    properties: {
                      overallScore: { type: Type.NUMBER },
                      qualityTier: {
                        type: Type.STRING,
                        enum: ['Excellent', 'Acceptable', 'Marginal', 'Poor'],
                      },
                      lightingScore: { type: Type.NUMBER },
                      lightingCondition: {
                        type: Type.STRING,
                        enum: ['Optimal', 'Low Light', 'Backlit', 'Harsh Glare'],
                      },
                      blurScore: { type: Type.NUMBER },
                      sharpnessStatus: {
                        type: Type.STRING,
                        enum: ['Sharp', 'Slight Motion Blur', 'Blurry'],
                      },
                      poseYaw: { type: Type.STRING },
                      posePitch: { type: Type.STRING },
                      headPosition: {
                        type: Type.STRING,
                        enum: ['Frontal', 'Slight Angle', 'Profile', 'Tilted'],
                      },
                      visibilityPercentage: { type: Type.NUMBER },
                      occlusionNotes: { type: Type.STRING },
                    },
                    required: [
                      'overallScore',
                      'qualityTier',
                      'lightingScore',
                      'lightingCondition',
                      'blurScore',
                      'sharpnessStatus',
                      'poseYaw',
                      'posePitch',
                      'headPosition',
                      'visibilityPercentage',
                      'occlusionNotes',
                    ],
                  },
                },
                required: ['id', 'box', 'faceConfidence', 'quality'],
              },
            },
            overallImageQuality: {
              type: Type.STRING,
              enum: ['Excellent', 'Acceptable', 'Marginal', 'Poor'],
            },
            summary: { type: Type.STRING },
          },
          required: ['faces', 'overallImageQuality', 'summary'],
        },
      },
    });

    const parsedJson = parseJsonSafe<{
      faces: unknown[];
      overallImageQuality: 'Excellent' | 'Acceptable' | 'Marginal' | 'Poor';
      summary: string;
    }>(response.text, {
      faces: [],
      overallImageQuality: 'Marginal',
      summary: 'No human faces detected in the analyzed frame.',
    });

    const faces = parsedJson.faces || [];
    res.json({
      faces,
      faceCount: faces.length,
      overallImageQuality: parsedJson.overallImageQuality,
      detectionStatus: faces.length > 0 ? 'FACES_DETECTED' : 'NO_FACES_FOUND',
      processingTimeMs: Date.now() - startedAt,
      summary: parsedJson.summary,
      modelUsed: 'gemini-4-hydrogen',
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatVisionError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Intelligent 4-Class Mask Detection
app.post('/api/vision/detect-masks', async (req, res) => {
  const startedAt = Date.now();
  try {
    const { imageBase64, mimeType, uncertaintyThreshold = 72 } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      uncertaintyThreshold?: number;
    };

    if (!imageBase64) {
      res.status(400).json({ error: 'imageBase64 is required.' });
      return;
    }

    const parsed = stripDataUrlPrefix(imageBase64);
    const resolvedMime = mimeType || parsed.mimeType || 'image/jpeg';
    const ai = getAiClient();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: resolvedMime, data: parsed.data } },
          {
            text:
              'Classify face mask compliance for each visible human face (do NOT identify individuals). Return normalized box (0..1000), status strictly one of: "MASK PROPERLY WORN" (covers both nose and mouth snugly), "MASK PARTIALLY WORN" (pulled below nose or chin), "NO MASK", or "UNCERTAIN" (blurry, backlit, or ambiguous). Also return confidence (0..100), maskType, noseCovered (boolean), mouthCovered (boolean), and concise factual reasoning.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            faces: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  box: {
                    type: Type.OBJECT,
                    properties: {
                      ymin: { type: Type.NUMBER },
                      xmin: { type: Type.NUMBER },
                      ymax: { type: Type.NUMBER },
                      xmax: { type: Type.NUMBER },
                    },
                    required: ['ymin', 'xmin', 'ymax', 'xmax'],
                  },
                  status: {
                    type: Type.STRING,
                    enum: ['MASK PROPERLY WORN', 'MASK PARTIALLY WORN', 'NO MASK', 'UNCERTAIN'],
                  },
                  confidence: { type: Type.NUMBER },
                  maskType: { type: Type.STRING },
                  noseCovered: { type: Type.BOOLEAN },
                  mouthCovered: { type: Type.BOOLEAN },
                  reasoning: { type: Type.STRING },
                },
                required: [
                  'id',
                  'box',
                  'status',
                  'confidence',
                  'maskType',
                  'noseCovered',
                  'mouthCovered',
                  'reasoning',
                ],
              },
            },
            summary: { type: Type.STRING },
          },
          required: ['faces', 'summary'],
        },
      },
    });

    interface RawMask {
      id: string;
      box: { ymin: number; xmin: number; ymax: number; xmax: number };
      status: MaskClass;
      confidence: number;
      maskType: string;
      noseCovered: boolean;
      mouthCovered: boolean;
      reasoning: string;
    }

    const raw = parseJsonSafe<{ faces: RawMask[]; summary: string }>(response.text, {
      faces: [],
      summary: 'No faces detected for mask classification.',
    });

    const faces = (raw.faces || []).map((f) => {
      const effectiveStatus: MaskClass =
        f.confidence < uncertaintyThreshold ? 'UNCERTAIN' : f.status;
      return {
        ...f,
        status: effectiveStatus,
        requiresHumanReview:
          effectiveStatus === 'UNCERTAIN' ||
          effectiveStatus === 'MASK PARTIALLY WORN' ||
          f.confidence < uncertaintyThreshold,
      };
    });

    res.json({
      faces,
      processingTimeMs: Date.now() - startedAt,
      summary: raw.summary,
      modelUsed: 'gemini-4-hydrogen',
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatVisionError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Liveness & Anti-Spoofing (Presentation Attack Detection)
app.post('/api/vision/liveness', async (req, res) => {
  const startedAt = Date.now();
  try {
    const { imageBase64, mimeType, challengePrompt = 'Neutral frontal live check' } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      challengePrompt?: string;
    };

    if (!imageBase64) {
      res.status(400).json({ error: 'imageBase64 is required.' });
      return;
    }

    const parsed = stripDataUrlPrefix(imageBase64);
    const resolvedMime = mimeType || parsed.mimeType || 'image/jpeg';
    const ai = getAiClient();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: resolvedMime, data: parsed.data } },
          {
            text: `Evaluate this image for passive presentation attack detection (PAD) and adherence to the interaction challenge: "${challengePrompt}".
Assess natural skin micro-texture, 3D lighting falloff, background depth consistency, AND look closely for signs of photo replay (printed paper edges, flat glare, held photograph) or screen replay (pixel grid moire patterns, device bezels, LCD backlight).
Return:
- status: "LIVE" | "SPOOF_SUSPECTED" | "UNCERTAIN"
- livenessConfidence: 0..100
- challengeSatisfied: boolean (whether the face pose/expression aligns with "${challengePrompt}")
- photoReplayRisk: "Low" | "Elevated" | "High"
- screenReplayRisk: "Low" | "Elevated" | "High"
- presentationAttackIndicators: array of short observations
- explanation: concise factual summary (note explicitly if depth/motion cues from a single still frame cannot fully replace dedicated multi-frame PAD).`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: { type: Type.STRING, enum: ['LIVE', 'SPOOF_SUSPECTED', 'UNCERTAIN'] },
            livenessConfidence: { type: Type.NUMBER },
            challengeSatisfied: { type: Type.BOOLEAN },
            photoReplayRisk: { type: Type.STRING, enum: ['Low', 'Elevated', 'High'] },
            screenReplayRisk: { type: Type.STRING, enum: ['Low', 'Elevated', 'High'] },
            presentationAttackIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
            explanation: { type: Type.STRING },
          },
          required: [
            'status',
            'livenessConfidence',
            'challengeSatisfied',
            'photoReplayRisk',
            'screenReplayRisk',
            'presentationAttackIndicators',
            'explanation',
          ],
        },
      },
    });

    const result = parseJsonSafe<{
      status: LivenessClass;
      livenessConfidence: number;
      challengeSatisfied: boolean;
      photoReplayRisk: 'Low' | 'Elevated' | 'High';
      screenReplayRisk: 'Low' | 'Elevated' | 'High';
      presentationAttackIndicators: string[];
      explanation: string;
    }>(response.text, {
      status: 'UNCERTAIN',
      livenessConfidence: 50,
      challengeSatisfied: false,
      photoReplayRisk: 'Elevated',
      screenReplayRisk: 'Elevated',
      presentationAttackIndicators: ['Unable to establish liveness certainty from frame'],
      explanation: 'Liveness analysis inconclusive; route to live interaction or operator check.',
    });

    res.json({
      ...result,
      challengePrompt,
      processingTimeMs: Date.now() - startedAt,
      analyzedAt: new Date().toISOString(),
      modelUsed: 'gemini-4-hydrogen',
    });
  } catch (err) {
    const formatted = formatVisionError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Adaptive 8-Step Face Verification Pipeline (Vault-protected, Consent-only)
app.post('/api/vision/adaptive-verify', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {
      probeImageBase64,
      probeMimeType,
      targetUserId,
      thresholds,
    } = req.body as {
      probeImageBase64?: string;
      probeMimeType?: string;
      targetUserId?: string;
      thresholds?: AdaptiveThresholdsConfig;
    };

    if (!probeImageBase64) {
      res.status(400).json({ error: 'probeImageBase64 is required.' });
      return;
    }

    const activeThresholds: AdaptiveThresholdsConfig = thresholds || {
      verifiedEvidenceThreshold: 80,
      reviewLowerThreshold: 58,
      minQualityScore: 45,
      minLivenessScore: 65,
      maskedFacePenaltyWeight: 0.14,
      minVisibilityForMaskedMatch: 38,
    };

    // Privacy check: ONLY consented enrolled users who have an encrypted template in the vault
    const eligibleUsers = serverUsers.filter((u) => {
      if (u.consentStatus !== 'CONSENTED') return false;
      if (!biometricVault.has(u.userId)) return false;
      if (targetUserId && u.userId !== targetUserId) return false;
      return true;
    });

    if (eligibleUsers.length === 0) {
      res.json({
        decision: 'REVIEW REQUIRED',
        matchedUserId: null,
        matchedName: null,
        matchedRole: null,
        matchedEnvironment: null,
        detectedConditions: [],
        breakdown: {
          faceMatchScore: 0,
          imageQualityScore: 0,
          faceVisibilityScore: 0,
          maskStatus: 'UNCERTAIN',
          livenessStatus: 'UNCERTAIN',
          livenessScore: 0,
          modelReliabilityScore: 0,
          calibratedEvidenceScore: 0,
          insufficientFacialEvidence: true,
        },
        pipelineSteps: [
          { step: 1, name: 'Capture Image', status: 'COMPLETED', detail: 'Probe frame received' },
          { step: 5, name: 'Template Lookup', status: 'FLAGGED', detail: 'No consenting user with an encrypted vault template matched selection' },
        ],
        reason: 'No consented enrolled users with an active encrypted biometric template were available for matching.',
        recommendedAction: 'Verify consent status in User Enrollment or use alternative physical badge verification.',
        alternativeVerificationSuggested: true,
        consentVerified: false,
        box: null,
        processingTimeMs: Date.now() - startedAt,
        analyzedAt: new Date().toISOString(),
        modelUsed: 'gemini-4-hydrogen',
      });
      return;
    }

    const probeParsed = stripDataUrlPrefix(probeImageBase64);
    const resolvedProbeMime = probeMimeType || probeParsed.mimeType || 'image/jpeg';

    const parts: Array<
      | { inlineData: { mimeType: string; data: string } }
      | { text: string }
    > = [
      { text: 'PROBE CAPTURE IMAGE:' },
      { inlineData: { mimeType: resolvedProbeMime, data: probeParsed.data } },
    ];

    // Decrypt vaulted templates strictly in-memory for the verification call
    for (const user of eligibleUsers) {
      const encrypted = biometricVault.get(user.userId);
      if (!encrypted) continue;
      const decrypted = decryptBiometricTemplate(encrypted);
      parts.push({
        text: `CONSENTED TEMPLATE candidate userId="${user.userId}" name="${user.name}" category="${user.category}" environment="${user.environment}"`,
      });
      parts.push({
        inlineData: { mimeType: decrypted.mimeType, data: decrypted.base64Data },
      });
    }

    parts.push({
      text: `Perform multi-stage adaptive biometric evaluation on the PROBE CAPTURE IMAGE against ONLY the CONSENTED TEMPLATE candidates above:
1. Detect primary face bounding box (0..1000).
2. Assess imageQualityScore (0..100 considering lighting, sharpness, resolution) and faceVisibilityScore (0..100 representing proportion of discriminative facial landmarks visible).
3. Classify maskStatus ("MASK PROPERLY WORN" | "MASK PARTIALLY WORN" | "NO MASK" | "UNCERTAIN") and detect applicable conditions from: ["Normal Face", "Face with Mask", "Face with Spectacles", "Partial Occlusion", "Low/Variable Lighting", "Angled Head Position"].
4. Evaluate passive livenessStatus ("LIVE" | "SPOOF_SUSPECTED" | "UNCERTAIN") and livenessScore (0..100) checking for printed photo or screen replay artifacts.
5. Compare visible facial/periocular features against the consented templates. If a face matches a candidate, provide bestMatchedUserId and faceMatchScore (0..100). If no candidate matches, set bestMatchedUserId null and faceMatchScore to the highest similarity observed (e.g. 15-45).
6. Provide modelReliabilityScore (0..100) reflecting how reliable facial matching can be given the observed occlusion/lighting, and brief explanation.`,
    });

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            faceDetected: { type: Type.BOOLEAN },
            box: {
              type: Type.OBJECT,
              nullable: true,
              properties: {
                ymin: { type: Type.NUMBER },
                xmin: { type: Type.NUMBER },
                ymax: { type: Type.NUMBER },
                xmax: { type: Type.NUMBER },
              },
              required: ['ymin', 'xmin', 'ymax', 'xmax'],
            },
            bestMatchedUserId: { type: Type.STRING, nullable: true },
            faceMatchScore: { type: Type.NUMBER },
            imageQualityScore: { type: Type.NUMBER },
            faceVisibilityScore: { type: Type.NUMBER },
            maskStatus: {
              type: Type.STRING,
              enum: ['MASK PROPERLY WORN', 'MASK PARTIALLY WORN', 'NO MASK', 'UNCERTAIN'],
            },
            livenessStatus: {
              type: Type.STRING,
              enum: ['LIVE', 'SPOOF_SUSPECTED', 'UNCERTAIN'],
            },
            livenessScore: { type: Type.NUMBER },
            modelReliabilityScore: { type: Type.NUMBER },
            detectedConditions: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                enum: [
                  'Normal Face',
                  'Face with Mask',
                  'Face with Spectacles',
                  'Partial Occlusion',
                  'Low/Variable Lighting',
                  'Angled Head Position',
                ],
              },
            },
            explanation: { type: Type.STRING },
          },
          required: [
            'faceDetected',
            'faceMatchScore',
            'imageQualityScore',
            'faceVisibilityScore',
            'maskStatus',
            'livenessStatus',
            'livenessScore',
            'modelReliabilityScore',
            'detectedConditions',
            'explanation',
          ],
        },
      },
    });

    const raw = parseJsonSafe<{
      faceDetected: boolean;
      box?: { ymin: number; xmin: number; ymax: number; xmax: number } | null;
      bestMatchedUserId?: string | null;
      faceMatchScore: number;
      imageQualityScore: number;
      faceVisibilityScore: number;
      maskStatus: MaskClass;
      livenessStatus: LivenessClass;
      livenessScore: number;
      modelReliabilityScore: number;
      detectedConditions: string[];
      explanation: string;
    }>(response.text, {
      faceDetected: false,
      box: null,
      bestMatchedUserId: null,
      faceMatchScore: 0,
      imageQualityScore: 30,
      faceVisibilityScore: 0,
      maskStatus: 'UNCERTAIN',
      livenessStatus: 'UNCERTAIN',
      livenessScore: 40,
      modelReliabilityScore: 30,
      detectedConditions: [],
      explanation: 'Structured verification response unavailable.',
    });

    if (!raw.faceDetected) {
      res.json({
        decision: 'RETRY',
        matchedUserId: null,
        matchedName: null,
        matchedRole: null,
        matchedEnvironment: null,
        detectedConditions: raw.detectedConditions,
        breakdown: {
          faceMatchScore: 0,
          imageQualityScore: raw.imageQualityScore,
          faceVisibilityScore: 0,
          maskStatus: 'UNCERTAIN',
          livenessStatus: 'UNCERTAIN',
          livenessScore: 0,
          modelReliabilityScore: 0,
          calibratedEvidenceScore: 0,
          insufficientFacialEvidence: true,
        },
        pipelineSteps: [
          { step: 1, name: 'Capture Image', status: 'COMPLETED', detail: 'Frame acquired' },
          { step: 2, name: 'Detect Face', status: 'FAILED', detail: 'No usable face detected in frame' },
        ],
        reason: 'No human face was detected with sufficient clarity to proceed.',
        recommendedAction: 'Center face inside the camera frame and recapture.',
        alternativeVerificationSuggested: false,
        consentVerified: false,
        box: null,
        processingTimeMs: Date.now() - startedAt,
        analyzedAt: new Date().toISOString(),
        modelUsed: 'gemini-4-hydrogen',
      });
      return;
    }

    const matchedUser = raw.bestMatchedUserId
      ? eligibleUsers.find((u) => u.userId === raw.bestMatchedUserId)
      : undefined;

    const adaptiveOutput = evaluateAdaptiveDecision({
      faceMatchScore: raw.faceMatchScore,
      imageQualityScore: raw.imageQualityScore,
      faceVisibilityScore: raw.faceVisibilityScore,
      maskStatus: raw.maskStatus,
      livenessStatus: raw.livenessStatus,
      livenessScore: raw.livenessScore,
      modelReliabilityScore: raw.modelReliabilityScore,
      hasConsentedMatchCandidate: Boolean(matchedUser),
      thresholds: activeThresholds,
    });

    if (adaptiveOutput.decision === 'VERIFIED' && matchedUser) {
      matchedUser.lastVerifiedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    }

    appendAudit({
      actor: 'IDENTRA Adaptive Engine',
      actorRole: 'System',
      action: `ADAPTIVE_VERIFY_${adaptiveOutput.decision.replace(/\s+/g, '_')}`,
      resource: matchedUser ? matchedUser.userId : 'Unmatched Probe',
      outcome:
        adaptiveOutput.decision === 'VERIFIED'
          ? 'SUCCESS'
          : adaptiveOutput.decision === 'NOT VERIFIED'
          ? 'DENIED'
          : 'FLAGGED',
      details: `Calibrated evidence ${adaptiveOutput.calibratedEvidenceScore}% (Mask: ${raw.maskStatus}, Liveness: ${raw.livenessStatus})`,
      source: 'LIVE_AI_ANALYSIS',
    });

    const pipelineSteps = [
      { step: 1, name: 'Capture Image', status: 'COMPLETED' as const, detail: 'Probe image encoded cleanly' },
      { step: 2, name: 'Detect Face', status: 'COMPLETED' as const, detail: 'Primary face region localized' },
      {
        step: 3,
        name: 'Assess Image Quality',
        status: raw.imageQualityScore >= activeThresholds.minQualityScore ? ('COMPLETED' as const) : ('FAILED' as const),
        detail: `Quality ${raw.imageQualityScore.toFixed(0)}% · Visibility ${raw.faceVisibilityScore.toFixed(0)}%`,
      },
      {
        step: 4,
        name: 'Detect Mask & Occlusion',
        status: raw.maskStatus === 'UNCERTAIN' ? ('FLAGGED' as const) : ('COMPLETED' as const),
        detail: `${raw.maskStatus} (${raw.detectedConditions.join(', ') || 'Standard'})`,
      },
      {
        step: 5,
        name: 'Verify Against Encrypted Template',
        status: matchedUser ? ('COMPLETED' as const) : ('FLAGGED' as const),
        detail: matchedUser
          ? `Compared vs. ${matchedUser.userId} (${raw.faceMatchScore.toFixed(1)}%)`
          : `No consented match above baseline (${raw.faceMatchScore.toFixed(1)}%)`,
      },
      {
        step: 6,
        name: 'Evaluate Liveness',
        status: raw.livenessStatus === 'LIVE' ? ('COMPLETED' as const) : ('FLAGGED' as const),
        detail: `${raw.livenessStatus} (${raw.livenessScore.toFixed(0)}%)`,
      },
      {
        step: 7,
        name: 'Calibrate Verification Confidence',
        status: 'COMPLETED' as const,
        detail: `Calibrated evidence ${adaptiveOutput.calibratedEvidenceScore.toFixed(1)}% (Reliability ${raw.modelReliabilityScore.toFixed(0)}%)`,
      },
      {
        step: 8,
        name: 'Final Adaptive Decision',
        status:
          adaptiveOutput.decision === 'VERIFIED'
            ? ('COMPLETED' as const)
            : adaptiveOutput.decision === 'RETRY'
            ? ('FAILED' as const)
            : ('FLAGGED' as const),
        detail: adaptiveOutput.decision,
      },
    ];

    res.json({
      decision: adaptiveOutput.decision,
      matchedUserId: matchedUser && adaptiveOutput.decision !== 'NOT VERIFIED' ? matchedUser.userId : null,
      matchedName: matchedUser && adaptiveOutput.decision !== 'NOT VERIFIED' ? matchedUser.name : null,
      matchedRole: matchedUser && adaptiveOutput.decision !== 'NOT VERIFIED' ? matchedUser.category : null,
      matchedEnvironment: matchedUser && adaptiveOutput.decision !== 'NOT VERIFIED' ? matchedUser.environment : null,
      detectedConditions: raw.detectedConditions,
      breakdown: {
        faceMatchScore: raw.faceMatchScore,
        imageQualityScore: raw.imageQualityScore,
        faceVisibilityScore: raw.faceVisibilityScore,
        maskStatus: raw.maskStatus,
        livenessStatus: raw.livenessStatus,
        livenessScore: raw.livenessScore,
        modelReliabilityScore: raw.modelReliabilityScore,
        calibratedEvidenceScore: adaptiveOutput.calibratedEvidenceScore,
        insufficientFacialEvidence: adaptiveOutput.insufficientFacialEvidence,
      },
      pipelineSteps,
      reason: `${adaptiveOutput.reason} ${raw.explanation}`,
      recommendedAction: adaptiveOutput.recommendedAction,
      alternativeVerificationSuggested: adaptiveOutput.alternativeVerificationSuggested,
      consentVerified: Boolean(matchedUser),
      box: raw.box ?? null,
      processingTimeMs: Date.now() - startedAt,
      analyzedAt: new Date().toISOString(),
      modelUsed: 'gemini-4-hydrogen',
    });
  } catch (err) {
    const formatted = formatVisionError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Adaptive Engine Simulation / Threshold Evaluation endpoint
app.post('/api/adaptive/evaluate', (req, res) => {
  const {
    faceMatchScore = 84,
    imageQualityScore = 76,
    faceVisibilityScore = 58,
    maskStatus = 'MASK PROPERLY WORN',
    livenessStatus = 'LIVE',
    livenessScore = 88,
    modelReliabilityScore = 82,
    hasConsentedMatchCandidate = true,
    thresholds,
  } = req.body as {
    faceMatchScore?: number;
    imageQualityScore?: number;
    faceVisibilityScore?: number;
    maskStatus?: MaskClass;
    livenessStatus?: LivenessClass;
    livenessScore?: number;
    modelReliabilityScore?: number;
    hasConsentedMatchCandidate?: boolean;
    thresholds?: AdaptiveThresholdsConfig;
  };

  const activeThresholds: AdaptiveThresholdsConfig = thresholds || {
    verifiedEvidenceThreshold: 80,
    reviewLowerThreshold: 58,
    minQualityScore: 45,
    minLivenessScore: 65,
    maskedFacePenaltyWeight: 0.14,
    minVisibilityForMaskedMatch: 38,
  };

  const result = evaluateAdaptiveDecision({
    faceMatchScore,
    imageQualityScore,
    faceVisibilityScore,
    maskStatus,
    livenessStatus,
    livenessScore,
    modelReliabilityScore,
    hasConsentedMatchCandidate,
    thresholds: activeThresholds,
  });

  res.json(result);
});

// Ensure unmatched /api/* requests return JSON 404 rather than SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      console.warn(
        `Warning: Production frontend build not found at ${indexHtmlPath}. Run "npm run build" before starting in production.`
      );
    }
    app.use(express.static(distPath, { index: 'index.html' }));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Production frontend build not found. Run "npm run build" first.');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IDENTRA AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
