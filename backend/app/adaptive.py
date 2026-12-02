"""Rotas da memória, da prática e do encaminhamento de ações especializadas."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, StringConstraints

from app import adaptive_diagnosis as diagnostic
from app.adaptive_plan import Plan, PlanItem, history_item, rank
from app.adaptive_state import (
    MasteryChange,
    Preferences,
    Profile,
    change_memory,
    learning_profile,
    lock_language,
    owned_topic,
    store_snapshot,
)
from app.audit import audit
from app.auth import Student, StudentSession, sha256_hex
from app.contracts import Input, LanguageCode
from app.curriculum import require_enrollment
from app.practice import BY_TOPIC, EXERCISES
from app.tutor import TutorAnswer, TutorRequest, tutor

router = APIRouter(prefix="/api/adaptive", tags=["Aprendizagem adaptativa"])


class Intent(Input):
    language_code: LanguageCode


class Explain(TutorRequest):
    intent: Literal["explain"]


class Diagnose(Intent):
    intent: Literal["diagnose"]
    error_id: UUID
    use_model: bool = False


class Recommend(Intent):
    intent: Literal["recommend"]


class PrepareReview(Intent):
    intent: Literal["prepare_review"]
    topic_id: UUID


class GenerateExercise(Intent):
    intent: Literal["generate_exercise"]
    topic_id: UUID


class ConsultProgress(Intent):
    intent: Literal["progress"]


Action = Annotated[
    Explain | Diagnose | Recommend | PrepareReview | GenerateExercise | ConsultProgress,
    Field(discriminator="intent"),
]


class PlanDecision(Input):
    status: Literal["accepted", "ignored"]


class ExercisePrompt(BaseModel):
    code: str
    topic_id: UUID
    topic: str
    sentence: str
    options: list[str]
    source_url: str
    curriculum_version: str


class AttemptInput(Input):
    event_id: UUID
    exercise_code: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    choice: Annotated[int, Field(strict=True, ge=0, le=3)]


class AttemptResult(BaseModel):
    event_id: UUID
    topic_id: UUID
    exercise_code: str
    choice: int
    correct: bool
    correct_option: str
    explanation: str
    answered_at: datetime


class ReviewPreparation(BaseModel):
    topic_id: UUID
    title: str
    due_cards: int
    exercise_available: bool
    error_id: UUID | None = None


RECOMMENDATION_ROWS = """
    SELECT r.id, r.topic_id, t.title, r.kind, r.status, r.reason, r.evidence, r.created_at,
           r.signature
    FROM app.recommendations r JOIN app.topics t ON (t.language_code, t.id) =
      (r.language_code, r.topic_id)
    WHERE r.owner_id = :owner_id AND r.language_code = :language_code
