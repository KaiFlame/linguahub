from collections.abc import Awaitable, Callable
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import auth, curriculum, flashcards, learning, progress
from app.audit import audit
from app.database import get_engine

app = FastAPI(
    title="LinguaHub",
    version="0.2.0",
    docs_url=None,
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
for router in (auth.router, curriculum.router, learning.router, flashcards.router, progress.router):
    app.include_router(router)


@app.middleware("http")
async def response_metadata(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    request.state.request_id = str(uuid4())
    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.request_id
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    details = [{key: item[key] for key in ("loc", "msg", "type")} for item in error.errors()]
    return JSONResponse(status_code=422, content={"detail": details})


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, _error: SQLAlchemyError) -> JSONResponse:
    audit(request, "database.operation_failed")
    return JSONResponse(status_code=503, content={"detail": "Operação indisponível."})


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
