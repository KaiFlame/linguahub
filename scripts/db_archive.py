"""Exporta um dump lógico ou o restaura em um projeto Compose isolado."""

import argparse
import os
import subprocess
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from setup_env import ROOT

EXPORT_PGPASSWORD = 'export PGPASSWORD="$POSTGRES_PASSWORD";'
PG_LOGIN = '-h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-password'


@dataclass(frozen=True)
class Compose:
    project: str | None = None
    env_file: Path | None = None
    files: tuple[Path, ...] = ()

    def command(self, *args: str) -> list[str]:
        command = ["docker", "compose", "--project-directory", str(ROOT)]
        for file in self.files:
            command.extend(("--file", str(file)))
        if self.env_file is not None:
            command.extend(("--env-file", str(self.env_file)))
        if self.project is not None:
            command.extend(("--project-name", self.project))
        return [*command, *args]


def backup(source: Compose, archive: Path) -> None:
    archive.parent.mkdir(parents=True, exist_ok=True)
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY | getattr(os, "O_BINARY", 0)
    descriptor = os.open(archive, flags, 0o600)
    try:
        with os.fdopen(descriptor, "wb") as output:
            subprocess.run(
                source.command(
                    "exec",
                    "-T",
                    "database",
                    "sh",
                    "-ec",
                    f"{EXPORT_PGPASSWORD} exec pg_dump {PG_LOGIN} --format=custom",
                ),
                stdout=output,
                check=True,
            )
    except BaseException:
        archive.unlink()
        raise


def restore(target: Compose, archive: Path) -> None:
    project = target.project
    if project is None or not project.startswith("linguahub-restore-"):
        raise ValueError("A restauração exige um projeto isolado linguahub-restore-*.")

    label = f"label=com.docker.compose.project={project}"
    for resource, options in (("container", ["-a"]), ("volume", []), ("network", [])):
        existing = subprocess.check_output(
            ["docker", resource, "ls", *options, "--quiet", "--filter", label],
        )
        if existing.strip():
            raise ValueError(f"O projeto {project} já contém recursos.")

    with archive.open("rb") as source:
        subprocess.run(
            target.command("up", "-d", "--wait", "--wait-timeout", "90", "database"),
            check=True,
        )
        # O banco recém-criado já contém os objetos de bootstrap que existem no dump.
        subprocess.run(
            target.command(
                "exec",
                "-T",
                "database",
                "sh",
                "-ec",
                f"{EXPORT_PGPASSWORD} exec pg_restore {PG_LOGIN} "
                "--clean --if-exists --exit-on-error --single-transaction",
            ),
            stdin=source,
            check=True,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    operations = parser.add_subparsers(dest="operation", required=True)
    export = operations.add_parser(
        "backup", help="Exporta o banco do projeto informado."
    )
    export.add_argument("archive", type=Path)
    export.add_argument("--project")
    recover = operations.add_parser("restore", help="Cria e restaura um banco isolado.")
    recover.add_argument("archive", type=Path)
    args = parser.parse_args()

    try:
        if args.operation == "backup":
            backup(Compose(args.project), args.archive)
            print(f"Backup gravado em {args.archive}.")
        else:
            target = Compose(f"linguahub-restore-{uuid4().hex[:12]}")
            print(f"Projeto de restauração: {target.project}", flush=True)
            restore(target, args.archive)
            print("Restauração concluída no projeto isolado.")
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Falha na operação: {error}\n")


if __name__ == "__main__":
    main()
