"""Provisiona a role de autenticação sem trocar credenciais existentes."""

import argparse
import subprocess

from db_archive import Compose


def provision(stack: Compose) -> None:
    shell = (
        'export PGPASSWORD="$POSTGRES_PASSWORD"; '
        'exec psql -X -w -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" '
        "-f /docker-entrypoint-initdb.d/02-provision-auth.sql"
    )
    subprocess.run(
        stack.command("exec", "-T", "database", "sh", "-ec", shell), check=True
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project")
    args = parser.parse_args()
    provision(Compose(args.project))


if __name__ == "__main__":
    main()
