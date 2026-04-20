"""
Semantic Match Engine — Phase 5.

Pipeline:
  1. Extract JD requirements via Groq (concise skill/requirement strings)
  2. Expand requirements with LLM synonyms (query expansion) before embedding
  3. Embed expanded JD requirements with sentence-transformers
  4. Embed candidate skills (same model, normalized)
  5. Hybrid scoring: keyword exact-match override + cosine similarity
  6. Classify: Core Strengths (≥0.70 cosine AND depth≥0.48) · Transferable (≥0.48) · Gaps (<0.48)
  7. Overall score = 0.65 × requirement_coverage + 0.35 × avg_depth
"""
import json
import re
import asyncio
import numpy as np

from config import groq_chat
from models.match_report import MatchReport, JobDescription, RequirementMatch
from models.candidate import Candidate
from models.skill_profile import SkillProfile
from services.embeddings import embed_batch

# ── Thresholds ────────────────────────────────────────────────────────────────
CORE_THRESHOLD = 0.70                 # cosine similarity → "direct match"
TRANSFER_THRESHOLD = 0.48             # cosine similarity → "partial / transferable"
DISCOVERY_TRANSFER_THRESHOLD = 0.32   # lowered threshold used in Hidden Talent mode

# ── JD Requirement Extraction ─────────────────────────────────────────────────

_JD_SYSTEM = """You are a technical recruiter. Extract all required skills, qualifications, and experience requirements from the following Job Description.

Return ONLY a JSON array of short strings (max 6 words each).
Examples: "Python", "5+ years backend experience", "AWS certification", "team leadership", "REST API design"
No markdown, no explanation. Extract 5–20 requirements."""

_JD_USER = """Job Description:
---
{text}
---
Requirements JSON array:"""


# Section headings / boilerplate that should never be treated as requirements
_HEADING_RE = re.compile(
    r'^(requirements?|qualifications?|responsibilities|role|bonus|nice[- ]to[- ]have'
    r'|preferred|about|overview|description|we\s+are|you\s+will|what\s+you|must\s+have'
    r'|minimum|preferred|summary)[:\s]*$',
    re.IGNORECASE,
)


def _is_junk_requirement(text: str) -> bool:
    """Return True if the text looks like a section heading or boilerplate, not an actual requirement."""
    t = text.strip()
    # Too short or ends with just a colon → heading
    if len(t) < 8 or t.endswith(':'):
        return True
    # Matches a known heading pattern
    if _HEADING_RE.match(t):
        return True
    # Pure punctuation / numbers
    if re.match(r'^[\W\d\s]+$', t):
        return True
    return False


def _regex_fallback_requirements(jd_text: str) -> list[str]:
    """
    Lightweight fallback: extract requirements from JD text using regex.
    Catches bullet-point lists, 'Experience with X', 'Knowledge of X' patterns.
    Used when the Groq call fails or is rate-limited.
    """
    reqs: list[str] = []

    # Pattern 1: lines that ARE bullet points (-, *, •) — only strip the bullet marker
    for line in jd_text.splitlines():
        if not re.match(r'^\s*[\-\*•]', line):
            continue
        stripped = re.sub(r'^\s*[\-\*•]\s*', '', line).strip()
        if 8 < len(stripped) < 120 and not _is_junk_requirement(stripped):
            reqs.append(stripped)

    # Deduplicate, cap at 20
    seen: set[str] = set()
    final: list[str] = []
    for r in reqs:
        key = r.lower()
        if key not in seen:
            seen.add(key)
            final.append(r)

    print(f"[matcher] Regex fallback extracted {len(final[:20])} requirements")
    return final[:20]


def _parse_jd_requirements(jd_text: str) -> list[str]:
    """
    Use Groq to extract a clean list of requirements from JD text.
    Falls back to regex extraction if Groq is unavailable or rate-limited.
    """
    prompt = _JD_USER.format(text=jd_text[:4000])
    print(f"[matcher] Parsing JD requirements…")
    try:
        raw = groq_chat(
            messages=[
                {"role": "system", "content": _JD_SYSTEM},
                {"role": "user", "content": prompt},
            ],
            temperature=0.1,
            max_tokens=512,
        )
        raw = raw.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            reqs = [
                str(r).strip() for r in parsed
                if r and str(r).strip() and not _is_junk_requirement(str(r).strip())
            ]
            if reqs:
                print(f"[matcher] Extracted {len(reqs)} JD requirements via Groq")
                return reqs
    except Exception as e:
        print(f"[matcher] JD parsing failed: {e}")

    # Groq failed or returned empty — fall back to regex
    print(f"[matcher] Falling back to regex requirement extraction")
    return _regex_fallback_requirements(jd_text)


