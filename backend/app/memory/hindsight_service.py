"""Hindsight Cloud memory service using the official hindsight-client SDK."""

from __future__ import annotations

import asyncio
import json
import re
import uuid
from typing import Any

from hindsight_client import Hindsight

from app.config import Settings


class HindsightServiceError(Exception):
    """Domain error wrapping Hindsight API failures cleanly."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def sanitize_bank_part(value: str) -> str:
    """Normalize usernames/repo segments to safe Hindsight bank ID characters."""
    cleaned = re.sub(r"[^a-z0-9_-]+", "-", (value or "").strip().lower()).strip("-_")
    return cleaned or "default"


def dev_bank_id(username: str) -> str:
    return f"dev-{sanitize_bank_part(username)}"


def repo_bank_id(owner: str, repo: str) -> str:
    return f"repo-{sanitize_bank_part(owner)}-{sanitize_bank_part(repo)}"


def _extract_tag_value(tags: list[str] | None, prefix: str, default: str = "") -> str:
    for tag in tags or []:
        if tag.startswith(prefix):
            return tag[len(prefix) :]
    return default


def _infer_outcome(tags: list[str] | None, metadata: dict[str, Any] | None, text: str) -> str:
    if metadata and metadata.get("outcome") in ("worked", "failed"):
        return str(metadata["outcome"])
    tag_val = _extract_tag_value(tags, "outcome:")
    if tag_val in ("worked", "failed"):
        return tag_val
    upper = (text or "").upper()
    if "DO NOT TRY" in upper or "OUTCOME: FAILED" in upper or "FAILED FIX" in upper:
        return "failed"
    return "worked"


def _format_hindsight_error(exc: Exception) -> HindsightServiceError:
    status = getattr(exc, "status", None)
    body = getattr(exc, "body", "") or str(exc)
    if status == 402 or "Insufficient credits" in str(body):
        return HindsightServiceError(
            "Hindsight Cloud returned 402 Payment Required: Insufficient credits. Please add credits to your Hindsight organization.",
            status_code=402,
        )
    if status in (401, 403):
        return HindsightServiceError(
            "Hindsight authentication failed. Check HINDSIGHT_API_KEY.",
            status_code=401,
        )
    return HindsightServiceError(f"Hindsight API error: {body}", status_code=502)


class HindsightService:
    """Encapsulates all Hindsight bank, retain, recall, list, and reflect operations."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._ensured_banks: set[str] = set()

    def _client(self) -> Hindsight:
        if not self.settings.hindsight_api_key:
            raise HindsightServiceError(
                "HINDSIGHT_API_KEY is not configured.", status_code=503
            )
        return Hindsight(
            base_url=self.settings.hindsight_base_url,
            api_key=self.settings.hindsight_api_key,
            timeout=30.0,
        )

    async def check_health(self) -> dict[str, Any]:
        """Verify live connectivity to Hindsight API."""
        if not self.settings.hindsight_api_key:
            return {
                "connected": False,
                "detail": "HINDSIGHT_API_KEY is missing.",
                "extra": {},
            }
        client = self._client()
        try:
            version = await client.aget_version()
            return {
                "connected": True,
                "detail": f"Hindsight connected (API v{version.api_version})",
                "extra": {
                    "api_version": version.api_version,
                    "base_url": self.settings.hindsight_base_url,
                },
            }
        except Exception as exc:
            err = _format_hindsight_error(exc)
            return {
                "connected": False,
                "detail": err.message,
                "extra": {"base_url": self.settings.hindsight_base_url},
            }
        finally:
            await client.aclose()

    async def ensure_bank(self, bank_id: str, kind: str) -> None:
        """Create a Hindsight bank if it hasn't been ensured yet in this process."""
        if bank_id in self._ensured_banks:
            return

        retain_mission = (
            "Extract raw engineering debugging facts: repository, affected files, bug symptom, "
            "root cause, fix applied or attempted, and explicit outcome (worked vs failed DO-NOT-TRY)."
        )
        reflect_mission = (
            "Synthesize recurring bug patterns, root-cause families, failed anti-patterns to avoid, "
            "and actionable prevention checklists across repositories."
            if kind == "dev"
            else "Summarize known codebase pitfalls, fragile invariants, and verified vs failed fixes for this repository."
        )

        client = self._client()
        try:
            await client.acreate_bank(
                bank_id=bank_id,
                retain_mission=retain_mission,
                reflect_mission=reflect_mission,
            )
            self._ensured_banks.add(bank_id)
        except Exception as exc:
            raise _format_hindsight_error(exc) from exc
        finally:
            await client.aclose()

    async def recall_for_diagnosis(
        self,
        username: str,
        owner: str,
        repo: str,
        bug_description: str,
    ) -> list[dict[str, Any]]:
        """Recall relevant memories from BOTH dev-{username} and repo-{owner}-{repo}."""
        d_bank = dev_bank_id(username)
        r_bank = repo_bank_id(owner, repo)
        await self.ensure_bank(d_bank, kind="dev")
        await self.ensure_bank(r_bank, kind="repo")

        query = f"Repo: {owner}/{repo}. Bug: {bug_description[:1200]}"
        client = self._client()
        combined: list[dict[str, Any]] = []
        seen_texts: set[str] = set()

        try:
            dev_res, repo_res = await asyncio.gather(
                client.arecall(
                    bank_id=d_bank,
                    query=query,
                    budget="mid",
                    max_tokens=2048,
                ),
                client.arecall(
                    bank_id=r_bank,
                    query=query,
                    budget="mid",
                    max_tokens=2048,
                ),
            )
            for res, source_label in ((dev_res, "dev"), (repo_res, "repo")):
                for item in res.results or []:
                    norm = (item.text or "").strip()
                    if not norm or norm in seen_texts:
                        continue
                    seen_texts.add(norm)
                    tags = list(item.tags or [])
                    meta = dict(item.metadata or {})
                    outcome = _infer_outcome(tags, meta, norm)
                    recalled_repo = str(
                        meta.get("repo") or _extract_tag_value(tags, "repo:", "")
                    )
                    raw_date = item.mentioned_at or item.occurred_start or item.occurred_end
                    date_str = str(raw_date)[:10] if raw_date else ""
                    combined.append(
                        {
                            "id": item.id,
                            "text": norm,
                            "source_bank": source_label,
                            "outcome": outcome,
                            "repo": recalled_repo,
                            "date": date_str,
                            "tags": tags,
                            "context": item.context,
                        }
                    )
            return combined
        except Exception as exc:
            raise _format_hindsight_error(exc) from exc
        finally:
            await client.aclose()

    async def retain_feedback(
        self,
        username: str,
        owner: str,
        repo: str,
        bug_description: str,
        diagnosis: dict[str, Any],
        outcome: str,
        note: str,
        used_memory: bool,
    ) -> dict[str, str]:
        """Retain raw bug + diagnosis + outcome to BOTH dev and repo banks."""
        d_bank = dev_bank_id(username)
        r_bank = repo_bank_id(owner, repo)
        await self.ensure_bank(d_bank, kind="dev")
        await self.ensure_bank(r_bank, kind="repo")

        repo_slug = f"{owner}/{repo}"
        bug_type = sanitize_bank_part(str(diagnosis.get("bug_type") or "general"))
        affected_files = diagnosis.get("affected_files") or []
        files_str = ", ".join(str(f) for f in affected_files) if affected_files else "unknown"
        root_cause = str(diagnosis.get("root_cause") or "")
        fix_explanation = str(diagnosis.get("fix_explanation") or "")
        fix_diff = str(diagnosis.get("fix_diff") or "")

        if outcome == "worked":
            header = "[VERIFIED FIX - WORKED]"
            context = "verified-fix"
            tags = [
                f"repo:{repo_slug}",
                f"bug_type:{bug_type}",
                "outcome:worked",
                f"solved_from:{'memory' if used_memory else 'scratch'}",
            ]
            content = (
                f"{header}\n"
                f"Repository: {repo_slug}\n"
                f"Affected files: {files_str}\n"
                f"Bug type: {bug_type}\n"
                f"Outcome: worked\n"
                f"Solved from memory: {'yes' if used_memory else 'no'}\n"
                f"Bug description: {bug_description}\n"
                f"Root cause: {root_cause}\n"
                f"Verified fix explanation: {fix_explanation}\n"
                f"Fix patch:\n{fix_diff}\n"
                f"Developer note: {note or 'Confirmed fix worked.'}"
            )
        else:
            header = "[DO NOT TRY - FAILED FIX]"
            context = "failed-attempt-do-not-try"
            tags = [
                f"repo:{repo_slug}",
                f"bug_type:{bug_type}",
                "outcome:failed",
                "do-not-try",
            ]
            content = (
                f"{header}\n"
                f"Repository: {repo_slug}\n"
                f"Affected files: {files_str}\n"
                f"Bug type: {bug_type}\n"
                f"Outcome: failed (DO NOT TRY THIS APPROACH AGAIN)\n"
                f"Bug description: {bug_description}\n"
                f"Attempted diagnosis/root cause: {root_cause}\n"
                f"Failed fix explanation: {fix_explanation}\n"
                f"Failed patch:\n{fix_diff}\n"
                f"Why it failed / Developer note: {note or 'Developer marked this proposed fix as failed.'}"
            )

        doc_id = f"devsage-{uuid.uuid4().hex[:12]}"
        metadata = {
            "repo": repo_slug,
            "bug_type": bug_type,
            "outcome": outcome,
            "username": username,
            "files": files_str[:200],
            "solved_from": "memory" if (outcome == "worked" and used_memory) else "scratch",
        }

        client = self._client()
        try:
            for bank_id in (d_bank, r_bank):
                await client.aretain(
                    bank_id=bank_id,
                    document_id=doc_id,
                    content=content,
                    context=context,
                    tags=tags,
                    metadata=metadata,
                )
            return {
                "dev_bank_id": d_bank,
                "repo_bank_id": r_bank,
                "document_id": doc_id,
            }
        except Exception as exc:
            raise _format_hindsight_error(exc) from exc
        finally:
            await client.aclose()

    async def list_dev_memories(self, username: str) -> dict[str, Any]:
        """List memories from dev-{username} using alist_memories."""
        d_bank = dev_bank_id(username)
        await self.ensure_bank(d_bank, kind="dev")

        client = self._client()
        try:
            res = await client.alist_memories(bank_id=d_bank, limit=100, offset=0)
            raw_items = res.items or []
            # Group raw extracted facts (world/experience) by document_id so each
            # retained bug/feedback appears as one coherent entry in the dashboard.
            grouped: dict[str, dict[str, Any]] = {}
            non_obs = [m for m in raw_items if m.fact_type != "observation"]
            source_items = non_obs if non_obs else raw_items

            for m in source_items:
                key = m.document_id or m.id
                tags = list(m.tags or [])
                meta = dict(m.metadata or {})
                text = (m.text or "").strip()
                if key not in grouped:
                    grouped[key] = {
                        "id": m.id,
                        "document_id": m.document_id,
                        "tags": tags,
                        "meta": meta,
                        "texts": [text] if text else [],
                        "date": m.mentioned_at or m.var_date or m.updated_at,
                        "fact_type": m.fact_type,
                        "context": m.context,
                    }
                else:
                    if text and text not in grouped[key]["texts"]:
                        grouped[key]["texts"].append(text)
                    for t in tags:
                        if t not in grouped[key]["tags"]:
                            grouped[key]["tags"].append(t)
                    if meta and not grouped[key]["meta"]:
                        grouped[key]["meta"] = meta

            formatted: list[dict[str, Any]] = []
            worked_count = 0
            failed_count = 0
            from_memory_count = 0
            from_scratch_count = 0

            for entry in grouped.values():
                tags = entry["tags"]
                meta = entry["meta"]
                text = "\n".join(entry["texts"])
                outcome = _infer_outcome(tags, meta, text)
                repo = str(meta.get("repo") or _extract_tag_value(tags, "repo:", "unknown"))
                bug_type = str(
                    meta.get("bug_type") or _extract_tag_value(tags, "bug_type:", "general")
                )
                solved_from = str(
                    meta.get("solved_from")
                    or _extract_tag_value(tags, "solved_from:", "scratch")
                )
                date_val = entry["date"]

                if outcome == "failed":
                    failed_count += 1
                else:
                    worked_count += 1
                    if solved_from == "memory":
                        from_memory_count += 1
                    else:
                        from_scratch_count += 1

                formatted.append(
                    {
                        "id": entry["id"],
                        "document_id": entry["document_id"],
                        "repo": repo,
                        "bug_type": bug_type,
                        "outcome": outcome,
                        "solved_from": solved_from,
                        "date": str(date_val) if date_val else None,
                        "fact_type": entry["fact_type"],
                        "context": entry["context"],
                        "text": text,
                        "tags": tags,
                    }
                )

            return {
                "username": username,
                "bank_id": d_bank,
                "memories": formatted,
                "stats": {
                    "total": len(formatted),
                    "worked_count": worked_count,
                    "failed_count": failed_count,
                    "from_memory_count": from_memory_count,
                    "from_scratch_count": from_scratch_count,
                },
            }
        except Exception as exc:
            raise _format_hindsight_error(exc) from exc
        finally:
            await client.aclose()

    async def delete_dev_memory(self, username: str, memory_id: str) -> dict[str, Any]:
        """Delete a memory's backing document from dev-{username} if document_id is present."""
        d_bank = dev_bank_id(username)
        await self.ensure_bank(d_bank, kind="dev")

        client = self._client()
        try:
            mem = await client.aget_memory(bank_id=d_bank, memory_id=memory_id)
            doc_id = getattr(mem, "document_id", None)
            if not doc_id:
                raise HindsightServiceError(
                    "This Hindsight memory unit has no backing document_id; single-unit deletion is not supported by the Hindsight API.",
                    status_code=501,
                )
            await client.documents.delete_document(bank_id=d_bank, document_id=doc_id)
            return {"deleted": True, "memory_id": memory_id, "document_id": doc_id}
        except HindsightServiceError:
            raise
        except Exception as exc:
            raise _format_hindsight_error(exc) from exc
        finally:
            await client.aclose()

    async def reflect_bug_profile(self, username: str) -> dict[str, Any]:
        """Generate a developer Bug Profile using Hindsight's reflect endpoint."""
        d_bank = dev_bank_id(username)
        await self.ensure_bank(d_bank, kind="dev")

        reflect_schema = {
            "type": "object",
            "properties": {
                "summary": {"type": "string"},
                "recurring_patterns": {"type": "array", "items": {"type": "string"}},
                "anti_patterns": {"type": "array", "items": {"type": "string"}},
                "prevention_checklist": {"type": "array", "items": {"type": "string"}},
            },
            "required": [
                "summary",
                "recurring_patterns",
                "anti_patterns",
                "prevention_checklist",
            ],
        }

        query = (
            f"Analyze all retained debugging memories for developer '{username}' across every repository. "
            "Be concrete and cite specific repositories, bug families, and fixes you observed. "
            "Produce: "
            "1) 'summary': a 2-3 sentence diagnosis of this developer's debugging profile; "
            "2) 'recurring_patterns': specific recurring bug families and root causes seen across repos; "
            "3) 'anti_patterns': failed fix attempts marked DO NOT TRY that must be avoided; "
            "4) 'prevention_checklist': actionable code-review and testing checks tailored to these exact bugs. "
            "If no debugging memories exist yet, explicitly state that no memories are recorded yet."
        )

        client = self._client()
        try:
            res = await client.areflect(
                bank_id=d_bank,
                query=query,
                budget="mid",
                context="Generating developer Bug Profile for DevSage dashboard.",
                response_schema=reflect_schema,
                include_facts=True,
            )
            structured = res.structured_output if isinstance(res.structured_output, dict) else {}
            if not structured and res.text:
                try:
                    maybe = json.loads(res.text)
                    if isinstance(maybe, dict):
                        structured = maybe
                except json.JSONDecodeError:
                    pass

            based_on_count = 0
            if isinstance(res.based_on, dict):
                based_on_count = sum(len(v) for v in res.based_on.values() if isinstance(v, list))
            elif isinstance(res.based_on, list):
                based_on_count = len(res.based_on)

            if based_on_count == 0:
                docs = await client.alist_documents(bank_id=d_bank, limit=1)
                based_on_count = int(getattr(docs, "total", 0) or 0)

            return {
                "username": username,
                "bank_id": d_bank,
                "summary": str(structured.get("summary") or res.text or "No debugging memories yet."),
                "recurring_patterns": list(structured.get("recurring_patterns") or []),
                "anti_patterns": list(structured.get("anti_patterns") or []),
                "prevention_checklist": list(structured.get("prevention_checklist") or []),
                "based_on_count": based_on_count,
                "raw_text": res.text or "",
            }
        except Exception as exc:
            raise _format_hindsight_error(exc) from exc
        finally:
            await client.aclose()
