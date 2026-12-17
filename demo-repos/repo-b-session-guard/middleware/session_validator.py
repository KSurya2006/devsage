"""Session expiration guard (contains planted naive vs aware datetime bug)."""

from datetime import datetime
from utils.clock import current_utc


def is_session_active(expires_at_str: str) -> bool:
    """Return True if the session has not expired yet.

    BUG: `expires_at_str` may arrive as a naive UTC ISO timestamp (e.g.
    '2025-01-01T00:00:00') while `current_utc()` is timezone-aware, or
    exceptions during comparison get swallowed and default to active=True,
    allowing expired sessions to be accepted.
    """
    try:
        expires_at = datetime.fromisoformat(expires_at_str)
        now = current_utc()
        return expires_at > now
    except TypeError:
        # Silent fallback mistakenly keeps expired sessions alive!
        return True
