"""Minimal FastAPI service demonstrating random user logout due to JWT datetime bug."""

from fastapi import FastAPI, Header, HTTPException
from auth.jwt_handler import issue_access_token, verify_access_token

app = FastAPI(title="Repo A - JWT Auth Service")


@app.post("/login")
def login(user_id: str):
    return {"access_token": issue_access_token(user_id)}


@app.get("/me")
def me(authorization: str = Header(...)):
    token = authorization.removeprefix("Bearer ").strip()
    try:
        payload = verify_access_token(token)
        return {"user_id": payload["sub"], "status": "authenticated"}
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Logged out: {exc}") from exc
