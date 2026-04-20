import json
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from services.clusterer import build_skill_tree, TreeNode
from db.sqlite import get_session, CandidateRow, UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/explore", tags=["explore"])


# ── Shared response models ────────────────────────────────────────────────────

class CandidateSummary(BaseModel):
    candidate_id: str
    name: str | None
    depth_score: float    # depth for the queried skill/domain
    top_skills: list[str]
    avg_depth: float      # overall average across all skills


class DomainResponse(BaseModel):
    domain: str
    candidate_count: int
    avg_depth: float
    color: str
    subdomains: list[TreeNode]


# ── Helpers ───────────────────────────────────────────────────────────────────

def _load_profiles(candidate_ids: list[str]) -> list[tuple[CandidateRow, list[dict]]]:
    """Load candidates + their skill profiles by ID."""
    session = get_session()
    try:
        rows = session.query(CandidateRow).filter(CandidateRow.id.in_(candidate_ids)).all()
        result = []
        for row in rows:
            try:
                profile = json.loads(row.skill_profile_json or "[]")
                if not isinstance(profile, list):
                    profile = []
            except Exception:
                profile = []
            result.append((row, profile))
        return result
    finally:
        session.close()


# ── GET /explore/tree ─────────────────────────────────────────────────────────

@router.get("/tree", response_model=TreeNode)
async def get_skill_tree(current_user: UserRow = Depends(get_current_user)):
    """
    Return the full hierarchical skill tree for D3.js visualization.
    Root → Domain (category) → Subdomain (skill name).
    """
    session = get_session()
    try:
        candidate_ids = [
            r.id for r in session.query(CandidateRow.id)
            .filter(CandidateRow.owner_id == current_user.id).all()
        ]
    finally:
        session.close()
    return await build_skill_tree(candidate_ids=candidate_ids or None)


# ── GET /explore/domain/{domain} ──────────────────────────────────────────────

@router.get("/domain/{domain}", response_model=DomainResponse)
async def get_domain(domain: str, current_user: UserRow = Depends(get_current_user)):
    """Return subdomain breakdown and metadata for a specific domain."""
    session = get_session()
    try:
        candidate_ids = [
            r.id for r in session.query(CandidateRow.id)
            .filter(CandidateRow.owner_id == current_user.id).all()
        ]
    finally:
        session.close()
    tree = await build_skill_tree(candidate_ids=candidate_ids or None)
    for node in tree.children:
        if node.name.lower() == domain.lower():
            return DomainResponse(
                domain=node.name,
                candidate_count=node.candidate_count,
                avg_depth=node.avg_depth,
                color=node.color,
                subdomains=node.children,
            )
    raise HTTPException(status_code=404, detail=f"Domain '{domain}' not found")


# ── GET /explore/domain/{domain}/candidates ───────────────────────────────────

@router.get("/domain/{domain}/candidates", response_model=list[CandidateSummary])
async def get_domain_candidates(domain: str, current_user: UserRow = Depends(get_current_user)):
    """Return all candidates who have skills in this domain, ranked by avg depth in that domain."""
    session = get_session()
    try:
        candidate_ids = [
            r.id for r in session.query(CandidateRow.id)
            .filter(CandidateRow.owner_id == current_user.id).all()
        ]
    finally:
        session.close()
    tree = await build_skill_tree(candidate_ids=candidate_ids or None)

    domain_node = next(
        (n for n in tree.children if n.name.lower() == domain.lower()), None
    )
    if not domain_node:
        raise HTTPException(status_code=404, detail=f"Domain '{domain}' not found")

    profiles = _load_profiles(domain_node.candidate_ids)
    summaries: list[CandidateSummary] = []

    for row, skills in profiles:
        if not skills:
            continue
        # Depth scores for skills in this domain
        domain_skills = [s for s in skills if s.get("category", "").lower() == domain.lower()]
        domain_depth = (
            sum(s.get("depth_score", 0.0) for s in domain_skills) / len(domain_skills)
            if domain_skills else 0.0
        )
        avg_depth = sum(s.get("depth_score", 0.0) for s in skills) / len(skills) if skills else 0.0
        top_skills = [s["skill"] for s in sorted(skills, key=lambda x: -x.get("depth_score", 0))[:3]]

        summaries.append(CandidateSummary(
            candidate_id=row.id,
            name=row.name,
            depth_score=round(domain_depth, 3),
            top_skills=top_skills,
            avg_depth=round(avg_depth, 3),
        ))

    return sorted(summaries, key=lambda s: -s.depth_score)


# ── GET /explore/candidates/{subdomain} ───────────────────────────────────────

@router.get("/candidates/{subdomain}", response_model=list[CandidateSummary])
async def get_candidates_by_subdomain(subdomain: str, current_user: UserRow = Depends(get_current_user)):
    """Return candidates ranked by depth score for a specific skill (subdomain)."""
    session = get_session()
    try:
        rows = session.query(CandidateRow).filter(CandidateRow.owner_id == current_user.id).all()
    finally:
        session.close()

    summaries: list[CandidateSummary] = []

    for row in rows:
        try:
            skills = json.loads(row.skill_profile_json or "[]")
            if not isinstance(skills, list):
                continue
        except Exception:
            continue

        # Find the specific skill
        matched = [s for s in skills if s.get("skill", "").lower() == subdomain.lower()]
        if not matched:
            continue

        skill_depth = max(s.get("depth_score", 0.0) for s in matched)
        avg_depth = sum(s.get("depth_score", 0.0) for s in skills) / len(skills) if skills else 0.0
        top_skills = [s["skill"] for s in sorted(skills, key=lambda x: -x.get("depth_score", 0))[:3]]

        summaries.append(CandidateSummary(
            candidate_id=row.id,
            name=row.name,
            depth_score=round(skill_depth, 3),
            top_skills=top_skills,
            avg_depth=round(avg_depth, 3),
        ))

    return sorted(summaries, key=lambda s: -s.depth_score)
