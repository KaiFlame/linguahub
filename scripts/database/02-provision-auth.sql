\set ON_ERROR_STOP on
\getenv auth_password AUTH_DB_PASSWORD

BEGIN;
SELECT pg_advisory_xact_lock(39712002);
SET LOCAL password_encryption = 'scram-sha-256';

SELECT format(
    'CREATE ROLE linguahub_auth LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE '
    'NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', :'auth_password'
)
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'linguahub_auth')
\gexec

GRANT CONNECT ON DATABASE linguahub TO linguahub_auth;
GRANT USAGE ON SCHEMA app TO linguahub_auth;
COMMIT;
