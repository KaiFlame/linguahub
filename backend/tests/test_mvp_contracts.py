import pytest
from fastapi.testclient import TestClient

from app.contracts import Rating
from app.flashcards import next_interval
from app.idempotency import fingerprint
from app.learning import NoteCreate
from app.main import app


@pytest.mark.parametrize(
    ("rating", "previous", "expected"),
    [
        ("again", 90, 1),
        ("hard", 0, 1),
        ("hard", 4, 4),
        ("good", 0, 3),
        ("good", 48, 90),
        ("easy", 0, 5),
        ("easy", 32, 90),
    ],
)
def test_review_interval(rating: Rating, previous: int, expected: int) -> None:
    assert next_interval(rating, previous) == expected


def test_creation_fingerprint_uses_validated_values() -> None:
    first = NoteCreate(language_code="de", title="  Título ", body="Corpo")
    same = NoteCreate(body="Corpo", title="Título", language_code="de")
    different = same.model_copy(update={"title": "Outro"})
    assert fingerprint(first) == fingerprint(same)
    assert fingerprint(first) != fingerprint(different)


def test_unauthenticated_response_includes_machine_code_and_headers() -> None:
    with TestClient(app) as client:
        response = client.get("/api/flashcards?language_code=de")
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert response.headers["Cache-Control"] == "no-store"
    assert response.headers.get("X-Request-ID")


def test_invalid_body_omits_submitted_secret() -> None:
    sensitive_input = "too-short"
    with TestClient(app) as client:
        response = client.post(
            "/api/auth/register", json={"email": "student@example.org", "password": sensitive_input}
        )
    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "validation_error"
    assert {"loc", "msg", "type"} == set(body["detail"][0])
    assert sensitive_input not in response.text
