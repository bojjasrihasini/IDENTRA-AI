import React, { useEffect, useState } from 'react';
import {
  Users,
  ScanFace,
  UserCheck,
  UserX,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Fingerprint,
  Activity,
  Database,
  ArrowRight,
  Server,
} from 'lucide-react';
import {
  ActivityEvent,
  EnrolledUser,
  EnvironmentType,
  NavModule,
  SystemSettings,
} from '../types/identra';
import {
  DEMO_ENVIRONMENT_BREAKDOWN,
  DEMO_VALIDATION_METRICS,
  DEMO_WEEKLY_TRENDS,
} from '../data/demoSeed';
import {
  MaskComplianceChart,
  VerificationTrendChart,
} from '../components/AnalyticsCharts';
import { fetchSystemHealth, SystemHealthResponse } from '../services/visionApi';

interface DashboardViewProps {
  users: EnrolledUser[];
  events: ActivityEvent[];
  settings: SystemSettings;
  liveCounts: {
    sessions: number;
    verified: number;
    unverified: number;
    maskDetected: number;
    noMaskDetected: number;
    manualReview: number;
    livenessLive: number;
    livenessFlagged: number;
  };
  onNavigate: (module: NavModule) => void;
}

const DEMO_BASELINE = {
  sessions: 1938,
  verified: 1374,
  unverified: 96,
  maskDetected: 933,
  noMaskDetected: 537,
  manualReview: 105,
  livenessLive: 1456,
  livenessFlagged: 18,
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  users,
  events,
  settings,
  liveCounts,
  onNavigate,
}) => {
  const [envFilter, setEnvFilter] = useState<EnvironmentType | 'all'>('all');
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchSystemHealth(settings)
      .then((res) => {
        if (active) {
          setHealth(res);
          setHealthError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setHealthError(err instanceof Error ? err.message : 'Health check failed');
        }
      });
    return () => {
      active = false;
    };
  }, [settings]);

  const consentedUsers = users.filter((u) => u.consentStatus === 'CONSENTED').length;
  const totalSessions = DEMO_BASELINE.sessions + liveCounts.sessions;
  const totalVerified = DEMO_BASELINE.verified + liveCounts.verified;
  const totalUnverified = DEMO_BASELINE.unverified + liveCounts.unverified;
  const totalMaskDetected = DEMO_BASELINE.maskDetected + liveCounts.maskDetected;
  const totalNoMask = DEMO_BASELINE.noMaskDetected + liveCounts.noMaskDetected;
  const totalManualReview = DEMO_BASELINE.manualReview + liveCounts.manualReview;
  const totalLivenessLive = DEMO_BASELINE.livenessLive + liveCounts.livenessLive;
  const totalLivenessFlagged = DEMO_BASELINE.livenessFlagged + liveCounts.livenessFlagged;

  const filteredEvents = events.filter((e) =>
    envFilter === 'all' ? true : e.environment === envFilter
  );

  const filteredEnvStats = DEMO_ENVIRONMENT_BREAKDOWN.filter((item) =>
    envFilter === 'all' ? true : item.environment.toLowerCase() === envFilter
  );

  const kpis = [
    {
      label: 'Total Enrolled Users',
      value: users.length,
      detail: `${consentedUsers} consented · ${users.filter((u) => u.hasTemplate).length} AES vaulted`,
      icon: Users,
      tone: 'text-[#142B49] bg-[#EAF4FF] border-[#C7E0FA]',
    },
    {
      label: 'Verification Sessions',
      value: totalSessions.toLocaleString(),
      detail:
        liveCounts.sessions > 0
          ? `${DEMO_BASELINE.sessions.toLocaleString()} demo + ${liveCounts.sessions} live`
          : 'Demo baseline dataset',
      icon: ScanFace,
      tone: 'text-[#0F766E] bg-[#ECFDF5] border-[#A7F3D0]',
    },
    {
      label: 'Successful Verifications',
      value: totalVerified.toLocaleString(),
      detail: 'Consented templates only',
      icon: UserCheck,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Unverified Attempts',
      value: totalUnverified.toLocaleString(),
      detail: 'No automated lockout',
      icon: UserX,
      tone: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    {
      label: 'Mask Detected',
      value: totalMaskDetected.toLocaleString(),
      detail: 'Proper & partial mask checks',
      icon: ShieldCheck,
      tone: 'text-[#0F766E] bg-[#EAF4FF] border-[#C7E0FA]',
    },
    {
      label: 'No Mask Detected',
      value: totalNoMask.toLocaleString(),
      detail: 'Unmasked captures',
      icon: ShieldAlert,
      tone: 'text-[#4A5B6E] bg-[#F1F5F9] border-[#E2E8F0]',
    },
    {
      label: 'Manual Review Required',
      value: totalManualReview.toLocaleString(),
      detail: 'Routed to human operators',
      icon: AlertTriangle,
      tone: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: 'Liveness Check Results',
      value: `${totalLivenessLive.toLocaleString()} Live`,
      detail: `${totalLivenessFlagged} presentation warnings`,
      icon: Fingerprint,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Demo vs Live Data Provenance + Environment Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl">
        <div className="flex items-center gap-3 min-w-0">
          <Database className="w-4 h-4 text-[#142B49] shrink-0" />
          <p className="text-xs text-[#263445] leading-relaxed">
            <strong className="text-[#142B49]">Demo vs. Live Telemetry:</strong>{' '}
            Historical baselines are labeled{' '}
            <span className="font-semibold">Demo Dataset</span> until connected to production Python FastAPI services. Live AI scans append in real time labeled{' '}
            <span className="text-[#0F766E] font-semibold">Live AI</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value as EnvironmentType | 'all')}
            aria-label="Filter dashboard by environment"
            className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
          >
            <option value="all">All Environments</option>
            <option value="college">College</option>
            <option value="office">Office</option>
            <option value="hospital">Hospital</option>
            <option value="security">Security</option>
          </select>
          <button
            type="button"
            onClick={() => onNavigate('face-verification')}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Adaptive Verify
          </button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] hover:shadow-[0_4px_12px_rgba(20,43,73,0.08)] transition-shadow p-5 flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
                <p className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1.5">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">{kpi.detail}</p>
              </div>
              <div className={`p-2.5 rounded-lg border ${kpi.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Weekly Trends & Mask Detection Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <VerificationTrendChart
          data={DEMO_WEEKLY_TRENDS}
          title="Weekly Verification Trends"
          subtitle="Verified, Review Required, and Not Verified trajectories · Demo Dataset"
        />
        <MaskComplianceChart
          data={DEMO_WEEKLY_TRENDS}
          title="Mask Detection Analytics"
          subtitle="7-day masked vs. unmasked compliance volume · Demo Dataset"
        />
      </div>

      {/* Verification Performance + Environment Stats + System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Verification Performance */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Verification Performance
            </h3>
            <span className="text-[11px] font-mono text-[#64748B]">Demo Benchmark</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[11px] text-[#64748B]">False Match Rate</div>
              <div className="text-base font-bold text-[#0F766E] font-mono tabular-nums mt-0.5">
                {DEMO_VALIDATION_METRICS.falseMatchRatePct}%
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[11px] text-[#64748B]">Masked FNMR</div>
              <div className="text-base font-bold text-[#142B49] font-mono tabular-nums mt-0.5">
                {DEMO_VALIDATION_METRICS.falseNonMatchRateMaskedPct}%
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[11px] text-[#64748B]">Median Latency</div>
              <div className="text-base font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                {DEMO_VALIDATION_METRICS.medianLatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[11px] text-[#64748B]">Manual Review Rate</div>
              <div className="text-base font-bold text-amber-700 font-mono tabular-nums mt-0.5">
                {DEMO_VALIDATION_METRICS.manualReviewRatePct}%
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('adaptive-engine')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A6A1] hover:text-[#128985] cursor-pointer"
          >
            Inspect Adaptive Calibration
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Environment-Wise Statistics */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Environment-Wise Statistics
            </h3>
            <span className="text-[11px] font-mono text-[#64748B]">Demo Dataset</span>
          </div>
          <div className="space-y-2.5">
            {filteredEnvStats.map((env) => (
              <div
                key={env.environment}
                className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold text-[#263445]">{env.environment}</div>
                  <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    {env.sessions} sessions · Mask {env.maskRatePct}%
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-emerald-700 font-semibold">{env.verifiedPct}%</div>
                  <div className="text-[11px] text-amber-700">{env.reviewRatePct}% review</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* System Health Status */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                System Health Status
              </h3>
            </div>
            <Activity className="w-4 h-4 text-[#64748B]" />
          </div>

          {healthError ? (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {healthError}
            </div>
          ) : health ? (
            <div className="space-y-2.5 text-xs">
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex justify-between">
                <span className="text-[#64748B]">Vision Engine</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {health.apiConfigured ? 'Ready' : 'Key Required'}
                </span>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex justify-between">
                <span className="text-[#64748B]">Biometric Vault</span>
                <span className="font-mono font-semibold text-[#142B49]">
                  {health.vaultEncryption} ({health.vaultedTemplatesCount})
                </span>
              </div>
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex justify-between">
                <span className="text-[#64748B]">Rate Limiter</span>
                <span className="font-mono font-semibold text-[#263445] tabular-nums">
                  {health.rateLimiter.limitPerMinute} req/min
                </span>
              </div>
              <div className="text-[11px] text-[#64748B] leading-relaxed">
                {health.architecture}
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#64748B] py-6">Checking backend health...</div>
          )}
        </div>
      </div>

      {/* Recent Verification Activity */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-sm font-semibold text-[#142B49] font-display">
              Recent Verification Activity
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Real-time pipeline events separated from demo baseline records
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analytics-reports')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A6A1] hover:text-[#128985] cursor-pointer"
          >
            Open Analytics & Reports
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Module · Env</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Mask</th>
                <th className="py-3 px-4">Liveness</th>
                <th className="py-3 px-4">Decision</th>
                <th className="py-3 px-4 text-right">Score / Time</th>
                <th className="py-3 px-4">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-xs">
              {filteredEvents.slice(0, 8).map((evt) => (
                <tr key={evt.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-4 font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                    {evt.timestamp}
                  </td>
                  <td className="py-3 px-4 text-[#263445] whitespace-nowrap">
                    {evt.module} <span className="text-[#64748B]">· {evt.environment}</span>
                  </td>
                  <td className="py-3 px-4 text-[#142B49] font-medium">
                    <div>{evt.subjectLabel}</div>
                    {evt.userId && (
                      <div className="text-[11px] font-mono text-[#64748B]">{evt.userId}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#4A5B6E]">{evt.maskStatus}</td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#4A5B6E]">
                    {evt.livenessStatus}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={
                        evt.decision === 'VERIFIED' || evt.decision === 'MANUAL APPROVED'
                          ? 'text-emerald-700 font-semibold'
                          : evt.decision === 'REVIEW REQUIRED' || evt.decision === 'RETRY'
                          ? 'text-amber-700 font-semibold'
                          : evt.decision === 'NOT VERIFIED'
                          ? 'text-rose-700 font-semibold'
                          : 'text-[#64748B]'
                      }
                    >
                      {evt.decision}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#263445] whitespace-nowrap">
                    {evt.confidence !== null ? `${evt.confidence.toFixed(1)}%` : '—'}
                    {evt.processingTimeMs ? ` · ${evt.processingTimeMs}ms` : ''}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                    <span
                      className={
                        evt.source === 'LIVE_AI_ANALYSIS'
                          ? 'text-[#0F766E] font-semibold'
                          : evt.source === 'MANUAL_REVIEW'
                          ? 'text-amber-700 font-medium'
                          : 'text-[#64748B]'
                      }
                    >
                      {evt.source === 'LIVE_AI_ANALYSIS'
                        ? 'Live AI'
                        : evt.source === 'MANUAL_REVIEW'
                        ? 'Manual'
                        : 'Demo Dataset'}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredEvents.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#64748B]">
                    No activity events recorded for this environment filter.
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
