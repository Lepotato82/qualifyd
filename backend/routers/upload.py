import json
import uuid

from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from pydantic import BaseModel

from services.parser import parse_resume
from db.sqlite import get_session, CandidateRow, UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/upload", tags=["upload"])


# ── Response models ───────────────────────────────────────────────────────────

class UploadResponse(BaseModel):
    candidate_id: str
    file_name: str
    name: str | None
    word_count: int
    char_count: int
    sections: list[str]
    message: str


class CandidateSummary(BaseModel):
    candidate_id: str
    name: str | None
    file_name: str
    word_count: int
    char_count: int
    sections: list[str]
    skill_count: int
    is_anonymized: bool
    created_at: str


# ── Upload endpoint ───────────────────────────────────────────────────────────

@router.post("", response_model=list[UploadResponse])
async def upload_resumes(
    files: list[UploadFile] = File(...),
    current_user: UserRow = Depends(get_current_user),
):
    """
    Accept one or more resume files (PDF/DOCX), parse them, and store in SQLite.
    Batch upload supported. Returns structured metadata per file.
    """
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    results = []
    session = get_session()

    try:
        for file in files:
            if not file.filename:
                raise HTTPException(status_code=400, detail="A file has no name")

            content = await file.read()
            if len(content) == 0:
                raise HTTPException(status_code=400, detail=f"{file.filename} is empty")

            try:
                parsed = parse_resume(content, file.filename)
            except ValueError as e:
                raise HTTPException(status_code=415, detail=str(e))

            candidate_id = str(uuid.uuid4())
            row = CandidateRow(
                id=candidate_id,
                name=parsed.name,
                raw_text=parsed.raw_text,
                file_name=file.filename,
                owner_id=current_user.id,
                skill_profile_json=json.dumps({
                    "sections": parsed.sections,
                    "chunks": parsed.chunks,
                    "word_count": parsed.word_count,
                }),
            )
            session.add(row)

            results.append(UploadResponse(
                candidate_id=candidate_id,
                file_name=file.filename,
                name=parsed.name,
                word_count=parsed.word_count,
                char_count=parsed.char_count,
                sections=parsed.sections,
                message="Parsed and stored. Call POST /extract to run skill extraction.",
            ))

        session.commit()
    except HTTPException:
        session.rollback()
        raise
    except Exception as e:
        session.rollback()
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")
    finally:
        session.close()

    return results


# ── List candidates ───────────────────────────────────────────────────────────

@router.get("/candidates", response_model=list[CandidateSummary])
async def list_candidates(current_user: UserRow = Depends(get_current_user)):
    """Return candidates belonging to the current user."""
    session = get_session()
    try:
        rows = (
            session.query(CandidateRow)
            .filter(CandidateRow.owner_id == current_user.id)
            .order_by(CandidateRow.created_at.desc())
            .all()
        )
        results = []
        for row in rows:
            meta = {}
            try:
                raw = json.loads(row.skill_profile_json or "{}")
                # After Phase 3, skill_profile_json is a list; before it's a dict
                if isinstance(raw, dict):
                    meta = raw
                elif isinstance(raw, list):
                    meta = {"skill_count_actual": len(raw)}
            except Exception:
                pass

            results.append(CandidateSummary(
                candidate_id=row.id,
                name=row.name,
                file_name=row.file_name,
                word_count=meta.get("word_count", 0),
                char_count=len(row.raw_text),
                sections=meta.get("sections", []),
                skill_count=len(meta) if isinstance(meta, list) else meta.get("skill_count_actual", 0),
                is_anonymized=bool(row.is_anonymized),
                created_at=row.created_at.isoformat() if row.created_at else "",
            ))
        return results
    finally:
        session.close()


# ── Delete candidate ──────────────────────────────────────────────────────────

@router.delete("/candidates/{candidate_id}")
async def delete_candidate(
    candidate_id: str,
    current_user: UserRow = Depends(get_current_user),
):
    """Remove a candidate from the system."""
    session = get_session()
    try:
        row = session.get(CandidateRow, candidate_id)
        if not row or row.owner_id != current_user.id:
            raise HTTPException(status_code=404, detail="Candidate not found")
        session.delete(row)
        session.commit()
        return {"message": f"Candidate {candidate_id} deleted"}
    finally:
        session.close()
