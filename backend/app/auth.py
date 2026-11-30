import re
import secrets
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
from typing import Annotated, Any, Literal
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr
from sqlalchemy import CursorResult, text
from sqlalchemy.engine import Connection

from app.audit import audit
from app.contracts import ApiError
from app.database import get_auth_engine, get_engine

router = APIRouter(prefix="/api", tags=["Conta e sessão"])
bearer = HTTPBearer(auto_error=False, scheme_name="Sessão")
TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}")
hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: SecretStr = Field(min_length=12, max_length=128)


class AccountCreated(BaseModel):
    id: UUID


class Profile(AccountCreated):
    email: EmailStr
    created_at: datetime


class SessionCreated(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: datetime


def sha256_hex(value: str) -> str:
    return sha256(value.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class StudentSession:
    connection: Connection
    owner_id: UUID
    request: Request

    def execute(self, statement: str, **parameters: Any) -> CursorResult[Any]:
        return self.connection.execute(text(statement), {**parameters, "owner_id": self.owner_id})

    def one(self, statement: str, **parameters: Any) -> dict[str, Any]:
        return dict(self.execute(statement, **parameters).mappings().one())

    def many(self, statement: str, **parameters: Any) -> list[dict[str, Any]]:
        return [dict(record) for record in self.execute(statement, **parameters).mappings()]

    def owned(self, statement: str, **parameters: Any) -> dict[str, Any]:
        record = self.execute(statement, **parameters).mappings().first()
        if record is None:
            audit(self.request, "authorization.denied_or_missing")
            raise HTTPException(404, "Recurso indisponível.")
        return dict(record)


def unauthorized(request: Request, event: str) -> HTTPException:
    audit(request, event)
    return HTTPException(401, "Credenciais ou sessão inválidas.", {"WWW-Authenticate": "Bearer"})


def authenticated(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> Iterator[StudentSession]:
    if credentials is None or not TOKEN_PATTERN.fullmatch(credentials.credentials):
        raise unauthorized(request, "authorization.session_rejected")
    with get_engine().begin() as connection:
        connection.execute(
            text("SELECT set_config('linguahub.session_digest', :digest, true)"),
            {"digest": sha256_hex(credentials.credentials)},
        )
        owner_id = connection.execute(text("SELECT app.current_student()")).scalar_one()
        if owner_id is None:
            raise unauthorized(request, "authorization.session_rejected")
        yield StudentSession(connection, owner_id, request)


Student = Annotated[StudentSession, Depends(authenticated, scope="function")]


def rate_limit(request: Request, action: str, email: str | None = None) -> None:
    host = request.client.host if request.client else "unknown"
    slots = [(f"{action}:host:{host}", 10 if action == "register" else 30)]
    if email is not None:
        slots.append((f"{action}:account:{email}", 5))
    with get_auth_engine().begin() as connection:
        allowed = all(
            connection.execute(
                text("SELECT app.take_auth_slot(:bucket, :limit)"),
                {"bucket": sha256_hex(key), "limit": limit},
            ).scalar_one()
            for key, limit in slots
        )
    if not allowed:
        audit(request, "authentication.rate_limited")
        raise HTTPException(429, "Limite de tentativas atingido.", {"Retry-After": "300"})


@router.post(
    "/auth/register",
    response_model=AccountCreated,
    status_code=201,
    responses={429: {"model": ApiError, "description": "Limite de tentativas atingido."}},
)
def register(data: Credentials, request: Request) -> AccountCreated:
    rate_limit(request, "register")
    address = data.email.lower()
    encoded = hasher.hash(data.password.get_secret_value())
    with get_auth_engine().begin() as connection:
        student_id = connection.execute(
            text("SELECT app.create_account(:address, :encoded)"),
            {"address": address, "encoded": encoded},
        ).scalar_one()
    if student_id is None:
        audit(request, "authentication.registration_rejected")
        raise HTTPException(409, "Não foi possível cadastrar a conta.")
    audit(request, "authentication.registered")
    return AccountCreated(id=student_id)


@router.post(
    "/auth/login",
    response_model=SessionCreated,
    responses={429: {"model": ApiError, "description": "Limite de tentativas atingido."}},
)
def login(data: Credentials, request: Request) -> SessionCreated:
    address = data.email.lower()
    rate_limit(request, "login", address)
    with get_auth_engine().connect() as connection:
        identity = (
            connection.execute(
                text("SELECT id, password_hash FROM app.credentials_for(:address)"),
                {"address": address},
            )
            .mappings()
            .first()
        )

    encoded = identity["password_hash"] if identity else DUMMY_HASH
    try:
        hasher.verify(encoded, data.password.get_secret_value())
    except (VerificationError, InvalidHashError):
        raise unauthorized(request, "authentication.login_rejected") from None
    if identity is None:
        raise unauthorized(request, "authentication.login_rejected")

    token = secrets.token_urlsafe(32)
    with get_auth_engine().begin() as connection:
        expires_at = connection.execute(
            text("SELECT app.issue_session(:owner_id, :digest, :encoded)"),
            {"owner_id": identity["id"], "digest": sha256_hex(token), "encoded": encoded},
        ).scalar_one()
    if expires_at is None:
        raise unauthorized(request, "authentication.login_rejected")
    audit(request, "authentication.logged_in")
    return SessionCreated(access_token=token, expires_at=expires_at)


@router.post("/auth/logout", status_code=204)
def logout(student: Student) -> Response:
    student.execute("SELECT app.revoke_session()")
    audit(student.request, "authentication.logged_out")
    return Response(status_code=204)


@router.get("/me", response_model=Profile)
def profile(student: Student) -> dict[str, Any]:
    return student.owned("SELECT id, email, created_at FROM app.active_profile()")
