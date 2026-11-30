"""Gera senhas locais distintas sem exibi-las ou substituir configuração existente."""

import argparse
import os
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PASSWORD_KEYS = ("POSTGRES_PASSWORD", "MIGRATION_DB_PASSWORD", "APP_DB_PASSWORD")


def create_env(path: Path, frontend_port: int = 5173, backend_port: int = 8000) -> None:
    passwords = "".join(f"{key}={secrets.token_hex(32)}\n" for key in PASSWORD_KEYS)
    ports = f"FRONTEND_PORT={frontend_port}\nBACKEND_PORT={backend_port}\n"
    descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as output:
        output.write(passwords + ports)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    try:
        create_env(ROOT / ".env")
    except FileExistsError:
        parser.exit(0, "O .env já existe e foi preservado.\n")
    print(".env criado. Mantenha o arquivo fora do Git.")


if __name__ == "__main__":
    main()
