from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, model_validator
from sqlalchemy.exc import IntegrityError

from app.audit import audit
from app.auth import Student
from app.contracts import (
    Answer,
    Classification,
    Context,
    Input,
    LanguageCode,
    PageLimit,
    PageOffset,
    QueryTime,
    ShortText,
    StudyKind,
    Title,
    check_event_time,
    check_window,
)
from app.curriculum import require_enrollment
from app.idempotency import CreationKey, record_creation, reserve_creation

router = APIRouter(prefix="/api", tags=["Registros de aprendizagem"])

NOTE_LIST = """
    SELECT id, language_code, title, body, created_at FROM app.notes
    WHERE owner_id = :owner_id
      AND (CAST(:language_code AS text) IS NULL OR language_code = :language_code)
      AND (CAST(:search AS text) IS NULL OR strpos(lower(title), lower(:search)) > 0
           OR strpos(lower(body), lower(:search)) > 0)
    ORDER BY created_at DESC, id LIMIT :limit OFFSET :offset
"""
ERROR_LIST = """
    SELECT e.id, e.language_code, e.context, e.incorrect_answer, e.correction,
           e.source, e.classification, e.occurred_at,
           ARRAY(SELECT et.topic_id FROM app.error_topics et
                 WHERE et.owner_id = e.owner_id AND et.language_code = e.language_code
                   AND et.error_id = e.id ORDER BY et.topic_id) AS topic_ids
    FROM app.errors e WHERE e.owner_id = :owner_id
    AND (CAST(:error_id AS uuid) IS NULL OR e.id = :error_id)
    AND (CAST(:language_code AS text) IS NULL OR e.language_code = :language_code)
    AND (CAST(:classification AS text) IS NULL OR e.classification = :classification)
    AND (CAST(:source AS text) IS NULL OR lower(e.source) = lower(:source))
    AND (CAST(:start_at AS timestamptz) IS NULL OR e.occurred_at >= :start_at)
    AND (CAST(:end_at AS timestamptz) IS NULL OR e.occurred_at < :end_at)
    AND (CAST(:topic_id AS uuid) IS NULL OR EXISTS (
        SELECT 1 FROM app.error_topics et
        WHERE (et.owner_id, et.language_code, et.error_id) = (e.owner_id, e.language_code, e.id)
          AND et.topic_id = :topic_id
    ))
    ORDER BY e.occurred_at DESC, e.id LIMIT :limit OFFSET :offset
"""
SESSION_LIST = """
    SELECT id, language_code, source, activity, duration_minutes, studied_at, kind
    FROM app.study_sessions WHERE owner_id = :owner_id AND language_code = :language_code
      AND (CAST(:kind AS text) IS NULL OR kind = :kind)
      AND (CAST(:source AS text) IS NULL OR lower(source) = lower(:source))
      AND (CAST(:start_at AS timestamptz) IS NULL OR studied_at >= :start_at)
      AND (CAST(:end_at AS timestamptz) IS NULL OR studied_at < :end_at)
    ORDER BY studied_at DESC, id LIMIT :limit OFFSET :offset
"""


class NoteContent(Input):
    title: Title
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


class NoteCreate(NoteContent):
    language_code: LanguageCode


class Note(NoteCreate):
    id: UUID
    created_at: datetime


class ErrorClassification(Input):
    classification: Classification


class ErrorCreate(ErrorClassification):
    language_code: LanguageCode
    context: Context
    incorrect_answer: Answer
    correction: Answer
    source: ShortText
    occurred_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def different_answers(self) -> "ErrorCreate":
        if self.incorrect_answer == self.correction:
            raise ValueError("A correção deve ser diferente da resposta incorreta.")
        return self


class LearningError(BaseModel):
    id: UUID
    language_code: LanguageCode
    context: Context
    incorrect_answer: Answer
    correction: Answer
    source: ShortText
    classification: Classification
    occurred_at: datetime
    topic_ids: list[UUID]


