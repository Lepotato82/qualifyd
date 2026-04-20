import json
import uuid

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from models.match_report import MatchReport, JobDescription
from models.candidate import Candidate
from models.skill_profile import SkillProfile
from services.matcher import rank_candidates_for_jd, match_candidate_to_jd
from db.sqlite import get_session, CandidateRow, JobDescriptionRow, MatchReportRow, UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/match", tags=["match"])


# ── Request / Response models ─────────────────────────────────────────────────

class MatchJDRequest(BaseModel):
    jd_text: str
    jd_title: str | None = None
    candidate_ids: list[str] | None = None  # None = match all candidates
    discovery_mode: bool = False


class MatchCandidateRequest(BaseModel):
    candidate_id: str
    jd_texts: list[str]
    discovery_mode: bool = False


# ── Helpers ───────────────────────────────────────────────────────────────────

def _load_candidate(row: CandidateRow) -> Candidate:
    try:
        skills_raw = json.loads(row.skill_profile_json or "[]")
        if isinstance(skills_raw, list):
            skills = [SkillProfile(**s) for s in skills_raw if isinstance(s, dict)]
        else:
            skills = []
    except Exception:
        skills = []
    return Candidate(
        id=row.id,
        name=row.name,
        raw_text=row.raw_text,
        file_name=row.file_name,
        skill_profile=skills,
    )


# ── POST /match ───────────────────────────────────────────────────────────────

@router.post("", response_model=list[MatchReport])
async def match_jd_to_candidates(
    req: MatchJDRequest,
    current_user: UserRow = Depends(get_current_user),
):
    """
    Match a JD against one or all candidates. Returns ranked MatchReport list.
    """
    session = get_session()
    try:
        jd_id = str(uuid.uuid4())
        jd = JobDescription(id=jd_id, title=req.jd_title, raw_text=req.jd_text)

        # Load candidates (scoped to current user)
        query = session.query(CandidateRow).filter(CandidateRow.owner_id == current_user.id)
        if req.candidate_ids:
            query = query.filter(CandidateRow.id.in_(req.candidate_ids))
        rows = query.all()
        if not rows:
            raise HTTPException(status_code=404, detail="No candidates found")

        # Filter to only candidates with extracted skills
        candidates = [_load_candidate(r) for r in rows]
        with_skills = [c for c in candidates if c.skill_profile]
        if not with_skills:
            raise HTTPException(
                status_code=422,
                detail="No candidates have extracted skills yet — run extraction first.",
            )

        print(f"[match] POST /match — {len(with_skills)} candidate(s), JD: {req.jd_title!r}")

        reports = await rank_candidates_for_jd(with_skills, jd, discovery_mode=req.discovery_mode)

        # Only 422 if JD requirement parsing itself failed (0 requirements extracted).
        # A 0.0 score with requirements present is a legitimate "no match" result.
        if reports and all(len(r.requirement_matches) == 0 and r.overall_score == 0.0 for r in reports):
            raise HTTPException(
                status_code=422,
                detail="JD requirement parsing failed — Groq may be rate-limited. Wait 60s and re-run.",
            )

        # Stamp github_enriched flag from the candidate rows
        github_flags = {
            r.id: bool(r.github_enriched)
            for r in rows
        }
        reports = [
            r.model_copy(update={"github_enriched": github_flags.get(r.candidate_id, False)})
            for r in reports
        ]

        # Persist JD + reports
        jd_row = JobDescriptionRow(
            id=jd_id,
            title=req.jd_title,
            raw_text=req.jd_text,
            requirements_json=json.dumps(list(jd.requirements)),
        )
        session.add(jd_row)
        for report in reports:
            session.add(MatchReportRow(
                candidate_id=report.candidate_id,
                jd_id=jd_id,
                overall_score=report.overall_score,
                report_json=report.model_dump_json(),
                owner_id=current_user.id,
            ))
        session.commit()

        return reports
    finally:
        session.close()


# ── POST /match/candidate ─────────────────────────────────────────────────────

@router.post("/candidate", response_model=list[MatchReport])
async def match_candidate_to_multiple_jds(
    req: MatchCandidateRequest,
    current_user: UserRow = Depends(get_current_user),
):
    """
    Match a single candidate against multiple JDs (find best-fit role).
    """
    session = get_session()
    try:
        row = session.get(CandidateRow, req.candidate_id)
        if not row or row.owner_id != current_user.id:
            raise HTTPException(status_code=404, detail="Candidate not found")

        candidate = _load_candidate(row)
        if not candidate.skill_profile:
            raise HTTPException(
                status_code=422,
                detail="Candidate has no extracted skills — run extraction first.",
            )

        print(f"[match] POST /match/candidate — {candidate.name}, {len(req.jd_texts)} JD(s)")

        reports = []
        for i, jd_text in enumerate(req.jd_texts):
            # Derive a short title from the first meaningful line of the JD text
            first_line = next((ln.strip() for ln in jd_text.splitlines() if ln.strip()), None)
            jd_title = first_line[:80] if first_line else f"Role {i + 1}"

            jd = JobDescription(id=str(uuid.uuid4()), title=jd_title, raw_text=jd_text)

            # rank_candidates_for_jd handles JD requirement parsing + query expansion,
            # which match_candidate_to_jd alone skips when requirements=[].
            ranked = await rank_candidates_for_jd([candidate], jd, discovery_mode=req.discovery_mode)
            reports.append(ranked[0])

        ranked = sorted(reports, key=lambda r: r.overall_score, reverse=True)

        if ranked and all(len(r.requirement_matches) == 0 and r.overall_score == 0.0 for r in ranked):
            raise HTTPException(
                status_code=422,
                detail="JD requirement parsing failed — Groq may be rate-limited. Wait 60s and re-run.",
            )

        enriched = bool(row.github_enriched)
        ranked = [r.model_copy(update={"github_enriched": enriched}) for r in ranked]

        return ranked
    finally:
        session.close()
