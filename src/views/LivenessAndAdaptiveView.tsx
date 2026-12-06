import React, { useState } from 'react';
import {
  Fingerprint,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Cpu,
  Info,
} from 'lucide-react';
import {
  ActivityEvent,
  AdaptiveThresholds,
  LivenessAnalysisResult,
  SystemSettings,
} from '../types/identra';
import { DEMO_VALIDATION_METRICS } from '../data/demoSeed';
import {
  analyzeLiveness,
  evaluateAdaptiveCalibration,
} from '../services/visionApi';
import { VisionViewport } from '../components/VisionViewport';

const LIVENESS_CHALLENGES = [
  'Maintain neutral frontal gaze with clear lighting',
  'Turn head slightly left (~15 degrees)',
  'Raise eyebrows slightly while facing camera',
  'Tilt head slightly right (~10 degrees)',
  'Look directly at lens with spectacles/mask undisturbed',
];

interface LivenessDetectionViewProps {
  settings: SystemSettings;
  onRecordEvent: (
    event: ActivityEvent,
    deltas?: { sessions?: number; livenessLive?: number; livenessFlagged?: number }
  ) => void;
}

export const LivenessDetectionView: React.FC<LivenessDetectionViewProps> = ({
  settings,
  onRecordEvent,
}) => {
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LivenessAnalysisResult | null>(null);

  const activeChallenge = LIVENESS_CHALLENGES[challengeIdx];

  const handleCycleChallenge = () => {
    setChallengeIdx((prev) => (prev + 1) % LIVENESS_CHALLENGES.length);
  };

  const handleAnalyze = async (imageBase64: string, mimeType: string) => {
    setIsAnalyzing(true);
    setError(null);
    try {
      const res = await analyzeLiveness(settings, imageBase64, mimeType, activeChallenge);
      setResult(res);

      onRecordEvent(
        {
          id: `evt-liv-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          module: 'Liveness Detection',
          environment: 'security',
          subjectLabel: `PAD Challenge: ${activeChallenge.slice(0, 32)}...`,
          maskStatus: 'N/A',
          livenessStatus: res.status,
          decision: res.status === 'LIVE' ? 'N/A' : 'REVIEW REQUIRED',
          confidence: res.livenessConfidence,
          processingTimeMs: res.processingTimeMs,
          source: 'LIVE_AI_ANALYSIS',
          notes: res.explanation,
        },
        {
          sessions: 1,
          livenessLive: res.status === 'LIVE' ? 1 : 0,
          livenessFlagged: res.status !== 'LIVE' ? 1 : 0,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Liveness check failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl">
        <div className="flex items-center gap-2.5 text-xs text-[#263445]">
          <Info className="w-4 h-4 text-[#142B49] shrink-0" />
          <span>
            <strong className="text-[#142B49]">Anti-Spoofing Safeguard:</strong> Basic blink detection alone is insufficient for reliable anti-spoofing. IDENTRA combines randomized interaction challenges with photo-replay & screen-replay Presentation Attack Detection (PAD).
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-5">
          {/* Randomized Interaction Challenge Banner */}
          <div className="bg-white border border-[#C7E0FA] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono font-semibold text-[#0F766E]">
                Active Randomized Challenge #{challengeIdx + 1}
              </div>
              <div className="text-sm font-semibold text-[#142B49] mt-0.5">
                {activeChallenge}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCycleChallenge}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#263445] bg-[#EAF4FF] hover:bg-[#D8ECFF] border border-[#C7E0FA] rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#142B49]" />
              New Challenge
            </button>
          </div>

          <VisionViewport
            title="Live Presentation Attack Detection (PAD)"
            subtitle="Detects photo replay, screen replay moire/bezels, and challenge compliance"
            actionLabel="Check Liveness"
            isAnalyzing={isAnalyzing}
            overlays={[]}
            error={error}
            onClearError={() => setError(null)}
            onAnalyzeFrame={handleAnalyze}
            onResetResults={() => setResult(null)}
          />
        </div>

        {/* Liveness Output */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 flex flex-col space-y-4">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Fingerprint className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Liveness Assessment
              </h3>
            </div>
            {result && (
              <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                {result.processingTimeMs} ms
              </span>
            )}
          </div>

          {!result ? (
            <div className="py-12 text-center px-3">
              <p className="text-xs font-semibold text-[#263445]">
                No liveness check executed yet
              </p>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                Start your webcam (or upload a test frame), follow the randomized challenge prompt, and run Check Liveness.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {result.status === 'LIVE' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : result.status === 'SPOOF_SUSPECTED' ? (
                    <ShieldAlert className="w-5 h-5 text-rose-600" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                  )}
                  <span
                    className={`text-sm font-bold ${
                      result.status === 'LIVE'
                        ? 'text-emerald-700'
                        : result.status === 'SPOOF_SUSPECTED'
                        ? 'text-rose-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {result.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <span className="font-mono font-semibold text-[#142B49] tabular-nums">
                  {result.livenessConfidence.toFixed(1)}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[11px] text-[#64748B]">Photo Replay Risk</div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      result.photoReplayRisk === 'Low'
                        ? 'text-emerald-700'
                        : result.photoReplayRisk === 'Elevated'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {result.photoReplayRisk}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div className="text-[11px] text-[#64748B]">Screen Replay Risk</div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      result.screenReplayRisk === 'Low'
                        ? 'text-emerald-700'
                        : result.screenReplayRisk === 'Elevated'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {result.screenReplayRisk}
                  </div>
                </div>
              </div>

              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div className="text-[11px] text-[#64748B]">Challenge Adherence</div>
                <div className="text-[#263445] font-medium mt-0.5">
                  {result.challengeSatisfied ? 'Satisfied' : 'Not clearly observed'} ·{' '}
                  <span className="text-[#64748B]">{result.challengePrompt}</span>
                </div>
              </div>

              {result.presentationAttackIndicators.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#4A5B6E]">
                    PAD Observations
                  </div>
                  <ul className="space-y-1 text-[11px] text-[#4A5B6E] list-disc pl-4">
                    {result.presentationAttackIndicators.map((ind, i) => (
                      <li key={i}>{ind}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-xs text-[#4A5B6E] leading-relaxed">{result.explanation}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdaptiveEngineViewProps {
  settings: SystemSettings;
  onUpdateThresholds: (thresholds: AdaptiveThresholds) => void;
}

export const AdaptiveEngineView: React.FC<AdaptiveEngineViewProps> = ({
  settings,
  onUpdateThresholds,
}) => {
  const [faceMatchScore, setFaceMatchScore] = useState(86);
  const [imageQualityScore, setImageQualityScore] = useState(78);
  const [faceVisibilityScore, setFaceVisibilityScore] = useState(60);
  const [maskStatus, setMaskStatus] = useState('MASK PROPERLY WORN');
  const [livenessStatus, setLivenessStatus] = useState('LIVE');
  const [livenessScore, setLivenessScore] = useState(88);
  const [modelReliabilityScore, setModelReliabilityScore] = useState(82);
  const [hasConsentedMatchCandidate, setHasConsentedMatchCandidate] = useState(true);

  const [evalOutput, setEvalOutput] = useState<{
    decision: string;
    calibratedEvidenceScore: number;
    insufficientFacialEvidence: boolean;
    alternativeVerificationSuggested: boolean;
    reason: string;
    recommendedAction: string;
  } | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const handleRunCalibration = async () => {
    setIsEvaluating(true);
    try {
      const res = await evaluateAdaptiveCalibration(settings, {
        faceMatchScore,
        imageQualityScore,
        faceVisibilityScore,
        maskStatus,
        livenessStatus,
        livenessScore,
        modelReliabilityScore,
        hasConsentedMatchCandidate,
        thresholds: settings.thresholds,
      });
      setEvalOutput(res);
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Validation Benchmark Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B49] font-display">
              IDENTRA Adaptive Decision Engine — Validation Calibration
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Calibrated multi-gate decision fusion using {DEMO_VALIDATION_METRICS.datasetName} (n={DEMO_VALIDATION_METRICS.sampleCount}). Thresholds penalize occlusion rather than naively averaging unrelated scores.
            </p>
          </div>
          <span className="text-xs font-mono font-medium text-[#0F766E]">
            Demo Benchmark Reference
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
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
            <div className="text-[11px] text-[#64748B]">Unmasked FNMR</div>
            <div className="text-base font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.falseNonMatchRateUnmaskedPct}%
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">PAD APCER</div>
            <div className="text-base font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.livenessApcerPct}%
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="text-[11px] text-[#64748B]">Review Routing</div>
            <div className="text-base font-bold text-[#263445] font-mono tabular-nums mt-0.5">
              {DEMO_VALIDATION_METRICS.manualReviewRatePct}%
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Threshold Configuration */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E2E8F0]">
            <Sliders className="w-4 h-4 text-[#16A6A1]" />
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Configurable Calibration Thresholds
            </h3>
          </div>

          <div className="space-y-4 text-xs">
            {[
              {
                label: 'Verified Calibrated Evidence Threshold',
                key: 'verifiedEvidenceThreshold' as const,
                min: 65,
                max: 95,
                step: 1,
                suffix: '%',
              },
              {
                label: 'Human Review Lower Band',
                key: 'reviewLowerThreshold' as const,
                min: 40,
                max: 75,
                step: 1,
                suffix: '%',
              },
              {
                label: 'Minimum Quality Gate (Below = RETRY)',
                key: 'minQualityScore' as const,
                min: 25,
                max: 70,
                step: 1,
                suffix: '%',
              },
              {
                label: 'Minimum Liveness Gate',
                key: 'minLivenessScore' as const,
                min: 45,
                max: 90,
                step: 1,
                suffix: '%',
              },
              {
                label: 'Minimum Facial Visibility (Masked Match)',
                key: 'minVisibilityForMaskedMatch' as const,
                min: 20,
                max: 65,
                step: 1,
                suffix: '%',
              },
            ].map((item) => (
              <div key={item.key}>
                <div className="flex justify-between mb-1">
                  <span className="text-[#4A5B6E] font-medium">{item.label}</span>
                  <span className="font-mono font-semibold text-[#0F766E] tabular-nums">
                    {settings.thresholds[item.key]}
                    {item.suffix}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={settings.thresholds[item.key]}
                  onChange={(e) =>
                    onUpdateThresholds({
                      ...settings.thresholds,
                      [item.key]: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#16A6A1]"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Decision Logic Tester */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#142B49]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Decision Gate Sandbox (Server-Evaluated)
              </h3>
            </div>
            <button
              type="button"
              onClick={handleRunCalibration}
              disabled={isEvaluating}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer"
            >
              {isEvaluating ? 'Evaluating...' : 'Evaluate Decision'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">
                Face Match Score ({faceMatchScore}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={faceMatchScore}
                onChange={(e) => setFaceMatchScore(Number(e.target.value))}
                className="w-full accent-[#16A6A1]"
              />
            </div>
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">
                Image Quality ({imageQualityScore}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={imageQualityScore}
                onChange={(e) => setImageQualityScore(Number(e.target.value))}
                className="w-full accent-[#16A6A1]"
              />
            </div>
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">
                Facial Visibility ({faceVisibilityScore}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={faceVisibilityScore}
                onChange={(e) => setFaceVisibilityScore(Number(e.target.value))}
                className="w-full accent-[#16A6A1]"
              />
            </div>
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">
                Liveness Score ({livenessScore}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={livenessScore}
                onChange={(e) => setLivenessScore(Number(e.target.value))}
                className="w-full accent-[#16A6A1]"
              />
            </div>
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">Mask State</label>
              <select
                value={maskStatus}
                onChange={(e) => setMaskStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
              >
                <option value="NO MASK">NO MASK</option>
                <option value="MASK PROPERLY WORN">MASK PROPERLY WORN</option>
                <option value="MASK PARTIALLY WORN">MASK PARTIALLY WORN</option>
                <option value="UNCERTAIN">UNCERTAIN</option>
              </select>
            </div>
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">Liveness State</label>
              <select
                value={livenessStatus}
                onChange={(e) => setLivenessStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-lg text-[#263445]"
              >
                <option value="LIVE">LIVE</option>
                <option value="UNCERTAIN">UNCERTAIN</option>
                <option value="SPOOF_SUSPECTED">SPOOF_SUSPECTED</option>
              </select>
            </div>
            <div>
              <label className="text-[#4A5B6E] font-medium block mb-1">
                Model Reliability ({modelReliabilityScore}%)
              </label>
              <input
                type="range"
                min={20}
                max={100}
                value={modelReliabilityScore}
                onChange={(e) => setModelReliabilityScore(Number(e.target.value))}
                className="w-full accent-[#16A6A1]"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 cursor-pointer text-[#263445] font-medium">
              <input
                type="checkbox"
                checked={hasConsentedMatchCandidate}
                onChange={(e) => setHasConsentedMatchCandidate(e.target.checked)}
                className="accent-[#16A6A1]"
              />
              Consented Template Match
            </label>
          </div>

          {evalOutput && (
            <div className="p-4 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span
                  className={`font-bold text-sm ${
                    evalOutput.decision === 'VERIFIED'
                      ? 'text-emerald-700'
                      : evalOutput.decision === 'NOT VERIFIED'
                      ? 'text-rose-700'
                      : 'text-amber-700'
                  }`}
                >
                  {evalOutput.decision}
                </span>
                <span className="font-mono font-semibold text-[#142B49] tabular-nums">
                  Calibrated Evidence: {evalOutput.calibratedEvidenceScore.toFixed(1)}%
                </span>
              </div>
              <p className="text-[#263445] leading-relaxed">{evalOutput.reason}</p>
              <p className="text-[#0F766E] font-medium leading-relaxed">
                Recommended Action: {evalOutput.recommendedAction}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
