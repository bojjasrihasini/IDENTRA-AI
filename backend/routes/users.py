from fastapi import APIRouter

router = APIRouter()


@router.get("/")
def list_users():
    return {"users": [], "note": "Connect SQLAlchemy SessionLocal to query EnrolledUserModel without exposing encrypted templates."}
