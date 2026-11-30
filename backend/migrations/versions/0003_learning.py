"""Cria recursos de aprendizagem e políticas de proprietário."""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

TABLES = {
    "notes": """
        CREATE TABLE app.notes (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
            body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
            created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            UNIQUE (owner_id, language_code, id),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT
        )
    """,
    "errors": """
        CREATE TABLE app.errors (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            context text NOT NULL CHECK (char_length(btrim(context)) BETWEEN 1 AND 2000),
            incorrect_answer text NOT NULL
                CHECK (char_length(btrim(incorrect_answer)) BETWEEN 1 AND 1000),
            correction text NOT NULL CHECK (char_length(btrim(correction)) BETWEEN 1 AND 1000),
            source text NOT NULL CHECK (char_length(btrim(source)) BETWEEN 1 AND 80),
            classification text NOT NULL
                CHECK (classification IN ('grammar', 'vocabulary', 'spelling', 'other')),
            occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            CHECK (btrim(incorrect_answer) <> btrim(correction)),
            UNIQUE (owner_id, language_code, id),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT
        )
    """,
    "error_topics": """
        CREATE TABLE app.error_topics (
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            error_id uuid NOT NULL,
            topic_id uuid NOT NULL,
            PRIMARY KEY (owner_id, language_code, error_id, topic_id),
            FOREIGN KEY (owner_id, language_code, error_id)
                REFERENCES app.errors (owner_id, language_code, id) ON DELETE RESTRICT,
            FOREIGN KEY (language_code, topic_id)
                REFERENCES app.topics (language_code, id) ON DELETE RESTRICT
        )
    """,
    "decks": """
        CREATE TABLE app.decks (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
            created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            UNIQUE (owner_id, language_code, id),
            UNIQUE (owner_id, language_code, name),
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT
        )
    """,
    "flashcards": """
        CREATE TABLE app.flashcards (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            deck_id uuid NOT NULL,
            error_id uuid,
            note_id uuid,
            front text NOT NULL CHECK (char_length(btrim(front)) BETWEEN 1 AND 1000),
            back text NOT NULL CHECK (char_length(btrim(back)) BETWEEN 1 AND 1000),
            context text CHECK (char_length(btrim(context)) BETWEEN 1 AND 2000),
            card_type text NOT NULL DEFAULT 'text' CHECK (card_type = 'text'),
            origin text GENERATED ALWAYS AS (
                CASE WHEN error_id IS NOT NULL THEN 'error'
                     WHEN note_id IS NOT NULL THEN 'note' ELSE 'manual' END
            ) STORED,
            created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            next_review_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            interval_days integer NOT NULL DEFAULT 0 CHECK (interval_days BETWEEN 0 AND 90),
            CHECK (num_nonnulls(error_id, note_id) <= 1),
            CHECK (next_review_at >= created_at),
            UNIQUE (owner_id, language_code, id),
            FOREIGN KEY (owner_id, language_code, deck_id)
                REFERENCES app.decks (owner_id, language_code, id) ON DELETE RESTRICT,
            FOREIGN KEY (owner_id, language_code, error_id)
                REFERENCES app.errors (owner_id, language_code, id) ON DELETE RESTRICT,
            FOREIGN KEY (owner_id, language_code, note_id)
                REFERENCES app.notes (owner_id, language_code, id) ON DELETE RESTRICT
        )
    """,
    "reviews": """
        CREATE TABLE app.reviews (
            owner_id uuid NOT NULL,
            event_id uuid NOT NULL,
            language_code text NOT NULL,
            flashcard_id uuid NOT NULL,
            rating text NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
            reviewed_at timestamptz NOT NULL,
            interval_days integer NOT NULL CHECK (interval_days BETWEEN 1 AND 90),
            next_review_at timestamptz NOT NULL CHECK (next_review_at > reviewed_at),
            PRIMARY KEY (owner_id, event_id),
            FOREIGN KEY (owner_id, language_code, flashcard_id)
                REFERENCES app.flashcards (owner_id, language_code, id) ON DELETE RESTRICT
        )
    """,
    "study_sessions": """
        CREATE TABLE app.study_sessions (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            owner_id uuid NOT NULL,
            language_code text NOT NULL,
            source text NOT NULL CHECK (char_length(btrim(source)) BETWEEN 1 AND 80),
            activity text NOT NULL CHECK (char_length(btrim(activity)) BETWEEN 1 AND 200),
            duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 720),
            studied_at timestamptz NOT NULL,
            FOREIGN KEY (owner_id, language_code) REFERENCES app.user_languages ON DELETE RESTRICT
        )
    """,
}

INDEXES = (
    ("notes_owner_created_idx", "notes (owner_id, created_at DESC, id)"),
    ("errors_owner_language_date_idx", "errors (owner_id, language_code, occurred_at DESC, id)"),
    ("flashcards_owner_due_idx", "flashcards (owner_id, language_code, next_review_at, id)"),
    (
        "flashcards_note_idx",
        "flashcards (owner_id, language_code, note_id) WHERE note_id IS NOT NULL",
    ),
    ("reviews_owner_language_date_idx", "reviews (owner_id, language_code, reviewed_at DESC)"),
    ("study_sessions_owner_date_idx", "study_sessions (owner_id, language_code, studied_at DESC)"),
)


def upgrade() -> None:
    for table, definition in TABLES.items():
        op.execute(definition)
        op.execute(f"ALTER TABLE app.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"""
            CREATE POLICY owner_scope ON app.{table} TO linguahub_app
            USING (owner_id = (SELECT app.current_student()))
            WITH CHECK (owner_id = (SELECT app.current_student()))
        """)
        op.execute(f"GRANT SELECT, INSERT ON app.{table} TO linguahub_app")
    op.execute("GRANT UPDATE (title, body), DELETE ON app.notes TO linguahub_app")
    op.execute("GRANT UPDATE (next_review_at, interval_days) ON app.flashcards TO linguahub_app")
    for name, target in INDEXES:
        op.execute(f"CREATE INDEX {name} ON app.{target}")


def downgrade() -> None:
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM app.notes) OR EXISTS (SELECT FROM app.errors)
                OR EXISTS (SELECT FROM app.decks) OR EXISTS (SELECT FROM app.study_sessions) THEN
                RAISE EXCEPTION 'Downgrade bloqueado em banco com dados de aprendizagem';
            END IF;
        END $$
    """)
    for table in reversed(TABLES):
        op.execute(f"DROP TABLE app.{table}")
