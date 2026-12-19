from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "trustmark-ai-engine"
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class QrFinding(BaseModel):
    data: str
    symbol_type: str


class CertificateAnalysisResponse(BaseModel):
    filename: str
    file_hash_sha256: str
    perceptual_hash: Optional[str] = None
    ocr_text_preview: str = ""
    qr_codes: List[QrFinding] = Field(default_factory=list)
    tamper_score: float = Field(0.0, ge=0.0, le=1.0)
    status: str = "pending_implementation"


class ProductAnalysisResponse(BaseModel):
    filename: str
    file_hash_sha256: str
    similarity_score: float = Field(0.0, ge=0.0, le=1.0)
    feature_count: int = 0
    status: str = "pending_implementation"
