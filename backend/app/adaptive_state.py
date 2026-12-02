"""Evidências educacionais e controles da memória por estudante e idioma."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app.auth import StudentSession
from app.contracts import Input, LanguageCode, Level
from app.practice import BY_TOPIC

Mastery = Literal["insufficient", "learning", "difficulty", "consolidating", "consistent"]
Focus = Literal["balanced", "review", "practice"]
WINDOW_DAYS = 30


class Preferences(Input):
    enabled: bool = True
    focus: Focus = "balanced"
    interests: Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)] = ""


class MasteryChange(Input):
    state: Mastery


class Evidence(BaseModel):
    errors: int = 0
    successes: int = 0
    struggles: int = 0
    days: int = 0
    due_cards: int = 0
    last_seen: datetime | None = None


class LearningTopic(BaseModel):
    id: UUID
    title: str
    slug: str
    pilot_band: Level | None
    competency_code: str | None
    objective: str | None
    section_url: str | None
    version: str | None
    prerequisites: list[UUID]
    evidence: Evidence
    state: Mastery
    origin: Literal["system", "student", "excluded"]
    updated_at: datetime | None = None
    eligible: bool = False
    exercise_available: bool = False


class Profile(BaseModel):
    language_code: LanguageCode
    initial_level: Level
    goal: str
    preferences: Preferences
    window_days: int = WINDOW_DAYS
    activities: int
    due_cards: int
    topics: list[LearningTopic] = Field(default_factory=list)


TOPIC_EVIDENCE = """
    WITH own_errors AS (
        SELECT et.topic_id, e.occurred_at
        FROM app.errors e JOIN app.error_topics et
          ON (et.owner_id, et.language_code, et.error_id) = (e.owner_id, e.language_code, e.id)
        WHERE e.owner_id = :owner_id AND e.language_code = :language_code
          AND e.occurred_at BETWEEN statement_timestamp() - make_interval(days => :days)
                                AND statement_timestamp()
    ), card_topics AS (
        SELECT f.id, et.topic_id, f.next_review_at
        FROM app.flashcards f JOIN app.error_topics et ON
          (et.owner_id, et.language_code, et.error_id) = (f.owner_id, f.language_code, f.error_id)
        WHERE f.owner_id = :owner_id AND f.language_code = :language_code
    ), latest_reviews AS (
        SELECT DISTINCT ON (r.flashcard_id)
            r.flashcard_id, r.reviewed_at, r.rating IN ('good', 'easy') AS correct
        FROM app.reviews r WHERE r.owner_id = :owner_id AND r.language_code = :language_code
          AND r.reviewed_at >= statement_timestamp() - make_interval(days => :days)
        ORDER BY r.flashcard_id, r.reviewed_at DESC, r.event_id DESC
    ), latest_attempts AS (
        SELECT DISTINCT ON (a.exercise_code) a.topic_id, a.answered_at, a.correct
        FROM app.exercise_attempts a WHERE a.owner_id = :owner_id
          AND a.language_code = :language_code
          AND a.answered_at >= statement_timestamp() - make_interval(days => :days)
        ORDER BY a.exercise_code, a.answered_at DESC, a.event_id DESC
    ), events AS (
        SELECT topic_id, occurred_at AS seen_at, 'error' AS outcome FROM own_errors
        UNION ALL
        SELECT c.topic_id, r.reviewed_at, CASE WHEN r.correct THEN 'success' ELSE 'struggle' END
        FROM latest_reviews r JOIN card_topics c ON c.id = r.flashcard_id
        UNION ALL
        SELECT topic_id, answered_at, CASE WHEN correct THEN 'success' ELSE 'struggle' END
        FROM latest_attempts
    ), totals AS (
        SELECT topic_id, count(*) FILTER (WHERE outcome = 'error') AS errors,
               count(*) FILTER (WHERE outcome = 'success') AS successes,
               count(*) FILTER (WHERE outcome = 'struggle') AS struggles,
               count(DISTINCT (seen_at AT TIME ZONE 'UTC')::date)
                    FILTER (WHERE outcome = 'success') AS days,
               max(seen_at) AS last_seen
        FROM events GROUP BY topic_id
    ), due AS (
        SELECT topic_id, count(*) AS cards FROM card_topics
        WHERE next_review_at <= statement_timestamp() GROUP BY topic_id
    )
    SELECT t.id, t.title, t.slug, d.pilot_band, d.competency_code, d.objective,
           d.section_url, d.version,
           ARRAY(SELECT p.prerequisite_id FROM app.topic_prerequisites p
                 WHERE p.language_code = t.language_code AND p.topic_id = t.id
                 ORDER BY p.prerequisite_id) AS prerequisites,
           COALESCE(s.errors, 0) AS errors, COALESCE(s.successes, 0) AS successes,
           COALESCE(s.struggles, 0) AS struggles, COALESCE(s.days, 0) AS days,
           COALESCE(a.cards, 0) AS due_cards, s.last_seen,
           m.origin, m.state AS stored_state, m.updated_at
    FROM app.topics t LEFT JOIN app.topic_details d
      ON (d.language_code, d.topic_id) = (t.language_code, t.id)
    LEFT JOIN totals s ON s.topic_id = t.id LEFT JOIN due a ON a.topic_id = t.id
    LEFT JOIN app.topic_memory m ON m.owner_id = :owner_id
      AND (m.language_code, m.topic_id) = (t.language_code, t.id)
    WHERE t.language_code = :language_code
    ORDER BY d.pilot_band NULLS LAST, t.slug
