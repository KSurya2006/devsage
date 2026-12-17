"""GET /health endpoint checking real connectivity to Hindsight, LLM, and GitHub."""

import asyncio

from fastapi import APIRouter

from app.deps import get_github_service, get_hindsight_service, get_llm_service
from app.schemas import HealthResponse, ServiceStatus

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    hs, llm, gh = await asyncio.gather(
        get_hindsight_service().check_health(),
        get_llm_service().check_health(),
        get_github_service().check_health(),
    )
    overall = "ok" if (hs["connected"] and llm["connected"] and gh["connected"]) else "degraded"
    return HealthResponse(
        status=overall,
        hindsight=ServiceStatus(**hs),
        llm=ServiceStatus(**llm),
        github=ServiceStatus(**gh),
    )
