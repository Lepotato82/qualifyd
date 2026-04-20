"""
Feedback Router — Phase 8.
Endpoints: POST /feedback, POST /feedback/pdf
"""
from fastapi import APIRouter
from fastapi.responses import Response
from pydantic import BaseModel

from services.feedback import generate_all_feedback
from services.pdf_export import generate_match_report_pdf

router = APIRouter(prefix="/feedback", tags=["feedback"])


# ── Request / Response models ─────────────────────────────────────────────────

class FeedbackRequest(BaseModel):
    jd_title: str | None = None
    gaps: list[str]


class GapAction(BaseModel):
    gap: str
    action: str


class ResumeSuggestion(BaseModel):
    gap: str
    phrase: str


class FeedbackResponse(BaseModel):
    feedback: str
    interview_questions: list[str]
    learning_paths: list[str]
    gap_roadmap: list[GapAction] = []
    resume_suggestions: list[ResumeSuggestion] = []


class PDFExportRequest(BaseModel):
    candidate_name: str | None = None
    jd_title: str | None = None
    overall_score: float = 0.0
    core_strengths: list[dict] = []
    transferable_skills: list[dict] = []
    critical_gaps: list[str] = []
    feedback: str | None = None
    interview_questions: list[str] = []
    learning_paths: list[str] = []
    gap_roadmap: list[dict] = []


# ── POST /feedback ────────────────────────────────────────────────────────────

@router.post("", response_model=FeedbackResponse)
async def get_feedback(req: FeedbackRequest):
    """Generate AI feedback, interview questions, and learning paths for a candidate's gaps."""
    result = await generate_all_feedback(req.gaps, req.jd_title)
    return FeedbackResponse(**result)


# ── POST /feedback/pdf ────────────────────────────────────────────────────────

@router.post("/pdf")
async def export_pdf(req: PDFExportRequest):
    """Export a match report as a downloadable PDF."""
    pdf_bytes = generate_match_report_pdf(req.model_dump())
    name = (req.candidate_name or "candidate").replace(" ", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{name}_match_report.pdf"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )
