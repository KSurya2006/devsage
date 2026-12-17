"""POST /session endpoint for lightweight developer session initialization."""

from fastapi import APIRouter

from app.deps import get_hindsight_service
from app.memory.hindsight_service import dev_bank_id
from app.schemas import SessionRequest, SessionResponse

router = APIRouter(tags=["session"])


@router.post("/session", response_model=SessionResponse)
async def create_or_verify_session(payload: SessionRequest) -> SessionResponse:
    username = payload.username.strip()
    bank_id = dev_bank_id(username)
    await get_hindsight_service().ensure_bank(bank_id, kind="dev")
    return SessionResponse(username=username, bank_id=bank_id, ready=True)
