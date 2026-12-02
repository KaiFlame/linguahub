"""Valida a jornada e os contratos do MVP com HTTP e PostgreSQL reais."""

import json
import secrets
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from typing import Any
from uuid import uuid4

from backend_mvp_checks import verify_mvp, verify_mvp_replay
from db_archive import Compose, backup, restore
from demo_data import DEMO_EMAILS, DemoAccount, LocalApi, demo_passwords, seed
from provision_auth import provision
from setup_env import ROOT, create_env
from smoke import published_endpoint, run, sql, sql_output

HEAD_REVISION = "0006"
MIGRATOR = "linguahub_migrator"
MIGRATION_PASSWORD = "MIGRATION_DB_PASSWORD"
FOREIGN_TOPIC = "00000000-0000-4000-8000-000000000003"
CREATE_NOTE = {
    "language_code": "de",
    "title": "Dificuldade",
    "body": "Anotação fictícia",
}
ERROR = {
    "language_code": "de",
    "context": "Exercício experimental fictício",
    "incorrect_answer": "den Zug",
    "correction": "dem Zug",
    "source": "Prática manual",
    "classification": "grammar",
}


def migrator_sql(stack: Compose, statement: str) -> None:
    cmd = (
        'export PGPASSWORD="$MIGRATION_DB_PASSWORD"; exec psql -X -w -h 127.0.0.1 '
        "-U linguahub_migrator -d linguahub -qv ON_ERROR_STOP=1"
    )
    subprocess.run(
        stack.command("exec", "-T", "database", "sh", "-ec", cmd),
        input=statement.encode("utf-8"),
        check=True,
    )


def version(stack: Compose) -> str:
    return sql_output(
        stack,
        MIGRATOR,
        "SELECT version_num FROM app.alembic_version",
        MIGRATION_PASSWORD,
    )


