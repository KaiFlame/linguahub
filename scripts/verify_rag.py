"""Verifica ingestão, recuperação e restauração na revisão 0006 ou posterior."""

import argparse
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from uuid import uuid4

from db_archive import Compose, backup, restore
from setup_env import ROOT, create_env
from smoke import run, sql, sql_output
from verify_curriculum import check_catalog
from verify_learning import MIGRATION_PASSWORD, MIGRATOR

EVALUATION = ROOT / "data/curriculum/evaluation-de.json"


def check_ingestion(stack: Compose, models: bool) -> None:
    command = stack.command(
        "run", "--rm", "-T", "migrate", "python", "-m", "app.knowledge_import"
    )
    if models:
        command.append("--embeddings")
    first = subprocess.check_output(command).decode("utf-8")
    second = subprocess.check_output(command).decode("utf-8")
    print(first + second, end="", flush=True)
    assert first.startswith("Documentos conferidos: 25.")
    if models:
        assert "Vetores novos: 25." in first and "Vetores novos: 0." in second
    denied = sql(stack, "linguahub_app", "DELETE FROM app.knowledge_chunks")
    assert denied.returncode and "42501" in denied.stderr


def snapshot(stack: Compose) -> str:
    return sql_output(
        stack,
        MIGRATOR,
        """
        SELECT d.checksum, c.checksum, e.model_key, e.dimensions
        FROM app.knowledge_documents d JOIN app.knowledge_chunks c ON c.document_id = d.id
        LEFT JOIN app.knowledge_embeddings e ON e.chunk_id = c.id
        ORDER BY d.checksum, c.checksum, e.model_key
    """,
        MIGRATION_PASSWORD,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", action="store_true")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="linguahub-rag-") as directory:
        env = Path(directory) / ".env"
        create_env(env, frontend_port=0, backend_port=0)
        identifier = uuid4().hex[:12]
        files = (
            (ROOT / "compose.yaml", ROOT / "compose.rag.yaml") if args.models else ()
        )
        stack = Compose(f"linguahub-rag-{identifier}", env, files)
        restored = Compose(f"linguahub-restore-{identifier}", env)
        try:
            run(
                stack,
                "up",
                "-d",
                "--wait",
                "database",
                *(["ollama"] if args.models else []),
            )
            run(stack, "run", "--build", "--rm", "migrate")
            check_catalog(stack)
            check_ingestion(stack, args.models)
            original = snapshot(stack)
            assert len(original.splitlines()) == 25
            if args.models:
                run(stack, "up", "-d", "--wait", "backend")
                evaluation = json.loads(
                    subprocess.check_output(
                        stack.command(
                            "exec",
                            "-T",
                            "backend",
                            "python",
                            "-m",
                            "app.knowledge_eval",
                        ),
                        input=EVALUATION.read_bytes(),
                    )
                )
                print(json.dumps(evaluation, ensure_ascii=False), flush=True)
                assert evaluation["vector"]["found_at_4"] >= 1
            dump = Path(directory) / "rag.dump"
            backup(stack, dump)
            started = perf_counter()
            restore(restored, dump)
            assert original == snapshot(restored)
            print(
                f"OK: recuperação do corpus e vetores após restore em {perf_counter() - started:.2f} s."
            )
        finally:
            run(restored, "down", "--volumes")
            run(stack, "down", "--volumes")


if __name__ == "__main__":
    main()
