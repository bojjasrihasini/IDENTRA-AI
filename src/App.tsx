/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ScanFace,
  ShieldCheck,
  UserCheck,
  Cpu,
  Fingerprint,
  UserPlus,
  GraduationCap,
  Building2,
  Stethoscope,
  ShieldAlert,
  BarChart3,
  ClipboardList,
  Settings as SettingsIcon,
  Database,
  Menu,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ActivityEvent,
  AttendanceRecord,
  AuditLogEntry,
  EnrolledUser,
  NavModule,
  OperatorRole,
  OperatorSession,
  SecurityAlert,
  SystemSettings,
} from './types/identra';
import {
  DEMO_ATTENDANCE,
  DEMO_AUDIT_LOGS,
  DEMO_EVENTS,
  DEMO_SECURITY_ALERTS,
  DEMO_USERS,
  INITIAL_SETTINGS,
} from './data/demoSeed';
import {
  appendServerAuditLog,
  createOperatorSession,
  fetchAuditLogs,
  fetchEnrolledUsers,
} from './services/visionApi';
import { DashboardView } from './views/DashboardView';
import { FaceDetectionView, MaskDetectionView } from './views/DetectionModulesView';
import { AdaptiveVerificationView } from './views/AdaptiveVerificationView';
import {
  AdaptiveEngineView,
  LivenessDetectionView,
} from './views/LivenessAndAdaptiveView';
import { UserEnrollmentView } from './views/UserEnrollmentView';
import {
  CollegeManagementView,
  HospitalManagementView,
  OfficeManagementView,
  SecurityCenterView,
} from './views/EnvironmentManagementView';
import {
  AnalyticsReportsView,
  AuditLogsView,
  SettingsView,
} from './views/GovernanceAndAnalyticsView';
import { ExternalIntelligenceView } from './views/ExternalIntelligenceView';

