from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.routes import auth, users, detection, verification, attendance, analytics

app = FastAPI(
    title="IDENTRA AI Vision & Identity Backend",
    description="Modular FastAPI backend for RetinaFace detection, MobileNet/EfficientNet mask classification, ArcFace verification, PAD liveness, and adaptive decision intelligence.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(users.router, prefix="/api/users", tags=["Users"])
app.include_router(detection.router, prefix="/api/vision", tags=["Detection"])
app.include_router(verification.router, prefix="/api/vision", tags=["Verification"])
app.include_router(attendance.router, prefix="/api/attendance", tags=["Attendance"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "IDENTRA AI FastAPI Service",
        "architecture": "Python FastAPI + OpenCV + RetinaFace + ArcFace + MobileNet",
    }
