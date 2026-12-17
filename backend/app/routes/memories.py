"""GET /memories and DELETE /memories/{id} endpoints."""

from fastapi import APIRouter, Query

from app.deps import get_hindsight_service
from app.schemas import MemoriesResponse

router = APIRouter(tags=["memories"])


@router.get("/memories", response_model=MemoriesResponse)
async def list_memories(username: str = Query(..., min_length=1, max_length=64)) -> MemoriesResponse:
    data = await get_hindsight_service().list_dev_memories(username.strip())
    return MemoriesResponse(**data)


@router.delete("/memories/{memory_id}")
async def delete_memory(
    memory_id: str,
    username: str = Query(..., min_length=1, max_length=64),
) -> dict:
    return await get_hindsight_service().delete_dev_memory(username.strip(), memory_id)
