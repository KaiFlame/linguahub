"""Verifica a fundação com dados fictícios em projetos Compose descartáveis."""

import json
import secrets
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from urllib.request import urlopen
from uuid import uuid4

from db_archive import Compose, backup, restore
from setup_env import create_env

ROLE_SQL = """
SELECT current_user, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls,
       has_schema_privilege(current_user, 'app', 'CREATE'),
       has_database_privilege(current_user, current_database(), 'TEMP'),
       has_database_privilege(current_user, 'postgres', 'CONNECT')
FROM pg_roles WHERE rolname = current_user
"""
SEED_SQL = """
CREATE TABLE app.foundation_probe (
    id integer PRIMARY KEY,
    label text NOT NULL,
    embedding extensions.vector(2) NOT NULL
);
INSERT INTO app.foundation_probe VALUES (1, 'ficticio', '[3,4]');
GRANT SELECT ON app.foundation_probe TO linguahub_app;
"""
PROBE_SQL = """
SELECT count(*) OVER (), label,
       embedding OPERATOR(extensions.<->) '[0,0]'::extensions.vector
FROM app.foundation_probe
"""


def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(message)


def run(stack: Compose, *args: str) -> None:
    subprocess.run(stack.command(*args), check=True)


def sql(
    stack: Compose, user: str, statement: str, password_key: str = "APP_DB_PASSWORD"
) -> subprocess.CompletedProcess[str]:
    command = (
        f'export LC_ALL=C PGPASSWORD="${{{password_key}}}"; '
        'exec psql -X -w -h 127.0.0.1 -U "$1" -d linguahub '
        '-Atv ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "$2"'
    )
    return subprocess.run(
        stack.command(
            "exec", "-T", "database", "sh", "-ec", command, "psql", user, statement
        ),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def sql_output(stack: Compose, user: str, statement: str, password_key: str) -> str:
    result = sql(stack, user, statement, password_key)
    if result.returncode:
        raise RuntimeError(
            f"Consulta de infraestrutura falhou para {user}: {result.stderr.strip()}"
        )
    return result.stdout.strip()


def published_endpoint(stack: Compose, service: str, port: str) -> str:
    published = subprocess.check_output(
        stack.command("port", service, port), text=True
    ).strip()
    require(published.startswith("127.0.0.1:"), f"Porta fora do loopback: {service}")
    return f"http://{published}"


def check_http(stack: Compose) -> None:
    frontend = published_endpoint(stack, "frontend", "5173")
    backend = published_endpoint(stack, "backend", "8000")
    with urlopen(frontend, timeout=10) as response:
        require(
            b"<title>LinguaHub" in response.read(), "HTML do frontend indisponível."
        )
    with urlopen(f"{frontend}/src/main.tsx", timeout=10) as response:
        require(b"checkHealth" in response.read(), "Módulo React indisponível.")
    for base in (backend, frontend):
        with urlopen(f"{base}/api/health", timeout=10) as response:
            require(
                json.load(response) == {"status": "ok"}, f"Falha de saúde em {base}."
            )
    print("OK: página, módulo React, API direta e API via proxy Vite.", flush=True)


def check_access(stack: Compose) -> None:
    runtime = sql_output(stack, "linguahub_app", ROLE_SQL, "APP_DB_PASSWORD")
    require(
        runtime == "linguahub_app|f|f|f|f|f|f|f|f",
        f"Role runtime inesperada: {runtime}",
    )
    migrator = sql_output(
        stack, "linguahub_migrator", ROLE_SQL, "MIGRATION_DB_PASSWORD"
    )
    require(
        migrator == "linguahub_migrator|f|f|f|f|f|t|f|f",
        f"Role migradora inesperada: {migrator}",
    )
    for statement in (
        "CREATE TABLE app.test_denied (id integer)",
        "SELECT version_num FROM app.alembic_version",
    ):
        denied = sql(stack, "linguahub_app", statement)
        require(
            denied.returncode != 0 and "42501" in denied.stderr,
            "Acesso indevido permitido.",
        )

    wrong_password = sql(stack, "linguahub_app", "SELECT 1", "MIGRATION_DB_PASSWORD")
    require(
        wrong_password.returncode != 0
        and 'password authentication failed for user "linguahub_app"'
        in wrong_password.stderr,
        "Autenticação não rejeitou a credencial de outra role.",
    )

    config = json.loads(
        subprocess.check_output(stack.command("config", "--format", "json"))
    )
    require(not config["services"]["database"].get("ports"), "O banco publicou porta.")
    require(config["networks"]["storage"]["internal"], "A rede do banco não é interna.")
    require(
        "storage" not in config["services"]["frontend"]["networks"],
        "O frontend está conectado à rede do banco.",
    )
    database = subprocess.check_output(
        stack.command("ps", "-q", "database"), text=True
    ).strip()
    addresses = subprocess.check_output(
        [
            "docker",
            "inspect",
            "--format",
            "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",
            database,
        ],
        text=True,
    ).strip()
    require(bool(addresses), "O banco não recebeu um endereço na rede interna.")
    run(
        stack,
        "exec",
        "-T",
        "frontend",
        "node",
        "-e",
        "const client = require('node:net').connect(5432, process.argv[1]); "
        "client.setTimeout(2000).on('timeout', () => client.destroy()); "
        "client.on('error', error => { "
        "if (!['ETIMEDOUT', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH'].includes(error.code)) "
        "process.exitCode = 1; }); "
        "client.on('connect', () => { "
        "console.error('Frontend alcançou a porta do banco.'); process.exitCode = 1; "
        "client.destroy(); });",
        addresses,
    )
    print("OK: roles, DDL negado, credencial rejeitada e rede interna.", flush=True)


def verify_fixture(stack: Compose) -> None:
    actual = sql_output(stack, "linguahub_app", PROBE_SQL, "APP_DB_PASSWORD")
    require(
        actual == "1|ficticio|5", f"Fixture ou distância vetorial incorreta: {actual}"
    )


def smoke(env_file: Path) -> None:
    unique_id = secrets.token_hex(6)
    source = Compose(f"linguahub-smoke-{unique_id}", env_file)
    target = Compose(f"linguahub-restore-{uuid4().hex[:12]}", env_file)
    archive = env_file.parent / "fictional.dump"

    try:
        run(source, "config", "--quiet")
        run(source, "up", "-d", "--build", "--wait", "--wait-timeout", "120")
        check_http(source)
        run(source, "run", "--rm", "migrate", "alembic", "upgrade", "0001")
        run(source, "run", "--rm", "migrate", "alembic", "upgrade", "0001")
        revision = sql_output(
            source,
            "linguahub_migrator",
            "SELECT version_num FROM app.alembic_version",
            "MIGRATION_DB_PASSWORD",
        )
        require(revision == "0001", f"Revisão de infraestrutura inesperada: {revision}")
        check_access(source)
        sql_output(source, "linguahub_migrator", SEED_SQL, "MIGRATION_DB_PASSWORD")
        verify_fixture(source)
        run(source, "down")
        run(source, "up", "-d", "--wait", "--wait-timeout", "120")
        verify_fixture(source)
        print(
            "OK: Alembic, pgvector e persistência após recriar os containers.",
            flush=True,
        )

        start = perf_counter()
        backup(source, archive)
        backup_seconds = perf_counter() - start
        start = perf_counter()
        restore(target, archive)
        verify_fixture(target)
        restore_seconds = perf_counter() - start
        print(
            f"OK: backup fictício ({archive.stat().st_size} bytes, {backup_seconds:.2f} s) "
            f"e restore verificado ({restore_seconds:.2f} s, incluindo inicialização).",
            flush=True,
        )
    finally:
        # Os nomes são exclusivos desta execução e os volumes contêm apenas fixtures.
        try:
            run(target, "down", "--volumes")
        finally:
            run(source, "down", "--volumes")


def main() -> None:
    with TemporaryDirectory(prefix="linguahub-smoke-") as temp_dir:
        env_file = Path(temp_dir) / ".env"
        create_env(env_file, frontend_port=0, backend_port=0)
        smoke(env_file)


if __name__ == "__main__":
    main()
