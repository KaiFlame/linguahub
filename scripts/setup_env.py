"""Gera senhas locais distintas sem exibi-las ou trocar credenciais existentes."""

import argparse
import os
import re
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PASSWORD_KEYS = (
    "POSTGRES_PASSWORD",
    "MIGRATION_DB_PASSWORD",
    "APP_DB_PASSWORD",
    "AUTH_DB_PASSWORD",
)
AUTH_LINE = re.compile(r"^\s*(?:export\s+)?AUTH_DB_PASSWORD\s*=", re.MULTILINE)


def create_env(path: Path, frontend_port: int = 5173, backend_port: int = 8000) -> None:
    passwords = "".join(f"{key}={secrets.token_hex(32)}\n" for key in PASSWORD_KEYS)
    ports = f"FRONTEND_PORT={frontend_port}\nBACKEND_PORT={backend_port}\n"
    descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as output:
        output.write(passwords + ports)


def add_auth_password(path: Path) -> bool:
    lock = path.with_name(f"{path.name}.setup-lock")
    try:
        descriptor = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError as error:
        raise SystemExit("Outra configuração do .env está em andamento.") from error
    os.close(descriptor)
    try:
        original = path.read_text(encoding="utf-8")
        if AUTH_LINE.search(original):
            return False
        with path.open("a", encoding="utf-8", newline="\n") as output:
            if original and not original.endswith("\n"):
                output.write("\n")
            output.write(f"AUTH_DB_PASSWORD={secrets.token_hex(32)}\n")
        return True
    finally:
        lock.unlink()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    path = ROOT / ".env"
    try:
        create_env(path)
    except FileExistsError:
        if add_auth_password(path):
            print("Credencial de autenticação adicionada ao .env existente.")
        else:
            print("O .env já está configurado.")
        return
    print(".env criado. Mantenha o arquivo fora do Git.")


if __name__ == "__main__":
    main()
