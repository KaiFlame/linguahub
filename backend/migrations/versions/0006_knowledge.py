"""Armazena trechos versionados e vetores por identidade de modelo."""

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE app.knowledge_documents (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            language_code text NOT NULL,
            topic_id uuid NOT NULL,
            source_code text NOT NULL REFERENCES app.linguistic_sources ON DELETE RESTRICT,
            version text NOT NULL,
            title text NOT NULL,
            section text NOT NULL,
            section_url text NOT NULL CHECK (section_url LIKE 'https://%'),
            attribution jsonb NOT NULL CHECK (jsonb_typeof(attribution) = 'object'),
            checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
            ingested_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            UNIQUE (language_code, topic_id, version),
            FOREIGN KEY (language_code, topic_id) REFERENCES app.topics (language_code, id)
                ON DELETE RESTRICT
        );
        CREATE TABLE app.knowledge_chunks (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            document_id uuid NOT NULL REFERENCES app.knowledge_documents ON DELETE RESTRICT,
            position integer NOT NULL CHECK (position > 0),
            body text NOT NULL CHECK (char_length(body) BETWEEN 20 AND 2500),
            checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
            UNIQUE (document_id, position),
            UNIQUE (document_id, checksum)
        );
        CREATE TABLE app.knowledge_embeddings (
            chunk_id uuid NOT NULL REFERENCES app.knowledge_chunks ON DELETE RESTRICT,
            model_key text NOT NULL,
            dimensions integer NOT NULL CHECK (dimensions BETWEEN 1 AND 4096),
            embedding extensions.vector NOT NULL,
            CHECK (extensions.vector_dims(embedding) = dimensions),
            PRIMARY KEY (model_key, chunk_id)
        );
        GRANT SELECT ON app.knowledge_documents, app.knowledge_chunks,
            app.knowledge_embeddings TO linguahub_app;
    """)


def downgrade() -> None:
    op.execute("DROP TABLE app.knowledge_embeddings, app.knowledge_chunks, app.knowledge_documents")
