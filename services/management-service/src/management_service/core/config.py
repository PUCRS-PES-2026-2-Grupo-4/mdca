from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_user: str = "user"
    postgres_password: str = "password"
    postgres_db: str = "mydb"

    # Quando definida (ex.: pelo docker-compose), tem precedência sobre as variáveis POSTGRES_*.
    database_url_env: str | None = Field(default=None, alias="DATABASE_URL")

    @property
    def database_url(self) -> str:
        if self.database_url_env:
            return self.database_url_env
        return (
            f"postgresql://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    app_host: str = "0.0.0.0"
    app_port: int = 8081
    log_level: str = "INFO"
    app_env: str = "development"

    # auth-service que autoriza escritas/consulta de auditoria e identifica o autor.
    # Sem /api/v1, como no financial-service e no docker-compose.
    auth_api_url: str = Field(default="http://auth-service:8082", alias="AUTH_API_URL")
    auth_timeout_seconds: float = 3.0


settings = Settings()
