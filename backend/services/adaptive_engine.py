from dataclasses import dataclass
from typing import Literal

DecisionOutput = Literal["VERIFIED", "REVIEW REQUIRED", "NOT VERIFIED", "RETRY"]


@dataclass
class AdaptiveThresholds:
    verified_evidence_threshold: float = 80.0
    review_lower_threshold: float = 58.0
    min_quality_score: float = 45.0
    min_liveness_score: float = 65.0
    masked_face_penalty_weight: float = 0.14
    min_visibility_for_masked_match: float = 38.0


def evaluate_adaptive_decision(
    face_match_score: float,
    image_quality_score: float,
    face_visibility_score: float,
    mask_status: str,
    liveness_status: str,
    liveness_score: float,
    model_reliability_score: float,
    has_consented_candidate: bool,
    thresholds: AdaptiveThresholds,
) -> dict:
    quality_factor = min(1.0, max(0.25, image_quality_score / 100.0))
    visibility_factor = min(1.0, max(0.2, face_visibility_score / 100.0))
    reliability_factor = min(1.0, max(0.3, model_reliability_score / 100.0))

    is_masked = mask_status in ("MASK PROPERLY WORN", "MASK PARTIALLY WORN")
    occlusion_penalty = (
        thresholds.masked_face_penalty_weight * 100.0 * (1.0 - visibility_factor * 0.5)
        if is_masked
        else (thresholds.masked_face_penalty_weight * 120.0 if mask_status == "UNCERTAIN" else 0.0)
    )

    raw_evidence = (
        face_match_score * 0.58
        + liveness_score * 0.18
        + image_quality_score * 0.12
        + model_reliability_score * 0.12
    )
    calibrated = max(
        0.0,
        min(100.0, round(raw_evidence * (0.65 + 0.35 * quality_factor * reliability_factor) - occlusion_penalty, 1)),
    )

    if image_quality_score < thresholds.min_quality_score:
        return {"decision": "RETRY", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": True}
    if liveness_status == "SPOOF_SUSPECTED" or liveness_score < thresholds.min_liveness_score:
        return {"decision": "REVIEW REQUIRED", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": False}
    if is_masked and face_visibility_score < thresholds.min_visibility_for_masked_match:
        return {"decision": "REVIEW REQUIRED", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": True}
    if not has_consented_candidate:
        return {"decision": "NOT VERIFIED", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": False}
    if calibrated >= thresholds.verified_evidence_threshold and face_match_score >= thresholds.verified_evidence_threshold - 5:
        return {"decision": "VERIFIED", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": False}
    if calibrated >= thresholds.review_lower_threshold:
        return {"decision": "REVIEW REQUIRED", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": is_masked}
    return {"decision": "NOT VERIFIED", "calibratedEvidenceScore": calibrated, "insufficientFacialEvidence": False}
