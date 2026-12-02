"""Executado no container do backend com a role real de runtime."""

import json
import sys
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.exc import DBAPIError

from app.curriculum import STUDY_LANGUAGES
from app.database import DatabaseSettings
from app.flashcards import CARD_LIST
from app.learning import ERROR_LIST, NOTE_LIST, SESSION_LIST
from app.progress import (
    ACTIVITY_TOTALS,
    DUE_CARDS,
    ERRORS_BY_TOPIC,
    PROGRESS_SUMMARY,
    REPEATED_ERRORS,
    REVIEW_HISTORY,
    SESSIONS_BY_SOURCE,
    TOPIC_DIFFICULTIES,
)

IDENTITY = text("SELECT app.current_student()")
SET_DIGEST = text("SELECT set_config('linguahub.session_digest', :digest, true)")
READ_NOTES = text("SELECT owner_id FROM app.notes")
READ_KEYS = text("SELECT DISTINCT owner_id FROM app.idempotent_requests")
RUNTIME = "linguahub_app"

QUERIES = {
    "study_languages": STUDY_LANGUAGES,
    "errors_by_topic": ERRORS_BY_TOPIC,
    "repeated_errors": REPEATED_ERRORS,
    "due_cards": DUE_CARDS,
    "review_history": REVIEW_HISTORY,
    "sessions_by_source": SESSIONS_BY_SOURCE,
    "activity_totals": ACTIVITY_TOTALS,
    "topic_difficulties": TOPIC_DIFFICULTIES,
    "progress_summary": str(PROGRESS_SUMMARY),
    "filtered_notes": NOTE_LIST,
    "filtered_errors": ERROR_LIST,
    "deck_cards": CARD_LIST,
    "filtered_sessions": SESSION_LIST,
}


def expect_sqlstate(
    engine: Engine,
    digest: str | None,
    statement: str,
    parameters: dict[str, Any],
    sqlstate: str,
) -> None:
    try:
        with engine.begin() as connection:
            if digest is not None:
                connection.execute(SET_DIGEST, {"digest": digest})
            connection.execute(text(statement), parameters)
    except DBAPIError as error:
        assert getattr(error.orig, "sqlstate", None) == sqlstate
    else:
        raise AssertionError(f"Operação deveria falhar com SQLSTATE {sqlstate}.")


def inspect_pool(engine: Engine, data: dict[str, Any]) -> None:
    a, b = (UUID(data[key]) for key in ("owner_a", "owner_b"))
    with engine.begin() as connection:
        pid = connection.exec_driver_sql("SELECT pg_backend_pid()").scalar_one()
        assert connection.execute(IDENTITY).scalar_one() is None
        assert connection.execute(READ_NOTES).all() == []
        assert connection.execute(READ_KEYS).all() == []
        assert connection.exec_driver_sql("SELECT current_user").scalar_one() == RUNTIME
        assert (
            connection.exec_driver_sql(
                "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = 'app' AND c.relrowsecurity "
                "AND c.relowner <> (SELECT oid FROM pg_roles WHERE rolname = current_user)"
            ).scalar_one()
            == 13
        )

    with engine.begin() as connection:
        connection.execute(SET_DIGEST, {"digest": data["digest_a"]})
        assert connection.execute(IDENTITY).scalar_one() == a
        assert connection.execute(READ_NOTES).scalars().all() == [a]
        assert connection.execute(READ_KEYS).scalars().all() == [a]
        parameters = {"id": data["note_b"]}
        assert (
            connection.execute(
                text("UPDATE app.notes SET title = 'Bloqueado' WHERE id = :id RETURNING id"),
                parameters,
            ).all()
            == []
        )
        assert (
            connection.execute(
                text("DELETE FROM app.notes WHERE id = :id RETURNING id"), parameters
            ).all()
            == []
        )

    with engine.begin() as connection:
        assert connection.exec_driver_sql("SELECT pg_backend_pid()").scalar_one() == pid
        assert connection.execute(IDENTITY).scalar_one() is None
        assert connection.execute(READ_NOTES).all() == []
        assert connection.execute(READ_KEYS).all() == []
        connection.execute(SET_DIGEST, {"digest": data["digest_b"]})
        assert connection.execute(IDENTITY).scalar_one() == b
        assert connection.execute(READ_NOTES).scalars().all() == [b]
        assert connection.execute(READ_KEYS).scalars().all() == [b]


