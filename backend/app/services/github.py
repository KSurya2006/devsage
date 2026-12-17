"""GitHub REST API client for inspecting public (and token-accessible) repositories."""

from __future__ import annotations

import asyncio
import base64
import re
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import httpx

from app.config import Settings

IGNORED_DIRS = (
    ".git/",
    "node_modules/",
    ".venv/",
    "venv/",
    "__pycache__/",
    "dist/",
    "build/",
    ".next/",
    ".nuxt/",
    "coverage/",
    ".pytest_cache/",
    ".mypy_cache/",
)

IGNORED_FILES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "uv.lock",
    "cargo.lock",
}

BINARY_EXTENSIONS = (
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".ico",
    ".pdf",
    ".zip",
    ".tar",
    ".gz",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".pyc",
    ".pyo",
    ".exe",
    ".dll",
    ".so",
    ".dylib",
    ".bin",
    ".db",
    ".sqlite",
)


class GitHubServiceError(Exception):
    """Domain error with HTTP status code and user-friendly message."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class RepoIdentifier:
    owner: str
    repo: str

    @property
    def full_name(self) -> str:
        return f"{self.owner}/{self.repo}"


def parse_repo_url(repo_url: str) -> RepoIdentifier:
    """Parse a GitHub repo URL or owner/repo shorthand into (owner, repo)."""
    raw = (repo_url or "").strip()
    if not raw:
        raise GitHubServiceError("Repository URL is required.", status_code=400)

    # Support shorthand owner/repo
    if re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", raw):
        owner, repo = raw.split("/", 1)
        repo = repo.removesuffix(".git")
        return RepoIdentifier(owner=owner, repo=repo)

    if raw.startswith("github.com/"):
        raw = f"https://{raw}"

    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https") or parsed.netloc.lower() not in (
        "github.com",
        "www.github.com",
    ):
        raise GitHubServiceError(
            "Invalid GitHub repository URL. Expected format: https://github.com/owner/repo",
            status_code=400,
        )

    parts = [p for p in parsed.path.strip("/").split("/") if p]
    if len(parts) < 2:
        raise GitHubServiceError(
            "Invalid GitHub repository URL. Include both owner and repository name.",
            status_code=400,
        )

    owner = parts[0]
    repo = parts[1].removesuffix(".git")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", owner) or not re.fullmatch(
        r"[A-Za-z0-9_.-]+", repo
    ):
        raise GitHubServiceError("Invalid GitHub owner or repository name.", status_code=400)

    return RepoIdentifier(owner=owner, repo=repo)


def _should_keep_path(path: str) -> bool:
    lower = path.lower()
    if any(lower.startswith(d) or f"/{d}" in lower for d in IGNORED_DIRS):
        return False
    filename = lower.rsplit("/", 1)[-1]
    if filename in IGNORED_FILES:
        return False
    if any(lower.endswith(ext) for ext in BINARY_EXTENSIONS):
        return False
    return True


class GitHubService:
    """Async GitHub REST API helper."""

    BASE_URL = "https://api.github.com"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _headers(self) -> dict[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "DevSage-Debugger/1.0",
        }
        if self.settings.github_token:
            headers["Authorization"] = f"Bearer {self.settings.github_token}"
        return headers

    def _handle_error_response(self, resp: httpx.Response, repo_full_name: str = "") -> None:
        if resp.status_code == 404:
            raise GitHubServiceError(
                f"Repository '{repo_full_name}' was not found or is private. "
                "Ensure the repository is public (or configure GITHUB_TOKEN for private access).",
                status_code=404,
            )
        if resp.status_code == 401:
            raise GitHubServiceError(
                "GitHub authentication failed. Check GITHUB_TOKEN on the server.",
                status_code=401,
            )
        if resp.status_code in (403, 429):
            remaining = resp.headers.get("x-ratelimit-remaining")
            if remaining == "0" or resp.status_code == 429:
                reset = resp.headers.get("x-ratelimit-reset", "")
                hint = f" (resets at epoch {reset})" if reset else ""
                raise GitHubServiceError(
                    f"GitHub API rate limit exceeded{hint}. Configure GITHUB_TOKEN to raise the limit.",
                    status_code=429,
                )
            raise GitHubServiceError(
                f"Access denied by GitHub for '{repo_full_name}'. It may be private.",
                status_code=403,
            )
        if resp.status_code >= 400:
            detail = ""
            try:
                detail = resp.json().get("message", "")
            except Exception:
                detail = resp.text[:200]
            raise GitHubServiceError(
                f"GitHub API error ({resp.status_code}): {detail or 'Unexpected response'}",
                status_code=502,
            )

    async def check_health(self) -> dict[str, Any]:
        """Check GitHub REST API connectivity and remaining rate limit."""
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(f"{self.BASE_URL}/rate_limit", headers=self._headers())
            if resp.status_code != 200:
                return {
                    "connected": False,
                    "detail": f"GitHub API returned HTTP {resp.status_code}",
                    "extra": {},
                }
            core = resp.json().get("resources", {}).get("core", {})
            remaining = core.get("remaining", 0)
            limit = core.get("limit", 60)
            authenticated = bool(self.settings.github_token)
            return {
                "connected": True,
                "detail": f"GitHub API ready ({remaining}/{limit} req left, {'token' if authenticated else 'unauthenticated'})",
                "extra": {
                    "authenticated": authenticated,
                    "remaining": remaining,
                    "limit": limit,
                },
            }
        except Exception as exc:
            return {
                "connected": False,
                "detail": f"GitHub check failed: {exc}",
                "extra": {},
            }

    async def fetch_repo_overview(
        self, repo_url: str, max_files: int = 250
    ) -> dict[str, Any]:
        """Fetch repo metadata, languages, and filtered file tree."""
        ident = parse_repo_url(repo_url)
        async with httpx.AsyncClient(timeout=20.0) as client:
            repo_resp = await client.get(
                f"{self.BASE_URL}/repos/{ident.full_name}",
                headers=self._headers(),
            )
            self._handle_error_response(repo_resp, ident.full_name)
            repo_data = repo_resp.json()

            if repo_data.get("private") and not self.settings.github_token:
                raise GitHubServiceError(
                    f"Repository '{ident.full_name}' is private.",
                    status_code=403,
                )

            default_branch = repo_data.get("default_branch", "main")

            lang_resp = await client.get(
                f"{self.BASE_URL}/repos/{ident.full_name}/languages",
                headers=self._headers(),
            )
            languages = lang_resp.json() if lang_resp.status_code == 200 else {}

            tree_resp = await client.get(
                f"{self.BASE_URL}/repos/{ident.full_name}/git/trees/{default_branch}",
                params={"recursive": "1"},
                headers=self._headers(),
            )
            if tree_resp.status_code == 409:
                # Empty repository
                return {
                    "owner": ident.owner,
                    "repo": ident.repo,
                    "full_name": ident.full_name,
                    "default_branch": default_branch,
                    "description": repo_data.get("description") or "",
                    "languages": languages,
                    "files": [],
                    "total_files": 0,
                }
            self._handle_error_response(tree_resp, ident.full_name)
            raw_tree = tree_resp.json().get("tree", [])

        files = [
            item["path"]
            for item in raw_tree
            if item.get("type") == "blob" and _should_keep_path(item.get("path", ""))
        ]
        total_files = len(files)
        return {
            "owner": ident.owner,
            "repo": ident.repo,
            "full_name": ident.full_name,
            "default_branch": default_branch,
            "description": repo_data.get("description") or "",
            "languages": languages,
            "files": files[:max_files],
            "total_files": total_files,
        }

    async def fetch_files_content(
        self,
        owner: str,
        repo: str,
        branch: str,
        paths: list[str],
        max_file_lines: int = 300,
        max_file_chars: int = 15000,
        max_total_chars: int = 50000,
    ) -> dict[str, str]:
        """Fetch contents for selected file paths in parallel within line/byte caps."""
        full_name = f"{owner}/{repo}"

        async def _fetch_one(client: httpx.AsyncClient, path: str) -> tuple[str, str]:
            clean_path = path.lstrip("/")
            text = ""

            # Prefer raw.githubusercontent.com first when unauthenticated to
            # conserve the 60 req/hr REST API quota on public repositories.
            if not self.settings.github_token:
                raw_url = f"https://raw.githubusercontent.com/{full_name}/{branch}/{clean_path}"
                raw_resp = await client.get(raw_url)
                if raw_resp.status_code == 200:
                    text = raw_resp.text

            if not text:
                resp = await client.get(
                    f"{self.BASE_URL}/repos/{full_name}/contents/{clean_path}",
                    params={"ref": branch},
                    headers=self._headers(),
                )
                if resp.status_code == 404:
                    return clean_path, ""
                if resp.status_code in (403, 429):
                    self._handle_error_response(resp, full_name)
                if resp.status_code >= 400:
                    return clean_path, ""

                payload = resp.json()
                if not isinstance(payload, dict):
                    return clean_path, ""
                if payload.get("encoding") == "base64" and payload.get("content"):
                    try:
                        raw_bytes = base64.b64decode(payload["content"])
                        text = raw_bytes.decode("utf-8", errors="replace")
                    except Exception:
                        return clean_path, ""
                elif payload.get("download_url"):
                    raw_resp = await client.get(payload["download_url"])
                    if raw_resp.status_code == 200:
                        text = raw_resp.text

            if not text:
                return clean_path, ""

            lines = text.splitlines()
            if len(lines) > max_file_lines:
                text = "\n".join(lines[:max_file_lines]) + f"\n... [truncated at {max_file_lines} lines]"
            if len(text) > max_file_chars:
                text = text[:max_file_chars] + "\n... [truncated at 15 KB]"
            return clean_path, text

        async with httpx.AsyncClient(timeout=20.0) as client:
            results = await asyncio.gather(*[_fetch_one(client, p) for p in paths])

        contents: dict[str, str] = {}
        total_chars = 0
        for clean_path, text in results:
            if not text or total_chars >= max_total_chars:
                continue
            remaining_budget = max_total_chars - total_chars
            if len(text) > remaining_budget:
                text = text[:remaining_budget] + "\n... [total budget reached]"
            contents[clean_path] = text
            total_chars += len(text)

        return contents
