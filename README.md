# DevSage — The Debugger That Remembers

> Built for **Hack With Hyderabad 4.0** · Theme: *"AI Agents That Learn Using Hindsight"* · Track: **Engineering & DevOps**

## Problem
Modern AI debugging assistants are stateless: every new session or repository starts from zero. Developers repeatedly waste time re-diagnosing the exact same bug families (e.g., timezone-naive vs. timezone-aware datetimes, JWT validation edge cases, null/type coercion pitfalls) and sometimes re-attempting fixes that already failed before.

## Solution
**DevSage** is an AI debugging agent powered by **Hindsight** long-term memory, **Google Gemini** (with optional **Groq** rate-limit/quota fallback), and the **GitHub REST API**. Before reading code or proposing a patch, DevSage recalls the developer's verified fixes and explicit **DO-NOT-TRY** failed attempts across all past sessions and repositories—so you never debug the same bug twice.

## Features
- **5-Step Agent Trace**: `Understand → Recall → Read files → Diagnose → Propose` displayed live.
- **Dual-Bank Hindsight Memory**: Isolated per-developer (`dev-{username}`) and per-repository (`repo-{owner}-{name}`) memory banks.
- **Memory ON / OFF Toggle**: Compare memory-augmented debugging against a cold-start baseline on the same bug.
- **Verified-Only & Anti-Pattern Retention**: Marking a fix **Worked** stores a verified solution; marking it **Failed** stores a `DO-NOT-TRY` warning.
- **Memory Dashboard**: Inspect all retained memories by repo, bug type, outcome, and date, plus track **Bugs solved from memory vs from scratch**.
- **Developer Bug Profile**: Uses Hindsight `reflect` to synthesize recurring bug patterns, anti-patterns to avoid, and a personal prevention checklist.

## Architecture
```
+-----------------------------+        HTTP/JSON        +------------------------------------+
|   React + Vite + Tailwind   | <---------------------> |       FastAPI Debug Agent          |
|  Debug | Dashboard | Profile|                         | Understand->Recall->Read->Diagnose |
+-----------------------------+                         +----+---------------+---------------+
                                                             |               |
                                    +------------------------+               +------------------------+
                                    v                                                                 v
                     +-----------------------------+                                   +-----------------------------+
                     |       Hindsight Cloud       |                                   |  GitHub REST + Gemini LLM   |
                     |  dev-{user} & repo-{o}-{r}  |                                   | (optional Groq fallback)    |
                     +-----------------------------+                                   +-----------------------------+
```

## How Hindsight Is Used
1. **Dual-Bank Isolation (`dev-{username}` & `repo-{owner}-{name}`)**:
   - `dev-{username}` stores a developer's bug history across **all** repositories.
   - `repo-{owner}-{name}` stores repository-specific pitfalls.
   - Both banks are ensured idempotently via `client.acreate_bank(...)` before any retain/recall/reflect call.
2. **Pre-Diagnosis Recall (`arecall`)**:
   - At the start of `POST /diagnose` (when `use_memory=true`), DevSage recalls from **both** the developer bank and the repository bank.
3. **Verified-Only & Anti-Pattern Retention (`aretain`)**:
   - Raw debugging context (repo, affected files, bug description, root cause, fix explanation, diff, and developer note) is retained **only** when the user clicks **Worked** or **Failed** (`POST /feedback`).
   - **Worked** fixes carry tags `outcome:worked`, `repo:{owner}/{repo}`, `bug_type:{slug}`, and `solved_from:memory|scratch`.
   - **Failed** fixes carry `outcome:failed` and `do-not-try` so future diagnoses surface explicit **DO NOT TRY** warnings.
   - Retain and recall are never chained in the same request because Hindsight indexing is asynchronous.
4. **Developer Bug Profile (`areflect`)**:
   - `GET /insights` runs `client.areflect(...)` on `dev-{username}` with a targeted prompt and JSON schema to synthesize recurring bug patterns, anti-patterns, and a tailored prevention checklist.
5. **Memory Listing & Deletion Notes (`alist_memories` / `documents.delete_document`)**:
   - `GET /memories` lists memory units via `client.alist_memories(...)`.
   - Note on `DELETE /memories/{id}`: `hindsight-client` does not expose a single memory-unit delete endpoint (`client.memory` only exposes `clear_bank_memories`), so DevSage attaches a unique `document_id` on every `aretain` call and implements `DELETE /memories/{id}` by looking up the unit's `document_id` via `aget_memory` and calling `client.documents.delete_document`.

---

## Project Structure
```
DevSage/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── deps.py
│   │   ├── schemas.py
│   │   ├── memory/hindsight_service.py
│   │   ├── routes/ (health, session, repo, diagnose, feedback, memories, insights)
│   │   └── services/ (github.py, llm.py)
│   ├── requirements.txt
│   ├── .env.example
│   ├── render.yaml
│   └── test_hindsight.py
├── frontend/
│   ├── src/
│   │   ├── pages/ (DebugPage, MemoryDashboardPage, BugProfilePage, AboutPage)
│   │   ├── components/ (Sidebar, TopBar, AgentTrace)
│   │   ├── services/api.js
│   │   └── App.jsx
│   ├── package.json
│   ├── .env.example
│   └── vercel.json
├── demo-repos/
│   ├── repo-a-jwt-auth/
│   ├── repo-b-session-guard/
│   ├── push_demo_repos.ps1
│   └── README.md
└── README.md
```

---

