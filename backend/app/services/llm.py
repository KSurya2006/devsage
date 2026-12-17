"""LLM integration using Google Gemini (google-genai) with optional Groq fallback."""

from __future__ import annotations

import json
import re
from typing import Any

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import Settings


class LLMServiceError(Exception):
    """User-friendly LLM error with HTTP status code."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


DIAGNOSIS_JSON_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "root_cause_summary": {"type": "STRING"},
        "root_cause": {"type": "STRING"},
        "bug_type": {"type": "STRING"},
        "affected_files": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
        "fix_explanation": {"type": "STRING"},
        "fix_diff": {"type": "STRING"},
        "suggested_test": {"type": "STRING"},
        "confidence": {"type": "NUMBER"},
        "memories_used": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "id": {"type": "STRING"},
                    "summary": {"type": "STRING"},
                    "relevance": {"type": "STRING"},
                    "outcome": {"type": "STRING"},
                    "source_bank": {"type": "STRING"},
                    "repo": {"type": "STRING"},
                    "date": {"type": "STRING"},
                },
                "required": ["summary", "relevance", "outcome"],
            },
        },
        "do_not_try": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
    },
    "required": [
        "root_cause_summary",
        "root_cause",
        "bug_type",
        "affected_files",
        "fix_explanation",
        "fix_diff",
        "suggested_test",
        "confidence",
        "memories_used",
        "do_not_try",
    ],
}

FILE_SELECTION_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "files": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        }
    },
    "required": ["files"],
}


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse JSON safely from LLM text output, stripping markdown fences if present."""
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(0))
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass
    raise LLMServiceError("LLM returned invalid JSON output. Please retry.", status_code=502)


