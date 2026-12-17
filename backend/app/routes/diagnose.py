"""POST /diagnose and POST /diagnose/stream endpoints orchestrating the 5-step agent loop."""

from __future__ import annotations

import json
import time
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.deps import get_github_service, get_hindsight_service, get_llm_service
from app.memory.hindsight_service import HindsightServiceError
from app.schemas import (
    DiagnoseRequest,
    DiagnoseResponse,
    DiagnosisResult,
    RecalledMemoryItem,
    TraceStep,
)
from app.services.github import GitHubServiceError, parse_repo_url
from app.services.llm import LLMServiceError

router = APIRouter(tags=["diagnose"])


async def _run_diagnosis_pipeline(payload: DiagnoseRequest) -> AsyncIterator[dict[str, Any]]:
    """Run the 5-step debugging pipeline, yielding live step updates and final response."""
    username = payload.username.strip()
    github = get_github_service()
    hindsight = get_hindsight_service()
    llm = get_llm_service()
    trace: list[TraceStep] = []

    # 1. Understand
    yield {
        "event": "step",
        "data": TraceStep(
            step="understand",
            title="Understand",
            status="running",
            detail="Parsing repository URL and bug description...",
            duration_ms=0,
        ).model_dump(),
    }
    t0 = time.perf_counter()
    ident = parse_repo_url(payload.repo_url)
    step_understand = TraceStep(
        step="understand",
        title="Understand",
        status="done",
        detail=f"Parsed {ident.full_name} and bug report for developer '{username}'.",
        duration_ms=int((time.perf_counter() - t0) * 1000),
    )
    trace.append(step_understand)
    yield {"event": "step", "data": step_understand.model_dump()}

    # 2. Recall
    t1 = time.perf_counter()
    recalled: list[dict] = []
    if payload.use_memory:
        yield {
            "event": "step",
            "data": TraceStep(
                step="recall",
                title="Recall",
                status="running",
                detail=f"Querying dev-{username} and repo-{ident.owner}-{ident.repo} in Hindsight...",
                duration_ms=0,
            ).model_dump(),
        }
        recalled = await hindsight.recall_for_diagnosis(
            username=username,
            owner=ident.owner,
            repo=ident.repo,
            bug_description=payload.bug_description,
        )
        recall_detail = (
            f"Recalled {len(recalled)} relevant memory item(s) across dev-{username} and repo-{ident.owner}-{ident.repo}."
            if recalled
            else "No relevant prior memory found — treating as a new problem."
        )
        step_recall = TraceStep(
            step="recall",
            title="Recall",
            status="done",
            detail=recall_detail,
            duration_ms=int((time.perf_counter() - t1) * 1000),
        )
    else:
        step_recall = TraceStep(
            step="recall",
            title="Recall",
            status="skipped",
            detail="Memory toggle is OFF — skipping Hindsight recall.",
            duration_ms=0,
        )
    trace.append(step_recall)
    yield {"event": "step", "data": step_recall.model_dump()}

    # 3. Read files
    yield {
        "event": "step",
        "data": TraceStep(
            step="read_files",
            title="Read files",
            status="running",
            detail="Fetching repository tree and reading relevant files in parallel...",
            duration_ms=0,
        ).model_dump(),
    }
    t2 = time.perf_counter()
    overview = await github.fetch_repo_overview(payload.repo_url)
    selected_paths = await llm.select_relevant_files(
        bug_description=payload.bug_description,
        files=overview["files"],
    )
    file_contents = await github.fetch_files_content(
        owner=overview["owner"],
        repo=overview["repo"],
        branch=overview["default_branch"],
        paths=selected_paths,
    )
    inspected = list(file_contents.keys())
    step_read = TraceStep(
        step="read_files",
        title="Read files",
        status="done",
        detail=f"Inspected {len(inspected)} file(s): {', '.join(inspected) or 'none'}",
        duration_ms=int((time.perf_counter() - t2) * 1000),
    )
    trace.append(step_read)
    yield {"event": "step", "data": step_read.model_dump()}

    # 4. Diagnose
    yield {
        "event": "step",
        "data": TraceStep(
            step="diagnose",
            title="Diagnose",
            status="running",
            detail="Reasoning over source code and recalled memories...",
            duration_ms=0,
        ).model_dump(),
    }
    t3 = time.perf_counter()
    diagnosis_dict, provider, model = await llm.diagnose_bug(
        repo_full_name=overview["full_name"],
        bug_description=payload.bug_description,
        file_contents=file_contents,
        recalled_memories=recalled,
        use_memory=payload.use_memory,
    )
    step_diagnose = TraceStep(
        step="diagnose",
        title="Diagnose",
        status="done",
        detail=f"Analyzed root cause using {provider} ({model}).",
        duration_ms=int((time.perf_counter() - t3) * 1000),
    )
    trace.append(step_diagnose)
    yield {"event": "step", "data": step_diagnose.model_dump()}

    # 5. Propose
    yield {
        "event": "step",
        "data": TraceStep(
            step="propose",
            title="Propose",
            status="running",
            detail="Formatting patch diff and verification test...",
            duration_ms=0,
        ).model_dump(),
    }
    t4 = time.perf_counter()
    diagnosis_model = DiagnosisResult(**diagnosis_dict)
    step_propose = TraceStep(
        step="propose",
        title="Propose",
        status="done",
        detail=(
            f"Prepared patch & test (confidence {int(diagnosis_model.confidence * 100)}%, "
            f"{len(diagnosis_model.memories_used)} memory citation(s), "
            f"{len(diagnosis_model.do_not_try)} DO-NOT-TRY warning(s))."
        ),
        duration_ms=int((time.perf_counter() - t4) * 1000),
    )
    trace.append(step_propose)
    yield {"event": "step", "data": step_propose.model_dump()}

    response = DiagnoseResponse(
        username=username,
        repo=overview["full_name"],
        use_memory=payload.use_memory,
        provider=provider,
        model=model,
        files_inspected=inspected,
        diagnosis=diagnosis_model,
        trace=trace,
        recalled_memories=[RecalledMemoryItem(**m) for m in recalled],
    )
    yield {"event": "result", "data": response.model_dump()}


@router.post("/diagnose", response_model=DiagnoseResponse)
async def diagnose_bug(payload: DiagnoseRequest) -> DiagnoseResponse:
    final_result: dict[str, Any] | None = None
    async for evt in _run_diagnosis_pipeline(payload):
        if evt["event"] == "result":
            final_result = evt["data"]
    assert final_result is not None
    return DiagnoseResponse(**final_result)


@router.post("/diagnose/stream")
async def diagnose_bug_stream(payload: DiagnoseRequest) -> StreamingResponse:
    """Server-Sent Events endpoint streaming live step-by-step trace updates."""

    async def event_generator() -> AsyncIterator[str]:
        try:
            async for evt in _run_diagnosis_pipeline(payload):
                yield f"data: {json.dumps(evt)}\n\n"
        except (GitHubServiceError, LLMServiceError, HindsightServiceError) as exc:
            err = {"event": "error", "detail": exc.message, "status_code": exc.status_code}
            yield f"data: {json.dumps(err)}\n\n"
        except Exception as exc:
            err = {"event": "error", "detail": f"Unexpected error: {exc}", "status_code": 500}
            yield f"data: {json.dumps(err)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
