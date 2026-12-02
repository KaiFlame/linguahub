"""Ingere as sínteses editoriais versionadas e indexa somente os vetores faltantes."""

import argparse
import json
from hashlib import sha256

from sqlalchemy import text

from app.database import get_engine
from app.local_inference import embed, embedding_key, settings


def ingest(language: str) -> int:
    with get_engine().begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext('linguahub.curriculum'))"))
        rows = (
            db.execute(
                text("""
            SELECT d.*, t.title, s.metadata AS attribution FROM app.topic_details d
            JOIN app.topics t ON (t.id, t.language_code) = (d.topic_id, d.language_code)
            JOIN app.linguistic_sources s ON s.code = d.source_code
            WHERE d.language_code = :language ORDER BY t.slug
        """),
                {"language": language},
            )
            .mappings()
            .all()
        )
        if not rows:
            raise ValueError("Importe o currículo antes de preparar o corpus.")
        for row in rows:
            body = f"{row['rule']}\n\nBeispiele: {row['examples']}"
            attribution = json.dumps(row["attribution"], ensure_ascii=False, sort_keys=True)
            checksum = sha256(
                json.dumps(
                    [
                        row["source_code"],
                        row["title"],
                        row["section"],
                        row["section_url"],
                        attribution,
                        body,
                    ],
                    ensure_ascii=False,
                ).encode()
            ).hexdigest()
            params = {**row, "checksum": checksum, "attribution": attribution}
            db.execute(
                text("""
                INSERT INTO app.knowledge_documents (
                    language_code, topic_id, version, source_code, title, section,
                    section_url, attribution, checksum
                ) VALUES (:language_code, :topic_id, :version, :source_code, :title,
                          :section, :section_url, CAST(:attribution AS jsonb), :checksum)
                ON CONFLICT (language_code, topic_id, version) DO NOTHING
            """),
                params,
            )
            document, original = db.execute(
                text("""
                SELECT id, checksum FROM app.knowledge_documents
                WHERE (language_code, topic_id, version) = (:language_code, :topic_id, :version)
            """),
                params,
            ).one()
            if original != checksum:
                raise ValueError(
                    "O documento mudou. Atualize a versão do currículo antes de ingerir."
                )
            db.execute(
                text("""
                INSERT INTO app.knowledge_chunks (document_id, position, body, checksum)
                VALUES (:document, 1, :body, :checksum) ON CONFLICT DO NOTHING
            """),
                {"document": document, "body": body, "checksum": sha256(body.encode()).hexdigest()},
            )
    return len(rows)


def index_missing(language: str) -> tuple[str, int]:
    key = embedding_key()
    total = 0
    with get_engine().begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext('linguahub.knowledge'))"))
        rows = db.execute(
            text("""
            SELECT c.id, c.body FROM app.knowledge_chunks c
            JOIN app.knowledge_documents d ON d.id = c.document_id
            JOIN app.topic_details t ON (t.topic_id, t.language_code, t.version) =
                                        (d.topic_id, d.language_code, d.version)
            WHERE d.language_code = :language AND NOT EXISTS (
                SELECT 1 FROM app.knowledge_embeddings e
                WHERE e.chunk_id = c.id AND e.model_key = :key
            ) ORDER BY c.id
        """),
            {"key": key, "language": language},
        ).all()
        for offset in range(0, len(rows), 8):
            batch = rows[offset : offset + 8]
            vectors = embed([body for _, body in batch])
            if embedding_key() != key:
                raise ValueError("A identidade do modelo mudou durante a indexação.")
            db.execute(
                text("""
                INSERT INTO app.knowledge_embeddings (chunk_id, model_key, dimensions, embedding)
                VALUES (:id, :key, :dimensions, CAST(:vector AS extensions.vector))
                ON CONFLICT DO NOTHING
            """),
                [
                    {
                        "id": row[0],
                        "key": key,
                        "dimensions": settings().embedding_dimensions,
                        "vector": vector,
                    }
                    for row, vector in zip(batch, vectors, strict=True)
                ],
            )
            total += len(batch)
    return key, total


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--language", default="de")
    parser.add_argument("--embeddings", action="store_true")
    args = parser.parse_args()
    print(f"Documentos conferidos: {ingest(args.language)}.", flush=True)
    if args.embeddings:
        key, total = index_missing(args.language)
        print(f"Vetores novos: {total}. Modelo: {key}")


if __name__ == "__main__":
    main()
