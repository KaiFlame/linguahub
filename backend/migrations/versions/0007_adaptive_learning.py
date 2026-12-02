"""Persiste preferências, memória, recomendações e tentativas por estudante."""

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

TABLES = ("learning_preferences", "topic_memory", "recommendations", "exercise_attempts")


def upgrade() -> None:
    op.execute("""
        CREATE TABLE app.learning_preferences (
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            enabled boolean NOT NULL,
            focus text NOT NULL CHECK (focus IN ('balanced', 'review', 'practice')),
            interests text NOT NULL CHECK (char_length(interests) <= 240),
            updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            PRIMARY KEY (owner_id, language_code),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT
        );
        CREATE TABLE app.topic_memory (
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            topic_id uuid NOT NULL,
            origin text NOT NULL CHECK (origin IN ('system', 'student', 'excluded')),
            state text CHECK (state IN (
                'insufficient', 'learning', 'difficulty', 'consolidating', 'consistent'
            )),
            evidence jsonb,
            updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            CHECK (
                (origin = 'system' AND state IS NOT NULL AND jsonb_typeof(evidence) = 'object'
                    AND evidence IS NOT NULL)
                OR (origin = 'student' AND state IS NOT NULL AND evidence IS NULL)
                OR (origin = 'excluded' AND state IS NULL AND evidence IS NULL)
            ),
            PRIMARY KEY (owner_id, language_code, topic_id),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT,
            FOREIGN KEY (language_code, topic_id) REFERENCES app.topics (language_code, id)
                ON DELETE RESTRICT
        );
        CREATE TABLE app.recommendations (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            topic_id uuid NOT NULL,
            kind text NOT NULL CHECK (kind IN ('practice', 'review', 'study')),
            status text NOT NULL DEFAULT 'proposed'
                CHECK (status IN ('proposed', 'accepted', 'ignored', 'completed', 'superseded')),
            signature text NOT NULL CHECK (length(signature) = 64),
            reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 350),
            evidence jsonb NOT NULL CHECK (jsonb_typeof(evidence) = 'object'),
            created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            UNIQUE (owner_id, language_code, signature),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT,
            FOREIGN KEY (language_code, topic_id) REFERENCES app.topics (language_code, id)
                ON DELETE RESTRICT
        );
        CREATE TABLE app.exercise_attempts (
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            event_id uuid NOT NULL,
            topic_id uuid NOT NULL,
            exercise_code text NOT NULL CHECK (char_length(exercise_code) BETWEEN 1 AND 80),
            choice smallint NOT NULL CHECK (choice BETWEEN 0 AND 3),
            correct boolean NOT NULL,
            answered_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            PRIMARY KEY (owner_id, event_id),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT,
            FOREIGN KEY (language_code, topic_id) REFERENCES app.topics (language_code, id)
                ON DELETE RESTRICT
        );
        CREATE INDEX exercise_attempts_recent
            ON app.exercise_attempts (owner_id, language_code, answered_at DESC);
        CREATE INDEX recommendations_recent
            ON app.recommendations (owner_id, language_code, created_at DESC);
    """)
    for table in TABLES:
        op.execute(f"ALTER TABLE app.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"""
            CREATE POLICY owner_scope ON app.{table} TO linguahub_app
            USING (owner_id = (SELECT app.current_student()))
            WITH CHECK (owner_id = (SELECT app.current_student()))
        """)
        op.execute(f"GRANT SELECT, INSERT ON app.{table} TO linguahub_app")
    op.execute("""
        GRANT UPDATE (enabled, focus, interests, updated_at) ON app.learning_preferences
            TO linguahub_app;
        GRANT UPDATE (origin, state, evidence, updated_at) ON app.topic_memory TO linguahub_app;
        GRANT UPDATE (status) ON app.recommendations TO linguahub_app;
    """)


def downgrade() -> None:
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM app.learning_preferences)
               OR EXISTS (SELECT FROM app.topic_memory)
               OR EXISTS (SELECT FROM app.recommendations)
               OR EXISTS (SELECT FROM app.exercise_attempts)
            THEN
                RAISE EXCEPTION 'Downgrade bloqueado com registros de aprendizagem adaptativa';
            END IF;
        END $$;
        DROP TABLE app.exercise_attempts, app.recommendations, app.topic_memory,
                   app.learning_preferences;
    """)
