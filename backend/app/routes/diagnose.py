"""POST /diagnose endpoint orchestrating Recall -> Read Files -> Diagnose -> Propose."""

import time

from fastapi import APIRouter

from app.deps import get_github_service, get_hindsight_service, get_llm_service
from app.schemas import (
    DiagnoseRequest,
    DiagnoseResponse,
    DiagnosisResult,
    RecalledMemoryItem,
    TraceStep,
)
from app.services.github import parse_repo_url

router = APIRouter(tags=["diagnose"])


@router.post("/diagnose", response_model=DiagnoseResponse)
async def diagnose_bug(payload: DiagnoseRequest) -> DiagnoseResponse:
    username = payload.username.strip()
    github = get_github_service()
    hindsight = get_hindsight_service()
    llm = get_llm_service()

    trace: list[TraceStep] = []

    # 1. Understand
    t0 = time.perf_counter()
    ident = parse_repo_url(payload.repo_url)
    trace.append(
        TraceStep(
            step="understand",
            title="Understand",
            status="done",
            detail=f"Parsed {ident.full_name} and bug report for developer '{username}'.",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )

    # 2. Recall (from both dev-{username} and repo-{owner}-{name})
    t1 = time.perf_counter()
    recalled: list[dict] = []
    if payload.use_memory:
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
        trace.append(
            TraceStep(
                step="recall",
                title="Recall",
                status="done",
                detail=recall_detail,
                duration_ms=int((time.perf_counter() - t1) * 1000),
            )
        )
    else:
        trace.append(
            TraceStep(
                step="recall",
                title="Recall",
                status="skipped",
                detail="Memory toggle is OFF — skipping Hindsight recall.",
                duration_ms=0,
            )
        )

    # 3. Read files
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
    trace.append(
        TraceStep(
            step="read_files",
            title="Read files",
            status="done",
            detail=f"Inspected {len(inspected)} file(s): {', '.join(inspected) or 'none'}",
            duration_ms=int((time.perf_counter() - t2) * 1000),
        )
    )

    # 4. Diagnose
    t3 = time.perf_counter()
    diagnosis_dict, provider, model = await llm.diagnose_bug(
        repo_full_name=overview["full_name"],
        bug_description=payload.bug_description,
        file_contents=file_contents,
        recalled_memories=recalled,
        use_memory=payload.use_memory,
    )
    trace.append(
        TraceStep(
            step="diagnose",
            title="Diagnose",
            status="done",
            detail=f"Analyzed root cause using {provider} ({model}).",
            duration_ms=int((time.perf_counter() - t3) * 1000),
        )
    )

    # 5. Propose
    t4 = time.perf_counter()
    diagnosis_model = DiagnosisResult(**diagnosis_dict)
    trace.append(
        TraceStep(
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
    )

    return DiagnoseResponse(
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
