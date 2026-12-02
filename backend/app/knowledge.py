"""Recuperação exata de trechos do corpus compartilhado."""

from typing import Any, Literal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.local_inference import embed, embedding_key, settings

Mode = Literal["vector", "text"]
BASE = """
    SELECT c.id, c.body, d.title, d.section, d.section_url, d.attribution,
           d.source_code, d.version, d.topic_id, t.slug
    FROM app.knowledge_documents d JOIN app.knowledge_chunks c ON c.document_id = d.id
    JOIN app.topics t ON (t.language_code, t.id) = (d.language_code, d.topic_id)
    JOIN app.topic_details td ON (td.language_code, td.topic_id) = (d.language_code, d.topic_id)
    WHERE d.language_code = :language AND d.version = COALESCE(:version, td.version)
      AND (CAST(:topic AS uuid) IS NULL OR d.topic_id = :topic)
      AND (CAST(:source AS text) IS NULL OR d.source_code = :source)
"""
# Os dois planos reusam somente SQL constante. Todos os dados são bind parameters.
VECTOR = (
    """
    WITH corpus AS ("""  # nosec B608
    + BASE
    + """), compatible AS MATERIALIZED (
        SELECT corpus.*, e.embedding FROM corpus JOIN app.knowledge_embeddings e
        ON e.chunk_id = corpus.id AND e.model_key = :model_key
    ), ranked AS (
        SELECT compatible.*, embedding OPERATOR(extensions.<=>)
            CAST(:vector AS extensions.vector) AS distance FROM compatible
    )
    SELECT id, title, section, section_url, attribution, body, source_code, version,
           topic_id, slug, distance FROM ranked WHERE distance <= :distance
    ORDER BY distance, id LIMIT :limit
"""  # nosec B608
)
LEXICAL = (
    """
    WITH corpus AS ("""  # nosec B608
    + BASE
    + """), tokens AS (
        SELECT websearch_to_tsquery('simple', array_to_string(
            tsvector_to_array(to_tsvector('simple', :question)), ' OR '
        )) AS query
    )
    SELECT corpus.* FROM corpus CROSS JOIN tokens
    WHERE to_tsvector('simple', title || ' ' || body) @@ query
    ORDER BY ts_rank(to_tsvector('simple', title || ' ' || body), query) DESC, id LIMIT :limit
"""  # nosec B608
)


def retrieve(
    db: Connection,
    question: str,
    language: str,
    *,
    mode: Mode = "vector",
    limit: int = 4,
    topic: UUID | None = None,
    source: str | None = None,
    version: str | None = None,
) -> list[dict[str, Any]]:
    params: dict[str, Any] = {
        "question": question,
        "language": language,
        "topic": topic,
        "source": source,
        "version": version,
        "limit": limit,
    }
    if mode == "vector":
        key = embedding_key()
        (vector,) = embed(
            [
                "Instruct: Retrieve the German grammar rule relevant to this question.\n"
                f"Query: {question}"
            ]
        )
        params.update(model_key=key, vector=vector, distance=settings().maximum_distance)
    return [
        dict(row)
        for row in db.execute(text(VECTOR if mode == "vector" else LEXICAL), params).mappings()
    ]