def migration_must_fail(
    stack: Compose, operation: str, revision: str, reason: str
) -> None:
    result = subprocess.run(
        stack.command("run", "--rm", "migrate", "alembic", operation, revision),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert result.returncode != 0 and reason in result.stderr, (
        "Falha de migração diferente da esperada."
    )


def verify_migrations(stack: Compose) -> None:
    run(stack, "up", "-d", "--wait", "database")
    run(stack, "build", "backend")
    run(stack, "run", "--rm", "migrate")
    assert version(stack) == HEAD_REVISION
    run(stack, "run", "--rm", "migrate", "alembic", "downgrade", "0001")
    assert version(stack) == "0001"

    admin = (
        'export PGPASSWORD="$POSTGRES_PASSWORD"; exec psql -X -w -h 127.0.0.1 '
        '-U "$POSTGRES_USER" -d "$POSTGRES_DB" -qv ON_ERROR_STOP=1'
    )
    subprocess.run(
        stack.command("exec", "-T", "database", "sh", "-ec", admin),
        input=b"DROP OWNED BY linguahub_auth; DROP ROLE linguahub_auth;",
        check=True,
    )
    provision(stack)
    provision(stack)

    migrator_sql(
        stack,
        """
        CREATE TABLE app.stage_one_marker (id integer PRIMARY KEY, label text NOT NULL);
        INSERT INTO app.stage_one_marker VALUES (1, 'fundacao');
        CREATE TABLE app.flashcards (id integer);
        """,
    )
    migration_must_fail(stack, "upgrade", "head", "DuplicateTable")
    assert version(stack) == "0001"
    assert (
        sql_output(
            stack,
            MIGRATOR,
            "SELECT to_regclass('app.users') IS NULL",
            MIGRATION_PASSWORD,
        )
        == "t"
    )
    migrator_sql(stack, "DROP TABLE app.flashcards;")
    run(stack, "run", "--rm", "migrate", "alembic", "upgrade", "0003")
    assert version(stack) == "0003"
    migrator_sql(
        stack,
        """
        WITH student AS (
            INSERT INTO app.users (email, password_hash)
            VALUES ('linguahub-legacy@example.org', '$argon2id$fixture')
            RETURNING id
        ), enrollment AS (
            INSERT INTO app.user_languages (owner_id, language_code, initial_level, goal)
            SELECT id, 'de', 'A1', 'Fixture anterior' FROM student
            RETURNING owner_id, language_code
        )
        INSERT INTO app.study_sessions
            (owner_id, language_code, source, activity, duration_minutes, studied_at)
        SELECT owner_id, language_code, 'Agenda anterior', 'Atividade fictícia', 13, now()
        FROM enrollment;
    """,
    )
    run(stack, "run", "--rm", "migrate")
    assert version(stack) == HEAD_REVISION
    assert (
        sql_output(
            stack,
            MIGRATOR,
            "SELECT kind, duration_minutes FROM app.study_sessions WHERE source = 'Agenda anterior'",
            MIGRATION_PASSWORD,
        )
        == "unspecified|13"
    )
    migrator_sql(
        stack,
        """
        DELETE FROM app.study_sessions WHERE source = 'Agenda anterior';
        DELETE FROM app.user_languages
        WHERE owner_id = (SELECT id FROM app.users WHERE email = 'linguahub-legacy@example.org');
        DELETE FROM app.users WHERE email = 'linguahub-legacy@example.org';
    """,
    )
    assert (
        sql_output(
            stack,
            MIGRATOR,
            "SELECT label FROM app.stage_one_marker WHERE id = 1",
            MIGRATION_PASSWORD,
        )
        == "fundacao"
    )
    print(
        "OK: banco novo, reversão vazia, rollback de DDL e evolução das revisões 0001 e 0003.",
        flush=True,
    )


def token_digest(token: str) -> str:
    return sha256(token.encode("utf-8")).hexdigest()


def verify_auth(api: LocalApi, stack: Compose) -> tuple[DemoAccount, DemoAccount, str]:
    passwords = demo_passwords()
    a, b = seed(api, passwords)
    a_again, b_again = seed(api, passwords)
    assert (a.id, b.id) == (a_again.id, b_again.id) and a.id != b.id
    api.request(
        "POST",
        "/auth/register",
        409,
        payload={"email": a.email.upper(), "password": passwords[0]},
    )
    api.request("GET", "/notes", 401)
    api.request("GET", "/me", 401, token=secrets.token_urlsafe(32))
    invalid_password = secrets.token_urlsafe(24)
    _, wrong = api.request(
        "POST",
        "/auth/login",
        401,
        payload={
            "email": a.email,
            "password": invalid_password,
        },
    )
    missing = {
        "email": "linguahub-inexistente@example.org",
        "password": invalid_password,
    }
    for _ in range(5):
        _, unknown = api.request("POST", "/auth/login", 401, payload=missing)
        assert wrong == unknown
    api.request("POST", "/auth/login", 429, payload=missing)

    invalid_short = secrets.token_urlsafe(5)
    _, validation = api.request(
        "POST",
        "/auth/register",
        422,
        payload={
            "email": DEMO_EMAILS[0],
            "password": invalid_short,
        },
    )
    assert invalid_short not in json.dumps(validation)
    api.request("POST", "/auth/logout", 204, token=a_again.token)
    api.request("GET", "/me", 401, token=a_again.token)

    expired = token_digest(b_again.token)
    migrator_sql(
        stack,
        "UPDATE app.auth_sessions SET created_at = now() - interval '9 hours', "
        f"expires_at = now() - interval '1 hour' WHERE digest = '{expired}';",
    )
    api.request("GET", "/me", 401, token=b_again.token)
    _, schema = api.request("GET", "/openapi.json", 200)
    assert (
        "/api/progress" in schema["paths"] and schema["components"]["securitySchemes"]
    )
    print(
        "OK: cadastro, deduplicação, login, expiração, logout, limite e schema OpenAPI.",
        flush=True,
    )
    return a, b, passwords[0]


def notes_and_ownership(
    api: LocalApi, a: DemoAccount, b: DemoAccount
) -> tuple[str, str]:
    _, note_a = api.request("POST", "/notes", 201, token=a.token, payload=CREATE_NOTE)
    _, note_b = api.request("POST", "/notes", 201, token=b.token, payload=CREATE_NOTE)
    path_a = f"/notes/{note_a['id']}"
    path_b = f"/notes/{note_b['id']}"
    _, own = api.request("GET", path_a, 200, token=a.token)
    assert own == note_a
    _, own = api.request("GET", path_b, 200, token=b.token)
    assert own == note_b
    change = {"title": "Dificuldade editada", "body": note_a["body"]}
    api.request("PUT", path_a, 200, token=a.token, payload=change)
    api.request("GET", path_b, 404, token=a.token)
    api.request("PUT", path_b, 404, token=a.token, payload=change)
    api.request("DELETE", path_b, 404, token=a.token)
    api.request(
        "POST", "/notes", 422, token=a.token, payload={**CREATE_NOTE, "owner_id": b.id}
    )
    _, temporary = api.request(
        "POST", "/notes", 201, token=a.token, payload=CREATE_NOTE
    )
    api.request("DELETE", f"/notes/{temporary['id']}", 204, token=a.token)
    return note_a["id"], note_b["id"]


def journey(
    api: LocalApi, a: DemoAccount, b: DemoAccount, note_id: str
) -> tuple[dict[str, Any], dict[str, Any], Any]:
    _, languages = api.request("GET", "/languages", 200, token=a.token)
    assert languages == [{"code": "de", "name": "Alemão"}]
    _, enrolled = api.request("GET", "/study-languages", 200, token=a.token)
    assert len(enrolled) == 1 and enrolled[0]["initial_level"] == "A1"
    _, topics = api.request("GET", "/topics?language_code=de", 200, token=a.token)
    dativ = next(topic for topic in topics if topic["slug"] == "mit-dativo")
    assert (
        dativ["illustrative"]
        and dativ["reference_level"] is None
        and dativ["prerequisite_ids"]
    )
    api.request(
        "POST",
        "/errors",
        422,
        token=a.token,
        payload={**ERROR, "correction": "den Zug"},
    )
    errors = [
        api.request("POST", "/errors", 201, token=a.token, payload=ERROR)[1]
        for _ in range(2)
    ]
    for error in errors:
        path = f"/errors/{error['id']}/topics/{dativ['id']}"
        api.request("PUT", path, 204, token=a.token)
        api.request("PUT", path, 204, token=a.token)
    api.request(
        "PUT", f"/errors/{errors[0]['id']}/topics/{dativ['id']}", 404, token=b.token
    )

    deck_data = {"language_code": "de", "name": "Baralho fictício"}
    _, deck_a = api.request("POST", "/decks", 201, token=a.token, payload=deck_data)
    _, deck_b = api.request("POST", "/decks", 201, token=b.token, payload=deck_data)
    api.request(
        "POST",
        "/flashcards",
        404,
        token=a.token,
        payload={"deck_id": deck_b["id"], "front": "Q", "back": "A"},
    )
    api.request(
        "POST",
        "/flashcards",
        404,
        token=b.token,
        payload={"deck_id": deck_b["id"], "error_id": errors[0]["id"]},
    )
    _, card_a = api.request(
        "POST",
        "/flashcards",
        201,
        token=a.token,
        payload={"deck_id": deck_a["id"], "error_id": errors[0]["id"]},
    )
    assert (card_a["front"], card_a["back"], card_a["origin"]) == (
        "den Zug",
        "dem Zug",
        "error",
    )
    _, note_card = api.request(
        "POST",
        "/flashcards",
        201,
        token=a.token,
        payload={
            "deck_id": deck_a["id"],
            "note_id": note_id,
            "front": "Q",
            "back": "A",
        },
    )
    api.request("DELETE", f"/notes/{note_id}", 409, token=a.token)
    _, card_b = api.request(
        "POST",
        "/flashcards",
        201,
        token=b.token,
        payload={"deck_id": deck_b["id"], "front": "Q", "back": "A"},
    )

    event = {"event_id": str(uuid4()), "rating": "good"}
    api.request(
        "POST", f"/flashcards/{card_b['id']}/reviews", 404, token=a.token, payload=event
    )
    api.request("GET", f"/flashcards/{card_b['id']}", 404, token=a.token)

    review_path = f"/flashcards/{card_a['id']}/reviews"
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(
            api.request, "POST", review_path, 201, payload=event, token=a.token
        )
        retry = pool.submit(
            api.request, "POST", review_path, 201, payload=event, token=a.token
        )
        observed = first.result()[1]
        assert observed == retry.result()[1]
    assert observed["interval_days"] == 3
    assert datetime.fromisoformat(observed["next_review_at"]) > datetime.fromisoformat(
        observed["reviewed_at"]
    )
    _, updated = api.request("GET", f"/flashcards/{card_a['id']}", 200, token=a.token)
    assert updated["next_review_at"] == observed["next_review_at"]
    api.request(
        "POST",
        review_path,
        409,
        token=a.token,
        payload={**event, "rating": "easy"},
    )
    api.request(
        "POST",
        "/study-sessions",
        201,
        token=a.token,
        payload={
            "language_code": "de",
            "source": "Leitura externa manual",
            "activity": "Lição fictícia",
            "duration_minutes": 20,
        },
    )
    _, queue = api.request("GET", "/review-queue?language_code=de", 200, token=a.token)
    assert [card["id"] for card in queue] == [note_card["id"]]
    _, summary = api.request("GET", "/progress?language_code=de", 200, token=a.token)
    assert summary["activities"] == {
        "notes": 1,
        "errors": 2,
        "cards": 2,
        "reviews": 1,
        "sessions": 1,
        "total": 7,
    }
    assert summary["errors_by_topic"][0]["occurrences"] == 2
    assert summary["recurring_errors"][0]["occurrences"] == 2
    assert summary["topic_difficulties"][0]["topic_id"] == dativ["id"]
    assert summary["sessions_by_source"][0]["total_minutes"] == 20
    _, other = api.request("GET", "/progress?language_code=de", 200, token=b.token)
    assert other["activities"]["total"] == 2 and other["errors_by_topic"] == []
    assert api.request("GET", "/reviews?language_code=de", 200, token=a.token)[1] == [
        observed
    ]
    assert api.request("GET", "/reviews?language_code=de", 200, token=b.token)[1] == []
    print(
        "OK: jornada de dois alunos, histórico, associação, progresso e revisão concorrente.",
        flush=True,
    )
    return (
        {"deck_b": deck_b["id"], "card_b": card_b["id"], "error_a": errors[0]["id"]},
        summary,
        observed,
    )


def synthetic_for_plans(stack: Compose, topic_a: str) -> None:
    migrator_sql(
        stack,
        f"""
        INSERT INTO app.languages (code, name) VALUES ('fr', 'Francês de teste');
        INSERT INTO app.topics (id, language_code, slug, title)
        VALUES ('{FOREIGN_TOPIC}', 'fr', 'teste', 'Tópico de teste');
        WITH inserted AS (
            INSERT INTO app.errors (owner_id, language_code, context, incorrect_answer,
                                    correction, source, classification, occurred_at)
            SELECT ul.owner_id, ul.language_code, 'Evento fictício para EXPLAIN', 'x', 'y',
                   'synthetic-plan', 'other', now() - interval '60 days' - n * interval '1 minute'
            FROM app.user_languages ul CROSS JOIN generate_series(1, 800) n
            RETURNING owner_id, language_code, id
        )
        INSERT INTO app.error_topics (owner_id, language_code, error_id, topic_id)
        SELECT owner_id, language_code, id, '{topic_a}'::uuid FROM inserted;
        ANALYZE app.errors, app.error_topics, app.notes, app.flashcards, app.reviews, app.study_sessions;
        """,
    )


def probe_postgres(stack: Compose, data: dict[str, Any], *, explain: bool) -> None:
    script = (ROOT / "backend/tests/postgres_probe.py").read_text(encoding="utf-8")
    subprocess.run(
        stack.command("exec", "-T", "backend", "python", "-c", script),
        input=json.dumps({**data, "explain": explain}).encode("utf-8"),
        check=True,
    )


def verify_audit(stack: Compose, sensitive_values: tuple[str, ...]) -> None:
    raw = subprocess.check_output(stack.command("logs", "--no-color", "backend"))
    logs = raw.decode("utf-8", errors="replace")
    assert all(value not in logs for value in sensitive_values)
    entries = [
        json.loads('{"event"' + line.split('{"event"', maxsplit=1)[1])
        for line in logs.splitlines()
        if '{"event"' in line
    ]
    assert {
        "authentication.logged_in",
        "authentication.login_rejected",
        "authentication.rate_limited",
        "authorization.denied_or_missing",
        "learning.review_recorded",
    } <= {entry["event"] for entry in entries}
    assert all(set(entry) == {"event", "request_id", "timestamp"} for entry in entries)


def verify(env_file: Path) -> None:
    source = Compose(f"linguahub-learning-{uuid4().hex[:12]}", env_file)
    target = Compose(f"linguahub-restore-{uuid4().hex[:12]}", env_file)
    archive = env_file.parent / "learning-fictional.dump"
    try:
        verify_migrations(source)
        run(source, "up", "-d", "--wait", "backend")
        api = LocalApi(published_endpoint(source, "backend", "8000"))
        a, b, password_a = verify_auth(api, source)
        note_a, note_b = notes_and_ownership(api, a, b)
        ids, summary, review = journey(api, a, b, note_a)
        topic_id = summary["topic_difficulties"][0]["topic_id"]
        synthetic_for_plans(source, topic_id)
        keys = verify_mvp(api, a, b, review, ids["deck_b"], topic_id)
        data = {
            **ids,
            "owner_a": a.id,
            "owner_b": b.id,
            "note_b": note_b,
            "digest_a": token_digest(a.token),
            "digest_b": token_digest(b.token),
            "foreign_topic": FOREIGN_TOPIC,
        }
        probe_postgres(source, data, explain=True)
        forbidden = sql(
            source, "linguahub_auth", "SELECT * FROM app.notes", "AUTH_DB_PASSWORD"
        )
        assert forbidden.returncode != 0 and "42501" in forbidden.stderr
        verify_audit(
            source, (a.email, password_a, a.token, b.token, ERROR["incorrect_answer"])
        )
        migration_must_fail(source, "downgrade", "0001", "Downgrade bloqueado")
        assert version(source) == HEAD_REVISION

        run(source, "down")
        run(source, "up", "-d", "--wait", "backend")
        restarted = LocalApi(published_endpoint(source, "backend", "8000"))
        assert restarted.request(
            "GET", "/reviews?language_code=de", 200, token=a.token
        )[1] == [review]
        assert (
            restarted.request("GET", "/progress?language_code=de", 200, token=a.token)[
                1
            ]["activities"]
            == summary["activities"]
        )
        verify_mvp_replay(restarted, a, b, keys)
        started = perf_counter()
        backup(source, archive)
        backup_seconds = perf_counter() - started
        started = perf_counter()
        restore(target, archive)
        restore_seconds = perf_counter() - started
        run(target, "up", "-d", "--wait", "backend")
        restored = LocalApi(published_endpoint(target, "backend", "8000"))
        assert restored.request("GET", "/reviews?language_code=de", 200, token=a.token)[
            1
        ] == [review]
        assert (
            restored.request("GET", f"/notes/{note_a}", 200, token=a.token)[1]["id"]
            == note_a
        )
        restored.request("GET", f"/notes/{note_b}", 404, token=a.token)
        restored.request("GET", f"/notes/{note_b}", 200, token=b.token)
        assert version(target) == HEAD_REVISION
        probe_postgres(target, data, explain=False)
        verify_mvp_replay(restored, a, b, keys)
        verified_seconds = perf_counter() - started
        print(
            f"OK: persistência e restore. Dump={archive.stat().st_size} bytes "
            f"({backup_seconds:.2f} s); restore do banco={restore_seconds:.2f} s; "
            f"restore com API e RLS verificadas={verified_seconds:.2f} s.",
            flush=True,
        )
    finally:
        try:
            run(target, "down", "--volumes")
        finally:
            run(source, "down", "--volumes")


def main() -> None:
    with TemporaryDirectory(prefix="linguahub-mvp-") as directory:
        env_file = Path(directory) / ".env"
        create_env(env_file, frontend_port=0, backend_port=0)
        verify(env_file)


if __name__ == "__main__":
    main()
