"""Pydantic request and response schemas for DevSage API."""

from typing import Any, Literal
from pydantic import BaseModel, Field


class ServiceStatus(BaseModel):
    connected: bool
    detail: str
    extra: dict[str, Any] = Field(default_factory=dict)


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    hindsight: ServiceStatus
    llm: ServiceStatus
    github: ServiceStatus


class SessionRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)


class SessionResponse(BaseModel):
    username: str
    bank_id: str
    ready: bool


class RepoAnalyzeRequest(BaseModel):
    repo_url: str = Field(..., min_length=3)


class RepoAnalyzeResponse(BaseModel):
    owner: str
    repo: str
    full_name: str
    default_branch: str
    languages: dict[str, int]
    files: list[str]
    total_files: int
    summary: str


class DiagnoseRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    repo_url: str = Field(..., min_length=3)
    bug_description: str = Field(..., min_length=5, max_length=6000)
    use_memory: bool = True


class MemoryReference(BaseModel):
    id: str = ""
    summary: str
    relevance: str = ""
    outcome: str = "worked"
    source_bank: str = "dev"
    repo: str = ""
    date: str = ""


class DiagnosisResult(BaseModel):
    root_cause_summary: str = ""
    root_cause: str
    bug_type: str = "general"
    affected_files: list[str] = Field(default_factory=list)
    fix_explanation: str
    fix_diff: str
    suggested_test: str
    confidence: float = Field(default=0.7, ge=0.0, le=1.0)
    memories_used: list[MemoryReference] = Field(default_factory=list)
    do_not_try: list[str] = Field(default_factory=list)


class TraceStep(BaseModel):
    step: str
    title: str
    status: Literal["running", "done", "skipped", "error"]
    detail: str
    duration_ms: int = 0


class RecalledMemoryItem(BaseModel):
    id: str
    text: str
    source_bank: str
    outcome: str
    repo: str = ""
    date: str = ""
    tags: list[str] = Field(default_factory=list)
    context: str | None = None


class DiagnoseResponse(BaseModel):
    username: str
    repo: str
    use_memory: bool
    provider: str
    model: str
    files_inspected: list[str]
    diagnosis: DiagnosisResult
    trace: list[TraceStep]
    recalled_memories: list[RecalledMemoryItem] = Field(default_factory=list)


class FeedbackRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    repo_url: str = Field(..., min_length=3)
    bug_description: str = Field(..., min_length=3, max_length=6000)
    diagnosis: dict[str, Any]
    outcome: Literal["worked", "failed"]
    note: str = ""
    used_memory: bool = False


class FeedbackResponse(BaseModel):
    success: bool
    outcome: Literal["worked", "failed"]
    dev_bank_id: str
    repo_bank_id: str
    document_id: str
    message: str


class MemoryListItem(BaseModel):
    id: str
    document_id: str | None = None
    repo: str = "unknown"
    bug_type: str = "general"
    outcome: str = "worked"
    solved_from: str = "scratch"
    date: str | None = None
    fact_type: str | None = None
    context: str | None = None
    text: str
    tags: list[str] = Field(default_factory=list)


class MemoriesStats(BaseModel):
    total: int
    worked_count: int
    failed_count: int
    from_memory_count: int
    from_scratch_count: int


class MemoriesResponse(BaseModel):
    username: str
    bank_id: str
    memories: list[MemoryListItem]
    stats: MemoriesStats


class InsightsResponse(BaseModel):
    username: str
    bank_id: str
    summary: str
    recurring_patterns: list[str] = Field(default_factory=list)
    anti_patterns: list[str] = Field(default_factory=list)
    prevention_checklist: list[str] = Field(default_factory=list)
    based_on_count: int = 0
    raw_text: str = ""
