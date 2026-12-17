"""POST /feedback endpoint to retain verified fixes or failed DO-NOT-TRY attempts."""

from fastapi import APIRouter

from app.deps import get_hindsight_service
from app.schemas import FeedbackRequest, FeedbackResponse
from app.services.github import parse_repo_url

router = APIRouter(tags=["feedback"])


@router.post("/feedback", response_model=FeedbackResponse)
async def submit_feedback(payload: FeedbackRequest) -> FeedbackResponse:
    username = payload.username.strip()
    ident = parse_repo_url(payload.repo_url)

    retained = await get_hindsight_service().retain_feedback(
        username=username,
        owner=ident.owner,
        repo=ident.repo,
        bug_description=payload.bug_description,
        diagnosis=payload.diagnosis,
        outcome=payload.outcome,
        note=payload.note.strip(),
        used_memory=payload.used_memory,
    )
    msg = (
        "Verified fix retained to your developer and repository Hindsight banks."
        if payload.outcome == "worked"
        else "Failed attempt retained as a DO-NOT-TRY anti-pattern to both Hindsight banks."
    )
    return FeedbackResponse(
        success=True,
        outcome=payload.outcome,
        dev_bank_id=retained["dev_bank_id"],
        repo_bank_id=retained["repo_bank_id"],
        document_id=retained["document_id"],
        message=msg,
    )
