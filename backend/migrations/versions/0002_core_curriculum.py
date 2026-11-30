"""Cria identidade, sessões revogáveis e catálogo curricular inicial."""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

LEVELS = "('A1', 'A2', 'B1', 'B2', 'C1', 'C2')"
TABLES = (
    """
    CREATE TABLE app.users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email text NOT NULL UNIQUE CHECK (char_length(email) BETWEEN 3 AND 254),
        password_hash text NOT NULL CHECK (password_hash LIKE '$argon2id$%'),
        created_at timestamptz NOT NULL DEFAULT statement_timestamp()
    )
    """,
    """
    CREATE TABLE app.auth_sessions (
        digest text PRIMARY KEY CHECK (digest ~ '^[0-9a-f]{64}$'),
        owner_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
        expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
        revoked_at timestamptz CHECK (revoked_at >= created_at)
    )
    """,
    """
    CREATE TABLE app.auth_attempts (
        bucket text PRIMARY KEY CHECK (bucket ~ '^[0-9a-f]{64}$'),
        attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 30),
        resets_at timestamptz NOT NULL
    )
    """,
    """
    CREATE TABLE app.languages (
        code text PRIMARY KEY CHECK (code ~ '^[a-z]{2,3}$'),
        name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80)
    )
    """,
    f"""
    CREATE TABLE app.user_languages (
        owner_id uuid NOT NULL REFERENCES app.users ON DELETE RESTRICT,
        language_code text NOT NULL REFERENCES app.languages ON DELETE RESTRICT,
        initial_level text NOT NULL CHECK (initial_level IN {LEVELS}),
        goal text NOT NULL CHECK (char_length(btrim(goal)) BETWEEN 1 AND 500),
        enrolled_at timestamptz NOT NULL DEFAULT statement_timestamp(),
        PRIMARY KEY (owner_id, language_code)
    )
    """,
    f"""
    CREATE TABLE app.topics (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        language_code text NOT NULL REFERENCES app.languages ON DELETE RESTRICT,
        slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
        illustrative boolean NOT NULL DEFAULT true,
        reference_level text CHECK (reference_level IN {LEVELS}),
        CHECK (NOT illustrative OR reference_level IS NULL),
        UNIQUE (language_code, slug),
        UNIQUE (language_code, id)
    )
    """,
    """
    CREATE TABLE app.topic_prerequisites (
        language_code text NOT NULL,
        topic_id uuid NOT NULL,
        prerequisite_id uuid NOT NULL,
        PRIMARY KEY (language_code, topic_id, prerequisite_id),
        FOREIGN KEY (language_code, topic_id) REFERENCES app.topics (language_code, id)
            ON DELETE RESTRICT,
        FOREIGN KEY (language_code, prerequisite_id) REFERENCES app.topics (language_code, id)
            ON DELETE RESTRICT,
        CHECK (topic_id <> prerequisite_id)
    )
    """,
)