## Environment Variables
See [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example):

| Variable | Where | Description |
|---|---|---|
| `HINDSIGHT_API_KEY` | Backend | Hindsight Cloud API key |
| `HINDSIGHT_BASE_URL` | Backend | `https://api.hindsight.vectorize.io` |
| `GEMINI_API_KEY` | Backend | Google Gemini API key |
| `GEMINI_MODEL` | Backend | Default `gemini-3.1-flash-lite` |
| `GROQ_API_KEY` | Backend (optional) | Fallback on Gemini 429/503/quota errors |
| `GITHUB_TOKEN` | Backend (optional) | Raises GitHub API limit from 60 to 5,000 req/hr |
| `FRONTEND_ORIGIN` | Backend | Allowed CORS origin(s), e.g. `https://your-app.vercel.app` |
| `VITE_API_URL` | Frontend | Deployed backend URL, e.g. `https://devsage-backend.onrender.com` |

---

## Local Setup

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in HINDSIGHT_API_KEY and GEMINI_API_KEY in backend/.env
uvicorn app.main:app --reload --port 8000
```
API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173`.

---

## Deployment Guide (Render Backend + Netlify Frontend)

> Note: Netlify hosts the static React/Vite frontend (`frontend/dist`), while the Python FastAPI backend deploys to Render (`backend/render.yaml`).

### Step 1: Push Project & Demo Repos to GitHub
Push this repository to a public GitHub repo (e.g., `https://github.com/<your-username>/devsage`), and push `demo-repos/repo-a-jwt-auth` and `demo-repos/repo-b-session-guard` as two public GitHub repos using `demo-repos/push_demo_repos.ps1`.

### Step 2: Deploy Backend on Render
1. Go to [Render Dashboard](https://dashboard.render.com) → **New +** → **Web Service** (or **Blueprint** using `backend/render.yaml`).
2. Connect your `devsage` GitHub repo and set:
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. In Render → **Environment** → **Environment Variables**, add:
   - `HINDSIGHT_API_KEY` = your Hindsight key
   - `HINDSIGHT_BASE_URL` = `https://api.hindsight.vectorize.io`
   - `GEMINI_API_KEY` = your Gemini key
   - `GEMINI_MODEL` = `gemini-3.1-flash-lite`
   - `GROQ_API_KEY` = (optional) your Groq key
   - `GITHUB_TOKEN` = (optional) GitHub personal access token
   - `FRONTEND_ORIGIN` = (set after deploying Netlify, e.g. `https://your-site.netlify.app`)
4. Deploy and verify `https://<your-render-service>.onrender.com/health` and `/docs`.

### Step 3: Deploy Frontend on Netlify
1. Go to [Netlify](https://app.netlify.com) → **Add new site** → **Import an existing project** → connect GitHub and select your `devsage` repo.
2. Netlify will automatically read the root `netlify.toml` (or set **Base directory**: `frontend`, **Build command**: `npm run build`, **Publish directory**: `frontend/dist`).
3. Under **Site configuration → Environment variables** (or **Show advanced → New variable** during setup), add:
   - **Key**: `VITE_API_URL`
   - **Value**: `https://<your-render-service>.onrender.com` (no trailing slash)
4. Click **Deploy site** (if you add `VITE_API_URL` after the first build, trigger **Deploys → Trigger deploy → Clear cache and deploy site** so Vite embeds the backend URL).
5. Copy your live Netlify URL (e.g., `https://devsage-app.netlify.app`), go back to **Render → Environment Variables → `FRONTEND_ORIGIN`**, paste that exact URL, and redeploy Render so CORS allows your Netlify site.

*(Alternative: Vercel is also supported via `frontend/vercel.json` with Root Directory `frontend` and `VITE_API_URL` set in Project Environment Variables.)*

---

## End-to-End Demo Script
1. Push `demo-repos/repo-a-jwt-auth` and `demo-repos/repo-b-session-guard` to public GitHub repos (see [`demo-repos/README.md`](demo-repos/README.md)).
2. Open DevSage, verify top-bar pills show **Hindsight connected**, **LLM connected**, and **GitHub connected**.
3. Pick username `alice` → check **Memory Dashboard** is empty.
4. On **Debug** (Memory **ON**), paste Repo A's URL and bug:
   `Users randomly logged out on GET /me with TypeError: can't compare offset-naive and offset-aware datetimes.`
   → Observe `"No relevant memory – new problem"` and proposed fix.
5. Test marking a failed approach with **Failed** (e.g., note: `"Stripping tzinfo with .replace(tzinfo=None) broke offset comparisons"`), then re-run and mark the proper UTC-aware fix as **Worked**.
6. Wait ~5 seconds for Hindsight async indexing, verify both appear in **Memory Dashboard** with `worked` / `failed` tags.
7. Paste Repo B's URL and bug:
   `Expired sessions with naive ISO timestamps like 2020-01-01T00:00:00 are accepted as active.`
   → With Memory **ON**, DevSage recalls Repo A's fix and surfaces the **DO NOT TRY** warning. Toggle Memory **OFF** to compare the cold-start baseline.
8. Open **Bug Profile** and generate a personalized profile via Hindsight `reflect`.
9. Switch username to `bob` in the top bar and confirm complete memory isolation.

## Roadmap
- Sandboxed test execution for proposed patches
- VS Code extension with inline Hindsight recall
- Automated GitHub PR review warnings for past anti-patterns
- Team-shared organization memory banks
