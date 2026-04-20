from datetime import datetime
from pydantic import BaseModel, Field
import uuid

from .skill_profile import SkillProfile


class Candidate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str | None = None  # None when anonymized
    raw_text: str
    file_name: str
    skill_profile: list[SkillProfile] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)


class CandidateResponse(BaseModel):
    """Lightweight candidate representation for list views."""
    id: str
    name: str | None
    file_name: str
    skill_count: int
    top_skills: list[str]
    overall_depth: float  # average depth score
    created_at: datetime
