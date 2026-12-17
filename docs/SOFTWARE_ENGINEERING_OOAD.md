# DevSage — Software Engineering & OOAD Specification

## 1. Software Engineering Overview

### 1.1 Problem & Scope
Stateless AI debugging tools forget past investigations across sessions and repositories. **DevSage** introduces persistent, dual-bank long-term memory (**Hindsight**) into a layered web application so verified fixes transfer across repositories and failed fixes become explicit **DO-NOT-TRY** warnings.

### 1.2 Functional Requirements (FR)
- **FR-1 Health Telemetry:** `GET /health` verifies live connectivity to Hindsight Cloud (`aget_version`), Gemini/Groq LLM (`models.get`), and GitHub REST API (`/rate_limit`).
- **FR-2 Developer Session:** `POST /session` initializes an isolated developer memory bank (`dev-{username}`).
- **FR-3 Repository Inspection:** `POST /repo/analyze` parses a GitHub URL, fetches languages and filtered file tree, and summarizes the codebase via LLM.
- **FR-4 Memory-Augmented Diagnosis:** `POST /diagnose` runs a 5-stage pipeline (`Understand → Recall → Read files → Diagnose → Propose`), recalling from both `dev-{username}` and `repo-{owner}-{name}` when `use_memory=true`.
- **FR-5 Verified & Anti-Pattern Feedback:** `POST /feedback` retains raw debugging context to both banks tagged as `outcome:worked` or `outcome:failed` (`do-not-try`).
- **FR-6 Memory Dashboard & Deletion:** `GET /memories` lists developer memories grouped by document with `worked`/`failed` and `from_memory`/`from_scratch` counters; `DELETE /memories/{id}` removes backing Hindsight documents.
- **FR-7 Bug Profile Reflection:** `GET /insights` synthesizes recurring bug patterns, anti-patterns, and a personal prevention checklist via Hindsight `areflect`.

### 1.3 Non-Functional Requirements (NFR)
- **Isolation:** Memory banks are scoped per developer (`dev-{username}`) and per repository (`repo-{owner}-{name}`).
- **Resilience & Graceful Degradation:** Domain exceptions (`GitHubServiceError`, `LLMServiceError`, `HindsightServiceError`) map to explicit HTTP status codes (`400`, `401`, `402`, `403`, `404`, `429`, `502`, `503`) via FastAPI exception handlers; `LLMService` falls back from Gemini to Groq on `429`/`503`/quota errors when `GROQ_API_KEY` is configured.
- **Security:** Secrets reside strictly in server environment variables; CORS restricts browser origins via `FRONTEND_ORIGIN`.
- **Quota & Context Efficiency:** Unauthenticated public file reads prefer `raw.githubusercontent.com` to conserve GitHub REST quota; file contents are capped (`15,000` chars/file, `55,000` chars total).

### 1.4 Architectural Style & Design Patterns
- **Layered Architecture:**
  1. **Presentation Layer (`frontend/src/pages`, `components`)**: React SPA communicating via `api.js`.
  2. **API / Controller Layer (`backend/app/routes`)**: Thin FastAPI routers validating DTOs (`schemas.py`).
  3. **Service / Gateway Layer (`backend/app/services`, `backend/app/memory`)**: Encapsulates external SDK/HTTP protocols (`GitHubService`, `LLMService`, `HindsightService`).
- **Design Patterns Applied:**
  - **Singleton / Cached Provider (`@lru_cache`):** `get_settings()` in `config.py` and `get_github_service()`, `get_llm_service()`, `get_hindsight_service()` in `deps.py`.
  - **Facade / Gateway:** `HindsightService`, `GitHubService`, and `LLMService` isolate third-party SDK details from route handlers.
  - **Strategy / Fallback:** `LLMService._generate()` selects Gemini (`google-genai`) as primary and transparently falls back to `_call_groq()` on quota/availability faults.
  - **DTO (Data Transfer Object):** Pydantic models in `schemas.py` enforce strict request/response contracts.

---

## 2. Object-Oriented Analysis and Design (OOAD)

### 2.1 UML Class Diagram
```mermaid
classDiagram
    class Settings {
        +str hindsight_api_key
        +str hindsight_base_url
        +str gemini_api_key
        +str gemini_model
        +str groq_api_key
        +str github_token
        +str frontend_origin
        +cors_origins() list~str~
    }

    class RepoIdentifier {
        +str owner
        +str repo
        +full_name() str
    }

    class GitHubService {
        -Settings settings
        +check_health() dict
        +fetch_repo_overview(repo_url, max_files) dict
        +fetch_files_content(owner, repo, branch, paths) dict
    }

    class LLMService {
        -Settings settings
        +check_health() dict
        +summarize_repo(full_name, description, languages, files) str
        +select_relevant_files(bug_description, files) list~str~
        +diagnose_bug(repo_full_name, bug_description, file_contents, recalled_memories, use_memory) tuple
        -_generate(prompt, response_schema) tuple
        -_call_groq(prompt, json_mode) tuple
    }

    class HindsightService {
        -Settings settings
        -set~str~ _ensured_banks
        +check_health() dict
        +ensure_bank(bank_id, kind) None
        +recall_for_diagnosis(username, owner, repo, bug_description) list~dict~
        +retain_feedback(username, owner, repo, bug_description, diagnosis, outcome, note, used_memory) dict
        +list_dev_memories(username) dict
        +delete_dev_memory(username, memory_id) dict
        +reflect_bug_profile(username) dict
    }

    class DiagnoseRequest {
        +str username
        +str repo_url
        +str bug_description
        +bool use_memory
    }

    class DiagnosisResult {
        +str root_cause
        +str bug_type
        +list~str~ affected_files
        +str fix_explanation
        +str fix_diff
        +str suggested_test
        +float confidence
        +list~MemoryReference~ memories_used
        +list~str~ do_not_try
    }

    GitHubService --> Settings : reads
    GitHubService ..> RepoIdentifier : parses
    LLMService --> Settings : reads
    HindsightService --> Settings : reads
    DiagnoseRequest ..> DiagnosisResult : produces
```

