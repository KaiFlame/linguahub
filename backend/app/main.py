from typing import Literal

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel, ValidationError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_engine

app = FastAPI(title="LinguaHub", docs_url=None, redoc_url=None, openapi_url=None)


class HealthStatus(BaseModel):
    status: Literal["ok"]


@app.get("/api/health", response_model=HealthStatus)
def health(response: Response) -> HealthStatus:
    response.headers["Cache-Control"] = "no-store"
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1")).scalar_one()
    except (SQLAlchemyError, ValidationError):
        raise HTTPException(
            status_code=503,
            detail="Banco de dados indisponível.",
            headers={"Cache-Control": "no-store"},
        ) from None
    return HealthStatus(status="ok")
