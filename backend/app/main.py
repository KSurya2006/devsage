"""FastAPI entrypoint for DevSage – The Debugger That Remembers."""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.memory.hindsight_service import HindsightServiceError
from app.routes import diagnose, feedback, health, insights, memories, repo, session
from app.services.github import GitHubServiceError
from app.services.llm import LLMServiceError

settings = get_settings()

app = FastAPI(
    title="DevSage API",
    description="AI debugging agent with Hindsight long-term memory across sessions and repositories.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(GitHubServiceError)
async def github_error_handler(_: Request, exc: GitHubServiceError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.exception_handler(LLMServiceError)
async def llm_error_handler(_: Request, exc: LLMServiceError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.exception_handler(HindsightServiceError)
async def hindsight_error_handler(_: Request, exc: HindsightServiceError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


app.include_router(health.router)
app.include_router(session.router)
app.include_router(repo.router)
app.include_router(diagnose.router)
app.include_router(feedback.router)
app.include_router(memories.router)
app.include_router(insights.router)


@app.get("/")
async def root() -> dict[str, str]:
    return {"name": "DevSage API", "docs": "/docs", "health": "/health"}
