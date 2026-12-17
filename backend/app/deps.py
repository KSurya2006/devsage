"""Shared application service singletons."""

from functools import lru_cache

from app.config import get_settings
from app.memory.hindsight_service import HindsightService
from app.services.github import GitHubService
from app.services.llm import LLMService


@lru_cache(maxsize=1)
def get_github_service() -> GitHubService:
    return GitHubService(get_settings())


@lru_cache(maxsize=1)
def get_llm_service() -> LLMService:
    return LLMService(get_settings())


@lru_cache(maxsize=1)
def get_hindsight_service() -> HindsightService:
    return HindsightService(get_settings())