"""


def plan_signature(item: PlanItem, profile: Profile) -> str:
    material = item.model_dump_json(exclude={"activities"})
    return sha256_hex(f"{profile.goal}|{profile.preferences.model_dump_json()}|{material}")


def build_plan(student: StudentSession, language_code: str, save: bool = False) -> Plan:
    if save:
        lock_language(student, language_code)
    profile = learning_profile(student, language_code)
    records = student.many(
        RECOMMENDATION_ROWS + " ORDER BY r.created_at DESC, r.id LIMIT 12",
        language_code=language_code,
    )
    blocked = {
        (row["topic_id"], row["kind"])
        for row in student.many(
            """
            SELECT DISTINCT topic_id, kind FROM app.recommendations
            WHERE owner_id = :owner_id AND language_code = :language_code AND status = 'ignored'
            """,
            language_code=language_code,
        )
    }
    selection = next(
        (item for item in rank(profile) if (item.topic_id, item.kind) not in blocked), None
    )
    history = [history_item(row) for row in records]
    if selection is None:
        return Plan(next=None, history=history)
    signature = plan_signature(selection, profile)
    existing = next((row for row in records if row["signature"] == signature), None)
    if existing and existing["status"] in {"proposed", "accepted"}:
        return Plan(next=history_item(existing), history=history)
    if not save:
        return Plan(next=selection, history=history)
    for topic in profile.topics:
        store_snapshot(student, language_code, topic)
    student.execute(
        """
        UPDATE app.recommendations SET status = 'superseded'
        WHERE owner_id = :owner_id AND language_code = :language_code
          AND status IN ('proposed', 'accepted')
        """,
        language_code=language_code,
    )
    record = student.owned(
        """
        INSERT INTO app.recommendations
            (owner_id, language_code, topic_id, kind, signature, reason, evidence)
        VALUES (:owner_id, :language_code, :topic_id, :kind, :signature, :reason,
                CAST(:evidence AS jsonb))
        ON CONFLICT (owner_id, language_code, signature) DO UPDATE SET status = 'proposed'
        RETURNING id, topic_id, kind, status, reason, evidence, created_at
        """,
        language_code=language_code,
        topic_id=selection.topic_id,
        kind=selection.kind,
        signature=signature,
        reason=selection.reason,
        evidence=selection.model_dump_json(
            include={"evidence", "matched_terms", "activities", "competency_code", "pilot_band"}
        ),
    )
    audit(student.request, "adaptive.recommendation.selected")
    item = history_item({**record, "title": selection.title})
    fresh_history = student.many(
        RECOMMENDATION_ROWS + " ORDER BY r.created_at DESC, r.id LIMIT 12",
        language_code=language_code,
    )
    return Plan(next=item, history=[history_item(row) for row in fresh_history])


def exercise_prompt(student: StudentSession, language_code: str, topic_id: UUID) -> ExercisePrompt:
    topic = owned_topic(learning_profile(student, language_code), topic_id)
    available = BY_TOPIC.get(topic.slug) if language_code == "de" else None
    if not available or not topic.section_url or not topic.version:
        raise HTTPException(404, "Este tópico ainda não tem exercício de lacuna.")
    answered = {
        row["exercise_code"]: row["last_seen"]
        for row in student.many(
            """
            SELECT exercise_code, max(answered_at) AS last_seen FROM app.exercise_attempts
            WHERE owner_id = :owner_id AND language_code = :language_code AND topic_id = :topic
            GROUP BY exercise_code
            """,
            language_code=language_code,
            topic=topic_id,
        )
    }
    selected = next((item for item in available if item.code not in answered), None)
    if selected is None:
        selected = min(available, key=lambda item: answered[item.code])
    return ExercisePrompt(
        code=selected.code,
        topic_id=topic.id,
        topic=topic.title,
        sentence=selected.sentence,
        options=list(selected.options),
        curriculum_version=topic.version,
        source_url=topic.section_url,
    )


def prepare_review(
    student: StudentSession, language_code: str, topic_id: UUID
) -> ReviewPreparation:
    topic = owned_topic(learning_profile(student, language_code), topic_id)
    errors = student.many(
        """
        SELECT t.error_id FROM app.error_topics t JOIN app.errors e
          ON (e.owner_id, e.language_code, e.id) = (t.owner_id, t.language_code, t.error_id)
        WHERE t.owner_id = :owner_id AND t.language_code = :language_code AND t.topic_id = :topic
        ORDER BY e.occurred_at DESC, e.id LIMIT 1
        """,
        language_code=language_code,
        topic=topic_id,
    )
    return ReviewPreparation(
        topic_id=topic.id,
        title=topic.title,
        due_cards=topic.evidence.due_cards,
        exercise_available=language_code == "de" and topic.slug in BY_TOPIC,
        error_id=errors[0]["error_id"] if errors else None,
    )


@router.post("/actions")
def run_action(
    action: Action, student: Student
) -> TutorAnswer | diagnostic.Diagnosis | Plan | ReviewPreparation | ExercisePrompt | Profile:
    if isinstance(action, Explain):
        return tutor(action, student)
    if isinstance(action, Diagnose):
        return diagnostic.diagnose(student, action.language_code, action.error_id, action.use_model)
    if isinstance(action, Recommend):
        return build_plan(student, action.language_code, save=True)
    if isinstance(action, PrepareReview):
        return prepare_review(student, action.language_code, action.topic_id)
    if isinstance(action, GenerateExercise):
        return exercise_prompt(student, action.language_code, action.topic_id)
    return learning_profile(student, action.language_code)


@router.get("/{language_code}/profile", response_model=Profile)
def profile(language_code: LanguageCode, student: Student) -> Profile:
    return learning_profile(student, language_code)


@router.put("/{language_code}/preferences", response_model=Preferences)
def save_preferences(
    language_code: LanguageCode, data: Preferences, student: Student
) -> Preferences:
    lock_language(student, language_code)
    student.execute(
        """
        INSERT INTO app.learning_preferences (owner_id, language_code, enabled, focus, interests)
        VALUES (:owner_id, :language_code, :enabled, :focus, :interests)
        ON CONFLICT (owner_id, language_code) DO UPDATE SET
            enabled = EXCLUDED.enabled, focus = EXCLUDED.focus, interests = EXCLUDED.interests,
            updated_at = statement_timestamp()
        WHERE (app.learning_preferences.enabled, app.learning_preferences.focus,
               app.learning_preferences.interests)
              IS DISTINCT FROM (EXCLUDED.enabled, EXCLUDED.focus, EXCLUDED.interests)
        """,
        language_code=language_code,
        **data.model_dump(),
    )
    audit(student.request, "adaptive.preferences.updated")
    return data


@router.put("/{language_code}/topics/{topic_id}/memory", status_code=204)
def correct_memory(
    language_code: LanguageCode, topic_id: UUID, data: MasteryChange, student: Student
) -> Response:
    change_memory(student, language_code, topic_id, data.state)
    audit(student.request, "adaptive.memory.corrected")
    return Response(status_code=204)


@router.delete("/{language_code}/topics/{topic_id}/memory", status_code=204)
def exclude_memory(language_code: LanguageCode, topic_id: UUID, student: Student) -> Response:
    change_memory(student, language_code, topic_id, None)
    audit(student.request, "adaptive.memory.excluded")
    return Response(status_code=204)


@router.get("/{language_code}/plan", response_model=Plan)
def get_plan(language_code: LanguageCode, student: Student) -> Plan:
    return build_plan(student, language_code)


@router.get("/{language_code}/difficulties", response_model=list[diagnostic.DifficultyPattern])
def list_difficulties(
    language_code: LanguageCode, student: Student, days: Annotated[int, Query(ge=7, le=90)] = 30
) -> list[diagnostic.DifficultyPattern]:
    require_enrollment(student, language_code)
    return diagnostic.difficulties(student, language_code, days)


@router.patch("/{language_code}/recommendations/{item_id}", status_code=204)
def decide(
    language_code: LanguageCode, item_id: UUID, data: PlanDecision, student: Student
) -> Response:
    lock_language(student, language_code)
    previous = student.owned(
        """
        SELECT status FROM app.recommendations WHERE owner_id = :owner_id
          AND language_code = :language_code AND id = :id
        """,
        language_code=language_code,
        id=item_id,
    )
    if previous["status"] not in {"proposed", "accepted", data.status}:
        raise HTTPException(409, "Atualize o plano antes de alterar esta recomendação.")
    if previous["status"] != data.status:
        student.execute(
            """
            UPDATE app.recommendations SET status = :status
            WHERE owner_id = :owner_id AND language_code = :language_code AND id = :id
            """,
            language_code=language_code,
            id=item_id,
            status=data.status,
        )
        audit(student.request, f"adaptive.recommendation.{data.status}")
    return Response(status_code=204)


@router.post("/{language_code}/attempts", response_model=AttemptResult, status_code=201)
def submit_attempt(
    language_code: LanguageCode, data: AttemptInput, student: Student
) -> AttemptResult:
    lock_language(student, language_code)
    exercise = EXERCISES.get(data.exercise_code) if language_code == "de" else None
    if exercise is None:
        raise HTTPException(404, "Exercício indisponível.")
    if data.choice >= len(exercise.options):
        raise HTTPException(422, "Escolha uma das alternativas exibidas.")
    topic = student.owned(
        """
        SELECT t.id FROM app.topics t JOIN app.topic_details d
          ON (d.language_code, d.topic_id) = (t.language_code, t.id)
        WHERE t.language_code = :language_code AND t.slug = :slug
        """,
        language_code=language_code,
        slug=exercise.topic,
    )
    inserted = (
        student.execute(
            """
        INSERT INTO app.exercise_attempts
            (owner_id, language_code, event_id, topic_id, exercise_code, choice, correct)
        VALUES (:owner_id, :language_code, :event_id, :topic_id, :exercise_code, :choice, :correct)
        ON CONFLICT (owner_id, event_id) DO NOTHING
        RETURNING event_id, topic_id, exercise_code, choice, correct, answered_at, language_code
        """,
            language_code=language_code,
            topic_id=topic["id"],
            correct=data.choice == exercise.answer,
            **data.model_dump(),
        )
        .mappings()
        .first()
    )
    if inserted is None:
        record = student.owned(
            """
            SELECT event_id, topic_id, exercise_code, choice, correct, answered_at, language_code
            FROM app.exercise_attempts WHERE owner_id = :owner_id AND event_id = :event_id
            """,
            event_id=data.event_id,
        )
        if (record["language_code"], record["exercise_code"], record["choice"]) != (
            language_code,
            data.exercise_code,
            data.choice,
        ):
            raise HTTPException(409, "O identificador já pertence a outra tentativa.")
    else:
        record = dict(inserted)
        current = learning_profile(student, language_code)
        if current.preferences.enabled:
            store_snapshot(student, language_code, owned_topic(current, topic["id"]))
        student.execute(
            """
            UPDATE app.recommendations SET status = 'completed'
            WHERE owner_id = :owner_id AND language_code = :language_code
              AND topic_id = :topic_id AND kind = 'practice' AND status = 'accepted'
            """,
            language_code=language_code,
            topic_id=topic["id"],
        )
        audit(student.request, "adaptive.exercise.answered")
    return AttemptResult.model_validate(
        {
            **record,
            "correct_option": exercise.options[exercise.answer],
            "explanation": exercise.explanation,
        }
    )
