from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, StringConstraints

from app.auth import Student, StudentSession
from app.contracts import Input, LanguageCode, Level, PageLimit, PageOffset
from app.curriculum_import import Source
from app.idempotency import CreationKey, record_creation, reserve_creation

router = APIRouter(prefix="/api", tags=["Idiomas e currículo"])


class Language(BaseModel):
    code: LanguageCode
    name: str


class Competency(BaseModel):
    code: str
    name: str


class EnrollmentSettings(Input):
    initial_level: Level
    goal: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class EnrollmentCreate(EnrollmentSettings):
    language_code: LanguageCode


class Enrollment(EnrollmentCreate):
    language_name: str
    enrolled_at: datetime


class Topic(BaseModel):
    id: UUID
    language_code: LanguageCode
    slug: str
    title: str
    illustrative: bool
    reference_level: Level | None
    prerequisite_ids: list[UUID]


class TopicGuide(Topic):
    category: str
    competency_code: str
    pilot_band: Level
    editorial_status: str
    objective: str
    rule: str
    examples: str
    version: str
    section: str
    section_url: str
    source: Source


@router.get("/curriculum", response_model=list[TopicGuide])
def curriculum_guides(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    topic_id: UUID | None = None,
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        """
        SELECT t.id, t.slug, t.title, t.language_code, t.illustrative, t.reference_level,
               d.category, d.competency_code, d.pilot_band, d.editorial_status, d.objective,
               d.rule, d.examples, d.section, d.section_url, d.version, s.metadata AS source,
               ARRAY(SELECT p.prerequisite_id FROM app.topic_prerequisites p
                     WHERE p.language_code = t.language_code AND p.topic_id = t.id
                     ORDER BY p.prerequisite_id) AS prerequisite_ids
        FROM app.topic_details d JOIN app.topics t
            ON (t.language_code, t.id) = (d.language_code, d.topic_id)
        JOIN app.linguistic_sources s ON s.code = d.source_code
        WHERE d.language_code = :language_code
          AND (CAST(:topic_id AS uuid) IS NULL OR d.topic_id = :topic_id)
        ORDER BY d.pilot_band, d.category, t.slug LIMIT :limit OFFSET :offset
        """,
        language_code=language_code,
        topic_id=topic_id,
        limit=limit,
        offset=offset,
    )


ENROLLMENT_SELECT = """
    SELECT ul.language_code, l.name AS language_name, ul.initial_level, ul.goal, ul.enrolled_at
    FROM app.user_languages ul
    JOIN app.languages l ON l.code = ul.language_code
    WHERE ul.owner_id = :owner_id
"""
STUDY_LANGUAGES = ENROLLMENT_SELECT + " ORDER BY ul.language_code LIMIT :limit OFFSET :offset"


def require_enrollment(student: StudentSession, language_code: str) -> None:
    student.owned(
        """
        SELECT language_code FROM app.user_languages
        WHERE owner_id = :owner_id AND language_code = :language_code
        """,
        language_code=language_code,
    )


@router.get("/languages", response_model=list[Language])
def languages(
    student: Student, limit: PageLimit = 50, offset: PageOffset = 0
) -> list[dict[str, Any]]:
    return student.many(
        "SELECT code, name FROM app.languages ORDER BY code LIMIT :limit OFFSET :offset",
        limit=limit,
        offset=offset,
    )


@router.get("/competencies", response_model=list[Competency])
def competencies(student: Student) -> list[dict[str, Any]]:
    return student.many("SELECT code, name FROM app.competencies ORDER BY code")


@router.post("/study-languages", response_model=Enrollment, status_code=201)
def enroll(data: EnrollmentCreate, student: Student, key: CreationKey = None) -> dict[str, Any]:
    reference = reserve_creation(student, "enrollment", key, data)
    if reference is not None:
        return student.owned(
            ENROLLMENT_SELECT + " AND ul.language_code = :language_code",
            language_code=reference,
        )
    language = student.owned(
        "SELECT name FROM app.languages WHERE code = :code",
        code=data.language_code,
    )
    record = (
        student.execute(
            """
        INSERT INTO app.user_languages (owner_id, language_code, initial_level, goal)
        VALUES (:owner_id, :language_code, :initial_level, :goal)
        ON CONFLICT (owner_id, language_code) DO NOTHING
        RETURNING language_code, initial_level, goal, enrolled_at
        """,
            **data.model_dump(),
        )
        .mappings()
        .first()
    )
    if record is None:
        raise HTTPException(409, "O idioma já está na sua lista de estudo.")
    record_creation(student, "enrollment", key, data.language_code)
    return {**record, "language_name": language["name"]}


@router.get("/study-languages", response_model=list[Enrollment])
def study_languages(
    student: Student, limit: PageLimit = 50, offset: PageOffset = 0
) -> list[dict[str, Any]]:
    return student.many(STUDY_LANGUAGES, limit=limit, offset=offset)


@router.put("/study-languages/{language_code}", response_model=Enrollment)
def update_enrollment(
    language_code: LanguageCode, data: EnrollmentSettings, student: Student
) -> dict[str, Any]:
    return student.owned(
        """
        UPDATE app.user_languages ul
        SET initial_level = :initial_level, goal = :goal
        FROM app.languages l
        WHERE ul.owner_id = :owner_id AND ul.language_code = :language_code
          AND l.code = ul.language_code
        RETURNING ul.language_code, l.name AS language_name, ul.initial_level, ul.goal,
                  ul.enrolled_at
        """,
        language_code=language_code,
        **data.model_dump(),
    )


@router.get("/topics", response_model=list[Topic])
def topics(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        """
        SELECT t.id, t.language_code, t.slug, t.title, t.illustrative, t.reference_level,
               ARRAY(SELECT p.prerequisite_id FROM app.topic_prerequisites p
                     WHERE p.language_code = t.language_code AND p.topic_id = t.id
                     ORDER BY p.prerequisite_id) AS prerequisite_ids
        FROM app.topics t WHERE t.language_code = :language_code
        ORDER BY t.slug LIMIT :limit OFFSET :offset
        """,
        language_code=language_code,
        limit=limit,
        offset=offset,
    )
