from fastapi import APIRouter

router = APIRouter()


@router.post("/session")
def issue_session():
    return {"status": "fastapi_auth_placeholder"}
