import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Server,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ClipboardList,
  KeyRound,
} from 'lucide-react';
import {
  ActivityEvent,
  AuditLogEntry,
  OperatorRole,
  OperatorSession,
  SystemSettings,
} from '../types/identra';
import {
  DEMO_30DAY_TRENDS,
  DEMO_ENVIRONMENT_BREAKDOWN,
  DEMO_TODAY_TRENDS,
  DEMO_VALIDATION_METRICS,
  DEMO_WEEKLY_TRENDS,
} from '../data/demoSeed';
import {
  MaskComplianceChart,
  VerificationTrendChart,
} from '../components/AnalyticsCharts';
import {
  fetchSystemHealth,
  SystemHealthResponse,
  updateServerRateLimit,
} from '../services/visionApi';

/* ============================
   12. ANALYTICS & REPORTS
   ============================ */
export const AnalyticsReportsView: React.FC<{
  events: ActivityEvent[];
}> = ({ events }) => {
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | 'custom'>('7d');
  const [customStart, setCustomStart] = useState('2026-12-01');
  const [customEnd, setCustomEnd] = useState('2026-12-05');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'DEMO_DATASET' | 'LIVE_AI_ANALYSIS'>(
    'all'
  );

  const chartData =
    dateRange === 'today'
      ? DEMO_TODAY_TRENDS
      : dateRange === '30d'
      ? DEMO_30DAY_TRENDS
      : DEMO_WEEKLY_TRENDS;

  const filteredEvents = events.filter((e) => {
    const matchesSource = sourceFilter === 'all' ? true : e.source === sourceFilter;
    if (!matchesSource) return false;
    if (dateRange === 'custom') {
      const day = e.timestamp.slice(0, 10);
      return day >= customStart && day <= customEnd;
    }
    return true;
  });

  const exportCsv = () => {
    const headers = [
      'Timestamp',
      'Module',
      'Environment',
      'Subject',
      'User ID',
      'Mask Status',
      'Liveness',
      'Decision',
      'Confidence',
      'Latency (ms)',
      'Data Source',
      'Notes',
    ];
    const rows = filteredEvents.map((e) => [
      e.timestamp,
      e.module,
      e.environment,
      e.subjectLabel,
      e.userId || '',
      e.maskStatus,
      e.livenessStatus,
      e.decision,
      e.confidence !== null ? `${e.confidence}%` : 'N/A',
      e.processingTimeMs !== null ? `${e.processingTimeMs}` : 'N/A',
      e.source,
      e.notes,
    ]);
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
      '\n'
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `identra-analytics-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg">
            {[
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'custom', label: 'Custom Range' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDateRange(item.id as typeof dateRange)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  dateRange === item.id
                    ? 'bg-[#16A6A1] text-white'
                    : 'text-[#4A5B6E] hover:text-[#142B49]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {dateRange === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] font-mono focus:outline-none focus:border-[#16A6A1]"
              />
              <span className="text-[#64748B]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] font-mono focus:outline-none focus:border-[#16A6A1]"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Export CSV Report
        </button>
      </div>

      {/* Benchmark KPIs (Explicitly labeled Demo Evaluation until Python evals attach) */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-[#142B49] font-display">
            Biometric & Liveness Performance Metrics
          </h2>
          <span className="text-[11px] font-mono font-medium text-[#1E3A5F] bg-[#EAF4FF] border border-[#C7E0FA] px-2.5 py-1 rounded-md">
            Demo Benchmark (Pending live Python evaluation suite)
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">False Match Rate</div>
            <div className="text-lg font-bold text-[#0F766E] font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.falseMatchRatePct}%
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">Masked FNMR</div>
            <div className="text-lg font-bold text-[#142B49] font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.falseNonMatchRateMaskedPct}%
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">Unmasked FNMR</div>
            <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.falseNonMatchRateUnmaskedPct}%
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">Liveness APCER</div>
            <div className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.livenessApcerPct}%
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">Median Latency</div>
            <div className="text-lg font-bold text-[#142B49] font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.medianLatencyMs} ms
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">Manual Review Rate</div>
            <div className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.manualReviewRatePct}%
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <VerificationTrendChart
          data={chartData}
          title="Face Verification Trends"
          subtitle="Demo baseline verification outcomes across selected date range"
        />
        <MaskComplianceChart
          data={chartData}
          title="Mask Detection Statistics"
          subtitle="Demo baseline masked vs. unmasked volume"
        />
      </div>

      {/* Environment Performance Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#142B49] font-display">
            Environment-Wise Performance Breakdown
          </h3>
          <span className="text-[11px] font-mono text-[#64748B]">Demo Dataset</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                <th className="py-3 px-4">Environment</th>
                <th className="py-3 px-4 text-right">Sessions</th>
                <th className="py-3 px-4 text-right">Verified Rate</th>
                <th className="py-3 px-4 text-right">Mask Compliance</th>
                <th className="py-3 px-4 text-right">Manual Review Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
              {DEMO_ENVIRONMENT_BREAKDOWN.map((row) => (
                <tr key={row.environment} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-4 font-sans font-semibold text-[#142B49]">
                    {row.environment}
                  </td>
                  <td className="py-3 px-4 text-right text-[#263445]">{row.sessions}</td>
                  <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                    {row.verifiedPct}%
                  </td>
                  <td className="py-3 px-4 text-right text-[#0F766E] font-semibold">
                    {row.maskRatePct}%
                  </td>
                  <td className="py-3 px-4 text-right text-amber-700 font-semibold">
                    {row.reviewRatePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Session & Demo Event Log */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
          <h3 className="text-sm font-semibold text-[#142B49] font-display">
            Detailed Verification & Detection History
          </h3>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
          >
            <option value="all">All Sources</option>
            <option value="LIVE_AI_ANALYSIS">Live AI Analysis Only</option>
            <option value="DEMO_DATASET">Demo Dataset Only</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Decision</th>
                <th className="py-3 px-4 text-right">Latency</th>
                <th className="py-3 px-4">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredEvents.map((e) => (
                <tr key={e.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-4 font-mono text-[#64748B] tabular-nums">{e.timestamp}</td>
                  <td className="py-3 px-4 text-[#263445]">
                    {e.module} · {e.environment}
                  </td>
                  <td className="py-3 px-4 font-medium text-[#142B49]">{e.subjectLabel}</td>
                  <td className="py-3 px-4 font-semibold text-[#0F766E]">{e.decision}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#64748B]">
                    {e.processingTimeMs ? `${e.processingTimeMs} ms` : '—'}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#64748B]">{e.source}</td>
                </tr>
              ))}
              {filteredEvents.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    No records match the selected range or source filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================
   13. AUDIT LOGS
   ============================ */
export const AuditLogsView: React.FC<{
  logs: AuditLogEntry[];
}> = ({ logs }) => {
  const [filterText, setFilterText] = useState('');
  const filtered = logs.filter((l) => {
    const q = filterText.trim().toLowerCase();
    return (
      !q ||
      l.actor.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.resource.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-[#263445]">
          <ClipboardList className="w-4 h-4 text-[#142B49] shrink-0" />
          <span>
            <strong className="text-[#142B49]">Immutable Privacy & Security Trail:</strong> All RBAC sessions, enrollments, consent withdrawals, deletions, and verification decisions are logged without storing raw biometric data.
          </span>
        </div>
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Search actor, action, resource..."
          className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
        />
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor & Role</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Resource</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-4 font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#142B49]">{log.actor}</div>
                    <div className="text-[11px] text-[#64748B]">{log.actorRole}</div>
                  </td>
                  <td className="py-3 px-4 font-mono font-medium text-[#0F766E] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#263445] whitespace-nowrap">
                    {log.resource}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={
                        log.outcome === 'SUCCESS'
                          ? 'text-emerald-700 font-semibold'
                          : log.outcome === 'DENIED'
                          ? 'text-rose-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {log.outcome}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#4A5B6E]">{log.details}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    No audit records match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================
   14. SETTINGS (RBAC, FASTAPI, RETENTION, RATE LIMIT)
   ============================ */
export const SettingsView: React.FC<{
  settings: SystemSettings;
  session: OperatorSession | null;
  onUpdateSettings: (next: SystemSettings) => void;
  onSwitchSession: (operatorName: string, role: OperatorRole) => Promise<void>;
}> = ({ settings, session, onUpdateSettings, onSwitchSession }) => {
  const [operatorNameInput, setOperatorNameInput] = useState(
    session?.operatorName || 'Security Admin'
  );
  const [roleInput, setRoleInput] = useState<OperatorRole>(session?.role || 'Security Admin');
  const [testingHealth, setTestingHealth] = useState(false);
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [healthErr, setHealthErr] = useState<string | null>(null);
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  const handleTestHealth = async () => {
    setTestingHealth(true);
    setHealthErr(null);
    setHealth(null);
    try {
      const res = await fetchSystemHealth(settings);
      setHealth(res);
    } catch (err) {
      setHealthErr(err instanceof Error ? err.message : 'Backend connection failed.');
    } finally {
      setTestingHealth(false);
    }
  };

  const handleApplySession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionMsg(null);
    await onSwitchSession(operatorNameInput, roleInput);
    setSessionMsg(`Active RBAC session issued for ${operatorNameInput} (${roleInput}).`);
  };

  const handleRateLimitApply = async (val: number) => {
    onUpdateSettings({ ...settings, rateLimitPerMinute: val });
    if (session?.token) {
      await updateServerRateLimit(settings, session.token, val).catch(() => {});
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* RBAC Session & Backend Routing */}
      <div className="space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
            <KeyRound className="w-4 h-4 text-[#16A6A1]" />
            <h2 className="text-sm font-semibold text-[#142B49] font-display">
              Role-Based Access Control (RBAC) Session
            </h2>
          </div>

          <form onSubmit={handleApplySession} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#263445] mb-1">Operator Name</label>
                <input
                  type="text"
                  value={operatorNameInput}
                  onChange={(e) => setOperatorNameInput(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#263445] mb-1">Assigned Role</label>
                <select
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value as OperatorRole)}
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
                >
                  <option value="Security Admin">Security Admin</option>
                  <option value="Compliance Auditor">Compliance Auditor</option>
                  <option value="Campus Coordinator">Campus Coordinator</option>
                  <option value="Clinical Supervisor">Clinical Supervisor</option>
                  <option value="Operator">Operator</option>
                </select>
              </div>
            </div>

            {session && (
              <div className="p-3 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg text-[11px] font-mono text-[#1E3A5F]">
                Active Permissions: {session.permissions.join(', ')} (In-memory HMAC Bearer Token)
              </div>
            )}

            <button
              type="submit"
              className="px-4 py-2 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Issue / Switch RBAC Session
            </button>
            {sessionMsg && (
              <div className="text-emerald-700 font-medium text-[11px]">{sessionMsg}</div>
            )}
          </form>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
            <Server className="w-4 h-4 text-[#16A6A1]" />
            <h2 className="text-sm font-semibold text-[#142B49] font-display">
              Python FastAPI & Vision Gateway Configuration
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, engineMode: 'builtin-gateway' })}
              className={`p-3.5 text-left rounded-lg border transition-colors cursor-pointer ${
                settings.engineMode === 'builtin-gateway'
                  ? 'bg-[#EAF4FF] border-[#16A6A1] text-[#142B49]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#4A5B6E] hover:bg-white'
              }`}
            >
              <div className="font-semibold">Built-in Vision Gateway</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">Live Express + AES-256 Vault</div>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, engineMode: 'python-fastapi' })}
              className={`p-3.5 text-left rounded-lg border transition-colors cursor-pointer ${
                settings.engineMode === 'python-fastapi'
                  ? 'bg-[#EAF4FF] border-[#16A6A1] text-[#142B49]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#4A5B6E] hover:bg-white'
              }`}
            >
              <div className="font-semibold">Python FastAPI + OpenCV</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                RetinaFace / ArcFace / SQLite
              </div>
            </button>
          </div>

          {settings.engineMode === 'python-fastapi' && (
            <div className="text-xs">
              <label className="block font-medium text-[#263445] mb-1">FastAPI Base URL</label>
              <input
                type="url"
                value={settings.fastApiBaseUrl}
                onChange={(e) => onUpdateSettings({ ...settings, fastApiBaseUrl: e.target.value })}
                className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleTestHealth}
            disabled={testingHealth}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#142B49] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {testingHealth && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#16A6A1]" />}
            Verify Backend Health
          </button>

          {health && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {health.service} Online
              </div>
              <div className="text-[11px] font-mono text-emerald-800">
                Vault: {health.vaultEncryption} ({health.vaultedTemplatesCount} templates) · Rate limit: {health.rateLimiter.limitPerMinute}/min
              </div>
            </div>
          )}

          {healthErr && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{healthErr}</span>
            </div>
          )}
        </div>
      </div>

      {/* Data Retention, Rate Limiting & FastAPI Structure */}
      <div className="space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-[#142B49] font-display">
              Data Retention, Rate Limiting & Privacy Controls
            </h2>
          </div>

          <div>
            <label className="block font-medium text-[#263445] mb-1.5">
              Audit & Verification Log Retention
            </label>
            <div className="grid grid-cols-4 gap-2">
              {([30, 90, 180, 365] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, retentionDays: days })}
                  className={`py-2 font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                    settings.retentionDays === days
                      ? 'bg-[#16A6A1] border-[#16A6A1] text-white'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#4A5B6E] hover:bg-[#EAF4FF]'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="font-medium text-[#263445]">API Rate Limit (per IP / min)</span>
              <span className="font-mono font-semibold text-[#0F766E] tabular-nums">
                {settings.rateLimitPerMinute} req/min
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={240}
              step={15}
              value={settings.rateLimitPerMinute}
              onChange={(e) => handleRateLimitApply(Number(e.target.value))}
              className="w-full accent-[#16A6A1]"
            />
          </div>

          <label className="flex items-start justify-between gap-4 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer">
            <div>
              <div className="font-semibold text-[#142B49]">
                Require Explicit Enrollment Consent
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                Blocks biometric template encryption unless consent is explicitly granted.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.requireExplicitConsent}
              onChange={(e) =>
                onUpdateSettings({ ...settings, requireExplicitConsent: e.target.checked })
              }
              className="mt-1 accent-[#16A6A1]"
            />
          </label>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#142B49] font-display">
            Modular Python FastAPI Architecture (backend/)
          </h3>
          <p className="text-xs text-[#4A5B6E] leading-relaxed">
            Matching Python FastAPI service layout included in the workspace for RetinaFace, ArcFace, MobileNet/EfficientNet, PAD Liveness, and SQLite/PostgreSQL:
          </p>
          <pre className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg font-mono text-[11px] text-[#142B49] overflow-x-auto leading-relaxed">
{`backend/
  main.py
  routes/{auth,users,detection,verification,attendance,analytics}.py
  services/{adaptive_engine,quality_assessment}.py
  database/{connection,models}.py
  security/{encryption,permissions}.py`}
          </pre>
        </div>
      </div>
    </div>
  );
};
