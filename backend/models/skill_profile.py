from pydantic import BaseModel, Field


class SkillProfile(BaseModel):
    skill: str
    category: str  # e.g. "Backend", "Cloud", "Leadership", "Data/AI"
    depth_score: float = Field(ge=0.0, le=1.0)  # 0.0 – 1.0
    depth_reasoning: str = ""  # 1-sentence LLM explanation of why this depth_score was assigned
    evidence_quote: str
    is_latent: bool = False  # True if inferred, False if explicitly stated
    embedding: list[float] | None = None
