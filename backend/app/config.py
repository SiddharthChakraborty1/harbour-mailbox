from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str
    jwt_expire_minutes: int = 480
    cookie_secure: bool = False
    openai_api_key: SecretStr | None = None
    openai_model: str = "gpt-6-luna"

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str) -> str:
        # Neon and Render hand out "postgresql://..." URLs. SQLAlchemy reads
        # that as "use psycopg2", which we don't install, so point it at
        # psycopg 3 here instead of relying on everyone editing the prefix.
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url


settings = Settings()
