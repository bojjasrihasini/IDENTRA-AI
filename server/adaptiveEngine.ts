export type MaskClass =
  | 'MASK PROPERLY WORN'
  | 'MASK PARTIALLY WORN'
  | 'NO MASK'
  | 'UNCERTAIN';

export type LivenessClass = 'LIVE' | 'SPOOF_SUSPECTED' | 'UNCERTAIN';

export type DecisionOutput = 'VERIFIED' | 'REVIEW REQUIRED' | 'NOT VERIFIED' | 'RETRY';

export interface AdaptiveThresholdsConfig {
  verifiedEvidenceThreshold: number; // default 80
  reviewLowerThreshold: number; // default 58
  minQualityScore: number; // default 45
  minLivenessScore: number; // default 65
  maskedFacePenaltyWeight: number; // default 0.14
  minVisibilityForMaskedMatch: number; // default 38
}

export interface AdaptiveEngineInput {
  faceMatchScore: number;
  imageQualityScore: number;
  faceVisibilityScore: number;
  maskStatus: MaskClass;
  livenessStatus: LivenessClass;
  livenessScore: number;
  modelReliabilityScore: number;
  hasConsentedMatchCandidate: boolean;
  thresholds: AdaptiveThresholdsConfig;
}

export interface AdaptiveEngineOutput {
  decision: DecisionOutput;
  calibratedEvidenceScore: number;
  insufficientFacialEvidence: boolean;
  alternativeVerificationSuggested: boolean;
  reason: string;
  recommendedAction: string;
}

/**
 * IDENTRA Adaptive Decision Engine
 * Combines biometric similarity, image quality, facial visibility, mask state,
 * liveness confidence, and model reliability via calibrated decision gates
 * rather than naive unweighted score averaging.
 */
export function evaluateAdaptiveDecision(input: AdaptiveEngineInput): AdaptiveEngineOutput {
  const {
    faceMatchScore,
    imageQualityScore,
    faceVisibilityScore,
    maskStatus,
    livenessStatus,
    livenessScore,
    modelReliabilityScore,
    hasConsentedMatchCandidate,
    thresholds,
  } = input;

  // Calibration curve: quality and visibility gate reliability; occlusion reduces usable biometric entropy
  const qualityFactor = Math.min(1, Math.max(0.25, imageQualityScore / 100));
  const visibilityFactor = Math.min(1, Math.max(0.2, faceVisibilityScore / 100));
  const reliabilityFactor = Math.min(1, Math.max(0.3, modelReliabilityScore / 100));
  const isMaskedOrPartial =
    maskStatus === 'MASK PROPERLY WORN' || maskStatus === 'MASK PARTIALLY WORN';

  const occlusionPenalty = isMaskedOrPartial
    ? thresholds.maskedFacePenaltyWeight * 100 * (1 - visibilityFactor * 0.5)
    : maskStatus === 'UNCERTAIN'
    ? thresholds.maskedFacePenaltyWeight * 120
    : 0;

  const rawWeightedEvidence =
    faceMatchScore * 0.58 +
    livenessScore * 0.18 +
    imageQualityScore * 0.12 +
    modelReliabilityScore * 0.12;

  const calibratedEvidenceScore = Math.max(
    0,
    Math.min(
      100,
      Math.round((rawWeightedEvidence * (0.65 + 0.35 * qualityFactor * reliabilityFactor) - occlusionPenalty) * 10) / 10
    )
  );

  // Gate 1: Image quality too low -> RETRY
  if (imageQualityScore < thresholds.minQualityScore) {
    return {
      decision: 'RETRY',
      calibratedEvidenceScore,
      insufficientFacialEvidence: true,
      alternativeVerificationSuggested: false,
      reason: `Image quality (${imageQualityScore.toFixed(0)}%) fell below the minimum threshold (${thresholds.minQualityScore}%) due to blur, lighting, or framing.`,
      recommendedAction: 'Reposition subject under balanced front lighting and recapture the frame.',
    };
  }

  // Gate 2: Liveness / Presentation Attack check -> never silently pass or auto-lockout
  if (livenessStatus === 'SPOOF_SUSPECTED' || livenessScore < thresholds.minLivenessScore) {
    return {
      decision: 'REVIEW REQUIRED',
      calibratedEvidenceScore,
      insufficientFacialEvidence: false,
      alternativeVerificationSuggested: true,
      reason: `Liveness assessment (${livenessStatus}, ${livenessScore.toFixed(0)}%) raised a presentation-attack or replay uncertainty flag.`,
      recommendedAction: 'Perform live randomized interaction challenge or verify physical ID card with an authorized operator.',
    };
  }

  // Gate 3: Insufficient visible facial evidence under mask or occlusion
  if (isMaskedOrPartial && faceVisibilityScore < thresholds.minVisibilityForMaskedMatch) {
    return {
      decision: 'REVIEW REQUIRED',
      calibratedEvidenceScore,
      insufficientFacialEvidence: true,
      alternativeVerificationSuggested: true,
      reason: `Visible periocular and upper-facial evidence (${faceVisibilityScore.toFixed(0)}%) is insufficient under masking/occlusion for reliable automated matching.`,
      recommendedAction: 'Request alternative verification (badge/PIN or supervised brief mask adjustment in a private booth).',
    };
  }

  // Gate 4: No consented candidate matched at all
  if (!hasConsentedMatchCandidate) {
    return {
      decision: 'NOT VERIFIED',
      calibratedEvidenceScore,
      insufficientFacialEvidence: false,
      alternativeVerificationSuggested: true,
      reason: 'No consented enrolled biometric template matched the submitted probe face.',
      recommendedAction: 'Do not grant automated access; direct visitor to reception for enrollment check or manual badge verification.',
    };
  }

  // Gate 5: Calibrated threshold comparison
  if (
    calibratedEvidenceScore >= thresholds.verifiedEvidenceThreshold &&
    faceMatchScore >= thresholds.verifiedEvidenceThreshold - 5
  ) {
    return {
      decision: 'VERIFIED',
      calibratedEvidenceScore,
      insufficientFacialEvidence: false,
      alternativeVerificationSuggested: false,
      reason: `Calibrated evidence (${calibratedEvidenceScore.toFixed(1)}%) meets the verification threshold (${thresholds.verifiedEvidenceThreshold}%) with live presence confirmed.`,
      recommendedAction: 'Verification accepted. Record attendance or grant authorized access per role policy.',
    };
  }

  if (calibratedEvidenceScore >= thresholds.reviewLowerThreshold) {
    return {
      decision: 'REVIEW REQUIRED',
      calibratedEvidenceScore,
      insufficientFacialEvidence: isMaskedOrPartial,
      alternativeVerificationSuggested: true,
      reason: `Calibrated evidence (${calibratedEvidenceScore.toFixed(1)}%) sits in the uncertainty band (${thresholds.reviewLowerThreshold}%–${thresholds.verifiedEvidenceThreshold}%).`,
      recommendedAction: 'Route to human operator for secondary verification or alternative credential check.',
    };
  }

  return {
    decision: 'NOT VERIFIED',
    calibratedEvidenceScore,
    insufficientFacialEvidence: false,
    alternativeVerificationSuggested: true,
    reason: `Calibrated evidence (${calibratedEvidenceScore.toFixed(1)}%) is below the acceptance range (${thresholds.reviewLowerThreshold}%).`,
    recommendedAction: 'Request physical institutional ID or manual security desk verification.',
  };
}
