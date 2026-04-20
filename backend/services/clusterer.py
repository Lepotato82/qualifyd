"""
Domain Clustering Service — builds the hierarchical skill tree for Explore Mode.
Groups extracted skills by category (domain) and skill name (subdomain).
No extra LLM calls needed — uses categories already assigned during Phase 3 extraction.
"""
import json
from collections import defaultdict
from pydantic import BaseModel

from db.sqlite import get_session, CandidateRow

# ── Domain color map (mirrors frontend CATEGORY_COLORS) ──────────────────────
DOMAIN_COLORS: dict[str, str] = {
    "Backend":       "#00d4ff",
    "Frontend":      "#a78bfa",
    "Data/AI":       "#f59e0b",
    "DevOps":        "#22c55e",
    "Cloud":         "#38bdf8",
    "Security":      "#ef4444",
    "Leadership":    "#fb923c",
    "Management":    "#fb923c",
    "Database":      "#34d399",
    "Mobile":        "#e879f9",
    "Domain":        "#94a3b8",
    "Language":      "#c084fc",
    "Certification": "#fbbf24",
    "Other":         "#64748b",
}

# ── Model ─────────────────────────────────────────────────────────────────────

class TreeNode(BaseModel):
    name: str
    candidate_count: int = 0
    avg_depth: float = 0.0
    candidate_ids: list[str] = []
    color: str = "#64748b"
    children: list["TreeNode"] = []


TreeNode.model_rebuild()


# ── Clustering logic ──────────────────────────────────────────────────────────

async def build_skill_tree(candidate_ids: list[str] | None = None) -> TreeNode:
    """
    Build a two-level skill tree from all candidates in the database:
      Root → Domain (category) → Subdomain (individual skill)

    If candidate_ids is provided, restrict to those candidates only.
    """
    session = get_session()
    try:
        query = session.query(CandidateRow)
        if candidate_ids:
            query = query.filter(CandidateRow.id.in_(candidate_ids))
        rows = query.all()
    finally:
        session.close()

    if not rows:
        return TreeNode(name="All Candidates", candidate_count=0)

    # ── Parse skill profiles ──────────────────────────────────────────────────
    # domain_data[category] = list of (candidate_id, skill_name, depth_score)
    domain_data: dict[str, list[tuple[str, str, float]]] = defaultdict(list)
    all_candidate_ids: list[str] = []

    for row in rows:
        try:
            profile = json.loads(row.skill_profile_json or "[]")
        except Exception:
            profile = []

        if not isinstance(profile, list) or not profile:
            continue

        all_candidate_ids.append(row.id)
        for skill in profile:
            if not isinstance(skill, dict):
                continue
            category = skill.get("category", "Other")
            skill_name = skill.get("skill", "")
            depth = float(skill.get("depth_score", 0.5))
            if skill_name:
                domain_data[category].append((row.id, skill_name, depth))

    if not domain_data:
        return TreeNode(
            name="All Candidates",
            candidate_count=len(rows),
            candidate_ids=[r.id for r in rows],
        )

    # ── Build domain nodes ────────────────────────────────────────────────────
    domain_nodes: list[TreeNode] = []

    for category, entries in sorted(domain_data.items()):
        domain_candidate_ids = list({cid for cid, _, _ in entries})
        domain_avg_depth = sum(d for _, _, d in entries) / len(entries)

        # Group by skill name → subdomain nodes
        skill_data: dict[str, list[tuple[str, float]]] = defaultdict(list)
        for cid, skill_name, depth in entries:
            skill_data[skill_name].append((cid, depth))

        # Take top 10 skills by candidate count (then by avg depth as tiebreak)
        subdomain_nodes: list[TreeNode] = []
        ranked_skills = sorted(
            skill_data.items(),
            key=lambda kv: (-len({cid for cid, _ in kv[1]}), -sum(d for _, d in kv[1]) / len(kv[1])),
        )[:10]

        for skill_name, skill_entries in ranked_skills:
            skill_candidate_ids = list({cid for cid, _ in skill_entries})
            skill_avg_depth = sum(d for _, d in skill_entries) / len(skill_entries)
            subdomain_nodes.append(TreeNode(
                name=skill_name,
                candidate_count=len(skill_candidate_ids),
                avg_depth=round(skill_avg_depth, 3),
                candidate_ids=skill_candidate_ids,
                color=DOMAIN_COLORS.get(category, DOMAIN_COLORS["Other"]),
            ))

        domain_nodes.append(TreeNode(
            name=category,
            candidate_count=len(domain_candidate_ids),
            avg_depth=round(domain_avg_depth, 3),
            candidate_ids=domain_candidate_ids,
            color=DOMAIN_COLORS.get(category, DOMAIN_COLORS["Other"]),
            children=subdomain_nodes,
        ))

    # Sort domain nodes by candidate_count descending
    domain_nodes.sort(key=lambda n: -n.candidate_count)

    total_candidates = len({r.id for r in rows if r.id in all_candidate_ids})
    overall_depths = [d for entries in domain_data.values() for _, _, d in entries]
    overall_avg = sum(overall_depths) / len(overall_depths) if overall_depths else 0.0

    return TreeNode(
        name="All Candidates",
        candidate_count=total_candidates,
        avg_depth=round(overall_avg, 3),
        candidate_ids=all_candidate_ids,
        color="#00d4ff",
        children=domain_nodes,
    )
