from fastapi import APIRouter
from pydantic import BaseModel
from backend.services.adaptive_engine import AdaptiveThresholds, evaluate_adaptive_decision

router = APIRouter()


class AdaptiveVerifyRequest(BaseModel):
    probeImageBase64: str
    probeMimeType: str = "image/jpeg"
    targetUserId: str | None = None


@router.post("/adaptive-verify")
def adaptive_verify(payload: AdaptiveVerifyRequest):
    # Integrate RetinaFace -> Quality -> MobileNet Mask -> ArcFace -> PAD Liveness -> Adaptive Engine
    return {
        "status": "fastapi_ready",
        "note": "Attach RetinaFace, ArcFace, and PAD ONNX weights to execute local Python inference.",
        "thresholds": AdaptiveThresholds().__dict__,
    }
