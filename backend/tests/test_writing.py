from typing import Any
from uuid import UUID

from app.writing import ModelChange, apply_suggestions, split_sentences


def change(original: str, replacement: str, **fields: Any) -> ModelChange:
    return ModelChange.model_validate(
        {
            "kind": "grammar",
            "original": original,
            "replacement": replacement,
            "explanation": "A regra consta na referência.",
            "citations": [1],
            **fields,
        }
    )


def test_writing_anchors_changes_and_preserves_unedited_text() -> None:
    source = {
        "code": "example",
        "title": "Fonte de teste",
        "author": "Autoria de teste",
        "institution": "Instituição de teste",
        "license": "CC BY",
        "license_url": "https://example.org/license",
        "edition": "Teste",
        "accessed_on": "2026-12-02",
        "adaptation": "Amostra",
        "url": "https://example.org",
    }
    hit = {
        "id": UUID(int=1),
        "slug": "mit-dativo",
        "topic_id": UUID(int=2),
        "title": "Dativo",
        "section": "dative",
        "section_url": "https://example.org/#dative",
        "version": "1.0.0",
        "body": "Mit regiert den Dativ.",
        "attribution": source,
    }
    original = "  Ich fahre mit den Zug.\nIch lerne Deutsch.  "
    changes = [
        change("den Zug", "dem Zug"),
        change("Zug.", "Auto."),
        change("lerne", "spreche", citations=[2]),
        change("Ich", "Wir"),
        change("Deutsch", "Englisch", kind="uncertain", citations=[]),
    ]
    updated, suggestions = apply_suggestions(original, changes, [hit])
    assert updated == "  Ich fahre mit dem Zug.\nIch lerne Deutsch.  "
    assert len(suggestions) == 2
    assert suggestions[0].citations[0].quote == hit["body"]
    assert suggestions[0].topic_id == hit["topic_id"]
    assert suggestions[1].kind == "uncertain" and suggestions[1].replacement is None

    gender = {**hit, "id": UUID(int=3), "topic_id": UUID(int=4), "slug": "genero"}
    _, related = apply_suggestions(
        "Ich fahre mit den Zug.",
        [change("mit den Zug", "mit dem Zug", citations=[2])],
        [hit, gender],
    )
    assert related[0].topic_id == hit["topic_id"]
    assert [item.chunk_id for item in related[0].citations] == [hit["id"], gender["id"]]


def test_query_splitting_keeps_sentence_count_bounded() -> None:
    sentences = split_sentences("Eins. Zwei! Drei? Vier. Fünf.")
    assert len(sentences) == 4
    assert sentences[-1] == "Vier. Fünf."
