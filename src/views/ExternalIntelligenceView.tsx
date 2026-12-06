import React, { useCallback, useEffect, useRef, useState } from 'react';
import { readSheet } from 'read-excel-file/browser';
import {
  Database,
  GlobeLock,
  Search,
  Upload,
  FileSpreadsheet,
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Trash2,
  Plus,
  Download,
  KeyRound,
  UserCheck,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AuditLogEntry,
  EnrolledUser,
  EnvironmentType,
  ExternalAuthMethod,
  ExternalIdentityRecord,
  ExternalImportRowInput,
  ExternalImportSummary,
  ExternalIntegrationType,
  ExternalOrgConnector,
  ExternalProviderCheckResult,
  ExternalProviderConfig,
  ExternalVerificationStatus,
  NavModule,
  OperatorSession,
  SystemSettings,
} from '../types/identra';
import {
  createExternalConnector,
  deleteExternalIdentityRecord,
  fetchExternalOverview,
  importExternalRecords,
  purgeExternalRetention,
  reviewExternalIdentityRecord,
  syncExternalConnector,
  updateExternalProviderConfig,
  verifyExternalProviderQuery,
} from '../services/visionApi';

interface ExternalIntelligenceViewProps {
  settings: SystemSettings;
  session: OperatorSession | null;
  users: EnrolledUser[];
  onRefreshAuditLogs: () => Promise<void>;
  onNavigate: (module: NavModule) => void;
}

type SubTab = 'dashboard' | 'connectors' | 'providers' | 'governance';

