from fastapi import APIRouter
from pydantic import BaseModel
from backend.services.quality_assessment import decode_base64_frame, assess_blur_and_lighting

router = APIRouter()


class ImageFrameRequest(BaseModel):
    imageBase64: str
    mimeType: str = "image/jpeg"


@router.post("/detect-faces")
def detect_faces(payload: ImageFrameRequest):
    frame = decode_base64_frame(payload.imageBase64)
    metrics = assess_blur_and_lighting(frame)
    return {"metrics": metrics, "note": "Attach RetinaFace model weights for bounding box inference."}


@router.post("/detect-masks")
def detect_masks(payload: ImageFrameRequest):
    frame = decode_base64_frame(payload.imageBase64)
    metrics = assess_blur_and_lighting(frame)
    return {"metrics": metrics, "note": "Attach MobileNet/EfficientNet mask classifier weights."}


@router.post("/liveness")
def check_liveness(payload: ImageFrameRequest):
    frame = decode_base64_frame(payload.imageBase64)
    metrics = assess_blur_and_lighting(frame)
    return {"metrics": metrics, "note": "Attach Presentation Attack Detection (PAD) weights."}
