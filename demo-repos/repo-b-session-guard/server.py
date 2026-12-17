"""Session Guard API gateway checking incoming session expiration timestamps."""

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from middleware.session_validator import is_session_active

app = FastAPI(title="Repo B - Session Guard Service")


class SessionCheckRequest(BaseModel):
    session_id: str
    expires_at: str


@app.post("/validate-session")
def validate_session(req: SessionCheckRequest):
    if not is_session_active(req.expires_at):
        raise HTTPException(status_code=401, detail="Session expired")
    return {"session_id": req.session_id, "active": True}