interface NavItem {
  id: NavModule;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    subtitle: 'Operational overview, trends, and system health',
    icon: LayoutDashboard,
  },
  {
    id: 'face-detection',
    label: 'Face Detection',
    subtitle: 'Multi-face localization, quality, blur, lighting, and pose assessment',
    icon: ScanFace,
  },
  {
    id: 'mask-detection',
    label: 'Mask Detection',
    subtitle: '4-class mask wearing compliance and analytics',
    icon: ShieldCheck,
  },
  {
    id: 'face-verification',
    label: 'Face Verification',
    subtitle: '8-step adaptive verification workflow for consenting users',
    icon: UserCheck,
  },
  {
    id: 'adaptive-engine',
    label: 'Adaptive Engine',
    subtitle: 'Calibrated confidence fusion and threshold workbench',
    icon: Cpu,
  },
  {
    id: 'liveness-detection',
    label: 'Liveness Detection',
    subtitle: 'Randomized challenge and presentation attack detection',
    icon: Fingerprint,
  },
  {
    id: 'user-enrollment',
    label: 'User Enrollment',
    subtitle: 'Consent management and encrypted biometric template vault',
    icon: UserPlus,
  },
  {
    id: 'college-management',
    label: 'College Management',
    subtitle: 'Student verification, daily/monthly attendance, and department analytics',
    icon: GraduationCap,
  },
  {
    id: 'office-management',
    label: 'Office Management',
    subtitle: 'Employee verification, shift attendance, and department reports',
    icon: Building2,
  },
  {
    id: 'hospital-management',
    label: 'Hospital Management',
    subtitle: 'Clinical staff verification, role-based zones, and shift logs',
    icon: Stethoscope,
  },
  {
    id: 'security-center',
    label: 'Security Center',
    subtitle: 'Authorized visitor screening, alerts, and manual officer approvals',
    icon: ShieldAlert,
  },
  {
    id: 'external-intelligence',
    label: 'External Identity Intelligence',
    subtitle: 'Authorized institutional databases, CSV/Excel import, and external verification providers',
    icon: Database,
  },
  {
    id: 'analytics-reports',
    label: 'Analytics & Reports',
    subtitle: 'FMR/FNMR evaluation benchmarks, trends, and CSV export',
    icon: BarChart3,
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    subtitle: 'Tamper-evident privacy, consent, and access audit history',
    icon: ClipboardList,
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'RBAC sessions, Python FastAPI routing, retention, and rate limiting',
    icon: SettingsIcon,
  },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<NavModule>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<SystemSettings>(INITIAL_SETTINGS);
  const [session, setSession] = useState<OperatorSession | null>(null);
  const [users, setUsers] = useState<EnrolledUser[]>(DEMO_USERS);
  const [events, setEvents] = useState<ActivityEvent[]>(DEMO_EVENTS);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(DEMO_ATTENDANCE);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlert[]>(DEMO_SECURITY_ALERTS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(DEMO_AUDIT_LOGS);

  const [liveCounts, setLiveCounts] = useState({
    sessions: 0,
    verified: 0,
    unverified: 0,
    maskDetected: 0,
    noMaskDetected: 0,
    manualReview: 0,
    livenessLive: 0,
    livenessFlagged: 0,
  });

  const refreshUsers = useCallback(async () => {
    try {
      const remoteUsers = await fetchEnrolledUsers(settings);
      setUsers(remoteUsers);
    } catch {
      // Fallback preserves current client state if external FastAPI endpoint is unreachable
    }
  }, [settings]);

  const refreshAuditLogs = useCallback(async () => {
    try {
      const remoteLogs = await fetchAuditLogs(settings);
      setAuditLogs(remoteLogs);
    } catch {
      // Fallback preserves local logs
    }
  }, [settings]);

  const handleSwitchSession = useCallback(
    async (operatorName: string, role: OperatorRole) => {
      try {
        const nextSession = await createOperatorSession(settings, operatorName, role);
        setSession(nextSession);
        await refreshAuditLogs();
      } catch {
        // Ignore if external server is offline
      }
    },
    [settings, refreshAuditLogs]
  );

  useEffect(() => {
    refreshUsers();
    refreshAuditLogs();
    handleSwitchSession('Security Admin', 'Security Admin');
  }, [refreshUsers, refreshAuditLogs, handleSwitchSession]);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeModule) ?? NAV_ITEMS[0];

  const handleNavigate = (module: NavModule) => {
    setActiveModule(module);
    setMobileMenuOpen(false);
  };

  const handleRecordEvent = (
    event: ActivityEvent,
    deltas?: {
      sessions?: number;
      verified?: number;
      unverified?: number;
      maskDetected?: number;
      noMaskDetected?: number;
      manualReview?: number;
      livenessLive?: number;
      livenessFlagged?: number;
    }
  ) => {
    setEvents((prev) => [event, ...prev]);

    if (deltas) {
      setLiveCounts((prev) => ({
        sessions: prev.sessions + (deltas.sessions ?? 0),
        verified: prev.verified + (deltas.verified ?? 0),
        unverified: prev.unverified + (deltas.unverified ?? 0),
        maskDetected: prev.maskDetected + (deltas.maskDetected ?? 0),
        noMaskDetected: prev.noMaskDetected + (deltas.noMaskDetected ?? 0),
        manualReview: prev.manualReview + (deltas.manualReview ?? 0),
        livenessLive: prev.livenessLive + (deltas.livenessLive ?? 0),
        livenessFlagged: prev.livenessFlagged + (deltas.livenessFlagged ?? 0),
      }));
    }

    if (
      event.module === 'Face Verification' &&
      (event.decision === 'NOT VERIFIED' || event.decision === 'REVIEW REQUIRED')
    ) {
      setSecurityAlerts((prev) => [
        {
          id: `sec-${Date.now()}`,
          timestamp: event.timestamp,
          gateLocation: 'Adaptive Verification Terminal',
          alertType:
            event.livenessStatus === 'SPOOF_SUSPECTED'
              ? 'SPOOF_WARNING'
              : event.decision === 'NOT VERIFIED'
              ? 'UNVERIFIED_ATTEMPT'
              : 'REVIEW_REQUIRED',
          subjectNote: event.notes,
          aiConfidence: event.confidence ?? 0,
          livenessStatus: event.livenessStatus === 'N/A' ? 'UNCERTAIN' : event.livenessStatus,
          decision: 'PENDING_REVIEW',
          source: 'LIVE_AI_ANALYSIS',
        },
        ...prev,
      ]);
    }
    refreshAuditLogs();
  };

  const handleUserVerified = (userId: string) => {
    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setUsers((prev) =>
      prev.map((u) => (u.userId === userId ? { ...u, lastVerifiedAt: timestamp } : u))
    );

    const matched = users.find((u) => u.userId === userId);
    if (
      matched &&
      (matched.environment === 'college' ||
        matched.environment === 'office' ||
        matched.environment === 'hospital')
    ) {
      setAttendance((prev) => [
        {
          id: `att-${Date.now()}`,
          userId: matched.userId,
          name: matched.name,
          departmentOrCourse: matched.department,
          shiftOrSession:
            matched.environment === 'hospital' ? 'Clinical Shift Check-In' : 'Verified Entry',
          environment: matched.environment as 'college' | 'office' | 'hospital',
          date: timestamp.slice(0, 10),
          checkInTime: timestamp.slice(11, 16),
          maskStatus: 'MASK PROPERLY WORN',
          decision: 'VERIFIED',
          confidence: 91.5,
          source: 'LIVE_AI_ANALYSIS',
        },
        ...prev,
      ]);
    }
  };

  const handleLogAttendance = (record: AttendanceRecord) => {
    setAttendance((prev) => [record, ...prev]);
  };

  const handleCorrectAttendance = (id: string, nextDecision: AttendanceRecord['decision']) => {
    setAttendance((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              decision: nextDecision,
              correctedBy: session?.operatorName || 'Campus Coordinator',
            }
          : r
      )
    );
  };

  const handleResolveAlert = async (
    alertId: string,
    decision: 'MANUALLY_APPROVED' | 'ALTERNATIVE_ID_VERIFIED' | 'ACCESS_HELD_BY_OFFICER'
  ) => {
    const reviewedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const actor = session?.operatorName || 'Security Officer';
    setSecurityAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? { ...a, decision, reviewedBy: actor, reviewedAt }
          : a
      )
    );
    if (session?.token) {
      await appendServerAuditLog(settings, session.token, {
        action: `SECURITY_${decision}`,
        resource: `Alert ${alertId}`,
        outcome: decision === 'ACCESS_HELD_BY_OFFICER' ? 'FLAGGED' : 'SUCCESS',
        details: `Operator ${actor} resolved security alert via ${decision}`,
      }).catch(() => {});
      await refreshAuditLogs();
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#142B49] text-white border-r border-[#0F223A]">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#16A6A1]/20 border border-[#16A6A1]/50 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-5 h-5 text-[#2DD4BF]"
              aria-hidden="true"
            >
              <path
                d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="12" cy="11" r="3.2" stroke="currentColor" strokeWidth="1.8" />
              <path
                d="M8.5 16.5c.9-1.2 2.1-1.8 3.5-1.8s2.6.6 3.5 1.8"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white font-display whitespace-nowrap">
              IDENTRA AI
            </div>
            <div className="text-[11px] text-[#B8CDE4] whitespace-nowrap">
              Smart Vision. Secure Identity.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-[#CBD8E8] hover:text-white rounded-md cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 14-Module Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left ${
                isActive
                  ? 'bg-[#16A6A1] text-white shadow-sm'
                  : 'text-[#CBD8E8] hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#8EB0D4]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quiet Role & Safeguard Footer */}
      <div className="px-5 py-4 border-t border-white/10 text-[11px] bg-[#10243E]">
        <div className="text-white font-medium truncate">
          {session ? `${session.operatorName} · ${session.role}` : 'Initializing RBAC...'}
        </div>
        <div className="mt-0.5 text-[#9BB7D6]">AES-256-GCM Protected Vault</div>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F9FC] text-[#263445] flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#142B49]/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-[272px] max-w-[85vw] h-full z-10 shadow-xl">
              {sidebarContent}
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Header */}
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-8 py-4 flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-1 text-[#263445] hover:bg-[#F1F5F9] bg-white border border-[#E2E8F0] rounded-lg cursor-pointer"
                aria-label="Open navigation menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-[#142B49] font-display truncate">
                  {currentNav.label}
                </h1>
                <p className="text-xs text-[#64748B] truncate hidden sm:block">
                  {currentNav.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate('face-verification')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Verify Identity
              </button>
            </div>
          </header>

          {/* Module Content */}
          <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                {activeModule === 'dashboard' && (
                  <DashboardView
                    users={users}
                    events={events}
                    settings={settings}
                    liveCounts={liveCounts}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeModule === 'face-detection' && (
                  <FaceDetectionView
                    settings={settings}
                    onRecordEvent={handleRecordEvent}
                  />
                )}

                {activeModule === 'mask-detection' && (
                  <MaskDetectionView
                    settings={settings}
                    onRecordEvent={handleRecordEvent}
                  />
                )}

                {activeModule === 'face-verification' && (
                  <AdaptiveVerificationView
                    settings={settings}
                    users={users}
                    onRecordEvent={handleRecordEvent}
                    onUserVerified={handleUserVerified}
                  />
                )}

                {activeModule === 'adaptive-engine' && (
                  <AdaptiveEngineView
                    settings={settings}
                    onUpdateThresholds={(thresholds) =>
                      setSettings((prev) => ({ ...prev, thresholds }))
                    }
                  />
                )}

                {activeModule === 'liveness-detection' && (
                  <LivenessDetectionView
                    settings={settings}
                    onRecordEvent={handleRecordEvent}
                  />
                )}

                {activeModule === 'user-enrollment' && (
                  <UserEnrollmentView
                    settings={settings}
                    session={session}
                    users={users}
                    onRefreshUsers={refreshUsers}
                    onRefreshAuditLogs={refreshAuditLogs}
                  />
                )}

                {activeModule === 'college-management' && (
                  <CollegeManagementView
                    users={users}
                    attendance={attendance}
                    onLogAttendance={handleLogAttendance}
                    onCorrectAttendance={handleCorrectAttendance}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeModule === 'office-management' && (
                  <OfficeManagementView
                    users={users}
                    attendance={attendance}
                    events={events}
                    onLogAttendance={handleLogAttendance}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeModule === 'hospital-management' && (
                  <HospitalManagementView
                    users={users}
                    attendance={attendance}
                    onLogAttendance={handleLogAttendance}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeModule === 'security-center' && (
                  <SecurityCenterView
                    users={users}
                    alerts={securityAlerts}
                    onResolveAlert={handleResolveAlert}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeModule === 'external-intelligence' && (
                  <ExternalIntelligenceView
                    settings={settings}
                    session={session}
                    users={users}
                    onRefreshAuditLogs={refreshAuditLogs}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeModule === 'analytics-reports' && (
                  <AnalyticsReportsView events={events} />
                )}

                {activeModule === 'audit-logs' && (
                  <AuditLogsView logs={auditLogs} />
                )}

                {activeModule === 'settings' && (
                  <SettingsView
                    settings={settings}
                    session={session}
                    onUpdateSettings={setSettings}
                    onSwitchSession={handleSwitchSession}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
