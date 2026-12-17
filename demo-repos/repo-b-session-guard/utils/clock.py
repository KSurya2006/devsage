"""Clock helper used by Session Guard."""

from datetime import datetime, timezone


def current_utc() -> datetime:
    """Return current timezone-aware UTC time."""
    return datetime.now(timezone.utc)
