"""Complementa as operações do MVP, com idempotência por estudante."""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

GRANTS = (
    "UPDATE (goal, initial_level) ON app.user_languages",
    "UPDATE (classification) ON app.errors",
    "DELETE ON app.error_topics",
    "UPDATE (name), DELETE ON app.decks",
    "UPDATE (front, back, context, deck_id), DELETE ON app.flashcards",
)


def upgrade() -> None:
    op.execute("""
        CREATE TABLE app.competencies (
            code text PRIMARY KEY CHECK (code ~ '^[a-z]+$'),
            name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80)
        )
    """)
    op.execute("""
        INSERT INTO app.competencies (code, name) VALUES
            ('reading', 'Leitura'), ('writing', 'Escrita'),
            ('listening', 'Compreensão oral'), ('speaking', 'Produção oral'),
            ('interaction', 'Interação')
    """)
    op.execute("GRANT SELECT ON app.competencies TO linguahub_app")
    op.execute("""
        ALTER TABLE app.study_sessions ADD COLUMN kind text NOT NULL DEFAULT 'unspecified'
        CHECK (kind IN ('internal', 'external', 'unspecified'))
    """)
    op.execute("""
        CREATE TABLE app.idempotent_requests (
            owner_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
            operation text NOT NULL CHECK (operation IN (
                'enrollment', 'note', 'error', 'deck', 'flashcard', 'study_session'
            )),
            request_key uuid NOT NULL,
            fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
            resource_ref text CHECK (char_length(resource_ref) BETWEEN 2 AND 36),
            PRIMARY KEY (owner_id, operation, request_key)
        )
    """)
    op.execute("ALTER TABLE app.idempotent_requests ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY owner_scope ON app.idempotent_requests TO linguahub_app
        USING (owner_id = (SELECT app.current_student()))
        WITH CHECK (owner_id = (SELECT app.current_student()))
    """)
    op.execute("""
        GRANT SELECT, INSERT, UPDATE (resource_ref) ON app.idempotent_requests TO linguahub_app
    """)
    for grant in GRANTS:
        op.execute(f"GRANT {grant} TO linguahub_app")
    op.execute("""
        CREATE INDEX flashcards_deck_created_idx
        ON app.flashcards (owner_id, language_code, deck_id, created_at DESC, id)
    """)
    op.execute("""
        CREATE INDEX reviews_flashcard_idx ON app.reviews (owner_id, language_code, flashcard_id)
    """)


def downgrade() -> None:
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM app.idempotent_requests)
                OR EXISTS (SELECT FROM app.study_sessions WHERE kind <> 'unspecified') THEN
                RAISE EXCEPTION 'Downgrade bloqueado: perda de idempotência ou origem de sessão';
            END IF;
        END $$
    """)
    for grant in GRANTS:
        op.execute(f"REVOKE {grant} FROM linguahub_app")
    op.execute("DROP INDEX app.reviews_flashcard_idx")
    op.execute("DROP INDEX app.flashcards_deck_created_idx")
    op.execute("ALTER TABLE app.study_sessions DROP COLUMN kind")
    op.execute("DROP TABLE app.idempotent_requests")
    op.execute("DROP TABLE app.competencies")
