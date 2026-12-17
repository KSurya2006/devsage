"""Step 1 verification script for Hindsight Cloud SDK (hindsight-client)."""

import os
import time
import uuid
from dotenv import load_dotenv
from hindsight_client import Hindsight

load_dotenv()

HINDSIGHT_BASE_URL = os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io")
HINDSIGHT_API_KEY = os.getenv("HINDSIGHT_API_KEY")

if not HINDSIGHT_API_KEY:
    raise RuntimeError("Missing HINDSIGHT_API_KEY environment variable.")


def main() -> None:
    bank_id = f"devsage-smoke-{uuid.uuid4().hex[:8]}"
    client = Hindsight(base_url=HINDSIGHT_BASE_URL, api_key=HINDSIGHT_API_KEY)

    try:
        version = client.get_version()
        print("Version:", version)

        bank = client.create_bank(
            bank_id=bank_id,
            retain_mission="Extract debugging facts: repo, file, bug symptom, root cause, fix, and outcome (worked/failed).",
            reflect_mission="Synthesize recurring debugging patterns and concrete prevention checklists for the developer.",
        )
        print("Created bank:", bank.bank_id)

        doc_worked = f"bug-{uuid.uuid4().hex[:8]}"
        retain_worked = client.retain(
            bank_id=bank_id,
            document_id=doc_worked,
            content=(
                "Repo: acme/auth-service | File: auth/jwt_utils.py | Bug type: datetime-timezone | Outcome: worked. "
                "Bug description: Users randomly logged out during JWT verification. "
                "Root cause: Compared timezone-naive datetime.utcnow() with timezone-aware datetime.now(timezone.utc). "
                "Fix: Normalize both timestamps to timezone-aware UTC using datetime.now(timezone.utc)."
            ),
            context="bug-fix-verified",
            tags=["repo:acme/auth-service", "bug_type:datetime-timezone", "outcome:worked"],
            metadata={
                "repo": "acme/auth-service",
                "bug_type": "datetime-timezone",
                "outcome": "worked",
            },
        )
        print("Retained worked memory:", retain_worked)

        doc_failed = f"bug-{uuid.uuid4().hex[:8]}"
        retain_failed = client.retain(
            bank_id=bank_id,
            document_id=doc_failed,
            content=(
                "Repo: acme/auth-service | File: auth/jwt_utils.py | Bug type: datetime-timezone | Outcome: failed. "
                "DO NOT TRY: Stripping tzinfo with .replace(tzinfo=None) silently broke DST/offset comparisons."
            ),
            context="bug-fix-failed",
            tags=["repo:acme/auth-service", "bug_type:datetime-timezone", "outcome:failed"],
            metadata={
                "repo": "acme/auth-service",
                "bug_type": "datetime-timezone",
                "outcome": "failed",
            },
        )
        print("Retained failed memory:", retain_failed)

        # Hindsight indexing is asynchronous; wait briefly before recalling/reflecting.
        print("Waiting 5s for Hindsight indexing...")
        time.sleep(5)

        recall_res = client.recall(
            bank_id=bank_id,
            query="JWT token expiration datetime comparison TypeError or random logout",
            budget="mid",
        )
        print(f"Recall results ({len(recall_res.results)}):")
        for item in recall_res.results:
            print(f"  - [{item.type}] id={item.id} tags={item.tags} text={item.text}")

        listed = client.list_memories(bank_id=bank_id, limit=20)
        print(f"List memories (total={listed.total}, returned={len(listed.items)}):")
        for m in listed.items:
            print(f"  - id={m.id} doc={m.document_id} type={m.fact_type} tags={m.tags} text={m.text[:100]}")

        reflect_res = client.reflect(
            bank_id=bank_id,
            query=(
                "Based on this developer's debugging history, list: "
                "1) Recurring bug patterns, 2) Anti-patterns to avoid, and 3) A personal prevention checklist."
            ),
            budget="mid",
        )
        print("Reflect response:\n", reflect_res.text)
    finally:
        # Clean up temporary smoke-test bank
        try:
            client.delete_bank(bank_id)
            print(f"Cleaned up temporary bank: {bank_id}")
        except Exception as exc:
            print(f"Cleanup warning for {bank_id}: {exc}")
        client.close()


if __name__ == "__main__":
    main()
