from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, create_engine
from sqlalchemy.engine import Engine


class DatabaseSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DB_")

    host: str = "database"
    port: int = 5432
    name: str = "linguahub"
    user: str
    password: SecretStr

    def url(self) -> URL:
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.user,
            password=self.password.get_secret_value(),
            host=self.host,
            port=self.port,
            database=self.name,
            query={"connect_timeout": "2"},
        )


class AuthDatabaseSettings(DatabaseSettings):
    model_config = SettingsConfigDict(env_prefix="AUTH_DB_")


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    return create_engine(DatabaseSettings().url(), pool_pre_ping=True, hide_parameters=True)


@lru_cache(maxsize=1)
def get_auth_engine() -> Engine:
    return create_engine(AuthDatabaseSettings().url(), pool_pre_ping=True, hide_parameters=True)
