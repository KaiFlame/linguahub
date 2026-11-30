from datetime import datetime, timedelta
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, StringConstraints, model_validator

from app.audit import audit
from app.auth import Student
from app.contracts import Answer, Context, Input, LanguageCode, PageLimit, PageOffset, Rating
from app.curriculum import require_enrollment

router = APIRouter(prefix="/api", tags=["Flashcards e revisões"])


class DeckCreate(Input):
    language_code: LanguageCode
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class Deck(DeckCreate):
    id: UUID
    created_at: datetime


class FlashcardCreate(Input):
    deck_id: UUID
    front: Answer | None = None
    back: Answer | None = None
    context: Context | None = None
    error_id: UUID | None = None
    note_id: UUID | None = None

    @model_validator(mode="after")
    def valid_origin(self) -> "FlashcardCreate":
        if self.error_id and self.note_id:
            raise ValueError("Use uma única origem para o cartão.")
        if not self.error_id and (self.front is None or self.back is None):
            raise ValueError("Informe frente e verso para um cartão sem erro de origem.")
        return self


class Flashcard(BaseModel):
    id: UUID
    language_code: LanguageCode
    deck_id: UUID
    front: Answer
    back: Answer
    context: Context | None
    error_id: UUID | None
    note_id: UUID | None
    card_type: Literal["text"]
    origin: Literal["manual", "error", "note"]
    created_at: datetime
    next_review_at: datetime
    interval_days: int


class ReviewCreate(Input):
    event_id: UUID
    rating: Rating


class Review(ReviewCreate):
    flashcard_id: UUID
    language_code: LanguageCode
    reviewed_at: datetime
    interval_days: int
    next_review_at: datetime


@router.post("/decks", response_model=Deck, status_code=201)
def create_deck(data: DeckCreate, student: Student) -> dict[str, Any]:
    require_enrollment(student, data.language_code)
    result = (
        student.execute(
            """
        INSERT INTO app.decks (owner_id, language_code, name)
        VALUES (:owner_id, :language_code, :name)
        ON CONFLICT (owner_id, language_code, name) DO NOTHING
        RETURNING id, language_code, name, created_at
        """,
            **data.model_dump(),
        )
        .mappings()
        .first()
    )
    if result is None:
        raise HTTPException(409, "Já existe um baralho com esse nome no idioma.")
    return dict(result)


@router.get("/decks", response_model=list[Deck])
def decks(
    student: Student,
    language_code: Annotated[LanguageCode, Query()],
    limit: PageLimit = 50,
    offset: PageOffset = 0,
) -> list[dict[str, Any]]:
    return student.many(
        """
        SELECT id, language_code, name, created_at FROM app.decks
        WHERE owner_id = :owner_id AND language_code = :language_code
        ORDER BY name LIMIT :limit OFFSET :offset
        """,
        language_code=language_code,
        limit=limit,
        offset=offset,
    )


@router.post("/flashcards", response_model=Flashcard, status_code=201)
def create_flashcard(data: FlashcardCreate, student: Student) -> dict[str, Any]:
    deck = student.owned(
        "SELECT language_code FROM app.decks WHERE owner_id = :owner_id AND id = :deck_id",
        deck_id=data.deck_id,
    )
    language_code = deck["language_code"]
    front, back, context = data.front, data.back, data.context
    if data.error_id is not None:
        source = student.owned(
            """
            SELECT incorrect_answer, correction, context FROM app.errors
            WHERE owner_id = :owner_id AND language_code = :language_code AND id = :error_id
            """,
            language_code=language_code,
            error_id=data.error_id,
        )
        front = front or source["incorrect_answer"]
        back = back or source["correction"]
        context = context or source["context"]
    if data.note_id is not None:
        student.owned(
            """
            SELECT id FROM app.notes
            WHERE owner_id = :owner_id AND language_code = :language_code AND id = :note_id
            """,
            language_code=language_code,
            note_id=data.note_id,
        )
    return student.one(
        """
        INSERT INTO app.flashcards (
            owner_id, language_code, deck_id, error_id, note_id, front, back, context
        ) VALUES (:owner_id, :language_code, :deck_id, :error_id, :note_id, :front, :back, :context)
        RETURNING id, language_code, deck_id, error_id, note_id, front, back, context,
                  card_type, origin, created_at, next_review_at, interval_days
        """,
        language_code=language_code,
        **data.model_dump(exclude={"front", "back", "context"}),
        front=front,
        back=back,
        context=context,
    )


@router.get("/flashcards/{flashcard_id}", response_model=Flashcard)
def get_flashcard(flashcard_id: UUID, student: Student) -> dict[str, Any]:
    return student.owned(
        """
        SELECT id, language_code, deck_id, error_id, note_id, front, back, context,
               card_type, origin, created_at, next_review_at, interval_days
        FROM app.flashcards WHERE owner_id = :owner_id AND id = :flashcard_id
        """,
        flashcard_id=flashcard_id,
    )


def next_interval(rating: Rating, previous_days: int) -> int:
    match rating:
        case "again":
            return 1
        case "hard":
            return max(1, previous_days)
        case "good":
            return min(90, previous_days * 2) if previous_days else 3
        case "easy":
            return min(90, previous_days * 3) if previous_days else 5


@router.post("/flashcards/{flashcard_id}/reviews", response_model=Review, status_code=201)
def review(flashcard_id: UUID, data: ReviewCreate, student: Student) -> dict[str, Any]:
    card = student.owned(
        """
        SELECT language_code, interval_days FROM app.flashcards
        WHERE id = :flashcard_id AND owner_id = :owner_id FOR UPDATE
        """,
        flashcard_id=flashcard_id,
    )
    existing = (
        student.execute(
            """
        SELECT event_id, flashcard_id, language_code, rating, reviewed_at,
               interval_days, next_review_at
        FROM app.reviews WHERE owner_id = :owner_id AND event_id = :event_id
        """,
            event_id=data.event_id,
        )
        .mappings()
        .first()
    )
    if existing is not None:
        if existing["flashcard_id"] != flashcard_id or existing["rating"] != data.rating:
            raise HTTPException(409, "O identificador já pertence a outra revisão.")
        return dict(existing)

    days = next_interval(data.rating, card["interval_days"])
    reviewed_at = student.execute("SELECT clock_timestamp()").scalar_one()
    due = reviewed_at + timedelta(days=days)
    event = (
        student.execute(
            """
        INSERT INTO app.reviews (
            owner_id, event_id, flashcard_id, language_code, rating, reviewed_at,
            interval_days, next_review_at
        ) VALUES (
            :owner_id, :event_id, :flashcard_id, :language_code, :rating, :reviewed_at,
            :interval_days, :next_review_at
        )
        ON CONFLICT (owner_id, event_id) DO NOTHING
        RETURNING event_id, flashcard_id, language_code, rating, reviewed_at,
                  interval_days, next_review_at
        """,
            **data.model_dump(),
            flashcard_id=flashcard_id,
            language_code=card["language_code"],
            reviewed_at=reviewed_at,
            interval_days=days,
            next_review_at=due,
        )
        .mappings()
        .first()
    )
    if event is None:
        raise HTTPException(409, "O identificador já pertence a outra revisão.")
    student.owned(
        """
        UPDATE app.flashcards SET interval_days = :interval_days, next_review_at = :next_review_at
        WHERE id = :flashcard_id AND owner_id = :owner_id RETURNING id
        """,
        flashcard_id=flashcard_id,
        interval_days=days,
        next_review_at=due,
    )
    audit(student.request, "learning.review_recorded")
    return dict(event)
