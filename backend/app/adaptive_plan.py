"""Orienta revisão e estudo com regras reproduzíveis, sem chamadas ao modelo."""

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from app.adaptive_state import WINDOW_DAYS, Evidence, LearningTopic, Profile

Kind = Literal["review", "practice", "study"]
Status = Literal["proposed", "accepted", "ignored", "completed", "superseded"]


class PlanItem(BaseModel):
    topic_id: UUID
    title: str
    kind: Kind
    reason: str
    evidence: Evidence
    matched_terms: list[str]
    competency_code: str | None = None
    pilot_band: str | None = None
    activities: int
    window_days: int = WINDOW_DAYS
    id: UUID | None = None
    status: Status | None = None
    created_at: datetime | None = None


class Plan(BaseModel):
    next: PlanItem | None
    history: list[PlanItem]


@dataclass(frozen=True)
class Candidate:
    score: tuple[int, int, int, int, int]
    item: PlanItem


def words(value: str) -> set[str]:
    return set(re.findall(r"[^\W\d_]{4,}", value.casefold()))


def candidate(topic: LearningTopic, profile: Profile) -> Candidate | None:
    if topic.origin == "excluded":
        return None
    ev = topic.evidence
    if ev.due_cards:
        kind: Kind = "review"
        reason = f"Há {ev.due_cards} cartão(ões) deste tópico com revisão disponível."
    elif topic.eligible and topic.pilot_band and topic.state != "consistent":
        kind = "practice" if topic.exercise_available else "study"
        reason = (
            f"Os pré-requisitos estão disponíveis para trabalhar este tópico. "
            f"Nos últimos {WINDOW_DAYS} dias, {ev.errors} erro(s) e "
            f"{ev.struggles} resposta(s) com dificuldade foram registrados."
        )
    else:
        return None
    goal_words = words(profile.goal) | words(profile.preferences.interests)
    matched = sorted(goal_words & words(f"{topic.title} {topic.objective or ''}"))
    if matched:
        reason += " O tópico também corresponde a termos do seu objetivo ou interesse."
    if not ev.last_seen and not ev.due_cards and not matched:
        reason = "Este tópico está disponível na trilha e ainda não tem evidências recentes."
    item = PlanItem(
        topic_id=topic.id,
        title=topic.title,
        kind=kind,
        reason=reason,
        evidence=ev,
        matched_terms=matched,
        competency_code=topic.competency_code,
        pilot_band=topic.pilot_band,
        activities=profile.activities,
    )
    if profile.preferences.focus == "practice":
        format_priority = {"practice": 2, "review": 1, "study": 0}[kind]
    elif profile.preferences.focus == "review":
        format_priority = {"review": 2, "practice": 1, "study": 0}[kind]
    else:
        format_priority = {"review": 2, "practice": 2, "study": 0}[kind]
    return Candidate(
        (
            format_priority,
            ev.errors + ev.struggles,
            len(matched),
            int(topic.pilot_band == profile.initial_level),
            ev.due_cards,
        ),
        item,
    )


def rank(profile: Profile) -> list[PlanItem]:
    if not profile.preferences.enabled:
        return []
    selections = [
        suggestion
        for topic in profile.topics
        if (suggestion := candidate(topic, profile)) is not None
    ]
    return [entry.item for entry in sorted(selections, key=lambda entry: entry.score, reverse=True)]


def history_item(record: dict[str, Any]) -> PlanItem:
    return PlanItem.model_validate(
        {
            **record["evidence"],
            **{
                key: record[key]
                for key in ("id", "topic_id", "title", "kind", "status", "created_at", "reason")
            },
        }
    )
