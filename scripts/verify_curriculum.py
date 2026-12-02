"""Verifica a curadoria em PostgreSQL descartável."""

import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from db_archive import Compose
from setup_env import ROOT, create_env
from smoke import run, sql, sql_output
from verify_learning import MIGRATION_PASSWORD, MIGRATOR

CATALOG = ROOT / "data/curriculum/de-a1-a2.json"


def load_catalog(stack: Compose) -> None:
    subprocess.run(
        stack.command(
            "run", "--rm", "-T", "migrate", "python", "-m", "app.curriculum_import"
        ),
        input=CATALOG.read_bytes(),
        check=True,
    )


def check_catalog(stack: Compose) -> None:
    def snapshot() -> str:
        return sql_output(
            stack,
            MIGRATOR,
            "SELECT t.slug, t.id, d.pilot_band FROM app.topics t JOIN app.topic_details d "
            "ON d.topic_id=t.id ORDER BY t.slug",
            MIGRATION_PASSWORD,
        )

    load_catalog(stack)
    first = snapshot()
    load_catalog(stack)
    assert first == snapshot() and len(first.splitlines()) == 25
    assert "mit-dativo|00000000-0000-4000-8000-000000000002|A2" in first
    assert "artigos-definidos|00000000-0000-4000-8000-000000000001|A1" in first
    denied = sql(
        stack, "linguahub_app", "UPDATE app.topic_details SET version = '9.0.0'"
    )
    assert denied.returncode and "42501" in denied.stderr
    print(
        "OK: 25 tópicos, reimportação estável, IDs históricos e escrita negada ao estudante."
    )


def main() -> None:
    with TemporaryDirectory(prefix="linguahub-curriculum-") as directory:
        env = Path(directory) / ".env"
        create_env(env, frontend_port=0, backend_port=0)
        stack = Compose(f"linguahub-curriculum-{uuid4().hex[:12]}", env)
        try:
            run(stack, "up", "-d", "--wait", "database")
            run(
                stack, "run", "--build", "--rm", "migrate", "alembic", "upgrade", "0004"
            )
            run(stack, "run", "--rm", "migrate", "alembic", "upgrade", "0005")
            check_catalog(stack)
        finally:
            run(stack, "down", "--volumes")


if __name__ == "__main__":
    main()