class StudySessionCreate(Input):
    language_code: LanguageCode
    source: ShortText
    activity: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    duration_minutes: Annotated[int, Field(strict=True, ge=1, le=720)]
    studied_at: AwareDatetime | None = None
    kind: StudyKind = "unspecified"


class StudySession(StudySessionCreate):
    id: UUID
    studied_at: datetime


@router.post("/notes", response_model=Note, status_code=201)
def create_note(data: NoteCreate, student: Student, key: CreationKey = None) -> dict[str, Any]:
    reference = reserve_creation(student, "note", key, data)
    if reference is not None:
        return get_note(UUID(reference), student)
    require_enrollment(student, data.language_code)
    result = student.one(
        """
        INSERT INTO app.notes (owner_id, language_code, title, body)
        VALUES (:owner_id, :language_code, :title, :body)
        RETURNING id, language_code, title, body, created_at
        """,
        **data.model_dump(),
    )
    record_creation(student, "note", key, result["id"])
    return result


@router.get("/notes", response_model=list[Note])
def list_notes(
    student: Student,
    language_code: Annotated[LanguageCode | None, Query()] = None,
    search: Annotated[ShortText | None, Query(alias="q")] = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        NOTE_LIST,
        language_code=language_code,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/notes/{note_id}", response_model=Note)
def get_note(note_id: UUID, student: Student) -> dict[str, Any]:
    return student.owned(
        """
        SELECT id, language_code, title, body, created_at FROM app.notes
        WHERE owner_id = :owner_id AND id = :note_id
        """,
        note_id=note_id,
    )


@router.put("/notes/{note_id}", response_model=Note)
def update_note(note_id: UUID, data: NoteContent, student: Student) -> dict[str, Any]:
    return student.owned(
        """
        UPDATE app.notes SET title = :title, body = :body
        WHERE owner_id = :owner_id AND id = :note_id
        RETURNING id, language_code, title, body, created_at
        """,
        note_id=note_id,
        **data.model_dump(),
    )


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: UUID, student: Student) -> Response:
    try:
        student.owned(
            "DELETE FROM app.notes WHERE owner_id = :owner_id AND id = :note_id RETURNING id",
            note_id=note_id,
        )
    except IntegrityError as error:
        if getattr(error.orig, "sqlstate", None) != "23503":
            raise
        raise HTTPException(409, "A anotação está vinculada a um flashcard.") from None
    audit(student.request, "learning.note_deleted")
    return Response(status_code=204)


@router.post("/errors", response_model=LearningError, status_code=201)
def create_error(data: ErrorCreate, student: Student, key: CreationKey = None) -> dict[str, Any]:
    reference = reserve_creation(student, "error", key, data)
    if reference is not None:
        return get_error(UUID(reference), student)
    check_event_time(data.occurred_at)
    require_enrollment(student, data.language_code)
    result = student.one(
        """
        INSERT INTO app.errors (
            owner_id, language_code, context, incorrect_answer, correction,
            source, classification, occurred_at
        ) VALUES (
            :owner_id, :language_code, :context, :incorrect_answer, :correction, :source,
            :classification, COALESCE(CAST(:occurred_at AS timestamptz), statement_timestamp())
        )
        RETURNING id, language_code, context, incorrect_answer, correction,
                  source, classification, occurred_at, ARRAY[]::uuid[] AS topic_ids
        """,
        **data.model_dump(),
    )
    record_creation(student, "error", key, result["id"])
    return result


