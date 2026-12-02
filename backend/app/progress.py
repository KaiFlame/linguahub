from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, literal_column, select, text
from sqlalchemy.sql import ColumnElement

from app.auth import Student
from app.contracts import Classification, LanguageCode, PageLimit, PageOffset, QueryTime
from app.curriculum import require_enrollment
from app.flashcards import Flashcard, Review

router = APIRouter(prefix="/api", tags=["Progresso e histórico"])

ERRORS_BY_TOPIC = """
    SELECT t.id AS topic_id, t.title, e.classification, count(*) AS occurrences
    FROM app.errors e
    JOIN app.error_topics et
      ON (et.owner_id, et.language_code, et.error_id) = (e.owner_id, e.language_code, e.id)
    JOIN app.topics t ON (t.language_code, t.id) = (et.language_code, et.topic_id)
    WHERE e.owner_id = :owner_id AND e.language_code = :language_code
      AND e.occurred_at >= :start_at AND e.occurred_at < :end_at
    GROUP BY t.id, t.title, e.classification
    ORDER BY occurrences DESC, t.id, e.classification LIMIT :limit
"""

REPEATED_ERRORS = """
    SELECT lower(incorrect_answer) AS incorrect_answer, lower(correction) AS correction,
           count(*) AS occurrences
    FROM app.errors WHERE owner_id = :owner_id AND language_code = :language_code
      AND occurred_at >= :start_at AND occurred_at < :end_at
    GROUP BY lower(incorrect_answer), lower(correction) HAVING count(*) >= 2
    ORDER BY occurrences DESC, incorrect_answer, correction LIMIT :limit
"""

DUE_CARDS = """
    SELECT id, language_code, deck_id, error_id, note_id, front, back, context,
           card_type, origin, created_at, next_review_at, interval_days
    FROM app.flashcards WHERE owner_id = :owner_id AND language_code = :language_code
      AND next_review_at <= statement_timestamp()
      AND (CAST(:topic_id AS uuid) IS NULL OR EXISTS (
        SELECT FROM app.error_topics et WHERE
          (et.owner_id, et.language_code, et.error_id) =
          (flashcards.owner_id, flashcards.language_code, flashcards.error_id)
          AND et.topic_id = :topic_id
      ))
    ORDER BY next_review_at, id LIMIT :limit OFFSET :offset
"""

REVIEW_HISTORY = """
    SELECT event_id, flashcard_id, language_code, rating, reviewed_at, interval_days, next_review_at
    FROM app.reviews WHERE owner_id = :owner_id AND language_code = :language_code
      AND reviewed_at >= :start_at AND reviewed_at < :end_at
    ORDER BY reviewed_at DESC, event_id LIMIT :limit OFFSET :offset
"""

SESSIONS_BY_SOURCE = """
    SELECT source, count(*) AS sessions, sum(duration_minutes) AS total_minutes
    FROM app.study_sessions WHERE owner_id = :owner_id AND language_code = :language_code
      AND studied_at >= :start_at AND studied_at < :end_at
    GROUP BY source ORDER BY sessions DESC, source LIMIT :limit
"""

ACTIVITY_TOTALS = """
    SELECT
        (SELECT count(*) FROM app.notes WHERE owner_id = :owner_id
            AND language_code = :language_code
            AND created_at >= :start_at AND created_at < :end_at) AS notes,
        (SELECT count(*) FROM app.errors WHERE owner_id = :owner_id
            AND language_code = :language_code
            AND occurred_at >= :start_at AND occurred_at < :end_at) AS errors,
        (SELECT count(*) FROM app.flashcards WHERE owner_id = :owner_id
            AND language_code = :language_code
            AND created_at >= :start_at AND created_at < :end_at) AS cards,
        (SELECT count(*) FROM app.reviews WHERE owner_id = :owner_id
            AND language_code = :language_code
            AND reviewed_at >= :start_at AND reviewed_at < :end_at) AS reviews,
        (SELECT count(*) FROM app.study_sessions WHERE owner_id = :owner_id
            AND language_code = :language_code
            AND studied_at >= :start_at AND studied_at < :end_at) AS sessions
"""

