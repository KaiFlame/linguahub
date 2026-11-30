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
    ShortText,
    Title,
    check_event_time,
)
from app.curriculum import require_enrollment

router = APIRouter(prefix="/api", tags=["Registros de aprendizagem"])


class NoteContent(Input):
    title: Title
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


class NoteCreate(NoteContent):
    language_code: LanguageCode


class Note(NoteCreate):
    id: UUID
    created_at: datetime


class ErrorCreate(Input):
    language_code: LanguageCode
    context: Context
    incorrect_answer: Answer
    correction: Answer
    source: ShortText
    classification: Classification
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


class StudySession(StudySessionCreate):
    id: UUID
    studied_at: datetime


@router.post("/notes", response_model=Note, status_code=201)
def create_note(data: NoteCreate, student: Student) -> dict[str, Any]:
    require_enrollment(student, data.language_code)
    return student.one(
        """
        INSERT INTO app.notes (owner_id, language_code, title, body)
        VALUES (:owner_id, :language_code, :title, :body)
        RETURNING id, language_code, title, body, created_at
        """,
        **data.model_dump(),
    )


@router.get("/notes", response_model=list[Note])
def list_notes(
    student: Student,
    language_code: Annotated[LanguageCode | None, Query()] = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        """
        SELECT id, language_code, title, body, created_at FROM app.notes
        WHERE owner_id = :owner_id
          AND (CAST(:language_code AS text) IS NULL OR language_code = :language_code)
        ORDER BY created_at DESC, id LIMIT :limit OFFSET :offset
        """,
        language_code=language_code,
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
def create_error(data: ErrorCreate, student: Student) -> dict[str, Any]:
    check_event_time(data.occurred_at)
    require_enrollment(student, data.language_code)
    return student.one(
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


@router.get("/errors", response_model=list[LearningError])
def list_errors(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        """
        SELECT e.id, e.language_code, e.context, e.incorrect_answer, e.correction,
               e.source, e.classification, e.occurred_at,
               ARRAY(SELECT et.topic_id FROM app.error_topics et
                     WHERE et.owner_id = e.owner_id AND et.language_code = e.language_code
                       AND et.error_id = e.id ORDER BY et.topic_id) AS topic_ids
        FROM app.errors e
        WHERE e.owner_id = :owner_id AND e.language_code = :language_code
        ORDER BY e.occurred_at DESC, e.id LIMIT :limit OFFSET :offset
        """,
        language_code=language_code,
        limit=limit,
        offset=offset,
    )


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


@router.post("/study-sessions", response_model=StudySession, status_code=201)
def record_study_session(data: StudySessionCreate, student: Student) -> dict[str, Any]:
    check_event_time(data.studied_at)
    require_enrollment(student, data.language_code)
    return student.one(
        """
        INSERT INTO app.study_sessions (
            owner_id, language_code, source, activity, duration_minutes, studied_at
        ) VALUES (
            :owner_id, :language_code, :source, :activity, :duration_minutes,
            COALESCE(CAST(:studied_at AS timestamptz), statement_timestamp())
        )
        RETURNING id, language_code, source, activity, duration_minutes, studied_at
        """,
        **data.model_dump(),
    )


@router.get("/study-sessions", response_model=list[StudySession])
def study_sessions(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        """
        SELECT id, language_code, source, activity, duration_minutes, studied_at
        FROM app.study_sessions WHERE owner_id = :owner_id AND language_code = :language_code
        ORDER BY studied_at DESC, id LIMIT :limit OFFSET :offset
        """,
        language_code=language_code,
        limit=limit,
        offset=offset,
    )
