"""GET /insights endpoint generating the developer Bug Profile via Hindsight reflect."""

from fastapi import APIRouter, Query

from app.deps import get_hindsight_service
from app.schemas import InsightsResponse

router = APIRouter(tags=["insights"])


@router.get("/insights", response_model=InsightsResponse)
async def get_insights(username: str = Query(..., min_length=1, max_length=64)) -> InsightsResponse:
    data = await get_hindsight_service().reflect_bug_profile(username.strip())
    return InsightsResponse(**data)
