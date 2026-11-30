"""Verifica os novos contratos por HTTP com os mesmos dois estudantes da jornada."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode
from uuid import uuid4

from demo_data import DemoAccount, LocalApi

NOTE = {"language_code": "de", "title": "Marca%_ fictícia", "body": "Corpo da anotação"}
SESSION_SOURCE = "Oficina local fictícia"
SESSION = {
    "language_code": "de",
    "source": SESSION_SOURCE,
    "activity": "Prática",
    "duration_minutes": 17,
    "kind": "external",
}


def verify_enrollments(api: LocalApi, a: DemoAccount, b: DemoAccount) -> None:
    api.request("GET", "/competencies", 401)
    _, competencies = api.request("GET", "/competencies", 200, token=a.token)
    assert competencies == api.request("GET", "/competencies", 200, token=b.token)[1]
    assert {row["code"] for row in competencies} == {
        "reading",
        "writing",
        "listening",
        "speaking",
        "interaction",
    }

    key = str(uuid4())
    data = {"language_code": "fr", "initial_level": "A1", "goal": "Meta provisória"}
    _, enrollment = api.request(
        "POST",
        "/study-languages",
        201,
        token=b.token,
        payload=data,
        idempotency_key=key,
    )
    assert (
        enrollment
        == api.request(
            "POST",
            "/study-languages",
            201,
            token=b.token,
            payload=data,
            idempotency_key=key,
        )[1]
    )
    update = {"initial_level": "A2", "goal": "Meta ajustada"}
    path = "/study-languages/fr"
    api.request("PUT", path, 404, token=a.token, payload=update)
    _, changed = api.request("PUT", path, 200, token=b.token, payload=update)
    assert (
        changed["initial_level"] == "A2"
        and changed["enrolled_at"] == enrollment["enrolled_at"]
    )
    _, own = api.request("GET", "/study-languages", 200, token=a.token)
    assert [item["language_code"] for item in own] == ["de"] and own[0][
        "initial_level"
    ] == "A1"


def verify_note_retries(api: LocalApi, a: DemoAccount, b: DemoAccount) -> str:
    key = str(uuid4())
    api.request(
        "POST",
        "/notes",
        404,
        token=a.token,
        idempotency_key=key,
        payload={**NOTE, "language_code": "fr"},
    )
    with ThreadPoolExecutor(max_workers=2) as pool:
        submissions = [
            pool.submit(
                api.request,
                "POST",
                "/notes",
                201,
                token=a.token,
                payload=NOTE,
                idempotency_key=key,
            )
            for _ in range(2)
        ]
        notes = [submission.result()[1] for submission in submissions]
    assert notes[0] == notes[1]
    _, another = api.request(
        "POST", "/notes", 201, token=b.token, payload=NOTE, idempotency_key=key
    )
    assert another["id"] != notes[0]["id"]
    _, conflict = api.request(
        "POST",
        "/notes",
        409,
        token=a.token,
        idempotency_key=key,
        payload={**NOTE, "title": "Outro título"},
    )
    assert conflict["code"] == "conflict"
    search = "/notes?" + urlencode({"q": "marca%_", "language_code": "de", "limit": 1})
    assert api.request("GET", search, 200, token=a.token)[1] == [notes[0]]
    assert api.request("GET", search, 200, token=b.token)[1] == [another]
    assert api.request("GET", search + "&offset=1", 200, token=a.token)[1] == []
    api.request(
        "POST", "/notes", 422, token=a.token, payload=NOTE, idempotency_key="bad"
    )
    api.request("DELETE", f"/notes/{notes[0]['id']}", 204, token=a.token)
    api.request("DELETE", f"/notes/{another['id']}", 204, token=b.token)
    api.request("POST", "/notes", 404, token=a.token, payload=NOTE, idempotency_key=key)
    return key


def verify_error_filters(
    api: LocalApi, a: DemoAccount, b: DemoAccount, topic_id: str
) -> None:
    key = str(uuid4())
    data = {
        "language_code": "de",
        "context": "Exercício fictício",
        "incorrect_answer": "der Tür",
        "correction": "die Tür",
        "source": "Oficina B",
        "classification": "grammar",
    }
    _, error = api.request(
        "POST", "/errors", 201, token=b.token, payload=data, idempotency_key=key
    )
    assert (
        api.request(
            "POST", "/errors", 201, token=b.token, payload=data, idempotency_key=key
        )[1]
        == error
    )
    path = f"/errors/{error['id']}"
    classification = {"classification": "vocabulary"}
    api.request("GET", path, 404, token=a.token)
    api.request(
        "PATCH", path + "/classification", 404, token=a.token, payload=classification
    )
    api.request(
        "PATCH", path + "/classification", 200, token=b.token, payload=classification
    )
    relation = f"{path}/topics/{topic_id}"
    api.request("PUT", relation, 204, token=b.token)
    api.request("DELETE", relation, 404, token=a.token)
    now = datetime.now(UTC)
    url = "/errors?" + urlencode(
        {
            "language_code": "de",
            "source": "oficina b",
            "classification": "vocabulary",
            "topic_id": topic_id,
            "start_at": (now - timedelta(days=1)).isoformat(),
        }
    )
    _, matching = api.request("GET", url, 200, token=b.token)
    assert len(matching) == 1 and matching[0]["id"] == error["id"]
    assert api.request("GET", url, 200, token=a.token)[1] == []
    earlier = urlencode({"end_at": (now - timedelta(days=2)).isoformat()})
    api.request("GET", f"{url}&{earlier}", 422, token=b.token)
    api.request("DELETE", relation, 204, token=b.token)
    api.request("DELETE", relation, 204, token=b.token)
    assert api.request("GET", path, 200, token=b.token)[1]["topic_ids"] == []


def verify_card_management(
    api: LocalApi,
    a: DemoAccount,
    b: DemoAccount,
    own_review: dict[str, Any],
    deck_b: str,
) -> None:
    key = str(uuid4())
    new_deck = {"language_code": "de", "name": "Baralho para mover"}
    _, deck = api.request(
        "POST", "/decks", 201, token=b.token, payload=new_deck, idempotency_key=key
    )
    assert (
        deck
        == api.request(
            "POST", "/decks", 201, token=b.token, payload=new_deck, idempotency_key=key
        )[1]
    )
    deck_path = f"/decks/{deck['id']}"
    name = {"name": "Baralho renomeado"}
    api.request("PUT", deck_path, 404, token=a.token, payload=name)
    api.request("DELETE", deck_path, 404, token=a.token)
    api.request("PUT", deck_path, 200, token=b.token, payload=name)

    payload = {"deck_id": deck_b, "front": "Questão", "back": "Resposta"}
    _, card = api.request(
        "POST", "/flashcards", 201, token=b.token, payload=payload, idempotency_key=key
    )
    assert (
        card
        == api.request(
            "POST",
            "/flashcards",
            201,
            token=b.token,
            payload=payload,
            idempotency_key=key,
        )[1]
    )
    new_card = {
        "front": "Frente editada",
        "back": "Verso editado",
        "deck_id": deck["id"],
    }
    card_path = f"/flashcards/{card['id']}"
    own_path = f"/flashcards/{own_review['flashcard_id']}"
    api.request("PUT", card_path, 404, token=a.token, payload=new_card)
    api.request("DELETE", card_path, 404, token=a.token)
    api.request("PUT", own_path, 404, token=a.token, payload=new_card)
    api.request("DELETE", own_path, 409, token=a.token)
    _, moved = api.request("PUT", card_path, 200, token=b.token, payload=new_card)
    assert (
        moved["origin"] == card["origin"]
        and moved["next_review_at"] == card["next_review_at"]
    )
    collection = "/flashcards?language_code=de&deck_id=" + deck["id"]
    assert api.request("GET", collection, 200, token=b.token)[1] == [moved]
    api.request("GET", collection, 404, token=a.token)
    api.request("DELETE", deck_path, 409, token=b.token)
    api.request("DELETE", card_path, 204, token=b.token)
    api.request("DELETE", deck_path, 204, token=b.token)


def verify_sessions(api: LocalApi, a: DemoAccount, b: DemoAccount) -> tuple[str, str]:
    key = str(uuid4())
    _, external = api.request(
        "POST",
        "/study-sessions",
        201,
        token=b.token,
        payload=SESSION,
        idempotency_key=key,
    )
    assert (
        external
        == api.request(
            "POST",
            "/study-sessions",
            201,
            token=b.token,
            payload=SESSION,
            idempotency_key=key,
        )[1]
    )
    api.request(
        "POST",
        "/study-sessions",
        201,
        token=b.token,
        payload={**SESSION, "kind": "internal"},
    )
    path = "/study-sessions?" + urlencode(
        {
            "language_code": "de",
            "kind": "external",
            "source": SESSION_SOURCE.upper(),
        }
    )
    assert api.request("GET", path, 200, token=b.token)[1] == [external]
    assert api.request("GET", path, 200, token=a.token)[1] == []
    return key, external["id"]


def verify_mvp(
    api: LocalApi,
    a: DemoAccount,
    b: DemoAccount,
    review: dict[str, Any],
    deck_b: str,
    topic_id: str,
) -> tuple[str, str, str]:
    verify_enrollments(api, a, b)
    note_key = verify_note_retries(api, a, b)
    verify_error_filters(api, a, b, topic_id)
    verify_card_management(api, a, b, review, deck_b)
    session_key, session_id = verify_sessions(api, a, b)
    print(
        "OK: gestão do MVP, filtros, contratos e reenvios isolados entre contas.",
        flush=True,
    )
    return note_key, session_key, session_id


def verify_mvp_replay(
    api: LocalApi, a: DemoAccount, b: DemoAccount, keys: tuple[str, str, str]
) -> None:
    note_key, session_key, session_id = keys
    api.request(
        "POST", "/notes", 404, token=a.token, payload=NOTE, idempotency_key=note_key
    )
    _, record = api.request(
        "POST",
        "/study-sessions",
        201,
        token=b.token,
        payload=SESSION,
        idempotency_key=session_key,
    )
    assert record["id"] == session_id and record["kind"] == "external"