@router.get("/errors", response_model=list[LearningError])
def list_errors(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    classification: Annotated[Classification | None, Query()] = None,
    source: Annotated[ShortText | None, Query()] = None,
    topic_id: UUID | None = None,
    start_at: QueryTime = None,
    end_at: QueryTime = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    check_window(start_at, end_at)
    return student.many(
        ERROR_LIST,
        error_id=None,
        language_code=language_code,
        classification=classification,
        source=source,
        topic_id=topic_id,
        start_at=start_at,
        end_at=end_at,
        limit=limit,
        offset=offset,
    )


@router.get("/errors/{error_id}", response_model=LearningError)
def get_error(error_id: UUID, student: Student) -> dict[str, Any]:
    return student.owned(
        ERROR_LIST,
        error_id=error_id,
        language_code=None,
        classification=None,
        source=None,
        topic_id=None,
        start_at=None,
        end_at=None,
        limit=1,
        offset=0,
    )


@router.patch("/errors/{error_id}/classification", response_model=LearningError)
def classify_error(error_id: UUID, data: ErrorClassification, student: Student) -> dict[str, Any]:
    student.owned(
        """
        UPDATE app.errors SET classification = :classification
        WHERE owner_id = :owner_id AND id = :error_id RETURNING id
        """,
        error_id=error_id,
        classification=data.classification,
    )
    return get_error(error_id, student)


@router.put("/errors/{error_id}/topics/{topic_id}", status_code=204)
def attach_topic(error_id: UUID, topic_id: UUID, student: Student) -> Response:
    error = student.owned(
        "SELECT language_code FROM app.errors WHERE owner_id = :owner_id AND id = :error_id",
        error_id=error_id,
    )
    student.owned(
        "SELECT id FROM app.topics WHERE language_code = :language_code AND id = :topic_id",
        language_code=error["language_code"],
        topic_id=topic_id,
    )
    student.execute(
        """
        INSERT INTO app.error_topics (owner_id, language_code, error_id, topic_id)
        VALUES (:owner_id, :language_code, :error_id, :topic_id)
        ON CONFLICT DO NOTHING
        """,
        language_code=error["language_code"],
        error_id=error_id,
        topic_id=topic_id,
    )
    return Response(status_code=204)


@router.delete("/errors/{error_id}/topics/{topic_id}", status_code=204)
def detach_topic(error_id: UUID, topic_id: UUID, student: Student) -> Response:
    error = student.owned(
        "SELECT language_code FROM app.errors WHERE owner_id = :owner_id AND id = :error_id",
        error_id=error_id,
    )
    student.execute(
        """
        DELETE FROM app.error_topics
        WHERE owner_id = :owner_id AND language_code = :language_code
          AND error_id = :error_id AND topic_id = :topic_id
        """,
        error_id=error_id,
        language_code=error["language_code"],
        topic_id=topic_id,
    )
    return Response(status_code=204)


@router.post("/study-sessions", response_model=StudySession, status_code=201)
def record_study_session(
    data: StudySessionCreate, student: Student, key: CreationKey = None
) -> dict[str, Any]:
    reference = reserve_creation(student, "study_session", key, data)
    if reference is not None:
        return student.owned(
            """
            SELECT id, language_code, source, activity, duration_minutes, studied_at, kind
            FROM app.study_sessions WHERE owner_id = :owner_id AND id = :session_id
            """,
            session_id=UUID(reference),
        )
    check_event_time(data.studied_at)
    require_enrollment(student, data.language_code)
    result = student.one(
        """
        INSERT INTO app.study_sessions (
            owner_id, language_code, source, activity, duration_minutes, studied_at, kind
        ) VALUES (
            :owner_id, :language_code, :source, :activity, :duration_minutes,
            COALESCE(CAST(:studied_at AS timestamptz), statement_timestamp()), :kind
        )
        RETURNING id, language_code, source, activity, duration_minutes, studied_at, kind
        """,
        **data.model_dump(),
    )
    record_creation(student, "study_session", key, result["id"])
    return result


@router.get("/study-sessions", response_model=list[StudySession])
def study_sessions(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    kind: Annotated[StudyKind | None, Query()] = None,
    source: Annotated[ShortText | None, Query()] = None,
    start_at: QueryTime = None,
    end_at: QueryTime = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    check_window(start_at, end_at)
    return student.many(
        SESSION_LIST,
        language_code=language_code,
        kind=kind,
        source=source,
        start_at=start_at,
        end_at=end_at,
        limit=limit,
        offset=offset,
    )
