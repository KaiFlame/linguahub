"""Cliente HTTP restrito ao runtime local configurado pelo operador."""

import json
import math
import re
from functools import lru_cache
from http.client import HTTPConnection, HTTPException
from typing import Any
from urllib.parse import urlsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class InferenceUnavailable(RuntimeError):
    pass


class RAGSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RAG_")

    ollama_url: str = ""
    embedding_model: str = "qwen3-embedding:0.6b-q8_0"
    embedding_dimensions: int = Field(1024, ge=1, le=4096)
    tutor_model: str = "qwen3:4b"
    maximum_distance: float = Field(0.62, gt=0, lt=2)


@lru_cache(maxsize=1)
def settings() -> RAGSettings:
    return RAGSettings()


def ollama(path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    url = urlsplit(settings().ollama_url)
    if (
        url.scheme != "http"
        or url.hostname not in {"ollama", "localhost", "127.0.0.1", "::1", "host.docker.internal"}
        or url.username
        or url.password
        or url.path not in {"", "/"}
        or url.query
        or url.fragment
    ):
        raise InferenceUnavailable("Configure um runtime Ollama local.")
    try:
        connection = HTTPConnection(url.hostname, url.port or 11434, timeout=90 if payload else 5)
        try:
            connection.request(
                "POST" if payload is not None else "GET",
                path,
                body=json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload else None,
                headers={"Content-Type": "application/json"},
            )
            response = connection.getresponse()
            if response.status != 200:
                raise InferenceUnavailable("Runtime ou modelo local indisponível.")
            data = json.loads(response.read(2_000_001))
        finally:
            connection.close()
    except (ValueError, OSError, HTTPException) as failure:
        raise InferenceUnavailable("Runtime ou modelo local indisponível.") from failure
    if not isinstance(data, dict):
        raise InferenceUnavailable("Resposta inesperada do runtime local.")
    return data


def model_identity(name: str) -> str:
    models = ollama("/api/tags").get("models", [])
    for entry in models if isinstance(models, list) else []:
        if isinstance(entry, dict) and entry.get("name") == name:
            digest = str(entry.get("digest", "")).removeprefix("sha256:")
            if re.fullmatch(r"[a-f0-9]{64}", digest):
                return f"{name}@{digest}"
    raise InferenceUnavailable("O modelo escolhido não está instalado no runtime local.")


def embedding_key() -> str:
    config = settings()
    return f"{model_identity(config.embedding_model)}:{config.embedding_dimensions}"


def embed(entries: list[str]) -> list[str]:
    config = settings()
    response = ollama(
        "/api/embed",
        {
            "model": config.embedding_model,
            "input": entries,
            "truncate": False,
            "dimensions": config.embedding_dimensions,
            "keep_alive": "2m",
        },
    )
    vectors = response.get("embeddings")
    if not isinstance(vectors, list) or len(vectors) != len(entries):
        raise InferenceUnavailable("O runtime devolveu um número inesperado de vetores.")
    serialized: list[str] = []
    for vector in vectors:
        if (
            not isinstance(vector, list)
            or len(vector) != config.embedding_dimensions
            or not all(type(value) in (float, int) and math.isfinite(value) for value in vector)
            or not any(vector)
        ):
            raise InferenceUnavailable("Vetor incompatível com o índice.")
        serialized.append(json.dumps(vector, separators=(",", ":"), allow_nan=False))
    return serialized
