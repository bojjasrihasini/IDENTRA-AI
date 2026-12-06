import React, { useState } from 'react';
import {
  UserCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Shield,
  Clock,
} from 'lucide-react';
import {
  ActivityEvent,
  AdaptiveVerificationResult,
  EnrolledUser,
  SystemSettings,
} from '../types/identra';
import { runAdaptiveVerification } from '../services/visionApi';
import { OverlayBox, VisionViewport } from '../components/VisionViewport';

interface AdaptiveVerificationViewProps {
  settings: SystemSettings;
  users: EnrolledUser[];
  onRecordEvent: (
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
  ) => void;
  onUserVerified: (userId: string) => void;
}

export const AdaptiveVerificationView: React.FC<AdaptiveVerificationViewProps> = ({
  settings,
  users,
  onRecordEvent,
  onUserVerified,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdaptiveVerificationResult | null>(null);
  const [manualUserId, setManualUserId] = useState('');
  const [manualMethod, setManualMethod] = useState('Physical Institutional ID + Badge');
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);

  const consentedVaultedUsers = users.filter(
    (u) => u.consentStatus === 'CONSENTED' && u.hasTemplate
  );

  const handleAnalyze = async (imageBase64: string, mimeType: string) => {
    setIsAnalyzing(true);
    setError(null);
    setManualSuccess(null);
    try {
      const res = await runAdaptiveVerification(
        settings,
        imageBase64,
        mimeType,
        selectedUserId || undefined
      );
      setResult(res);

      if (res.decision === 'VERIFIED' && res.matchedUserId) {
        onUserVerified(res.matchedUserId);
      }

      onRecordEvent(
        {
          id: `evt-ver-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          module: 'Face Verification',
          environment: res.matchedEnvironment || 'security',
          subjectLabel: res.matchedName || 'Unmatched / Review Subject',
          userId: res.matchedUserId || undefined,
          maskStatus: res.breakdown.maskStatus,
          livenessStatus: res.breakdown.livenessStatus,
          decision: res.decision,
          confidence: res.breakdown.calibratedEvidenceScore,
          processingTimeMs: res.processingTimeMs,
          source: 'LIVE_AI_ANALYSIS',
          notes: res.reason,
        },
        {
          sessions: 1,
          verified: res.decision === 'VERIFIED' ? 1 : 0,
          unverified: res.decision === 'NOT VERIFIED' ? 1 : 0,
          manualReview: res.decision === 'REVIEW REQUIRED' ? 1 : 0,
          maskDetected:
            res.breakdown.maskStatus === 'MASK PROPERLY WORN' ||
            res.breakdown.maskStatus === 'MASK PARTIALLY WORN'
              ? 1
              : 0,
          noMaskDetected: res.breakdown.maskStatus === 'NO MASK' ? 1 : 0,
          livenessLive: res.breakdown.livenessStatus === 'LIVE' ? 1 : 0,
          livenessFlagged: res.breakdown.livenessStatus !== 'LIVE' ? 1 : 0,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Adaptive verification failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAlternativeApprove = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen =
      consentedVaultedUsers.find((u) => u.userId === manualUserId) ||
      users.find((u) => u.userId === manualUserId);
    if (!chosen) return;
    onUserVerified(chosen.userId);
    onRecordEvent(
      {
        id: `evt-alt-${Date.now()}`,
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        module: 'Face Verification',
        environment: chosen.environment,
        subjectLabel: chosen.name,
        userId: chosen.userId,
        maskStatus: result?.breakdown.maskStatus || 'UNCERTAIN',
        livenessStatus: result?.breakdown.livenessStatus || 'N/A',
        decision: 'MANUAL APPROVED',
        confidence: null,
        processingTimeMs: null,
        source: 'MANUAL_REVIEW',
        notes: `Alternative verification completed via ${manualMethod}`,
      },
      { verified: 1 }
    );
    setManualSuccess(`Alternative verification approved for ${chosen.name} (${chosen.userId}).`);
  };

  const overlays: OverlayBox[] =
    result && result.box
      ? [
          {
            id: 'adaptive-probe',
            box: result.box,
            label: result.matchedName
              ? `${result.decision}: ${result.matchedName}`
              : result.decision,
            sublabel: `${result.breakdown.calibratedEvidenceScore.toFixed(0)}%`,
            tone:
              result.decision === 'VERIFIED'
                ? 'emerald'
                : result.decision === 'NOT VERIFIED'
                ? 'rose'
                : 'amber',
          },
        ]
      : [];

  return (
    <div className="space-y-5">
      {/* Privacy & Target Selector Bar */}
      <div className="bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-[#263445]">
          <Lock className="w-4 h-4 text-[#142B49] shrink-0" />
          <span>
            <strong className="text-[#142B49]">Vaulted Consent Scope:</strong> Compares solely against{' '}
            <span className="font-mono font-semibold text-[#0F766E] tabular-nums">
              {consentedVaultedUsers.length}
            </span>{' '}
            consenting profiles encrypted in AES-256-GCM. If visible facial evidence is insufficient under masking or spectacles, alternative verification is requested.
          </span>
        </div>

        <select
          value={selectedUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          aria-label="Target enrolled user"
          className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
        >
          <option value="">Search All Consented Vault Templates</option>
          {consentedVaultedUsers.map((u) => (
            <option key={u.id} value={u.userId}>
              1:1 Claim — {u.name} ({u.userId})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <VisionViewport
            title="Adaptive Face Verification Engine"
            subtitle="Supports normal, masked, spectacles, partial occlusion, variable lighting & angled poses"
            actionLabel="Run Adaptive Verify"
            isAnalyzing={isAnalyzing}
            overlays={overlays}
            error={error}
            onClearError={() => setError(null)}
            onAnalyzeFrame={handleAnalyze}
            onResetResults={() => {
              setResult(null);
              setManualSuccess(null);
            }}
          />

          {/* 8-Step Processing Pipeline */}
          {result && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-[#142B49] font-display">
                  8-Step Adaptive Processing Pipeline
                </h3>
                <span className="inline-flex items-center gap-1 text-xs font-mono text-[#64748B] tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {result.processingTimeMs} ms
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {result.pipelineSteps.map((step) => (
                  <div
                    key={step.step}
                    className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-[#64748B] tabular-nums">0{step.step}</span>
                      <span
                        className={
                          step.status === 'COMPLETED'
                            ? 'text-emerald-700 font-semibold'
                            : step.status === 'FAILED'
                            ? 'text-rose-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {step.status}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#142B49]">{step.name}</div>
                    <div className="text-[11px] text-[#4A5B6E] leading-snug">{step.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Decision & Alternative Fallback Column */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
              <UserCheck className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Adaptive Decision Output
              </h3>
            </div>

            {!result ? (
              <div className="py-10 text-center">
                <p className="text-xs font-semibold text-[#263445]">Awaiting verification frame</p>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  Evaluates face detection, quality, mask/occlusion, encrypted template match, liveness, and calibrated confidence.
                </p>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {result.decision === 'VERIFIED' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : result.decision === 'NOT VERIFIED' ? (
                      <XCircle className="w-5 h-5 text-rose-600" />
                    ) : result.decision === 'RETRY' ? (
                      <RotateCcw className="w-5 h-5 text-amber-600" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-600" />
                    )}
                    <span
                      className={`text-sm font-bold ${
                        result.decision === 'VERIFIED'
                          ? 'text-emerald-700'
                          : result.decision === 'NOT VERIFIED'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {result.decision}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-[#0F766E] tabular-nums">
                    {result.breakdown.calibratedEvidenceScore.toFixed(1)}% evidence
                  </span>
                </div>

                {result.matchedName && (
                  <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <div className="font-semibold text-[#142B49]">{result.matchedName}</div>
                    <div className="text-[11px] font-mono text-[#0F766E] mt-0.5">
                      {result.matchedUserId} · {result.matchedRole} ({result.matchedEnvironment})
                    </div>
                  </div>
                )}

                {result.detectedConditions.length > 0 && (
                  <div className="text-[11px] text-[#64748B]">
                    Conditions:{' '}
                    <span className="text-[#263445] font-medium">
                      {result.detectedConditions.join(' · ')}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                  <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <div className="text-[#64748B]">Match</div>
                    <div className="text-[#142B49] font-semibold mt-0.5">
                      {result.breakdown.faceMatchScore.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <div className="text-[#64748B]">Quality</div>
                    <div className="text-[#142B49] font-semibold mt-0.5">
                      {result.breakdown.imageQualityScore.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <div className="text-[#64748B]">Visibility</div>
                    <div className="text-[#142B49] font-semibold mt-0.5">
                      {result.breakdown.faceVisibilityScore.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                    <div className="text-[#64748B]">Liveness</div>
                    <div className="text-[#142B49] font-semibold mt-0.5">
                      {result.breakdown.livenessStatus} ({result.breakdown.livenessScore.toFixed(0)}%)
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#4A5B6E]">Decision Rationale</div>
                  <p className="text-[#263445] leading-relaxed">{result.reason}</p>
                </div>

                <div className="p-3 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg">
                  <div className="text-[11px] font-semibold text-[#142B49]">
                    Recommended Next Action
                  </div>
                  <p className="text-[#1E3A5F] mt-1 leading-relaxed">{result.recommendedAction}</p>
                </div>
              </div>
            )}
          </div>

          {/* Alternative Verification Fallback */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#E2E8F0]">
              <Shield className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Alternative Verification & Human Review
              </h3>
            </div>
            <p className="text-[11px] text-[#4A5B6E] leading-relaxed">
              IDENTRA never denies access solely by AI. When facial evidence is insufficient or flagged for review, confirm an alternative credential below.
            </p>
            <form onSubmit={handleAlternativeApprove} className="space-y-3 text-xs">
              <select
                value={manualUserId}
                onChange={(e) => setManualUserId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              >
                <option value="">Select enrolled user...</option>
                {users
                  .filter((u) => u.consentStatus === 'CONSENTED')
                  .map((u) => (
                    <option key={u.id} value={u.userId}>
                      {u.name} ({u.userId}) — {u.category}
                    </option>
                  ))}
              </select>
              <select
                value={manualMethod}
                onChange={(e) => setManualMethod(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              >
                <option>Physical Institutional ID + Badge</option>
                <option>One-Time PIN / Hardware Token</option>
                <option>Supervised Private Booth Unmasked Check</option>
              </select>
              <button
                type="submit"
                disabled={!manualUserId}
                className="w-full py-2.5 px-4 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Record Alternative Verification
              </button>
            </form>
            {manualSuccess && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800">
                {manualSuccess}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
