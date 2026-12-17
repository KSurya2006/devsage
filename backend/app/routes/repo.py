"""POST /repo/analyze endpoint for inspecting a GitHub repository."""

from fastapi import APIRouter

from app.deps import get_github_service, get_llm_service
from app.schemas import RepoAnalyzeRequest, RepoAnalyzeResponse

router = APIRouter(tags=["repo"])


@router.post("/repo/analyze", response_model=RepoAnalyzeResponse)
async def analyze_repo(payload: RepoAnalyzeRequest) -> RepoAnalyzeResponse:
    github = get_github_service()
    llm = get_llm_service()

    overview = await github.fetch_repo_overview(payload.repo_url)
    summary = await llm.summarize_repo(
        full_name=overview["full_name"],
        description=overview["description"],
        languages=overview["languages"],
        files=overview["files"],
    )
    return RepoAnalyzeResponse(
        owner=overview["owner"],
        repo=overview["repo"],
        full_name=overview["full_name"],
        default_branch=overview["default_branch"],
        languages=overview["languages"],
        files=overview["files"],
        total_files=overview["total_files"],
        summary=summary,
    )
