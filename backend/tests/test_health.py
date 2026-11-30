from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import URL, create_engine

from app import main


def test_health_with_working_connection(monkeypatch: pytest.MonkeyPatch) -> None:
    engine = create_engine("sqlite://")
    monkeypatch.setattr(main, "get_engine", lambda: engine)
    try:
        with TestClient(main.app) as client:
            response = client.get("/api/health")
    finally:
        engine.dispose()

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["Cache-Control"] == "no-store"


def test_health_with_unavailable_connection(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    engine = create_engine(URL.create("sqlite", database=str(tmp_path / "missing" / "db")))
    monkeypatch.setattr(main, "get_engine", lambda: engine)
    try:
        with TestClient(main.app) as client:
            response = client.get("/api/health")
    finally:
        engine.dispose()

    assert response.status_code == 503
    assert response.json() == {
        "code": "service_unavailable",
        "detail": "Banco de dados indisponível.",
    }
    assert response.headers["Cache-Control"] == "no-store"
