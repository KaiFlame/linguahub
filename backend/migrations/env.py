from logging import basicConfig

from alembic import context
from sqlalchemy import create_engine, pool

from app.database import DatabaseSettings

basicConfig(level="INFO", format="%(levelname)s %(name)s %(message)s")

if context.is_offline_mode():
    context.configure(
        dialect_name="postgresql",
        version_table_schema="app",
        literal_binds=True,
    )
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = create_engine(
        DatabaseSettings().url(),
        poolclass=pool.NullPool,
        hide_parameters=True,
    )
    try:
        with engine.connect() as connection:
            context.configure(connection=connection, version_table_schema="app")
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()
