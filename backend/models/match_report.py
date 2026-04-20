from pydantic import BaseModel
from .skill_profile import SkillProfile


class RequirementMatch(BaseModel):
    """Per-requirement breakdown record — powers the Score Breakdown tab."""
    requirement: str            # original JD requirement text
    matched_skill: str | None   # best candidate skill name (None if gap)
    match_score: float          # raw cosine similarity (0.0–1.0)
    category: str               # 'core' | 'transferable' | 'gap'
    score_contribution: float   # how much this req added to overall_score


class MatchReport(BaseModel):
    candidate_id: str
    candidate_name: str | None
    jd_id: str
    jd_title: str | None
    overall_score: float  # 0.0 – 1.0
    github_enriched: bool = False
    core_strengths: list[SkillProfile] = []
    transferable_skills: list[SkillProfile] = []
    critical_gaps: list[str] = []
    requirement_matches: list[RequirementMatch] = []  # per-requirement audit trail
    feedback: str | None = None
    interview_questions: list[str] = []
    learning_paths: list[str] = []


class JobDescription(BaseModel):
    id: str
    title: str | None = None
    raw_text: str
    requirements: list[str] = []
    expanded_requirements: list[str] = []  # synonym-expanded versions for embedding
