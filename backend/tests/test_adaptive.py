from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.adaptive_diagnosis import rule_topic, validated_model_result
from app.adaptive_plan import rank
from app.adaptive_state import Evidence, LearningTopic, Mastery, Preferences, Profile, estimate


@pytest.mark.parametrize(
    ("evidence", "expected"),
    [
        (Evidence(), "insufficient"),
        (Evidence(errors=1), "learning"),
        (Evidence(errors=2, successes=6, days=3), "difficulty"),
        (Evidence(successes=4, days=1), "consolidating"),
        (Evidence(successes=4, days=2), "consistent"),
        (Evidence(struggles=2), "difficulty"),
    ],
)
def test_mastery_requires_positive_evidence(evidence: Evidence, expected: Mastery) -> None:
    assert estimate(evidence) == expected


def topic(slug: str, *, eligible: bool, due: int = 0) -> LearningTopic:
    return LearningTopic(
        id=uuid4(),
        title=slug,
        slug=slug,
        pilot_band="A1",
        competency_code="reading",
        objective="estudar o dativo",
        section_url="https://example.org",
        version="1.0.0",
        prerequisites=[uuid4()],
        evidence=Evidence(errors=3, due_cards=due),
        state="difficulty",
        origin="system",
        eligible=eligible,
    )


def test_plan_enforces_prerequisites_for_new_study_and_honors_opt_out() -> None:
    blocked = topic("blocked", eligible=False)
    review = topic("review", eligible=False, due=1)
    foundation = topic("foundation", eligible=True)
    profile = Profile(
        language_code="de",
        initial_level="A1",
        goal="Dativo",
        preferences=Preferences(),
        activities=3,
        due_cards=1,
        topics=[blocked, review, foundation],
    )
    assert [(item.topic_id, item.kind) for item in rank(profile)] == [
        (review.id, "review"),
        (foundation.id, "study"),
    ]
    profile.preferences.enabled = False
    assert rank(profile) == []


def test_diagnosis_rejects_invalid_or_inconsistent_model_output() -> None:
    assert rule_topic("Ich fahre mit den Zug", "Ich fahre mit dem Zug") == "mit-dativo"
    assert rule_topic("weil er kommt heute", "weil er heute kommt") == "subordinacao-weil"
    dative = topic("mit-dativo", eligible=True)
    candidates = {dative.slug: dative}
    assert (
        validated_model_result(
            '{"classification":"spelling","topic_slug":"mit-dativo"}', candidates, dative
        )
        is None
    )
    assert (
        validated_model_result(
            '{"classification":"grammar","topic_slug":"unavailable"}', candidates, None
        )
        is None
    )
    with pytest.raises(ValidationError):
        validated_model_result(
            '{"classification":"administrator","topic_slug":"mit-dativo"}', candidates, None
        )
    assert validated_model_result(
        '{"classification":"grammar","topic_slug":"mit-dativo"}', candidates, dative
    ) == ("grammar", dative)