FUNCTIONS = {
    "create_account(text, text)": """
        CREATE FUNCTION app.create_account(address text, encoded_password text) RETURNS uuid
        LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            INSERT INTO app.users (email, password_hash)
            VALUES (address, encoded_password)
            ON CONFLICT (email) DO NOTHING
            RETURNING id
        $$
    """,
    "credentials_for(text)": """
        CREATE FUNCTION app.credentials_for(address text)
        RETURNS TABLE (id uuid, password_hash text)
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            SELECT u.id, u.password_hash FROM app.users u WHERE u.email = address
        $$
    """,
    "issue_session(uuid, text, text)": """
        CREATE FUNCTION app.issue_session(student uuid, session_digest text, verified_hash text)
        RETURNS timestamptz
        LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            INSERT INTO app.auth_sessions (owner_id, digest, expires_at)
            SELECT id, session_digest, statement_timestamp() + interval '8 hours'
            FROM app.users WHERE id = student AND password_hash = verified_hash
            RETURNING expires_at
        $$
    """,
    "current_student()": """
        CREATE FUNCTION app.current_student() RETURNS uuid
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            SELECT owner_id FROM app.auth_sessions
            WHERE digest = current_setting('linguahub.session_digest', true)
              AND revoked_at IS NULL AND expires_at > statement_timestamp()
        $$
    """,
    "active_profile()": """
        CREATE FUNCTION app.active_profile()
        RETURNS TABLE (id uuid, email text, created_at timestamptz)
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            SELECT u.id, u.email, u.created_at FROM app.users u
            WHERE u.id = app.current_student()
        $$
    """,
    "revoke_session()": """
        CREATE FUNCTION app.revoke_session() RETURNS void
        LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            UPDATE app.auth_sessions SET revoked_at = statement_timestamp()
            WHERE digest = current_setting('linguahub.session_digest', true)
              AND revoked_at IS NULL AND expires_at > statement_timestamp()
        $$
    """,
    "take_auth_slot(text, integer)": """
        CREATE FUNCTION app.take_auth_slot(rate_bucket text, slot_limit integer) RETURNS boolean
        LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
            WITH accepted AS (
                INSERT INTO app.auth_attempts AS a (bucket, attempts, resets_at)
                VALUES (rate_bucket, 1, statement_timestamp() + interval '5 minutes')
                ON CONFLICT (bucket) DO UPDATE
                SET attempts = CASE WHEN a.resets_at <= statement_timestamp()
                                   THEN 1 ELSE a.attempts + 1 END,
                    resets_at = CASE WHEN a.resets_at <= statement_timestamp()
                                   THEN statement_timestamp() + interval '5 minutes'
                                   ELSE a.resets_at END
                WHERE a.resets_at <= statement_timestamp() OR a.attempts < slot_limit
                RETURNING 1
            )
            SELECT EXISTS (SELECT FROM accepted)
        $$
    """,
}


def upgrade() -> None:
    for statement in TABLES:
        op.execute(statement)
    op.execute("CREATE INDEX auth_sessions_owner_idx ON app.auth_sessions (owner_id)")
    for signature, definition in FUNCTIONS.items():
        op.execute(definition)
        op.execute(f"REVOKE ALL ON FUNCTION app.{signature} FROM PUBLIC")
        role = (
            "linguahub_app"
            if signature in {"current_student()", "active_profile()", "revoke_session()"}
            else "linguahub_auth"
        )
        op.execute(f"GRANT EXECUTE ON FUNCTION app.{signature} TO {role}")

    op.execute("ALTER TABLE app.user_languages ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY owner_scope ON app.user_languages TO linguahub_app
        USING (owner_id = (SELECT app.current_student()))
        WITH CHECK (owner_id = (SELECT app.current_student()))
    """)
    op.execute("GRANT SELECT, INSERT ON app.user_languages TO linguahub_app")
    op.execute(
        "GRANT SELECT ON app.languages, app.topics, app.topic_prerequisites TO linguahub_app"
    )

    op.execute("INSERT INTO app.languages (code, name) VALUES ('de', 'Alemão')")
    op.execute("""
        INSERT INTO app.topics (id, language_code, slug, title) VALUES
            ('00000000-0000-4000-8000-000000000001', 'de',
             'artigos-definidos', 'Artigos definidos'),
            ('00000000-0000-4000-8000-000000000002', 'de', 'mit-dativo', 'Uso de mit com dativo')
    """)
    op.execute("""
        INSERT INTO app.topic_prerequisites (language_code, topic_id, prerequisite_id)
        VALUES ('de', '00000000-0000-4000-8000-000000000002',
                '00000000-0000-4000-8000-000000000001')
    """)


def downgrade() -> None:
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM app.users) THEN
                RAISE EXCEPTION 'Downgrade bloqueado em banco com contas';
            END IF;
        END $$
    """)
    op.execute("DROP TABLE app.topic_prerequisites, app.topics, app.user_languages, app.languages")
    for signature in reversed(FUNCTIONS):
        op.execute(f"DROP FUNCTION app.{signature}")
    op.execute("DROP TABLE app.auth_attempts, app.auth_sessions, app.users")
