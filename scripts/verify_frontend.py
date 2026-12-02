"""Executa a jornada no navegador contra um projeto Compose descartável."""

import argparse
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from db_archive import Compose
from setup_env import ROOT, create_env
from smoke import published_endpoint, run
from verify_learning import migrator_sql


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument(
        "--screenshots",
        type=Path,
        help="Diretório das capturas com os dados fictícios.",
    )
    args = parser.parse_args()
    screenshots = args.screenshots or (
        ROOT / "docs/evidence/local/etapa-04-1" / args.browser
    )
    with TemporaryDirectory(prefix="linguahub-ui-") as directory:
        name = f"linguahub-ui-{uuid4().hex[:12]}"
        env_file = Path(directory) / ".env"
        create_env(env_file, frontend_port=0, backend_port=0)
        stack = Compose(name, env_file)
        try:
            run(stack, "up", "-d", "--wait", "database")
            run(stack, "run", "--rm", "--build", "migrate")
            migrator_sql(
                stack,
                "INSERT INTO app.languages (code, name) VALUES ('fr', 'Francês de teste');",
            )
            run(stack, "up", "-d", "--build", "--wait", "--wait-timeout", "120")
            endpoint = published_endpoint(stack, "frontend", "5173")
            print(f"Frontend de teste em {endpoint}/?demonstracao=1", flush=True)
            environment = {
                **os.environ,
                "LINGUAHUB_FRONTEND_URL": f"{endpoint}/?demonstracao=1",
                "LINGUAHUB_COMPOSE_PROJECT": name,
                "LINGUAHUB_COMPOSE_ENV_FILE": str(env_file),
                "LINGUAHUB_SCREENSHOT_DIR": str(screenshots.resolve()),
                "LINGUAHUB_BROWSER": args.browser,
            }
            subprocess.run(
                ["node", str(ROOT / "scripts/verify_frontend.cjs")],
                env=environment,
                cwd=ROOT,
                check=True,
            )
        finally:
            # O prefixo gerado acima identifica exclusivamente a carga fictícia deste teste.
            run(stack, "down", "--volumes")


if __name__ == "__main__":
    main()
