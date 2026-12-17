# Repo A: JWT Auth Service (DevSage Demo)

Tiny FastAPI authentication service with a planted `datetime` timezone-naive vs timezone-aware bug in `auth/jwt_handler.py` that causes `verify_access_token` to crash (`TypeError: can't compare offset-naive and offset-aware datetimes`) and log users out.

## Suggested Bug Report for DevSage
> Users are randomly logged out when calling `GET /me`. `verify_access_token` fails with `TypeError: can't compare offset-naive and offset-aware datetimes`.