function parseCsvText(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(current.trim());
      current = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(current.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      current = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(current.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }
  row.push(current.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function mapSpreadsheetRows(matrix: unknown[][]): ExternalImportRowInput[] {
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) =>
    String(h ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  );

  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const idIdx = findCol(['authorizedidentifier', 'userid', 'identifier', 'studentid', 'employeeid', 'badgeid', 'id']);
  const nameIdx = findCol(['fullname', 'name', 'subject']);
  const deptIdx = findCol(['department', 'dept', 'course', 'unit']);
  const roleIdx = findCol(['roletitle', 'role', 'title', 'category']);
  const emailIdx = findCol(['email', 'emailref', 'contact']);
  const consentIdx = findCol(['consentverified', 'consent']);

  const mapped: ExternalImportRowInput[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const line = matrix[r];
    if (!line || line.every((cell) => String(cell ?? '').trim() === '')) continue;
    const rawConsent =
      consentIdx >= 0 ? String(line[consentIdx] ?? '').trim().toLowerCase() : '';
    const consentBool =
      rawConsent === 'true' ||
      rawConsent === 'yes' ||
      rawConsent === '1' ||
      rawConsent === 'consented';

    mapped.push({
      authorizedIdentifier: idIdx >= 0 ? String(line[idIdx] ?? '').trim() : String(line[0] ?? '').trim(),
      fullName: nameIdx >= 0 ? String(line[nameIdx] ?? '').trim() : String(line[1] ?? '').trim(),
      department: deptIdx >= 0 ? String(line[deptIdx] ?? '').trim() : String(line[2] ?? '').trim(),
      roleTitle: roleIdx >= 0 ? String(line[roleIdx] ?? '').trim() : String(line[3] ?? 'Authorized Member').trim(),
      emailRef: emailIdx >= 0 ? String(line[emailIdx] ?? '').trim() : '',
      consentVerified: consentIdx >= 0 ? consentBool : false,
    });
  }
  return mapped;
}

export const ExternalIntelligenceView: React.FC<ExternalIntelligenceViewProps> = ({
  settings,
  session,
  users,
  onRefreshAuditLogs,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<SubTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [connectors, setConnectors] = useState<ExternalOrgConnector[]>([]);
  const [providers, setProviders] = useState<ExternalProviderConfig[]>([]);
  const [records, setRecords] = useState<ExternalIdentityRecord[]>([]);
  const [extAuditLogs, setExtAuditLogs] = useState<AuditLogEntry[]>([]);

  // Dashboard Filters
  const [selectedConnectorFilter, setSelectedConnectorFilter] = useState<string>('all');
  const [envFilter, setEnvFilter] = useState<EnvironmentType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ExternalVerificationStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // New Connector Form
  const [connName, setConnName] = useState('');
  const [connOrg, setConnOrg] = useState('');
  const [connEnv, setConnEnv] = useState<EnvironmentType>('college');
  const [connType, setConnType] = useState<ExternalIntegrationType>('REST_API');
  const [connEndpoint, setConnEndpoint] = useState('');
  const [connAuth, setConnAuth] = useState<ExternalAuthMethod>('BEARER_ENV_SECRET');
  const [connSecretVar, setConnSecretVar] = useState('EXT_REGISTRAR_API_KEY');
  const [connRetention, setConnRetention] = useState<30 | 90 | 180 | 365>(90);
  const [connPolicyConfirmed, setConnPolicyConfirmed] = useState(false);
  const [creatingConn, setCreatingConn] = useState(false);

  // CSV / Excel Import State
  const [importConnectorId, setImportConnectorId] = useState('');
  const [parsedImportRows, setParsedImportRows] = useState<ExternalImportRowInput[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<ExternalImportSummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Provider Config & Live Check State
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [provEndpointInput, setProvEndpointInput] = useState('');
  const [provAuthSchemeInput, setProvAuthSchemeInput] = useState<'BEARER_TOKEN' | 'X_API_KEY'>('BEARER_TOKEN');
  const [provSecretVarInput, setProvSecretVarInput] = useState('');
  const [savingProvider, setSavingProvider] = useState(false);

  const [testProviderId, setTestProviderId] = useState('prov-registrar');
  const [testIdentifier, setTestIdentifier] = useState('STU-2026-0412');
  const [testingProvider, setTestingProvider] = useState(false);
  const [providerCheckResult, setProviderCheckResult] = useState<ExternalProviderCheckResult | null>(null);

  // Retention Purge State
  const [purgeDays, setPurgeDays] = useState<number>(settings.retentionDays);
  const [purgeUnconsented, setPurgeUnconsented] = useState(true);
  const [purging, setPurging] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchExternalOverview(settings);
      setConnectors(data.connectors);
      setProviders(data.providers);
      setRecords(data.records);
      setExtAuditLogs(data.auditLogs);
      if (!importConnectorId && data.connectors.length > 0) {
        setImportConnectorId(data.connectors[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach External Identity Intelligence gateway.'
      );
    } finally {
      setLoading(false);
    }
  }, [settings, importConnectorId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const filteredRecords = records.filter((rec) => {
    if (selectedConnectorFilter !== 'all' && rec.orgConnectorId !== selectedConnectorFilter) {
      return false;
    }
    if (envFilter !== 'all' && rec.environment !== envFilter) {
      return false;
    }
    if (statusFilter !== 'all' && rec.verificationStatus !== statusFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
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

  const handleCreateConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusBanner(null);
    if (!session?.token) {
      setErrorMsg('Active RBAC session token is required to configure connectors.');
      return;
    }
    setCreatingConn(true);
    try {
      const created = await createExternalConnector(settings, session.token, {
        name: connName,
        organization: connOrg,
        environment: connEnv,
        integrationType: connType,
        endpointUrl: connType === 'REST_API' ? connEndpoint : '',
        authMethod: connType === 'CSV_EXCEL_IMPORT' ? 'FILE_IMPORT_ONLY' : connAuth,
        envSecretKey: connType === 'REST_API' ? connSecretVar : '',
        consentPolicyVerified: connPolicyConfirmed,
        retentionDays: connRetention,
      });
      setStatusBanner(`Registered connector "${created.name}" (${created.status.replace(/_/g, ' ')}).`);
      setConnName('');
      setConnOrg('');
      setConnEndpoint('');
      setConnPolicyConfirmed(false);
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create organization connector.');
    } finally {
      setCreatingConn(false);
    }
  };

  const handleSyncConnector = async (connectorId: string) => {
    if (!session?.token) {
      setErrorMsg('Active RBAC session token is required.');
      return;
    }
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await syncExternalConnector(settings, session.token, connectorId);
      setStatusBanner(res.message);
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Connector sync failed.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setImportSummary(null);
    try {
      const lower = file.name.toLowerCase();
      let rows: ExternalImportRowInput[] = [];
      if (lower.endsWith('.xlsx')) {
        const sheetRows = await readSheet(file);
        rows = mapSpreadsheetRows(sheetRows);
      } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const text = await file.text();
        const matrix = parseCsvText(text);
        rows = mapSpreadsheetRows(matrix);
      } else {
        setErrorMsg('Unsupported file format. Upload a .csv or .xlsx spreadsheet.');
        return;
      }

      if (rows.length === 0) {
        setErrorMsg('No data rows detected beneath header row. Check CSV/Excel columns.');
        return;
      }
      setParsedImportRows(rows);
      setImportFileName(file.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse CSV/Excel file.');
    }
  };

  const handleCommitImport = async () => {
    if (!session?.token || !importConnectorId || parsedImportRows.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await importExternalRecords(
        settings,
        session.token,
        importConnectorId,
        parsedImportRows
      );
      setImportSummary(res.summary);
      setConnectors(res.connectors);
      setRecords(res.records);
      setStatusBanner(
        `Import processed: ${res.summary.importedCount} imported, ${res.summary.duplicateCount} duplicate(s) skipped, ${res.summary.invalidCount} invalid.`
      );
      setParsedImportRows([]);
      setImportFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = [
      'authorizedIdentifier,fullName,department,roleTitle,emailRef,consentVerified',
      'STU-2026-0412,Elena Rostova,Computer Vision & Robotics,M.Sc. Research Student,e.rostova@northbridge.example,true',
      'STU-2026-1499,Priya Nair,Autonomous Systems,Graduate Assistant,p.nair@northbridge.example,true',
      'STU-2026-1520,Lucas Meyer,Data Engineering,Visiting Researcher,l.meyer@northbridge.example,false',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'identra-external-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveProvider = async (providerId: string) => {
    if (!session?.token) {
      setErrorMsg('Active RBAC session token required.');
      return;
    }
    setSavingProvider(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const updated = await updateExternalProviderConfig(settings, session.token, providerId, {
        endpointUrl: provEndpointInput,
        authScheme: provAuthSchemeInput,
        secretEnvVar: provSecretVarInput,
      });
      setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setEditingProviderId(null);
      setStatusBanner(`Updated provider "${updated.name}" (${updated.status.replace(/_/g, ' ')}).`);
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update provider.');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleTestProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token) {
      setErrorMsg('Active RBAC session token required.');
      return;
    }
    setTestingProvider(true);
    setErrorMsg(null);
    try {
      const res = await verifyExternalProviderQuery(
        settings,
        session.token,
        testProviderId,
        testIdentifier
      );
      setProviderCheckResult(res);
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Provider query failed.');
    } finally {
      setTestingProvider(false);
    }
  };

  const handleReviewRecord = async (
    rec: ExternalIdentityRecord,
    decision: 'MANUAL_APPROVED' | 'REJECTED'
  ) => {
    if (!session?.token) {
      setErrorMsg('Active RBAC session token required.');
      return;
    }
    setErrorMsg(null);
    try {
      await reviewExternalIdentityRecord(
        settings,
        session.token,
        rec.id,
        decision,
        decision === 'MANUAL_APPROVED'
      );
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Review update failed.');
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!session?.token) {
      setErrorMsg('Active RBAC session token required.');
      return;
    }
    setErrorMsg(null);
    try {
      await deleteExternalIdentityRecord(settings, session.token, recordId);
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Record deletion failed.');
    }
  };

  const handleRetentionPurge = async () => {
    if (!session?.token) {
      setErrorMsg('Active RBAC session token required.');
      return;
    }
    setPurging(true);
    setErrorMsg(null);
    try {
      const res = await purgeExternalRetention(
        settings,
        session.token,
        purgeDays,
        purgeUnconsented
      );
      setStatusBanner(
        `Retention purge completed: removed ${res.purgedCount} record(s), ${res.remainingCount} remaining.`
      );
      await loadOverview();
      await onRefreshAuditLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Retention purge failed.');
    } finally {
      setPurging(false);
    }
  };

  const readyProvidersCount = providers.filter((p) => p.configured).length;
  const verifiedMatchesCount = records.filter((r) => r.verificationStatus === 'VERIFIED_MATCH').length;
  const reviewNeededCount = records.filter(
    (r) => r.reviewStatus === 'NEEDS_REVIEW' || r.verificationStatus === 'CONSENT_REQUIRED'
  ).length;
  const consentedEnrolledCount = users.filter((u) => u.consentStatus === 'CONSENTED').length;

  return (
    <div className="space-y-5">
      {/* Compliance & Anti-Scraping Guardrail Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl text-xs text-[#263445]">
        <div className="flex items-start sm:items-center gap-2.5 max-w-4xl">
          <Lock className="w-4 h-4 text-[#142B49] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong className="text-[#142B49]">Authorized Institutional Scope Only:</strong> Searches and cross-references exclusively authorized college, corporate, and hospital directories using approved identifiers and verified consent. Public-person identification and unauthorized face scraping are strictly prohibited.
          </span>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#142B49] bg-white hover:bg-[#F8FAFC] border border-[#C7E0FA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh State
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-2 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg gap-1">
          {[
            { id: 'dashboard', label: 'Identity Intelligence Dashboard', icon: Database },
            { id: 'connectors', label: 'Organization DBs & CSV / Excel Import', icon: FileSpreadsheet },
            { id: 'providers', label: 'External Verification Providers', icon: GlobeLock },
            { id: 'governance', label: 'Security, Consent & Retention', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as SubTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#16A6A1] text-white shadow-xs'
                    : 'text-[#4A5B6E] hover:text-[#142B49] hover:bg-white/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('face-verification')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#142B49] bg-[#EAF4FF] hover:bg-[#DCEDFE] border border-[#C7E0FA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <UserCheck className="w-3.5 h-3.5 text-[#16A6A1]" />
          Consented Face Verification ({consentedEnrolledCount})
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {statusBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between gap-3">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-emerald-700 font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =========================================
          TAB 1: IDENTITY INTELLIGENCE DASHBOARD
         ========================================= */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
              <div className="text-xs font-medium text-[#64748B]">Authorized Org Databases</div>
              <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
                {connectors.length}
              </div>
              <div className="text-[11px] text-[#64748B] mt-1">College, Office & Hospital</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
              <div className="text-xs font-medium text-[#64748B]">Indexed External Records</div>
              <div className="text-2xl font-bold text-[#0F766E] font-display tabular-nums mt-1">
                {records.length}
              </div>
              <div className="text-[11px] text-[#64748B] mt-1">
                {records.filter((r) => r.source === 'DEMO_DATASET').length} DEMO ·{' '}
                {records.filter((r) => r.source !== 'DEMO_DATASET').length} Imported
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
              <div className="text-xs font-medium text-[#64748B]">Verified Consented Matches</div>
              <div className="text-2xl font-bold text-emerald-700 font-display tabular-nums mt-1">
                {verifiedMatchesCount}
              </div>
              <div className="text-[11px] text-[#64748B] mt-1">Mapped to biometric vault</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
              <div className="text-xs font-medium text-[#64748B]">Review / Consent Pending</div>
              <div className="text-2xl font-bold text-amber-700 font-display tabular-nums mt-1">
                {reviewNeededCount}
              </div>
              <div className="text-[11px] text-[#64748B] mt-1">Requires operator confirmation</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
              <div className="text-xs font-medium text-[#64748B]">External API Providers</div>
              <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
                {readyProvidersCount} / {providers.length}
              </div>
              <div className="text-[11px] text-amber-700 mt-1">
                {readyProvidersCount === 0
                  ? 'All providers unconfigured'
                  : `${readyProvidersCount} configured ready`}
              </div>
            </div>
          </div>

          {/* Organization Selector & Authorized Identifier Search */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search authorized ID (e.g. STU-2026-0412, EMP-8841), name, dept..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>

              <select
                value={selectedConnectorFilter}
                onChange={(e) => setSelectedConnectorFilter(e.target.value)}
                aria-label="Organization selector"
                className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              >
                <option value="all">All Authorized Organizations</option>
                {connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.organization} — {c.name}
                  </option>
                ))}
              </select>

              <select
                value={envFilter}
                onChange={(e) => setEnvFilter(e.target.value as EnvironmentType | 'all')}
                aria-label="Environment filter"
                className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              >
                <option value="all">All Sectors</option>
                <option value="college">College</option>
                <option value="office">Company / Office</option>
                <option value="hospital">Hospital</option>
                <option value="security">Security</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as ExternalVerificationStatus | 'all')
                }
                aria-label="Verification status filter"
                className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              >
                <option value="all">All Verification Statuses</option>
                <option value="VERIFIED_MATCH">Verified Match</option>
                <option value="PENDING_REVIEW">Pending Review</option>
                <option value="CONSENT_REQUIRED">Consent Required</option>
                <option value="UNVERIFIED">Unverified</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('connectors')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import CSV / Excel
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* External Records Table */}
            <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#142B49] font-display">
                    Authorized External Identity Records
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Showing {filteredRecords.length} of {records.length} authorized records (DEMO baseline labeled explicitly)
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                      <th className="py-3 px-4">Authorized ID & Subject</th>
                      <th className="py-3 px-4">Source Database</th>
                      <th className="py-3 px-4">Verification & Confidence</th>
                      <th className="py-3 px-4">Review & Consent</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#142B49]">{rec.fullName}</div>
                          <div className="text-[11px] font-mono text-[#0F766E]">
                            {rec.authorizedIdentifier} · {rec.externalRecordId}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {rec.department} · {rec.roleTitle}
                          </div>
                          {rec.mappedUserId ? (
                            <div className="text-[10px] font-mono text-emerald-700 mt-0.5">
                              Mapped Vault ID: {rec.mappedUserId}
                            </div>
                          ) : (
                            <div className="text-[10px] font-mono text-amber-700 mt-0.5">
                              Not mapped to enrolled vault user
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#263445]">{rec.orgName}</div>
                          <div className="text-[10px] font-mono text-[#64748B] mt-0.5">
                            {rec.source === 'DEMO_DATASET' ? 'DEMO SEED' : rec.source.replace(/_/g, ' ')} ·{' '}
                            {rec.environment}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              rec.verificationStatus === 'VERIFIED_MATCH'
                                ? 'text-emerald-700'
                                : rec.verificationStatus === 'CONSENT_REQUIRED' ||
                                  rec.verificationStatus === 'PENDING_REVIEW'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {rec.verificationStatus === 'VERIFIED_MATCH' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : rec.verificationStatus === 'UNVERIFIED' ? (
                              <XCircle className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            {rec.verificationStatus.replace(/_/g, ' ')}
                          </span>
                          <div className="text-[11px] font-mono text-[#64748B] tabular-nums mt-0.5">
                            Confidence:{' '}
                            {rec.matchConfidence !== null ? `${rec.matchConfidence.toFixed(1)}%` : '—'}
                          </div>
                          {rec.lastVerifiedAt && (
                            <div className="text-[10px] font-mono text-[#64748B] tabular-nums">
                              {rec.lastVerifiedAt}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#142B49]">
                            {rec.reviewStatus.replace(/_/g, ' ')}
                          </div>
                          <div
                            className={`text-[11px] font-medium mt-0.5 ${
                              rec.consentVerified ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {rec.consentVerified ? 'Consent Verified' : 'Consent Required'}
                          </div>
                          {rec.validationIssues.length > 0 && (
                            <div className="text-[10px] text-[#64748B] mt-0.5 max-w-[180px]">
                              {rec.validationIssues[0]}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {rec.reviewStatus !== 'MANUAL_APPROVED' &&
                              rec.verificationStatus !== 'VERIFIED_MATCH' && (
                                <button
                                  type="button"
                                  onClick={() => handleReviewRecord(rec, 'MANUAL_APPROVED')}
                                  className="px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded cursor-pointer"
                                >
                                  Approve
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => {
                                setTestIdentifier(rec.authorizedIdentifier);
                                setActiveTab('providers');
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-[#142B49] bg-[#EAF4FF] hover:bg-[#DCEDFE] border border-[#C7E0FA] rounded cursor-pointer"
                              title="Test external provider query for this authorized ID"
                            >
                              Query API
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(rec.id)}
                              className="p-1.5 text-[#64748B] hover:text-rose-700 bg-[#F8FAFC] hover:bg-rose-50 border border-[#E2E8F0] rounded cursor-pointer"
                              title="Delete external record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredRecords.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-[#64748B]">
                          No authorized external records match your search filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* External Intelligence Audit History */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#16A6A1]" />
                  <h3 className="text-sm font-semibold text-[#142B49] font-display">
                    External Audit History
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('audit-logs')}
                  className="text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                >
                  Full Audit Trail
                </button>
              </div>
              <div className="divide-y divide-[#F1F5F9] max-h-[460px] overflow-y-auto">
                {extAuditLogs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#64748B]">
                    Run a provider check, connector sync, or CSV/Excel import to record live External Intelligence audit events.
                  </div>
                ) : (
                  extAuditLogs.map((log) => (
                    <div key={log.id} className="p-4 text-xs space-y-1 hover:bg-[#F8FAFC]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#0F766E] text-[11px]">
                          {log.action}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            log.outcome === 'SUCCESS'
                              ? 'text-emerald-700'
                              : log.outcome === 'DENIED'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {log.outcome}
                        </span>
                      </div>
                      <div className="font-medium text-[#142B49]">{log.resource}</div>
                      <p className="text-[11px] text-[#4A5B6E] leading-snug">{log.details}</p>
                      <div className="text-[10px] font-mono text-[#64748B] tabular-nums">
                        {log.timestamp} · {log.actor} ({log.actorRole})
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================
          TAB 2: ORGANIZATION DBs & CSV/EXCEL IMPORT
         ========================================= */}
      {activeTab === 'connectors' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left: Authorized Database List + CSV/Excel Import */}
          <div className="xl:col-span-2 space-y-6">
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#142B49] font-display">
                    Authorized Organization Database Connectors
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    College, corporate, and hospital directory bridges with server-side credential isolation
                  </p>
                </div>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {connectors.map((conn) => (
                  <div
                    key={conn.id}
                    className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="space-y-1 max-w-xl text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#142B49]">{conn.name}</span>
                        <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-[#EAF4FF] text-[#142B49] border border-[#C7E0FA] rounded">
                          {conn.status.replace(/_/g, ' ')}
                        </span>
                        {conn.source === 'DEMO_DATASET' && (
                          <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="text-[#263445]">
                        {conn.organization} · <span className="capitalize">{conn.environment}</span> ·{' '}
                        {conn.integrationType.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B]">
                        Endpoint: {conn.endpointUrl || 'Not configured (HTTPS required)'} · Env Secret:{' '}
                        {conn.envSecretKey || 'N/A'} (
                        {conn.secretConfiguredOnServer ? 'Present on server' : 'Not set'})
                      </div>
                      <p className="text-[11px] text-[#4A5B6E]">{conn.notes}</p>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0 text-xs">
                      <div className="font-mono text-[#64748B] tabular-nums">
                        {conn.recordCount} records · Retention {conn.retentionDays}d
                      </div>
                      {conn.integrationType === 'REST_API' && (
                        <button
                          type="button"
                          onClick={() => handleSyncConnector(conn.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#142B49] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#16A6A1]" />
                          Sync REST API
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CSV & Excel Import Workspace */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#16A6A1]" />
                  <h3 className="text-sm font-semibold text-[#142B49] font-display">
                    CSV & Excel (.xlsx) Roster Import with Duplicate Detection
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#142B49] bg-[#EAF4FF] hover:bg-[#DCEDFE] border border-[#C7E0FA] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Sample CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-[#263445] mb-1">
                    Target Organization Connector
                  </label>
                  <select
                    value={importConnectorId}
                    onChange={(e) => setImportConnectorId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
                  >
                    {connectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.environment})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#263445] mb-1">
                    Select CSV or Excel (.xlsx) File
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 text-[#263445] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-dashed border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#16A6A1]" />
                    {importFileName || 'Choose .csv or .xlsx roster file'}
                  </button>
                </div>
              </div>

              {parsedImportRows.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg text-xs">
                    <span className="text-[#142B49] font-medium">
                      Ready to validate & import <strong>{parsedImportRows.length}</strong> parsed row(s) from{' '}
                      <span className="font-mono">{importFileName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCommitImport}
                      disabled={importing}
                      className="px-4 py-1.5 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {importing ? 'Validating & Importing...' : 'Run Validation & Commit Import'}
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg max-h-48 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#4A5B6E]">
                          <th className="py-2 px-3">Authorized ID</th>
                          <th className="py-2 px-3">Full Name</th>
                          <th className="py-2 px-3">Department</th>
                          <th className="py-2 px-3">Role</th>
                          <th className="py-2 px-3">Consent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {parsedImportRows.slice(0, 10).map((r, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-mono text-[#142B49]">
                              {r.authorizedIdentifier || '(missing)'}
                            </td>
                            <td className="py-2 px-3 text-[#263445]">{r.fullName || '(missing)'}</td>
                            <td className="py-2 px-3 text-[#4A5B6E]">{r.department || '(missing)'}</td>
                            <td className="py-2 px-3 text-[#4A5B6E]">{r.roleTitle}</td>
                            <td className="py-2 px-3">
                              {r.consentVerified ? 'Verified' : 'Unverified'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {importSummary && (
                <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2 text-xs">
                  <div className="font-semibold text-[#142B49]">
                    Import Validation & Deduplication Report
                  </div>
                  <div className="flex flex-wrap gap-4 font-mono tabular-nums text-[11px]">
                    <span className="text-emerald-700 font-semibold">
                      Imported: {importSummary.importedCount}
                    </span>
                    <span className="text-amber-700 font-semibold">
                      Duplicates Skipped: {importSummary.duplicateCount}
                    </span>
                    <span className="text-rose-700 font-semibold">
                      Invalid Rejected: {importSummary.invalidCount}
                    </span>
                    <span className="text-[#0F766E] font-semibold">
                      Mapped to Enrolled Vault: {importSummary.mappedToEnrolledCount}
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 pt-1">
                    {importSummary.validationDetails.map((d) => (
                      <div key={`${d.rowNumber}-${d.authorizedIdentifier}`} className="text-[11px] text-[#4A5B6E]">
                        <span className="font-mono font-semibold text-[#142B49]">
                          Row {d.rowNumber} ({d.authorizedIdentifier}):
                        </span>{' '}
                        <span
                          className={
                            d.status === 'IMPORTED'
                              ? 'text-emerald-700 font-semibold'
                              : d.status === 'DUPLICATE'
                              ? 'text-amber-700 font-semibold'
                              : 'text-rose-700 font-semibold'
                          }
                        >
                          [{d.status}]
                        </span>{' '}
                        {d.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Add Authorized Organization Connector */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 h-fit">
            <div className="flex items-center gap-2 pb-3.5 border-b border-[#E2E8F0]">
              <Plus className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Connect Authorized Organization DB
              </h3>
            </div>

            <form onSubmit={handleCreateConnector} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#263445] mb-1">Connector Name</label>
                <input
                  type="text"
                  value={connName}
                  onChange={(e) => setConnName(e.target.value)}
                  placeholder="Mercy Clinical Directory API"
                  required
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#263445] mb-1">Organization</label>
                <input
                  type="text"
                  value={connOrg}
                  onChange={(e) => setConnOrg(e.target.value)}
                  placeholder="Mercy Regional Hospital"
                  required
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#263445] mb-1">Sector</label>
                  <select
                    value={connEnv}
                    onChange={(e) => setConnEnv(e.target.value as EnvironmentType)}
                    className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                  >
                    <option value="college">College</option>
                    <option value="office">Office</option>
                    <option value="hospital">Hospital</option>
                    <option value="security">Security</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#263445] mb-1">Mode</label>
                  <select
                    value={connType}
                    onChange={(e) => setConnType(e.target.value as ExternalIntegrationType)}
                    className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                  >
                    <option value="REST_API">REST API</option>
                    <option value="CSV_EXCEL_IMPORT">CSV / Excel Only</option>
                  </select>
                </div>
              </div>

              {connType === 'REST_API' && (
                <>
                  <div>
                    <label className="block font-medium text-[#263445] mb-1">
                      HTTPS Endpoint URL (optional until live)
                    </label>
                    <input
                      type="url"
                      value={connEndpoint}
                      onChange={(e) => setConnEndpoint(e.target.value)}
                      placeholder="https://directory.organization.edu/api/v1/identities"
                      className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-[#263445] mb-1">Auth Header</label>
                      <select
                        value={connAuth}
                        onChange={(e) => setConnAuth(e.target.value as ExternalAuthMethod)}
                        className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                      >
                        <option value="BEARER_ENV_SECRET">Bearer Token</option>
                        <option value="API_KEY_ENV_HEADER">x-api-key</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#263445] mb-1">
                        Server Env Var Name
                      </label>
                      <input
                        type="text"
                        value={connSecretVar}
                        onChange={(e) => setConnSecretVar(e.target.value.toUpperCase())}
                        placeholder="EXT_REGISTRAR_API_KEY"
                        className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block font-medium text-[#263445] mb-1">Retention Window</label>
                <select
                  value={connRetention}
                  onChange={(e) =>
                    setConnRetention(Number(e.target.value) as 30 | 90 | 180 | 365)
                  }
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                >
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={180}>180 days</option>
                  <option value={365}>365 days</option>
                </select>
              </div>

              <label className="flex items-start gap-2.5 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={connPolicyConfirmed}
                  onChange={(e) => setConnPolicyConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#16A6A1]"
                />
                <span className="text-[11px] text-[#4A5B6E] leading-relaxed">
                  I confirm this organization database is institutionally authorized, covered by user consent policies, and excludes public scraping.
                </span>
              </label>

              <button
                type="submit"
                disabled={creatingConn}
                className="w-full py-2.5 px-4 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                {creatingConn ? 'Registering...' : 'Add Authorized Connector'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* =========================================
          TAB 3: EXTERNAL VERIFICATION PROVIDERS
         ========================================= */}
      {activeTab === 'providers' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-4">
            <div className="bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl px-4 py-3 text-xs text-[#1E3A5F]">
              <strong>Honest Provider Status:</strong> External verification APIs never return simulated or fabricated approvals. Providers remain <strong>UNCONFIGURED</strong> or <strong>MISSING ENV SECRET</strong> until an HTTPS endpoint and server-side environment secret are supplied.
            </div>

            {providers.map((prov) => {
              const isEditing = editingProviderId === prov.id;
              return (
                <div
                  key={prov.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#142B49] font-display">
                          {prov.name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${
                            prov.status === 'READY'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : prov.status === 'UNREACHABLE'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {prov.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#4A5B6E]">{prov.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingProviderId(null);
                        } else {
                          setEditingProviderId(prov.id);
                          setProvEndpointInput(prov.endpointUrl);
                          setProvAuthSchemeInput(prov.authScheme);
                          setProvSecretVarInput(prov.secretEnvVar);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#142B49] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#CBD5E1] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#16A6A1]" />
                      {isEditing ? 'Cancel' : 'Configure Endpoint'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] font-mono">
                    <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg truncate">
                      <span className="text-[#64748B]">Endpoint: </span>
                      <span className="text-[#142B49]">{prov.endpointUrl || 'Unconfigured'}</span>
                    </div>
                    <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                      <span className="text-[#64748B]">Auth Scheme: </span>
                      <span className="text-[#142B49]">{prov.authScheme}</span>
                    </div>
                    <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                      <span className="text-[#64748B]">Server Secret: </span>
                      <span
                        className={
                          prov.secretPresentOnServer
                            ? 'text-emerald-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {prov.secretEnvVar} ({prov.secretPresentOnServer ? 'Set' : 'Missing'})
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-[#64748B]">
                    Status detail: {prov.lastMessage}
                    {prov.lastCheckedAt ? ` (Last checked ${prov.lastCheckedAt})` : ''}
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-[#263445] mb-1">
                          HTTPS Provider Endpoint URL
                        </label>
                        <input
                          type="url"
                          value={provEndpointInput}
                          onChange={(e) => setProvEndpointInput(e.target.value)}
                          placeholder="https://api.provider.example/v1/verify"
                          className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#263445] mb-1">
                          Auth Scheme
                        </label>
                        <select
                          value={provAuthSchemeInput}
                          onChange={(e) =>
                            setProvAuthSchemeInput(e.target.value as 'BEARER_TOKEN' | 'X_API_KEY')
                          }
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                        >
                          <option value="BEARER_TOKEN">Bearer Token</option>
                          <option value="X_API_KEY">x-api-key Header</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-[#263445] mb-1">
                          Server Environment Variable Name (secrets never stored in browser)
                        </label>
                        <input
                          type="text"
                          value={provSecretVarInput}
                          onChange={(e) => setProvSecretVarInput(e.target.value.toUpperCase())}
                          className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                        />
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() => handleSaveProvider(prov.id)}
                          disabled={savingProvider}
                          className="w-full py-2 px-4 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-50 rounded-lg cursor-pointer"
                        >
                          {savingProvider ? 'Saving...' : 'Save Provider'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right: Live Verification Provider Query Tester */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
              <GlobeLock className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                External Verification Check
              </h3>
            </div>

            <form onSubmit={handleTestProvider} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#263445] mb-1">
                  Verification Provider
                </label>
                <select
                  value={testProviderId}
                  onChange={(e) => setTestProviderId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} [{p.status}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-[#263445] mb-1">
                  Authorized Institutional Identifier
                </label>
                <input
                  type="text"
                  value={testIdentifier}
                  onChange={(e) => setTestIdentifier(e.target.value)}
                  placeholder="STU-2026-0412"
                  required
                  className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
                />
              </div>

              <button
                type="submit"
                disabled={testingProvider}
                className="w-full py-2.5 px-4 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {testingProvider ? 'Executing Server Check...' : 'Query External Provider'}
              </button>
            </form>

            {providerCheckResult && (
              <div
                className={`p-3.5 rounded-lg border text-xs space-y-2 ${
                  providerCheckResult.executed && providerCheckResult.httpStatus === 200
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>{providerCheckResult.providerName}</span>
                  <span className="font-mono text-[11px]">
                    {providerCheckResult.providerStatus}
                  </span>
                </div>
                <p className="leading-relaxed">{providerCheckResult.message}</p>
                <div className="text-[11px] font-mono space-y-0.5">
                  <div>Executed Live Call: {providerCheckResult.executed ? 'Yes' : 'No'}</div>
                  <div>
                    Consent Gate:{' '}
                    {providerCheckResult.consentVerified ? 'Verified' : 'Not verified / Pending'}
                  </div>
                  {providerCheckResult.httpStatus !== null && (
                    <div>HTTP Status: {providerCheckResult.httpStatus}</div>
                  )}
                </div>
                {providerCheckResult.externalPayloadSummary && (
                  <pre className="p-2.5 bg-white border border-[#E2E8F0] rounded text-[11px] font-mono text-[#142B49] overflow-x-auto">
                    {JSON.stringify(providerCheckResult.externalPayloadSummary, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================
          TAB 4: SECURITY, CONSENT & RETENTION
         ========================================= */}
      {activeTab === 'governance' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
              <KeyRound className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                RBAC, Secret Isolation & Consent Enforcement
              </h3>
            </div>

            <div className="p-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg space-y-1">
              <div className="font-semibold text-[#142B49]">
                Active Session: {session ? `${session.operatorName} (${session.role})` : 'Not authenticated'}
              </div>
              <div className="font-mono text-[11px] text-[#1E3A5F]">
                Permissions: {session ? session.permissions.join(', ') : 'None'}
              </div>
            </div>

            <div className="space-y-2.5 text-[#263445] leading-relaxed">
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <strong className="text-[#142B49]">1. Backend-Only API Credentials:</strong> External provider keys and tokens are read strictly on the Node.js server from <code className="font-mono">process.env</code> and never returned to the browser.
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <strong className="text-[#142B49]">2. HTTPS & Network Safeguards:</strong> Outbound REST API calls enforce HTTPS transport and block private, loopback, or metadata IP targets.
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <strong className="text-[#142B49]">3. Consent-First Identity Mapping:</strong> External records mapped to enrolled users with <code className="font-mono">PENDING</code> or <code className="font-mono">WITHDRAWN</code> consent are blocked from external verification queries.
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <strong className="text-[#142B49]">4. Zero Unauthorized Scraping:</strong> Public web face scraping and unknown public-person identification are disabled by architecture.
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4 text-xs h-fit">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Data Retention & Deletion Controls
              </h3>
            </div>

            <div>
              <label className="block font-medium text-[#263445] mb-1.5">
                Purge Records Older Than Retention Window
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[30, 90, 180, 365].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setPurgeDays(days)}
                    className={`py-2 font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                      purgeDays === days
                        ? 'bg-[#16A6A1] border-[#16A6A1] text-white'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#4A5B6E] hover:bg-[#EAF4FF]'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-start justify-between gap-4 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer">
              <div>
                <div className="font-semibold text-[#142B49]">
                  Also Purge Unconsented External Records
                </div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Removes any imported or external record lacking verified institutional consent.
                </div>
              </div>
              <input
                type="checkbox"
                checked={purgeUnconsented}
                onChange={(e) => setPurgeUnconsented(e.target.checked)}
                className="mt-1 accent-[#16A6A1]"
              />
            </label>

            <button
              type="button"
              onClick={handleRetentionPurge}
              disabled={purging}
              className="w-full py-2.5 px-4 font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {purging ? 'Executing Retention Purge...' : `Execute Retention Purge (${purgeDays}d)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
