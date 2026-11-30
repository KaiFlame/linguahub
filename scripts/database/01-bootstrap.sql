\set ON_ERROR_STOP on
\getenv app_password APP_DB_PASSWORD
\getenv migration_password MIGRATION_DB_PASSWORD

BEGIN;
SET LOCAL password_encryption = 'scram-sha-256';

CREATE ROLE linguahub_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';
CREATE ROLE linguahub_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD :'migration_password';

REVOKE ALL ON DATABASE linguahub FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
-- Contas de serviço também não devem entrar nos bancos de manutenção.
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
REVOKE CONNECT ON DATABASE template1 FROM PUBLIC;
GRANT CONNECT ON DATABASE linguahub TO linguahub_app, linguahub_migrator;

CREATE SCHEMA extensions;
CREATE EXTENSION vector WITH SCHEMA extensions;
CREATE SCHEMA app AUTHORIZATION linguahub_migrator;
GRANT USAGE ON SCHEMA app TO linguahub_app;
GRANT USAGE ON SCHEMA extensions TO linguahub_app, linguahub_migrator;

ALTER ROLE linguahub_app IN DATABASE linguahub SET search_path TO app, extensions;
ALTER ROLE linguahub_migrator IN DATABASE linguahub SET search_path TO app, extensions;
COMMIT;
