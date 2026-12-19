import os


class Settings:
    host: str = os.getenv("HOST", "0.0.0.0")
    port: int = int(os.getenv("PORT", "8000"))
    allowed_origins: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5000"
        ).split(",")
        if origin.strip()
    ]
    tesseract_cmd: str = os.getenv("TESSERACT_CMD", "").strip()


settings = Settings()
