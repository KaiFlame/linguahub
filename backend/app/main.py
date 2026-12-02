from collections.abc import Awaitable, Callable, Mapping
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError, ResponseValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import adaptive, auth, curriculum, flashcards, learning, progress, tutor, writing
from app.audit import audit
from app.contracts import ApiError, ValidationIssue
from app.database import get_engine

ERROR_CODES = {
    401: "unauthorized",
    404: "not_found",
    409: "conflict",
    422: "validation_error",
    429: "rate_limited",
    500: "internal_error",
    503: "service_unavailable",
}


app = FastAPI(
    title="LinguaHub",
    version="0.8.0",
    docs_url=None,
    redoc_url=None,
    openapi_url="/api/openapi.json",
    responses={
        422: {"model": ApiError, "description": "Dados de entrada inválidos."},
        500: {"model": ApiError, "description": "Falha interna."},
        503: {"model": ApiError, "description": "Serviço indisponível."},
    },
)
app.add_middleware(tutor.TutorBodyLimit)
for router in (
    auth.router,
    curriculum.router,
    flashcards.router,
    learning.router,
    progress.router,
    tutor.router,
    adaptive.router,
    writing.router,
):
    app.include_router(
        router,
        responses={
            401: {"model": ApiError, "description": "Credencial ou sessão não aceita."},
            404: {"model": ApiError, "description": "Recurso indisponível para a sessão."},
            409: {"model": ApiError, "description": "Conflito com o estado atual."},
        },
    )


@app.middleware("http")
async def response_metadata(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    request.state.request_id = str(uuid4())
    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.request_id
    response.headers["Cache-Control"] = "no-store"
    return response


def error_response(
    status: int, detail: str | list[ValidationIssue], headers: Mapping[str, str] | None = None
) -> JSONResponse:
    error = ApiError(code=ERROR_CODES.get(status, "http_error"), detail=detail)
    return JSONResponse(status_code=status, content=error.model_dump(), headers=headers)


@app.exception_handler(StarletteHTTPException)
async def http_error(_request: Request, error: StarletteHTTPException) -> JSONResponse:
    return error_response(error.status_code, str(error.detail), error.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    details = [
        ValidationIssue(loc=list(item["loc"]), msg=item["msg"], type=item["type"])
        for item in error.errors()
    ]
    return error_response(422, details)


@app.exception_handler(ResponseValidationError)
async def invalid_response(request: Request, _error: ResponseValidationError) -> JSONResponse:
    audit(request, "api.response_validation_failed")
    return error_response(500, "Não foi possível concluir a operação.")


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, error: SQLAlchemyError) -> JSONResponse:
    if isinstance(error, IntegrityError) and getattr(error.orig, "sqlstate", None) in {
        "23503",
        "23505",
    }:
        audit(request, "database.integrity_conflict")
        return error_response(409, "O registro está em uso ou conflita com dados existentes.")
    audit(request, "database.operation_failed")
    return error_response(503, "Operação indisponível.")


class HealthStatus(BaseModel):
    status: Literal["ok"]


@app.get("/api/health", response_model=HealthStatus)
def health() -> HealthStatus:
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1")).scalar_one()
    except (SQLAlchemyError, ValidationError):
        raise HTTPException(503, "Banco de dados indisponível.") from None
    return HealthStatus(status="ok")
