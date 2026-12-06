"""
Modular AI vision service wrappers for Python FastAPI deployment:
- face_detection.py (OpenCV + RetinaFace)
- mask_detection.py (MobileNetV2 / EfficientNet mask classifier)
- face_verification.py (ArcFace embedding cosine comparison)
- liveness.py (Presentation Attack Detection)
- quality_assessment.py (Laplacian blur, luminance histogram, head pose)
"""
import cv2
import numpy as np
import base64


def decode_base64_frame(image_base64: str) -> np.ndarray:
    raw = image_base64.split(",", 1)[-1]
    img_bytes = base64.b64decode(raw)
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("Invalid image payload")
    return frame


def assess_blur_and_lighting(frame: np.ndarray) -> dict:
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    mean_luminance = float(np.mean(gray))
    blur_score = min(100.0, round((laplacian_var / 250.0) * 100.0, 1))
    lighting_score = max(0.0, min(100.0, round(100.0 - abs(mean_luminance - 128.0) * 0.78, 1)))
    return {
        "blurScore": blur_score,
        "lightingScore": lighting_score,
        "meanLuminance": round(mean_luminance, 1),
    }
