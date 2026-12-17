# Repo B: Session Guard Service (DevSage Demo)

Tiny FastAPI session validation service with a planted naive-vs-aware `datetime` comparison bug in `middleware/session_validator.py` where `TypeError` gets swallowed and expired sessions are mistakenly accepted as active.

## Suggested Bug Report for DevSage
> Expired sessions with naive ISO timestamps like `2020-01-01T00:00:00` are still being accepted as active by `is_session_active` in `middleware/session_validator.py`.