"""


def estimate(evidence: Evidence) -> Mastery:
    if evidence.errors >= 2 or evidence.struggles >= 2:
        return "difficulty"
    if (
        evidence.successes >= 4
        and evidence.days >= 2
        and not (evidence.errors or evidence.struggles)
    ):
        return "consistent"
    if evidence.successes >= 2 and evidence.successes > evidence.errors + evidence.struggles:
        return "consolidating"
    if evidence.errors or evidence.successes or evidence.struggles:
        return "learning"
    return "insufficient"


def lock_language(student: StudentSession, language_code: str) -> None:
    student.owned(
        """
        SELECT language_code FROM app.user_languages
        WHERE owner_id = :owner_id AND language_code = :language_code FOR UPDATE
        """,
        language_code=language_code,
    )


def learning_profile(student: StudentSession, language_code: str) -> Profile:
    profile = student.owned(
        """
        SELECT u.initial_level, u.goal, p.enabled, p.focus, p.interests,
          (SELECT count(*) FROM app.flashcards f WHERE f.owner_id = u.owner_id
           AND f.language_code = u.language_code AND f.next_review_at <= statement_timestamp())
             AS due_cards,
          (SELECT count(*) FROM app.study_sessions s WHERE s.owner_id = u.owner_id
           AND s.language_code = u.language_code
           AND s.studied_at >= statement_timestamp() - make_interval(days => :days))
          + (SELECT count(*) FROM app.exercise_attempts a WHERE a.owner_id = u.owner_id
             AND a.language_code = u.language_code
             AND a.answered_at >= statement_timestamp() - make_interval(days => :days))
          + (SELECT count(*) FROM app.reviews r WHERE r.owner_id = u.owner_id
             AND r.language_code = u.language_code
             AND r.reviewed_at >= statement_timestamp() - make_interval(days => :days))
               AS activities
        FROM app.user_languages u LEFT JOIN app.learning_preferences p
          USING (owner_id, language_code)
        WHERE u.owner_id = :owner_id AND u.language_code = :language_code
        """,
        language_code=language_code,
        days=WINDOW_DAYS,
    )
    preferences = (
        Preferences(
            enabled=profile["enabled"], focus=profile["focus"], interests=profile["interests"]
        )
        if profile["enabled"] is not None
        else Preferences()
    )
    topics: list[LearningTopic] = []
    for row in student.many(TOPIC_EVIDENCE, language_code=language_code, days=WINDOW_DAYS):
        origin = row["origin"] or "system"
        evidence = Evidence.model_validate(row)
        state = row["stored_state"] if origin == "student" else estimate(evidence)
        if origin == "excluded":
            state = "insufficient"
        topics.append(
            LearningTopic(
                **{
                    key: row[key]
                    for key in (
                        "id",
                        "title",
                        "slug",
                        "pilot_band",
                        "competency_code",
                        "objective",
                        "section_url",
                        "version",
                        "prerequisites",
                    )
                },
                origin=origin,
                state=state,
                evidence=evidence,
                exercise_available=language_code == "de" and row["slug"] in BY_TOPIC,
                updated_at=(row["updated_at"] if origin != "system" else evidence.last_seen),
            )
        )
    satisfied = {
        topic.id
        for topic in topics
        if topic.origin != "excluded" and topic.state in {"consolidating", "consistent"}
    }
    for topic in topics:
        topic.eligible = all(prerequisite in satisfied for prerequisite in topic.prerequisites)
    return Profile(
        language_code=language_code,
        initial_level=profile["initial_level"],
        goal=profile["goal"],
        due_cards=profile["due_cards"],
        activities=profile["activities"],
        preferences=preferences,
        topics=topics,
    )


def store_snapshot(student: StudentSession, language_code: str, topic: LearningTopic) -> None:
    if topic.origin != "system" or topic.state == "insufficient":
        return
    student.execute(
        """
        INSERT INTO app.topic_memory (owner_id, language_code, topic_id, origin, state, evidence)
        VALUES (:owner_id, :language_code, :topic_id, 'system', :state, CAST(:evidence AS jsonb))
        ON CONFLICT (owner_id, language_code, topic_id) DO UPDATE SET
            state = EXCLUDED.state, evidence = EXCLUDED.evidence, updated_at = statement_timestamp()
        WHERE app.topic_memory.origin = 'system'
          AND (app.topic_memory.state, app.topic_memory.evidence)
              IS DISTINCT FROM (EXCLUDED.state, EXCLUDED.evidence)
        """,
        language_code=language_code,
        topic_id=topic.id,
        state=topic.state,
        evidence=topic.evidence.model_dump_json(),
    )


def change_memory(
    student: StudentSession, language_code: str, topic_id: UUID, state: Mastery | None
) -> None:
    lock_language(student, language_code)
    student.owned(
        "SELECT id FROM app.topics WHERE language_code = :language_code AND id = :topic_id",
        language_code=language_code,
        topic_id=topic_id,
    )
    student.execute(
        """
        INSERT INTO app.topic_memory (owner_id, language_code, topic_id, origin, state)
        VALUES (:owner_id, :language_code, :topic_id, :origin, :state)
        ON CONFLICT (owner_id, language_code, topic_id) DO UPDATE SET
            origin = EXCLUDED.origin, state = EXCLUDED.state, evidence = NULL,
            updated_at = statement_timestamp()
        """,
        language_code=language_code,
        topic_id=topic_id,
        origin="excluded" if state is None else "student",
        state=state,
    )
    student.execute(
        """
        UPDATE app.recommendations SET status = 'superseded'
        WHERE owner_id = :owner_id AND language_code = :language_code AND topic_id = :topic_id
          AND status IN ('proposed', 'accepted')
        """,
        language_code=language_code,
        topic_id=topic_id,
    )


def owned_topic(profile: Profile, topic_id: UUID) -> LearningTopic:
    topic = next((topic for topic in profile.topics if topic.id == topic_id), None)
    if topic is None:
        raise HTTPException(404, "Tópico indisponível neste idioma.")
    return topic