# ── Query Expansion ───────────────────────────────────────────────────────────

_EXPAND_BATCH_SYSTEM = """You are a technical skill synonym expert. Given a JSON array of skill/requirement phrases, return a JSON array of the same length where each element is the original phrase expanded with common aliases, abbreviations, and related terms.

Examples:
  "RAG pipelines" → "RAG pipelines, Retrieval-Augmented Generation, RAG, vector retrieval, LLM retrieval"
  "Kubernetes" → "Kubernetes, K8s, container orchestration, kubectl"
  "AWS" → "AWS, Amazon Web Services, cloud infrastructure, EC2, S3"
  "Vector Databases" → "Vector Databases, ChromaDB, Pinecone, Weaviate, Qdrant, vector store, embeddings store"

Keep each expanded string under 25 words. Return ONLY a valid JSON array of strings. No markdown, no explanation."""


def _expand_requirements_batch(requirements: list[str]) -> list[str]:
    """Batch-expand all JD requirements with synonyms in a single Groq call.

    The expanded strings are used for embedding only — original strings are
    preserved for display in gap labels.
    """
    if not requirements:
        return requirements
    try:
        raw = groq_chat(
            messages=[
                {"role": "system", "content": _EXPAND_BATCH_SYSTEM},
                {"role": "user", "content": json.dumps(requirements)},
            ],
            temperature=0.1,
            max_tokens=768,
        )
        raw = raw.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        expanded = json.loads(raw)
        if isinstance(expanded, list) and len(expanded) == len(requirements):
            result = [str(e).strip() or requirements[i] for i, e in enumerate(expanded)]
            print(f"[matcher] Query expansion done — {len(result)} requirements expanded")
            return result
    except Exception as e:
        print(f"[matcher] Query expansion failed (using originals): {e}")
    return requirements  # fallback: return originals unchanged


# ── Similarity ────────────────────────────────────────────────────────────────

def _cosine(a: list[float], b: list[float]) -> float:
    """Dot product of two normalized unit vectors = cosine similarity."""
    return float(np.dot(np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)))


def _keyword_boost(req: str, skill: SkillProfile) -> float:
    """Return a boosted score if the requirement and skill share significant tokens.

    Called per (requirement, skill) pair. Returns a score to take max() with
    cosine similarity — never lowers the cosine score.
      1.0  — direct token overlap between requirement and skill name
      0.75 — multi-token overlap between requirement and evidence quote
      0.0  — no strong keyword match (fall through to pure cosine)
    """
    req_tokens = set(re.findall(r'\b\w{3,}\b', req.lower()))
    skill_name_tokens = set(re.findall(r'\b\w{3,}\b', skill.skill.lower()))
    evidence_tokens = set(re.findall(r'\b\w{3,}\b', skill.evidence_quote.lower()))

    # Direct name overlap → strong match
    if req_tokens & skill_name_tokens:
        return 1.0
    # Multi-token evidence overlap → partial boost
    if len(req_tokens & evidence_tokens) >= 2:
        return 0.75
    return 0.0


# ── Core matching ─────────────────────────────────────────────────────────────