TOPIC_DIFFICULTIES = """
    SELECT t.id AS topic_id, t.title, count(*) AS occurrences, max(e.occurred_at) AS last_seen
    FROM app.error_topics et
    JOIN app.errors e
      ON (e.owner_id, e.language_code, e.id) = (et.owner_id, et.language_code, et.error_id)
    JOIN app.topics t ON (t.language_code, t.id) = (et.language_code, et.topic_id)
    WHERE et.owner_id = :owner_id AND et.language_code = :language_code
      AND e.occurred_at >= :start_at AND e.occurred_at < :end_at
    GROUP BY t.id, t.title ORDER BY occurrences DESC, last_seen DESC, t.id LIMIT :limit
"""


def json_rows(statement: str, name: str) -> ColumnElement[Any]:
    rows = text(statement).columns().subquery()
    aggregate = select(func.json_agg(rows.table_valued())).select_from(rows).scalar_subquery()
    return func.coalesce(aggregate, literal_column("'[]'::json")).label(name)


activity_counts = text(ACTIVITY_TOTALS).columns().subquery()
PROGRESS_SUMMARY = select(
    select(func.row_to_json(activity_counts.table_valued()))
    .select_from(activity_counts)
    .scalar_subquery()
    .label("activities"),
    json_rows(ERRORS_BY_TOPIC, "errors_by_topic"),
    json_rows(REPEATED_ERRORS, "recurring_errors"),
    json_rows(TOPIC_DIFFICULTIES, "topic_difficulties"),
    json_rows(SESSIONS_BY_SOURCE, "sessions_by_source"),
)


class TopicCount(BaseModel):
    topic_id: UUID
    title: str
    occurrences: int


class ErrorByTopic(TopicCount):
    classification: Classification


class TopicDifficulty(TopicCount):
    last_seen: datetime


class RecurringError(BaseModel):
    incorrect_answer: str
    correction: str
    occurrences: int


class SessionSummary(BaseModel):
    source: str
    sessions: int
    total_minutes: int


class ActivityTotals(BaseModel):
    notes: int
    errors: int
    cards: int
    reviews: int
    sessions: int
    total: int


class Summary(BaseModel):
    language_code: LanguageCode
    start_at: datetime
    end_at: datetime
    errors_by_topic: list[ErrorByTopic]
    recurring_errors: list[RecurringError]
    topic_difficulties: list[TopicDifficulty]
    sessions_by_source: list[SessionSummary]
    activities: ActivityTotals


def report_window(start_at: datetime | None, end_at: datetime | None) -> tuple[datetime, datetime]:
    end = end_at or datetime.now(UTC)
    start = start_at or end - timedelta(days=30)
    if start >= end or end - start > timedelta(days=366):
        raise HTTPException(422, "Informe um período válido de até 366 dias.")
    return start, end


@router.get("/review-queue", response_model=list[Flashcard])
def review_queue(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    topic_id: UUID | None = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    require_enrollment(student, language_code)
    return student.many(
        DUE_CARDS, language_code=language_code, topic_id=topic_id, limit=limit, offset=offset
    )


@router.get("/reviews", response_model=list[Review])
def review_history(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    start_at: QueryTime = None,
    end_at: QueryTime = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    require_enrollment(student, language_code)
    start, end = report_window(start_at, end_at)
    return student.many(
        REVIEW_HISTORY,
        language_code=language_code,
        start_at=start,
        end_at=end,
        limit=limit,
        offset=offset,
    )


@router.get("/progress", response_model=Summary)
def progress(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    start_at: QueryTime = None,
    end_at: QueryTime = None,
    limit: PageLimit = 50,
) -> dict[str, Any]:
    require_enrollment(student, language_code)
    start, end = report_window(start_at, end_at)
    parameters = {"language_code": language_code, "start_at": start, "end_at": end, "limit": limit}
    summary = (
        student.connection.execute(PROGRESS_SUMMARY, {"owner_id": student.owner_id, **parameters})
        .mappings()
        .one()
    )
    counts = summary["activities"]
    return {
        **summary,
        "language_code": language_code,
        "start_at": start,
        "end_at": end,
        "activities": {**counts, "total": sum(counts.values())},
    }