def inspect_constraints(engine: Engine, data: dict[str, Any]) -> None:
    digest = data["digest_a"]
    insert_note = """
        INSERT INTO app.notes (owner_id, language_code, title, body)
        VALUES (:owner, 'de', :title, 'Corpo')
    """
    tests = (
        (digest, "DELETE FROM app.competencies", {}, "42501"),
        (
            digest,
            """
            INSERT INTO app.idempotent_requests (owner_id, operation, request_key, fingerprint)
            VALUES (:owner_b, 'note', gen_random_uuid(), repeat('a', 64))
            """,
            data,
            "42501",
        ),
        (None, insert_note, {"owner": data["owner_a"], "title": "sem sessão"}, "42501"),
        (digest, insert_note, {"owner": data["owner_b"], "title": "dono indevido"}, "42501"),
        (digest, insert_note, {"owner": data["owner_a"], "title": ""}, "23514"),
        (digest, insert_note, {"owner": data["owner_a"], "title": None}, "23502"),
        (digest, "SELECT * FROM app.auth_sessions", {}, "42501"),
        (digest, "SELECT * FROM app.credentials_for('example@example.org')", {}, "42501"),
        (
            digest,
            "SELECT app.issue_session(:owner_b, :digest_a, 'not-a-hash')",
            data,
            "42501",
        ),
        (digest, "UPDATE app.topics SET title = 'Bloqueado'", {}, "42501"),
        (
            digest,
            """
            INSERT INTO app.user_languages (owner_id, language_code, initial_level, goal)
            VALUES (:owner, 'de', 'A1', 'Outro')
            """,
            {"owner": data["owner_a"]},
            "23505",
        ),
        (
            digest,
            """
            INSERT INTO app.flashcards (owner_id, language_code, deck_id, front, back)
            VALUES (:owner_a, 'de', :deck_b, 'Exemplo', 'Exemplo')
            """,
            data,
            "23503",
        ),
        (
            digest,
            """
            INSERT INTO app.error_topics (owner_id, language_code, error_id, topic_id)
            VALUES (:owner_a, 'de', :error_a, :foreign_topic)
            """,
            data,
            "23503",
        ),
        (
            digest,
            """
            INSERT INTO app.reviews (
                owner_id, event_id, language_code, flashcard_id, rating,
                reviewed_at, interval_days, next_review_at
            ) VALUES (:owner_a, gen_random_uuid(), 'de', :card_b, 'good',
                      now(), 3, now() + interval '3 days')
            """,
            data,
            "23503",
        ),
    )
    for session, statement, params, sqlstate in tests:
        expect_sqlstate(engine, session, statement, params, sqlstate)
    with engine.begin() as connection:
        assert connection.execute(IDENTITY).scalar_one() is None


def plan_nodes(plan: dict[str, Any]) -> Iterator[str]:
    index = plan.get("Index Name")
    yield f"{plan['Node Type']} ({index})" if index else plan["Node Type"]
    for child in plan.get("Plans", []):
        yield from plan_nodes(child)


def examine_plans(connection: Connection, data: dict[str, Any]) -> None:
    now = datetime.now(UTC)
    params = {
        "owner_id": UUID(data["owner_a"]),
        "language_code": "de",
        "start_at": now - timedelta(days=30),
        "end_at": now,
        "limit": 50,
        "offset": 0,
    }
    connection.execute(SET_DIGEST, {"digest": data["digest_a"]})
    deck_id = connection.execute(
        text("SELECT deck_id FROM app.flashcards WHERE owner_id = :owner_id LIMIT 1"), params
    ).scalar_one()
    params.update(
        {
            "deck_id": deck_id,
            "error_id": None,
            "search": "Dificuldade",
            "kind": "unspecified",
            "classification": "grammar",
            "source": None,
            "topic_id": None,
        }
    )
    for name, statement in QUERIES.items():
        result = connection.execute(
            text("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + statement), params
        ).scalar_one()[0]
        plan = result["Plan"]
        nodes = ", ".join(dict.fromkeys(plan_nodes(plan)))
        print(f"EXPLAIN {name}: rows={plan['Actual Rows']}; scans={nodes}")


def main() -> None:
    data = json.load(sys.stdin)
    engine = create_engine(
        DatabaseSettings().url(), pool_size=1, max_overflow=0, hide_parameters=True
    )
    try:
        inspect_pool(engine, data)
        inspect_constraints(engine, data)
        if data["explain"]:
            with engine.begin() as connection:
                examine_plans(connection, data)
        print("OK: RLS, vínculo de proprietário e idioma, grants e pool unitário.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