### 2.2 UML Sequence Diagram (End-to-End Cross-Repo Memory Loop)
```mermaid
sequenceDiagram
    actor Dev as Developer (React UI)
    participant API as FastAPI (/diagnose & /feedback)
    participant HS as Hindsight Cloud
    participant GH as GitHub REST API
    participant LLM as Gemini / Groq LLM

    Dev->>API: POST /diagnose (Repo A, bug, use_memory=true)
    API->>HS: arecall(dev-{user}) + arecall(repo-{A})
    HS-->>API: [] (empty bank)
    API->>GH: GET repo tree + selected files
    GH-->>API: Source files
    API->>LLM: diagnose_bug(files, memories=[])
    LLM-->>API: Diagnosis JSON (memories_used=[], do_not_try=[])
    API-->>Dev: Diagnosis + 5-step Trace

    Dev->>API: POST /feedback (outcome="failed" or "worked")
    API->>HS: aretain(dev-{user}, doc_id, tags, metadata)
    API->>HS: aretain(repo-{A}, doc_id, tags, metadata)
    HS-->>API: Retained (indexed asynchronously)

    Dev->>API: POST /diagnose (Repo B, similar bug, use_memory=true)
    API->>HS: arecall(dev-{user}) + arecall(repo-{B})
    HS-->>API: Recalled Repo A fix + DO-NOT-TRY failed attempt
    API->>GH: GET Repo B files
    API->>LLM: diagnose_bug(Repo B files, recalled_memories)
    LLM-->>API: Diagnosis citing Repo A fix + do_not_try warnings
    API-->>Dev: Cross-repo Diagnosis + Memories Used + DO NOT TRY banner
```

### 2.3 UML State Diagram (Bug Memory Lifecycle)
```mermaid
stateDiagram-v2
    [*] --> BugReported
    BugReported --> Diagnosed : POST /diagnose
    Diagnosed --> RetainedWorked : Click "Worked" (outcome:worked)
    Diagnosed --> RetainedFailed : Click "Failed" (outcome:failed, do-not-try)
    RetainedWorked --> Indexed : Hindsight async indexing
    RetainedFailed --> Indexed : Hindsight async indexing
    Indexed --> Recalled : Future /diagnose (arecall)
    Indexed --> Reflected : GET /insights (areflect Bug Profile)
    Indexed --> Deleted : DELETE /memories/{id}
    Deleted --> [*]
```

---

## 3. Test Cases Matrix

| ID | Category | Scenario | Expected Result | Verification |
|---|---|---|---|---|
| **TC-01** | Unit | Parse valid/invalid GitHub URLs (`parse_repo_url`) | Valid variants return `owner/repo`; invalid URLs raise `GitHubServiceError(400)` | `pytest` passed |
| **TC-02** | Unit | Path filtering (`_should_keep_path`) | Filters `node_modules/`, `.git/`, lockfiles, binaries; keeps source files | `pytest` passed |
| **TC-03** | Unit | Bank ID sanitization & outcome inference | Normalizes `dev-*`/`repo-*`; infers `worked`/`failed` from tags/metadata/text | `pytest` passed |
| **TC-04** | Unit | Strict JSON extraction & citation guard | Strips markdown fences; prevents hallucinated `memories_used`/`do_not_try` when none recalled | `pytest` passed |
| **TC-05** | API Contract | Validation & error endpoints (`/`, `/repo/analyze`, `/feedback`, `/session`, `/memories`) | Clean `400`/`422` JSON responses without server crash | `pytest` passed |
| **TC-06** | Integration | Hindsight SDK lifecycle (`test_hindsight.py`) | `create_bank`, `retain` (worked + failed), `recall`, `list_memories`, `reflect`, `delete_bank` | Executed (`exit 0`) |
| **TC-07** | Live E2E | `/health` on Render with Hindsight, Gemini, Groq fallback, GitHub token | HTTP `200`, all services connected, `groq_fallback_configured: true`, `4991/5000` GitHub req | Verified live |
| **TC-08** | Live E2E | Diagnose Repo A (`Memory: ON`, empty bank `demo-live`) | Trace completes; `Memories Used` shows `"No relevant memory – new problem"` | Verified on Netlify |
| **TC-09** | Live E2E | Feedback retention (`Failed` + `Worked`) & Memory Dashboard | Both appear after indexing with correct `repo`, `bug_type`, `outcome`, `do-not-try` tags | Verified on Netlify |
| **TC-10** | Persistence | Backend restart between `retain` and `GET /memories` | All retained memories persist across `uvicorn` restart | Verified locally |
| **TC-11** | Live E2E | Diagnose Repo B (`Memory: ON` vs `Memory: OFF`) | `ON` recalls Repo A fix + surfaces `DO NOT TRY` banner; `OFF` skips recall | Verified on Netlify |
| **TC-12** | Live E2E | Bug Profile (`reflect`) & multi-user isolation (`demo-other`) | Non-generic patterns + checklist returned; `demo-other` sees `0` memories | Verified on Netlify |
