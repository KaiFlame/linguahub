"""Valida o Companion com dados fictícios em um projeto Compose descartável."""

import argparse
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from db_archive import Compose
from demo_data import DemoAccount, LocalApi, demo_passwords, seed
from setup_env import ROOT, create_env
from smoke import published_endpoint, run


def browser(
    stack: Compose,
    accounts: tuple[DemoAccount, DemoAccount],
    credentials: tuple[str, str],
    mode: str,
) -> None:
    subprocess.run(
        ["node", "scripts/verify_companion_browser.cjs"],
        cwd=ROOT,
        check=True,
        env={
            **os.environ,
            "COMPANION_UI": published_endpoint(stack, "frontend", "5173"),
            "COMPANION_MODE": mode,
            "COMPANION_FIRST_EMAIL": accounts[0].email,
            "COMPANION_SECOND_EMAIL": accounts[1].email,
            "COMPANION_FIRST_PASSWORD": credentials[0],
            "COMPANION_SECOND_PASSWORD": credentials[1],
        },
    )


def verify(models: bool) -> None:
    files = (ROOT / "compose.yaml", ROOT / "compose.rag.yaml") if models else ()
    with TemporaryDirectory(prefix="linguahub-companion-") as folder:
        env = Path(folder) / ".env"
        create_env(env, frontend_port=0, backend_port=0)
        stack = Compose(f"linguahub-companion-{uuid4().hex[:12]}", env, files)
        try:
            run(
                stack, "up", "-d", "--wait", "database", *(["ollama"] if models else [])
            )
            run(stack, "run", "--rm", "--build", "migrate")
            subprocess.run(
                stack.command(
                    "run",
                    "--rm",
                    "-T",
                    "migrate",
                    "python",
                    "-m",
                    "app.curriculum_import",
                ),
                input=(ROOT / "data/curriculum/de-a1-a2.json").read_bytes(),
                check=True,
            )
            if models:
                run(
                    stack,
                    "run",
                    "--rm",
                    "-T",
                    "migrate",
                    "python",
                    "-m",
                    "app.knowledge_import",
                    "--embeddings",
                )
            run(stack, "up", "-d", "--build", "--wait", "backend", "frontend")
            api = LocalApi(published_endpoint(stack, "backend", "8000"))
            credentials = demo_passwords()
            accounts = seed(api, credentials)
            first, second = accounts
            api.request(
                "POST",
                "/decks",
                201,
                token=first.token,
                payload={"language_code": "de", "name": "Companion fictício"},
            )
            if models:
                browser(stack, accounts, credentials, "online")
                run(stack, "stop", "ollama")
            browser(stack, accounts, credentials, "offline")
            paths = (
                ("/notes", 1),
                ("/errors", 1),
                ("/flashcards", int(models)),
            )
            for collection, expected in paths:
                endpoint = collection + "?language_code=de"
                _, owned = api.request("GET", endpoint, 200, token=first.token)
                _, other = api.request("GET", endpoint, 200, token=second.token)
                assert len(owned) == expected and not other, collection
                if expected:
                    api.request(
                        "GET", f"{collection}/{owned[0]['id']}", 404, token=second.token
                    )
                if collection == "/errors":
                    assert (
                        owned[0]["classification"] == "grammar"
                        and owned[0]["topic_ids"]
                    )
            print(
                "OK: quantidades persistidas e acesso individual negado à segunda conta."
            )
        finally:
            run(stack, "down", "--volumes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline-only", action="store_true")
    verify(not parser.parse_args().offline_only)
