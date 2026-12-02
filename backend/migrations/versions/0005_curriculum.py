"""Registra a curadoria sem substituir os tópicos existentes."""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE app.linguistic_sources (
            code text PRIMARY KEY,
            metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object')
        );
        CREATE TABLE app.topic_details (
            language_code text NOT NULL,
            topic_id uuid NOT NULL,
            source_code text NOT NULL REFERENCES app.linguistic_sources ON DELETE RESTRICT,
            competency_code text NOT NULL REFERENCES app.competencies ON DELETE RESTRICT,
            pilot_band text NOT NULL CHECK (pilot_band IN ('A1', 'A2')),
            editorial_status text NOT NULL CHECK (editorial_status = 'pending_review'),
            version text NOT NULL,
            section text NOT NULL,
            section_url text NOT NULL CHECK (section_url LIKE 'https://%'),
            category text NOT NULL,
            objective text NOT NULL,
            examples text NOT NULL,
            rule text NOT NULL,
            PRIMARY KEY (language_code, topic_id),
            FOREIGN KEY (language_code, topic_id) REFERENCES app.topics (language_code, id)
                ON DELETE RESTRICT
        );
        GRANT SELECT ON app.linguistic_sources, app.topic_details TO linguahub_app;
    """)


def downgrade() -> None:
    op.execute("DROP TABLE app.topic_details, app.linguistic_sources")
