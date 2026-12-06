import React, { useState } from 'react';
import {
  ScanFace,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  UserCheck,
  Lock,
  Clock,
} from 'lucide-react';
import {
  ActivityEvent,
  DetectedFaceDetailed,
  MaskClassification,
  MaskDetectionFaceDetailed,
  SystemSettings,
} from '../types/identra';
import { detectFaces, detectMasks } from '../services/visionApi';
import { OverlayBox, VisionViewport } from '../components/VisionViewport';

interface FaceDetectionViewProps {
  settings: SystemSettings;
  onRecordEvent: (event: ActivityEvent, deltas?: { sessions?: number }) => void;
}

export const FaceDetectionView: React.FC<FaceDetectionViewProps> = ({
  settings,
  onRecordEvent,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [faces, setFaces] = useState<DetectedFaceDetailed[]>([]);
  const [overallQuality, setOverallQuality] = useState<string | null>(null);
  const [detectionStatus, setDetectionStatus] = useState<string | null>(null);
  const [processingTimeMs, setProcessingTimeMs] = useState<number | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  const handleAnalyze = async (imageBase64: string, mimeType: string) => {
    setIsAnalyzing(true);
    setError(null);
    try {
      const response = await detectFaces(settings, imageBase64, mimeType);
      setFaces(response.faces || []);
      setOverallQuality(response.overallImageQuality);
      setDetectionStatus(response.detectionStatus);
      setProcessingTimeMs(response.processingTimeMs);
      setSummary(response.summary);

      const avgConf =
        response.faces.length > 0
          ? Math.round(
              (response.faces.reduce((acc, f) => acc + f.faceConfidence, 0) /
                response.faces.length) *
                10
            ) / 10
          : 0;

      onRecordEvent(
        {
          id: `evt-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          module: 'Face Detection',
          environment: 'security',
          subjectLabel: `${response.faceCount} human face(s) localized`,
          maskStatus: 'N/A',
          livenessStatus: 'N/A',
          decision: 'N/A',
          confidence: avgConf,
          processingTimeMs: response.processingTimeMs,
          source: 'LIVE_AI_ANALYSIS',
          notes: `${response.overallImageQuality} quality · ${response.summary}`,
        },
        { sessions: 1 }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face detection failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const overlays: OverlayBox[] = faces.map((face, idx) => ({
    id: face.id || `face-${idx}`,
    box: face.box,
    label: `Face #${idx + 1} · ${face.quality.qualityTier}`,
    sublabel: `${face.faceConfidence.toFixed(0)}%`,
    tone: 'cyan',
  }));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 px-5 py-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl text-xs text-[#263445]">
        <Lock className="w-4 h-4 text-[#142B49] shrink-0" />
        <span>
          <strong className="text-[#142B49]">Privacy Guardrail:</strong> Face Detection performs localization, quality, blur, lighting, and pose diagnostics only. Unknown individuals in uploaded images are never automatically identified.
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <VisionViewport
            title="Face Detection & Quality Workspace"
            subtitle="RetinaFace-compatible multi-face localization, blur, lighting & pose analyzer"
            actionLabel="Detect Faces"
            isAnalyzing={isAnalyzing}
            overlays={overlays}
            error={error}
            onClearError={() => setError(null)}
            onAnalyzeFrame={handleAnalyze}
            onResetResults={() => {
              setFaces([]);
              setOverallQuality(null);
              setDetectionStatus(null);
              setProcessingTimeMs(null);
              setSummary(null);
            }}
          />
        </div>

        {/* Metrics & Per-Face Diagnostics */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <ScanFace className="w-4 h-4 text-[#16A6A1]" />
              <h3 className="text-sm font-semibold text-[#142B49] font-display">
                Frame Diagnostics
              </h3>
            </div>
            {processingTimeMs !== null && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#64748B] tabular-nums">
                <Clock className="w-3 h-3" />
                {processingTimeMs} ms
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 py-3.5 border-b border-[#E2E8F0] text-xs">
            <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[10px] text-[#64748B]">Faces</div>
              <div className="font-mono font-bold text-[#142B49] tabular-nums mt-0.5">
                {detectionStatus ? faces.length : '—'}
              </div>
            </div>
            <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[10px] text-[#64748B]">Image Quality</div>
              <div className="font-semibold text-[#0F766E] truncate mt-0.5">
                {overallQuality || '—'}
              </div>
            </div>
            <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <div className="text-[10px] text-[#64748B]">Status</div>
              <div className="font-mono text-[11px] text-[#263445] truncate mt-0.5">
                {detectionStatus ? (faces.length > 0 ? 'DETECTED' : 'NONE') : 'IDLE'}
              </div>
            </div>
          </div>

          <div className="flex-1 py-4 space-y-3 overflow-y-auto max-h-[440px]">
            {!detectionStatus && (
              <div className="py-12 text-center px-3">
                <p className="text-xs font-semibold text-[#263445]">Awaiting frame analysis</p>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  Upload a photo, choose a sample frame, or capture from webcam to inspect face count, pose estimation, blur, and lighting quality.
                </p>
              </div>
            )}

            {summary && (
              <div className="p-3 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg text-xs text-[#1E3A5F] leading-relaxed">
                {summary}
              </div>
            )}

            {faces.map((face, idx) => (
              <div
                key={face.id || idx}
                className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#142B49]">Face #{idx + 1}</span>
                  <span className="font-mono text-[#0F766E] font-medium tabular-nums">
                    {face.faceConfidence.toFixed(1)}% conf · {face.quality.overallScore.toFixed(0)}/100 qual
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div>
                    <span className="text-[#64748B]">Lighting:</span>{' '}
                    <span className="text-[#263445] font-medium">
                      {face.quality.lightingCondition} ({face.quality.lightingScore.toFixed(0)}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Sharpness:</span>{' '}
                    <span className="text-[#263445] font-medium">
                      {face.quality.sharpnessStatus} ({face.quality.blurScore.toFixed(0)}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Pose:</span>{' '}
                    <span className="text-[#263445] font-medium">
                      {face.quality.headPosition} ({face.quality.poseYaw} / {face.quality.posePitch})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Visibility:</span>{' '}
                    <span className="font-mono text-[#263445] font-medium tabular-nums">
                      {face.quality.visibilityPercentage.toFixed(0)}%
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-[#4A5B6E] leading-relaxed">
                  {face.quality.occlusionNotes}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface MaskDetectionViewProps {
  settings: SystemSettings;
  onRecordEvent: (
    event: ActivityEvent,
    deltas?: { sessions?: number; maskDetected?: number; noMaskDetected?: number; manualReview?: number }
  ) => void;
}

interface MaskHistoryEntry {
  id: string;
  time: string;
  faceCount: number;
  proper: number;
  partial: number;
  noMask: number;
  uncertain: number;
  latencyMs: number;
}

export const MaskDetectionView: React.FC<MaskDetectionViewProps> = ({
  settings,
  onRecordEvent,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<MaskDetectionFaceDetailed[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [processingTimeMs, setProcessingTimeMs] = useState<number | null>(null);
  const [manualOverrides, setManualOverrides] = useState<Record<string, MaskClassification>>({});
  const [sessionHistory, setSessionHistory] = useState<MaskHistoryEntry[]>([]);

  const handleAnalyze = async (imageBase64: string, mimeType: string) => {
    setIsAnalyzing(true);
    setError(null);
    setManualOverrides({});
    try {
      const response = await detectMasks(settings, imageBase64, mimeType, 72);
      const faceResults = response.faces || [];
      setResults(faceResults);
      setSummary(response.summary);
      setProcessingTimeMs(response.processingTimeMs);

      const proper = faceResults.filter((f) => f.status === 'MASK PROPERLY WORN').length;
      const partial = faceResults.filter((f) => f.status === 'MASK PARTIALLY WORN').length;
      const noMask = faceResults.filter((f) => f.status === 'NO MASK').length;
      const uncertain = faceResults.filter((f) => f.status === 'UNCERTAIN').length;

      setSessionHistory((prev) => [
        {
          id: `mh-${Date.now()}`,
          time: new Date().toLocaleTimeString(),
          faceCount: faceResults.length,
          proper,
          partial,
          noMask,
          uncertain,
          latencyMs: response.processingTimeMs,
        },
        ...prev.slice(0, 9),
      ]);

      const primaryStatus: MaskClassification =
        faceResults.length > 0 ? faceResults[0].status : 'UNCERTAIN';
      const avgConf =
        faceResults.length > 0
          ? Math.round(
              (faceResults.reduce((acc, f) => acc + f.confidence, 0) / faceResults.length) * 10
            ) / 10
          : 0;

      onRecordEvent(
        {
          id: `evt-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          module: 'Mask Detection',
          environment: 'hospital',
          subjectLabel: `${faceResults.length} subject(s) screened`,
          maskStatus: primaryStatus,
          livenessStatus: 'N/A',
          decision: uncertain > 0 || partial > 0 ? 'REVIEW REQUIRED' : 'N/A',
          confidence: avgConf,
          processingTimeMs: response.processingTimeMs,
          source: 'LIVE_AI_ANALYSIS',
          notes: response.summary,
        },
        {
          sessions: 1,
          maskDetected: proper + partial,
          noMaskDetected: noMask,
          manualReview: uncertain + partial > 0 ? 1 : 0,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mask detection request failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleManualOverride = (faceId: string, status: MaskClassification) => {
    setManualOverrides((prev) => ({ ...prev, [faceId]: status }));
    onRecordEvent({
      id: `evt-man-${Date.now()}`,
      timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
      module: 'Mask Detection',
      environment: 'hospital',
      subjectLabel: `Operator confirmation (${faceId})`,
      maskStatus: status,
      livenessStatus: 'N/A',
      decision: 'MANUAL APPROVED',
      confidence: null,
      processingTimeMs: null,
      source: 'MANUAL_REVIEW',
      notes: `Human operator confirmed mask status: ${status}`,
    });
  };

  const overlays: OverlayBox[] = results.map((face, idx) => {
    const effective = manualOverrides[face.id] || face.status;
    const tone: OverlayBox['tone'] =
      effective === 'MASK PROPERLY WORN'
        ? 'emerald'
        : effective === 'NO MASK'
        ? 'rose'
        : 'amber';

    return {
      id: face.id || `mask-${idx}`,
      box: face.box,
      label: effective,
      sublabel: manualOverrides[face.id] ? 'Operator Verified' : `${face.confidence.toFixed(0)}%`,
      tone,
    };
  });

  const totals = sessionHistory.reduce(
    (acc, h) => ({
      proper: acc.proper + h.proper,
      partial: acc.partial + h.partial,
      noMask: acc.noMask + h.noMask,
      uncertain: acc.uncertain + h.uncertain,
    }),
    { proper: 0, partial: 0, noMask: 0, uncertain: 0 }
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 px-5 py-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl text-xs text-[#263445]">
        <ShieldCheck className="w-4 h-4 text-[#142B49] shrink-0" />
        <span>
          <strong className="text-[#142B49]">Compliance Separation:</strong> Mask Detection classifies wearing compliance (Properly Worn, Partially Worn, No Mask, Uncertain) and never performs identity verification.
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <VisionViewport
            title="Intelligent 4-Class Mask Classifier"
            subtitle="MobileNet/EfficientNet-compatible mask coverage & seal verification"
            actionLabel="Classify Mask"
            isAnalyzing={isAnalyzing}
            overlays={overlays}
            error={error}
            onClearError={() => setError(null)}
            onAnalyzeFrame={handleAnalyze}
            onResetResults={() => {
              setResults([]);
              setSummary(null);
              setProcessingTimeMs(null);
              setManualOverrides({});
            }}
          />

          {/* Session Mask Analytics & History */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[#142B49] font-display">
                  Live Session Mask Analytics & Detection History
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Aggregated purely from real detections executed in this session
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums font-medium">
                <span className="text-emerald-700">Proper: {totals.proper}</span>
                <span className="text-amber-700">Partial: {totals.partial}</span>
                <span className="text-rose-700">No Mask: {totals.noMask}</span>
                <span className="text-[#64748B]">Uncertain: {totals.uncertain}</span>
              </div>
            </div>

            {sessionHistory.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#64748B] bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-lg">
                Run a mask classification scan above to populate live session analytics.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Faces</th>
                      <th className="py-2.5 px-3">Proper</th>
                      <th className="py-2.5 px-3">Partial</th>
                      <th className="py-2.5 px-3">No Mask</th>
                      <th className="py-2.5 px-3">Uncertain</th>
                      <th className="py-2.5 px-3 text-right">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                    {sessionHistory.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 text-[#64748B]">{row.time}</td>
                        <td className="py-2.5 px-3 text-[#142B49] font-semibold">{row.faceCount}</td>
                        <td className="py-2.5 px-3 text-emerald-700">{row.proper}</td>
                        <td className="py-2.5 px-3 text-amber-700">{row.partial}</td>
                        <td className="py-2.5 px-3 text-rose-700">{row.noMask}</td>
                        <td className="py-2.5 px-3 text-[#4A5B6E]">{row.uncertain}</td>
                        <td className="py-2.5 px-3 text-right text-[#64748B]">{row.latencyMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Per-Face Results */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Classification Output
            </h3>
            {processingTimeMs !== null && (
              <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                {processingTimeMs} ms
              </span>
            )}
          </div>

          <div className="flex-1 py-4 space-y-3 overflow-y-auto">
            {results.length === 0 && !summary && (
              <div className="py-12 text-center px-3">
                <p className="text-xs font-semibold text-[#263445]">No mask scan executed yet</p>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  Detects proper fit (nose + mouth sealed), partial wearing, no mask, or uncertain predictions requiring human review.
                </p>
              </div>
            )}

            {summary && (
              <div className="p-3 bg-[#EAF4FF] border border-[#C7E0FA] rounded-lg text-xs text-[#1E3A5F] leading-relaxed">
                {summary}
              </div>
            )}

            {results.map((face, idx) => {
              const effective = manualOverrides[face.id] || face.status;
              const isProper = effective === 'MASK PROPERLY WORN';
              const isNoMask = effective === 'NO MASK';

              return (
                <div
                  key={face.id || idx}
                  className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isProper ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : isNoMask ? (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span
                        className={`font-bold ${
                          isProper
                            ? 'text-emerald-700'
                            : isNoMask
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {effective}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-[#142B49] tabular-nums">
                      {face.confidence.toFixed(1)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-[#64748B]">Mask Type:</span>{' '}
                      <span className="text-[#263445] font-medium">{face.maskType}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Coverage:</span>{' '}
                      <span className="text-[#263445] font-medium">
                        Nose {face.noseCovered ? 'Yes' : 'No'} · Mouth {face.mouthCovered ? 'Yes' : 'No'}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#4A5B6E] leading-relaxed">{face.reasoning}</p>

                  {face.requiresHumanReview && !manualOverrides[face.id] && (
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-700 font-semibold">
                        <UserCheck className="w-3.5 h-3.5" />
                        Human Verification Recommended
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleManualOverride(face.id, 'MASK PROPERLY WORN')}
                          className="py-1.5 px-2 text-[10px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                        >
                          Proper
                        </button>
                        <button
                          type="button"
                          onClick={() => handleManualOverride(face.id, 'MASK PARTIALLY WORN')}
                          className="py-1.5 px-2 text-[10px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer"
                        >
                          Partial
                        </button>
                        <button
                          type="button"
                          onClick={() => handleManualOverride(face.id, 'NO MASK')}
                          className="py-1.5 px-2 text-[10px] font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md cursor-pointer"
                        >
                          No Mask
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
