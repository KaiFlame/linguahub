import json
from hashlib import sha256
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Header, HTTPException
from pydantic import BaseModel

from app.auth import StudentSession

CreationKey = Annotated[
    UUID | None,
    Header(alias="Idempotency-Key", description="UUID estável da intenção de criação."),
]
Operation = Literal["enrollment", "note", "error", "deck", "flashcard", "study_session"]


def fingerprint(payload: BaseModel) -> str:
    normalized = json.dumps(
        payload.model_dump(mode="json"), sort_keys=True, separators=(",", ":"), ensure_ascii=False
    )
    return sha256(normalized.encode("utf-8")).hexdigest()


def reserve_creation(
    student: StudentSession, operation: Operation, key: UUID | None, payload: BaseModel
) -> str | None:
    if key is None:
        return None
    digest = fingerprint(payload)
    reserved = student.execute(
        """
        INSERT INTO app.idempotent_requests (owner_id, operation, request_key, fingerprint)
        VALUES (:owner_id, :operation, :key, :digest)
        ON CONFLICT (owner_id, operation, request_key) DO NOTHING
        RETURNING request_key
        """,
        operation=operation,
        key=key,
        digest=digest,
    ).first()
    if reserved is not None:
        return None

    previous = student.owned(
        """
        SELECT fingerprint, resource_ref FROM app.idempotent_requests
        WHERE owner_id = :owner_id AND operation = :operation AND request_key = :key
        """,
        operation=operation,
        key=key,
    )
    if previous["fingerprint"] != digest:
        raise HTTPException(409, "A chave de idempotência já foi usada com outros dados.")
    reference = previous["resource_ref"]
    if reference is None:
        raise HTTPException(503, "Criação indisponível.")
    return str(reference)


def record_creation(
    student: StudentSession, operation: Operation, key: UUID | None, reference: UUID | str
) -> None:
    if key is not None:
        student.owned(
            """
            UPDATE app.idempotent_requests SET resource_ref = :reference
            WHERE owner_id = :owner_id AND operation = :operation AND request_key = :key
              AND resource_ref IS NULL
            RETURNING request_key
            """,
            operation=operation,
            key=key,
            reference=str(reference),
        )