class LLMService:
    """Wrapper around Gemini (google-genai) with optional Groq fallback."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _gemini_client(self) -> genai.Client:
        if not self.settings.gemini_api_key:
            raise LLMServiceError("GEMINI_API_KEY is not configured.", status_code=503)
        return genai.Client(
            api_key=self.settings.gemini_api_key,
            http_options=types.HttpOptions(
                timeout=35000,
                retry_options=types.HttpRetryOptions(attempts=2),
            ),
        )

    async def check_health(self) -> dict[str, Any]:
        """Verify Gemini (and/or Groq) connectivity using real API metadata check."""
        model = self.settings.gemini_model or "gemini-3.1-flash-lite"
        if self.settings.gemini_api_key:
            try:
                client = self._gemini_client()
                model_info = await client.aio.models.get(model=model)
                return {
                    "connected": True,
                    "detail": f"Gemini connected ({model_info.name or model})",
                    "extra": {
                        "provider": "gemini",
                        "model": model,
                        "groq_fallback_configured": bool(self.settings.groq_api_key),
                    },
                }
            except Exception as exc:
                if self.settings.groq_api_key:
                    return {
                        "connected": True,
                        "detail": f"Gemini check failed ({exc}); Groq fallback configured",
                        "extra": {
                            "provider": "groq",
                            "model": self.settings.groq_model,
                            "groq_fallback_configured": True,
                        },
                    }
                return {
                    "connected": False,
                    "detail": f"Gemini error: {exc}",
                    "extra": {"provider": "gemini", "model": model},
                }

        if self.settings.groq_api_key:
            return {
                "connected": True,
                "detail": f"Groq configured ({self.settings.groq_model})",
                "extra": {"provider": "groq", "model": self.settings.groq_model},
            }

        return {
            "connected": False,
            "detail": "Missing GEMINI_API_KEY (and GROQ_API_KEY).",
            "extra": {},
        }

    async def _call_groq(self, prompt: str, json_mode: bool = False) -> tuple[str, str, str]:
        if not self.settings.groq_api_key:
            raise LLMServiceError("GROQ_API_KEY is not configured for fallback.", status_code=503)
        model = self.settings.groq_model or "llama-3.3-70b-versatile"
        payload: dict[str, Any] = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.2,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}

        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.settings.groq_api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
        if resp.status_code == 429:
            raise LLMServiceError(
                "Both Gemini and Groq rate limits were exceeded. Please try again shortly.",
                status_code=429,
            )
        if resp.status_code >= 400:
            raise LLMServiceError(
                f"Groq fallback failed ({resp.status_code}): {resp.text[:200]}",
                status_code=502,
            )
        content = resp.json()["choices"][0]["message"]["content"]
        return content, "groq", model

    async def _generate(
        self,
        prompt: str,
        response_schema: dict[str, Any] | None = None,
    ) -> tuple[str, str, str]:
        """Generate text or structured JSON via Gemini with fallback to Groq on quota/503."""
        model = self.settings.gemini_model or "gemini-3.1-flash-lite"
        if not self.settings.gemini_api_key:
            if self.settings.groq_api_key:
                return await self._call_groq(prompt, json_mode=response_schema is not None)
            raise LLMServiceError("GEMINI_API_KEY is not configured.", status_code=503)

        client = self._gemini_client()
        config: types.GenerateContentConfig | None = None
        if response_schema is not None:
            config = types.GenerateContentConfig(
                response_mime_type="application/json",
                response_json_schema=response_schema,
                temperature=0.2,
            )
        else:
            config = types.GenerateContentConfig(temperature=0.2)

        try:
            response = await client.aio.models.generate_content(
                model=model,
                contents=prompt,
                config=config,
            )
            return (response.text or "").strip(), "gemini", model
        except genai_errors.APIError as exc:
            status = getattr(exc, "code", None) or 500
            err_msg = str(exc)
            should_fallback = status in (429, 503) or "quota" in err_msg.lower() or "rate" in err_msg.lower()
            if should_fallback and self.settings.groq_api_key:
                return await self._call_groq(prompt, json_mode=response_schema is not None)
            if status == 429 or "quota" in err_msg.lower():
                raise LLMServiceError(
                    "Gemini API quota or rate limit exceeded. Configure GROQ_API_KEY for automatic fallback or retry shortly.",
                    status_code=429,
                ) from exc
            if status == 503:
                raise LLMServiceError(
                    f"Gemini model '{model}' is temporarily overloaded (503). Please retry or switch GEMINI_MODEL.",
                    status_code=503,
                ) from exc
            raise LLMServiceError(f"Gemini API error: {err_msg}", status_code=502) from exc

    async def summarize_repo(
        self, full_name: str, description: str, languages: dict[str, int], files: list[str]
    ) -> str:
        """Generate a short architectural summary of a repository."""
        lang_list = ", ".join(list(languages.keys())[:6]) or "Unknown"
        file_sample = "\n".join(files[:60]) or "(empty)"
        prompt = (
            "Summarize this GitHub repository in 2-3 concise sentences for a debugging engineer. "
            "Mention its apparent stack, main modules, and purpose.\n\n"
            f"Repository: {full_name}\n"
            f"Description: {description or 'None'}\n"
            f"Languages: {lang_list}\n"
            f"Files:\n{file_sample}"
        )
        text, _, _ = await self._generate(prompt)
        return text

    async def select_relevant_files(
        self, bug_description: str, files: list[str]
    ) -> list[str]:
        """Ask the LLM to choose 3-5 most relevant files from the repo tree."""
        if not files:
            return []
        if len(files) <= 5:
            return files

        file_list = "\n".join(files[:250])
        prompt = (
            "You are a senior debugging assistant. Select the 3 to 5 files from the repository "
            "most likely related to the reported bug. Only return exact file paths from the list.\n\n"
            f"Bug description:\n{bug_description}\n\n"
            f"Repository files:\n{file_list}"
        )
        raw, _, _ = await self._generate(prompt, response_schema=FILE_SELECTION_SCHEMA)
        parsed = _extract_json_object(raw)
        chosen = [p for p in parsed.get("files", []) if p in files]
        if not chosen:
            return files[:5]
        return chosen[:5]

    async def diagnose_bug(
        self,
        repo_full_name: str,
        bug_description: str,
        file_contents: dict[str, str],
        recalled_memories: list[dict[str, Any]],
        use_memory: bool,
    ) -> tuple[dict[str, Any], str, str]:
        """Analyze code + recalled memories and return strict JSON diagnosis."""
        code_sections = []
        for path, content in file_contents.items():
            code_sections.append(f"=== FILE: {path} ===\n{content}")
        code_block = "\n\n".join(code_sections) if code_sections else "(No readable source files retrieved.)"

        if use_memory and recalled_memories:
            mem_lines = []
            for mem in recalled_memories:
                mem_lines.append(
                    f"- [id={mem.get('id', '')} | source={mem.get('source_bank', 'dev')} | "
                    f"repo={mem.get('repo', '') or 'unknown'} | date={mem.get('date', '') or 'unknown'} | "
                    f"outcome={mem.get('outcome', 'unknown')} | tags={mem.get('tags', [])}]\n"
                    f"  {mem.get('text', '')}"
                )
            memory_block = "\n".join(mem_lines)
        elif use_memory:
            memory_block = "No relevant memories were found in Hindsight."
        else:
            memory_block = "Memory is DISABLED for this run. Diagnose solely from the repository code."

        prompt = (
            "You are DevSage, an AI debugging agent with long-term engineering memory.\n"
            "Analyze the bug report using the provided repository source files and (when enabled) "
            "the developer's and repository's recalled Hindsight memories.\n\n"
            "Instructions:\n"
            "1. Provide `root_cause_summary` as a single crisp one-line summary (under 140 chars), and `root_cause` as the full technical explanation.\n"
            "2. Classify `bug_type` as a concise lowercase slug (e.g. `datetime-timezone`, `auth-jwt`, `null-check`, `sql-query`).\n"
            "3. Provide `fix_diff` as a clean unified diff (`--- a/...`, `+++ b/...`) or clear before/after patch.\n"
            "4. Provide `suggested_test` as a concrete unit test verifying the fix.\n"
            "5. If recalled memories helped inform the diagnosis, list them in `memories_used` with their id, short summary, relevance, outcome (`worked` or `failed`), source_bank, repo, and date. If no memories applied or memory is disabled, return `[]`.\n"
            "6. If any recalled memory represents a FAILED fix / DO-NOT-TRY anti-pattern relevant to this bug, write a concise plain-English warning naming the failed technique and repository (example: 'Stripping tzinfo with .replace(tzinfo=None) (failed in owner/repo)'). Never use angle-bracket placeholders. Otherwise return `[]`.\n"
            "7. Set `confidence` between 0.0 and 1.0.\n"
            "8. Return valid JSON matching the requested schema.\n\n"
            f"Repository: {repo_full_name}\n"
            f"Bug Description:\n{bug_description}\n\n"
            f"Recalled Hindsight Memories:\n{memory_block}\n\n"
            f"Repository Files:\n{code_block}"
        )

        raw, provider, model = await self._generate(prompt, response_schema=DIAGNOSIS_JSON_SCHEMA)
        parsed = _extract_json_object(raw)

        # Normalize expected fields defensively and ensure citations/DO-NOT-TRY
        # strictly reflect actual recalled Hindsight memories.
        has_recalled = bool(use_memory and recalled_memories)
        has_failed_recall = bool(
            use_memory and any(m.get("outcome") == "failed" for m in recalled_memories)
        )
        if not has_recalled:
            parsed["memories_used"] = []
        if not has_failed_recall:
            parsed["do_not_try"] = []
        else:
            parsed["do_not_try"] = [
                str(item).replace("<failed fix>", "that approach").strip()
                for item in parsed["do_not_try"]
                if str(item).strip()
            ]

        parsed.setdefault("root_cause", "Unable to determine root cause.")
        if not parsed.get("root_cause_summary"):
            first_sentence = str(parsed["root_cause"]).split(".")[0].strip()
            parsed["root_cause_summary"] = first_sentence[:140]
        parsed.setdefault("bug_type", "general")
        parsed.setdefault("affected_files", list(file_contents.keys()))
        parsed.setdefault("fix_explanation", "")
        parsed.setdefault("fix_diff", "")
        parsed.setdefault("suggested_test", "")
        try:
            parsed["confidence"] = max(0.0, min(1.0, float(parsed.get("confidence", 0.7))))
        except (TypeError, ValueError):
            parsed["confidence"] = 0.7
        if not isinstance(parsed.get("memories_used"), list):
            parsed["memories_used"] = []
        if not isinstance(parsed.get("do_not_try"), list):
            parsed["do_not_try"] = []

        # Enrich cited memories with exact repo/date from Hindsight recall payload.
        recall_by_id = {m.get("id"): m for m in recalled_memories if m.get("id")}
        fallback_worked = next((m for m in recalled_memories if m.get("outcome") == "worked"), None)
        for ref in parsed["memories_used"]:
            if not isinstance(ref, dict):
                continue
            src = recall_by_id.get(ref.get("id")) or fallback_worked or (recalled_memories[0] if recalled_memories else None)
            if src:
                if not ref.get("repo"):
                    ref["repo"] = src.get("repo", "")
                if not ref.get("date"):
                    ref["date"] = src.get("date", "")
                if not ref.get("source_bank"):
                    ref["source_bank"] = src.get("source_bank", "dev")

        return parsed, provider, model