async def match_candidate_to_jd(
    candidate: Candidate, jd: JobDescription, discovery_mode: bool = False
) -> MatchReport:
    """
    Semantically match a candidate's skill profile against a JD.
    Returns a MatchReport with score, core strengths, transferable skills, and gaps.
    """
    short_id = candidate.id[:8]

    if not candidate.skill_profile:
        print(f"[matcher:{short_id}] No skills — score 0")
        return MatchReport(
            candidate_id=candidate.id,
            candidate_name=candidate.name,
            jd_id=jd.id,
            jd_title=jd.title,
            overall_score=0.0,
            critical_gaps=list(jd.requirements),
        )

    t_thresh = DISCOVERY_TRANSFER_THRESHOLD if discovery_mode else TRANSFER_THRESHOLD

    requirements = list(jd.requirements)
    if not requirements:
        return MatchReport(
            candidate_id=candidate.id,
            candidate_name=candidate.name,
            jd_id=jd.id,
            jd_title=jd.title,
            overall_score=0.0,
        )

    # Use pre-expanded requirements for embedding (synonym-rich vectors),
    # but keep original requirement strings for gap display labels.
    embed_texts_for_reqs = jd.expanded_requirements if jd.expanded_requirements else requirements

    # Embed expanded JD requirements + candidate skills in one batch
    loop = asyncio.get_event_loop()
    skill_texts = [
        f"{s.skill} ({s.category}) — {s.evidence_quote}"
        for s in candidate.skill_profile
    ]
    all_texts = embed_texts_for_reqs + skill_texts
    all_vectors = await loop.run_in_executor(None, embed_batch, all_texts)

    req_vectors = all_vectors[:len(requirements)]
    skill_vectors = all_vectors[len(requirements):]

    # For each JD requirement, find the best-matching candidate skill.
    # Hybrid scoring: take max(cosine_similarity, keyword_boost) per pair.
    core_strengths: list[SkillProfile] = []
    transferable_skills: list[SkillProfile] = []
    critical_gaps: list[str] = []
    requirement_matches: list[RequirementMatch] = []
    req_coverage = 0.0
    depth_sum = 0.0

    used_skills: set[str] = set()  # avoid putting same skill in both lists
    n_reqs = len(requirements)

    for ri, req_vec in enumerate(req_vectors):
        # Step 1: Cosine similarity for all candidate skills
        sims = [_cosine(req_vec, sv) for sv in skill_vectors]
        # Step 2: Keyword boost — bump score if direct token match exists
        orig_req = requirements[ri]
        for si, skill in enumerate(candidate.skill_profile):
            boost = _keyword_boost(orig_req, skill)
            if boost > 0.0:
                sims[si] = max(sims[si], boost)

        best_si = int(np.argmax(sims))
        best_sim = sims[best_si]
        best_skill = candidate.skill_profile[best_si]

        # Classify: cosine threshold determines category, depth_score is a
        # secondary qualifier — shallow knowledge (depth < 0.48) cannot be
        # Core Strength even if semantically similar.
        if best_sim >= CORE_THRESHOLD and best_skill.depth_score >= t_thresh:
            credit = 1.0
            category = "core"
            req_coverage += credit
            depth_sum += best_skill.depth_score
            if best_skill.skill not in used_skills:
                core_strengths.append(best_skill)
                used_skills.add(best_skill.skill)
        elif best_sim >= t_thresh and best_skill.depth_score >= 0.2:
            credit = 0.4
            category = "transferable"
            req_coverage += credit
            depth_sum += best_skill.depth_score * credit
            if best_skill.skill not in used_skills:
                transferable_skills.append(best_skill)
                used_skills.add(best_skill.skill)
        else:
            credit = 0.0
            category = "gap"
            critical_gaps.append(requirements[ri])

        requirement_matches.append(RequirementMatch(
            requirement=orig_req,
            matched_skill=best_skill.skill if category != "gap" else None,
            match_score=round(best_sim, 3),
            category=category,
            score_contribution=round(credit * 0.65 / n_reqs, 4),
        ))

    # Overall score
    coverage_score = req_coverage / len(requirements)
    n_matched = len(core_strengths) + len(transferable_skills)
    avg_depth = depth_sum / max(n_matched, 1)
    overall_score = round(min(1.0, coverage_score * 0.65 + avg_depth * 0.35), 3)

    print(
        f"[matcher:{short_id}] {candidate.name} → {overall_score:.1%} "
        f"({len(core_strengths)} core, {len(transferable_skills)} transfer, {len(critical_gaps)} gaps)"
    )

    return MatchReport(
        candidate_id=candidate.id,
        candidate_name=candidate.name,
        jd_id=jd.id,
        jd_title=jd.title,
        overall_score=overall_score,
        core_strengths=core_strengths[:10],
        transferable_skills=transferable_skills[:8],
        critical_gaps=critical_gaps[:12],
        requirement_matches=requirement_matches,
    )


async def rank_candidates_for_jd(
    candidates: list[Candidate], jd: JobDescription, discovery_mode: bool = False
) -> list[MatchReport]:
    """Rank all candidates against a single JD. Extracts and expands JD requirements once."""
    loop = asyncio.get_event_loop()

    # Parse JD requirements once, shared across all candidates
    if not jd.requirements:
        reqs = await loop.run_in_executor(None, _parse_jd_requirements, jd.raw_text)
        jd = jd.model_copy(update={"requirements": reqs})

    # Expand requirements with LLM synonyms for better embedding coverage
    if not jd.expanded_requirements and jd.requirements:
        expanded = await loop.run_in_executor(None, _expand_requirements_batch, list(jd.requirements))
        jd = jd.model_copy(update={"expanded_requirements": expanded})

    print(f"[matcher] Matching {len(candidates)} candidate(s) against JD: {jd.title!r}")
    reports = []
    for c in candidates:
        report = await match_candidate_to_jd(c, jd, discovery_mode=discovery_mode)
        reports.append(report)

    ranked = sorted(reports, key=lambda r: r.overall_score, reverse=True)
    print(f"[matcher] Done. Top score: {ranked[0].overall_score:.1%} ({ranked[0].candidate_name})")
    return ranked
