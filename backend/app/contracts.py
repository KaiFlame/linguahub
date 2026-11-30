from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import HTTPException, Query
from pydantic import AwareDatetime, BaseModel, ConfigDict, StringConstraints

LanguageCode = Annotated[str, StringConstraints(pattern=r"^[a-z]{2,3}$")]
Level = Literal["A1", "A2", "B1", "B2", "C1", "C2"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Answer = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
Context = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Classification = Literal["grammar", "vocabulary", "spelling", "other"]
Rating = Literal["again", "hard", "good", "easy"]
PageLimit = Annotated[int, Query(ge=1, le=100)]
PageOffset = Annotated[int, Query(ge=0, le=10000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


def check_event_time(value: AwareDatetime | None) -> None:
    if value is not None and value > datetime.now(UTC) + timedelta(minutes=5):
        raise HTTPException(422, "A data do evento deve estar no passado ou no presente.")
