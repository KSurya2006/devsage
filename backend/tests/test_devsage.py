"""Automated unit and API contract tests for DevSage backend."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings
from app.main import app
from app.memory.hindsight_service import (
    _infer_outcome,
    dev_bank_id,
    repo_bank_id,
    sanitize_bank_part,
)
from app.services.github import GitHubServiceError, _should_keep_path, parse_repo_url
from app.services.llm import LLMService, LLMServiceError, _extract_json_object


def test_parse_repo_url_valid_variants():
    assert parse_repo_url("https://github.com/KSurya2006/devsage").full_name == "KSurya2006/devsage"
    assert parse_repo_url("https://github.com/KSurya2006/devsage.git").full_name == "KSurya2006/devsage"
    assert (
        parse_repo_url("https://github.com/KSurya2006/devsage/tree/main/backend").full_name
        == "KSurya2006/devsage"
    )
    assert parse_repo_url("KSurya2006/devsage-demo-repo-a").full_name == "KSurya2006/devsage-demo-repo-a"


def test_parse_repo_url_invalid_raises_400():
    for bad in ("", "not-a-url", "https://gitlab.com/user/repo", "https://github.com/onlyowner"):
        with pytest.raises(GitHubServiceError) as exc_info:
            parse_repo_url(bad)
        assert exc_info.value.status_code == 400


def test_should_keep_path_filters_ignored_and_binaries():
    assert _should_keep_path("backend/app/main.py") is True
    assert _should_keep_path("frontend/src/App.jsx") is True
    assert _should_keep_path("frontend/node_modules/react/index.js") is False
    assert _should_keep_path("frontend/package-lock.json") is False
    assert _should_keep_path("assets/logo.png") is False
    assert _should_keep_path(".git/config") is False


def test_hindsight_bank_sanitization_and_outcome_inference():
    assert sanitize_bank_part("Alice.Dev@1") == "alice-dev-1"
    assert dev_bank_id("Demo Live") == "dev-demo-live"
    assert repo_bank_id("KSurya2006", "devsage-demo-repo-a") == "repo-ksurya2006-devsage-demo-repo-a"

    assert _infer_outcome(["outcome:failed", "do-not-try"], None, "text") == "failed"
    assert _infer_outcome(None, {"outcome": "worked"}, "text") == "worked"
    assert _infer_outcome(None, None, "DO NOT TRY THIS APPROACH AGAIN") == "failed"


def test_extract_json_object_parses_fenced_and_rejects_invalid():
    fenced = '```json\n{"root_cause": "naive datetime", "confidence": 0.9}\n```'
    parsed = _extract_json_object(fenced)
    assert parsed["root_cause"] == "naive datetime"

    with pytest.raises(LLMServiceError):
        _extract_json_object("plain non-json text without braces")


@pytest.mark.anyio
async def test_diagnose_bug_citation_and_do_not_try_guard(monkeypatch):
    llm = LLMService(Settings(gemini_api_key="dummy"))
    mock_payload = (
        '{"root_cause":"tz mismatch","bug_type":"datetime-timezone",'
        '"affected_files":["app.py"],"fix_explanation":"use utc",'
        '"fix_diff":"-a\\n+b","suggested_test":"assert True","confidence":0.95,'
        '"memories_used":[{"id":"m1","summary":"s","relevance":"r","outcome":"worked"}],'
        '"do_not_try":["Do not strip tzinfo"]}'
    )
    monkeypatch.setattr(
        llm,
        "_generate",
        AsyncMock(return_value=(mock_payload, "gemini", "gemini-3.1-flash-lite")),
    )

    # Empty recalled memories -> guard strips hallucinated memories_used and do_not_try
    res_empty, _, _ = await llm.diagnose_bug(
        repo_full_name="KSurya2006/devsage-demo-repo-a",
        bug_description="TypeError",
        file_contents={"app.py": "print(1)"},
        recalled_memories=[],
        use_memory=True,
    )
    assert res_empty["memories_used"] == []
    assert res_empty["do_not_try"] == []

    # Worked-only recall -> preserves memories_used, strips do_not_try
    res_worked, _, _ = await llm.diagnose_bug(
        repo_full_name="KSurya2006/devsage-demo-repo-b",
        bug_description="TypeError",
        file_contents={"app.py": "print(1)"},
        recalled_memories=[{"id": "m1", "outcome": "worked", "text": "Use UTC"}],
        use_memory=True,
    )
    assert len(res_worked["memories_used"]) == 1
    assert res_worked["do_not_try"] == []

    # Failed recall present -> preserves both memories_used and do_not_try
    res_failed, _, _ = await llm.diagnose_bug(
        repo_full_name="KSurya2006/devsage-demo-repo-b",
        bug_description="TypeError",
        file_contents={"app.py": "print(1)"},
        recalled_memories=[
            {
                "id": "m2",
                "outcome": "failed",
                "repo": "KSurya2006/devsage-demo-repo-a",
                "date": "2026-12-17",
                "text": "DO NOT TRY",
            }
        ],
        use_memory=True,
    )
    assert len(res_failed["memories_used"]) == 1
    assert res_failed["memories_used"][0]["repo"] == "KSurya2006/devsage-demo-repo-a"
    assert res_failed["do_not_try"] == ["Do not strip tzinfo"]
    assert res_failed["root_cause_summary"]


def test_diagnose_stream_endpoint_emits_steps_and_result(monkeypatch):
    from app.routes import diagnose as diagnose_route

    async def fake_pipeline(_payload):
        yield {
            "event": "step",
            "data": {
                "step": "understand",
                "title": "Understand",
                "status": "done",
                "detail": "ok",
                "duration_ms": 1,
            },
        }
        yield {
            "event": "result",
            "data": {
                "username": "alice",
                "repo": "KSurya2006/devsage-demo-repo-a",
                "use_memory": True,
                "provider": "gemini",
                "model": "gemini-3.1-flash-lite",
                "files_inspected": ["app.py"],
                "diagnosis": {
                    "root_cause_summary": "Naive vs aware datetime comparison",
                    "root_cause": "Full explanation",
                    "bug_type": "datetime-timezone",
                    "affected_files": ["app.py"],
                    "fix_explanation": "Use UTC aware",
                    "fix_diff": "-a\n+b",
                    "suggested_test": "assert True",
                    "confidence": 0.9,
                    "memories_used": [],
                    "do_not_try": [],
                },
                "trace": [],
                "recalled_memories": [],
            },
        }

    monkeypatch.setattr(diagnose_route, "_run_diagnosis_pipeline", fake_pipeline)
    client = TestClient(app)
    resp = client.post(
        "/diagnose/stream",
        json={
            "username": "alice",
            "repo_url": "https://github.com/KSurya2006/devsage-demo-repo-a",
            "bug_description": "TypeError on datetime",
            "use_memory": True,
        },
    )
    assert resp.status_code == 200
    assert "text/event-stream" in resp.headers["content-type"]
    assert '"event": "step"' in resp.text
    assert '"event": "result"' in resp.text


def test_api_validation_and_bad_url_contracts():
    client = TestClient(app)

    root = client.get("/")
    assert root.status_code == 200
    assert root.json()["docs"] == "/docs"

    bad_analyze = client.post("/repo/analyze", json={"repo_url": "not-a-github-url"})
    assert bad_analyze.status_code == 400
    assert "Invalid GitHub repository URL" in bad_analyze.json()["detail"]

    bad_feedback = client.post(
        "/feedback",
        json={
            "username": "alice",
            "repo_url": "https://github.com/KSurya2006/devsage-demo-repo-a",
            "bug_description": "bug",
            "diagnosis": {},
            "outcome": "unknown",
        },
    )
    assert bad_feedback.status_code == 422

    bad_session = client.post("/session", json={"username": ""})
    assert bad_session.status_code == 422

    bad_memories = client.get("/memories")
    assert bad_memories.status_code == 422
