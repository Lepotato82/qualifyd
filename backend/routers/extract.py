import json

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from services.extractor import extract_skills, get_candidate_skills_from_chroma
from services.github_enricher import fetch_github_readmes
from models.skill_profile import SkillProfile
from db.sqlite import get_session, CandidateRow, UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/extract", tags=["extract"])


# ── Models ────────────────────────────────────────────────────────────────────

class ExtractRequest(BaseModel):
    candidate_id: str


class ExtractResponse(BaseModel):
    candidate_id: str
    name: str | None
    skill_count: int
    explicit_count: int
    latent_count: int
    top_skills: list[str]
    categories: list[str]
    message: str


class CandidateProfileResponse(BaseModel):
    candidate_id: str
    name: str | None
    file_name: str
    skill_profile: list[SkillProfile]
    explicit_count: int
    latent_count: int
    top_categories: list[str]


# ── POST /extract ─────────────────────────────────────────────────────────────

@router.post("", response_model=ExtractResponse)
async def extract_candidate_skills(
    req: ExtractRequest,
    current_user: UserRow = Depends(get_current_user),
):
    """
    Run skill extraction for a previously uploaded candidate.
    Uses Groq Llama 70B to extract explicit + latent skills with depth scoring.
    Stores embeddings in ChromaDB.
    """
    session = get_session()
    try:
        row = session.get(CandidateRow, req.candidate_id)
        if not row or row.owner_id != current_user.id:
            raise HTTPException(status_code=404, detail="Candidate not found")

        # Enrich resume text with any GitHub README content before extraction
        # Run in executor — fetch_github_readmes uses blocking urllib calls
        import asyncio
        loop = asyncio.get_event_loop()
        readme_context = await loop.run_in_executor(None, fetch_github_readmes, row.raw_text)
        enriched_text = (row.raw_text + "\n\n" + readme_context) if readme_context else row.raw_text

        skills = await extract_skills(enriched_text, req.candidate_id)

        # Persist skill profiles to SQLite (without embeddings to save space)
        skills_no_embed = [
            s.model_copy(update={"embedding": None}) for s in skills
        ]
        row.skill_profile_json = json.dumps([s.model_dump() for s in skills_no_embed])
        row.github_enriched = bool(readme_context)
        session.commit()

        explicit = [s for s in skills if not s.is_latent]
        latent = [s for s in skills if s.is_latent]
        categories = list(dict.fromkeys(s.category for s in skills))  # preserve order

        return ExtractResponse(
            candidate_id=req.candidate_id,
            name=row.name,
            skill_count=len(skills),
            explicit_count=len(explicit),
            latent_count=len(latent),
            top_skills=[s.skill for s in skills[:5]],
            categories=categories[:8],
            message=f"Extracted {len(skills)} skills ({len(explicit)} explicit, {len(latent)} latent)",
        )
    finally:
        session.close()


# ── GET /extract/{candidate_id} ───────────────────────────────────────────────

@router.get("/{candidate_id}", response_model=CandidateProfileResponse)
async def get_candidate_profile(
    candidate_id: str,
    current_user: UserRow = Depends(get_current_user),
):
    """Return the full skill profile for a candidate."""
    session = get_session()
    try:
        row = session.get(CandidateRow, candidate_id)
        if not row or row.owner_id != current_user.id:
            raise HTTPException(status_code=404, detail="Candidate not found")

        skills_raw = json.loads(row.skill_profile_json or "[]")
        # Handle both list format (Phase 3) and dict format (Phase 2 interim)
        if isinstance(skills_raw, dict):
            skills = []
        else:
            skills = [SkillProfile(**s) for s in skills_raw if isinstance(s, dict)]

        explicit = [s for s in skills if not s.is_latent]
        latent = [s for s in skills if s.is_latent]
        categories = list(dict.fromkeys(s.category for s in skills))

        return CandidateProfileResponse(
            candidate_id=candidate_id,
            name=row.name,
            file_name=row.file_name,
            skill_profile=skills,
            explicit_count=len(explicit),
            latent_count=len(latent),
            top_categories=categories[:6],
        )
    finally:
        session.close()


# ── POST /extract/batch ───────────────────────────────────────────────────────

class BatchExtractRequest(BaseModel):
    candidate_ids: list[str] | None = None  # None = extract all unprocessed


class BatchExtractResponse(BaseModel):
    processed: int
    failed: int
    results: list[ExtractResponse]


@router.post("/batch", response_model=BatchExtractResponse)
async def batch_extract(
    req: BatchExtractRequest,
    current_user: UserRow = Depends(get_current_user),
):
    """
    Run skill extraction for multiple candidates (or all unprocessed ones).
    """
    session = get_session()
    try:
        if req.candidate_ids:
            rows = [session.get(CandidateRow, cid) for cid in req.candidate_ids]
            rows = [r for r in rows if r is not None and r.owner_id == current_user.id]
        else:
            # All candidates whose skill_profile_json is a stub dict (not yet extracted)
            all_rows = session.query(CandidateRow).filter(CandidateRow.owner_id == current_user.id).all()
            rows = []
            for r in all_rows:
                try:
                    parsed = json.loads(r.skill_profile_json or "[]")
                    if isinstance(parsed, dict) or parsed == []:
                        rows.append(r)
                except Exception:
                    rows.append(r)
    finally:
        session.close()

    print(f"[batch_extract] Starting — {len(rows)} candidate(s) to process")
    results = []
    failed = 0
    for idx, row in enumerate(rows):
        name_tag = row.name or row.file_name or row.id[:8]
        print(f"[batch_extract] [{idx + 1}/{len(rows)}] Processing: {name_tag}")
        try:
            res = await extract_candidate_skills(ExtractRequest(candidate_id=row.id), current_user=current_user)
            results.append(res)
            print(f"[batch_extract] [{idx + 1}/{len(rows)}] ✓ {name_tag} — {res.skill_count} skills")
        except Exception as e:
            print(f"[batch_extract] [{idx + 1}/{len(rows)}] ✗ {name_tag} failed: {e}")
            failed += 1

    print(f"[batch_extract] Complete — {len(results)} succeeded, {failed} failed")
    return BatchExtractResponse(
        processed=len(results),
        failed=failed,
        results=results,
    )
