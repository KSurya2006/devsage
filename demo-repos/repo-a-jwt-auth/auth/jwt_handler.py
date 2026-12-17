"""JWT token creation and verification utilities (contains planted datetime naive/aware bug)."""

from datetime import datetime, timedelta, timezone
import jwt

SECRET_KEY = "devsage-demo-secret-key"
ALGORITHM = "HS256"


def issue_access_token(user_id: str, expires_in_minutes: int = 30) -> str:
    """Create a signed JWT storing an explicit UTC ISO expiration timestamp."""
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=expires_in_minutes)
    payload = {
        "sub": user_id,
        "exp_iso": expires_at.isoformat(),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def verify_access_token(token: str) -> dict:
    """Verify JWT signature and expiration.

    BUG: `exp_dt` is timezone-aware (from ISO string with +00:00), whereas
    `datetime.utcnow()` returns a timezone-naive datetime, causing TypeError
    or broken session checks when handled inconsistently.
    """
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    exp_dt = datetime.fromisoformat(payload["exp_iso"])
    now = datetime.utcnow()
    if now >= exp_dt:
        raise ValueError("Token has expired")
    return payload
