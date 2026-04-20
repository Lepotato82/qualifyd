"""
Resolver Engine — Phase 7.
Answers natural-language capability queries against a candidate's skill profile.

Pipeline:
  1. Load candidate from SQLite (validate existence)
  2. Embed the query with sentence-transformers
  3. Query ChromaDB skill_embeddings filtered by candidate_id — top 8 relevant skills
  4. Call Groq to score capability and generate evidence/gaps
"""
import asyncio
import json
import re

from pydantic import BaseModel

from config import groq_chat
from db.sqlite import get_session, CandidateRow
from db.chroma import get_skills_collection
from services.embeddings import embed


class ResolverResult(BaseModel):
    capability: str
    score: int          # 0–100
    verdict: str        # "Strongly Supported" | "Partially Supported" | "Not Supported"
    evidence: list[str]
    gaps: list[str]


# ── Prompts ───────────────────────────────────────────────────────────────────

_RESOLVER_SYSTEM = """You are a technical hiring assessor. You are given:
1. A capability query (what the recruiter wants to know about the candidate)
2. A list of evidence snippets pulled from the candidate's resume skill analysis

Your job: assess whether the candidate supports the queried capability.

Return ONLY a valid JSON object with exactly these fields:
{
  "capability": "<short name for the capability, e.g. 'Senior Distributed Systems'>",
  "score": <integer 0-100>,
  "verdict": "<one of: 'Strongly Supported' | 'Partially Supported' | 'Not Supported'>",
  "evidence": ["<quote or paraphrase from resume supporting the capability>", ...],
  "gaps": ["<what is missing or insufficient to fully support the capability>", ...]
}

SCORING GUIDE:
  80–100 → "Strongly Supported"   — clear, deep, well-evidenced capability
  45–79  → "Partially Supported"  — some evidence but incomplete or shallow depth
  0–44   → "Not Supported"        — little or no evidence, or evidence is too weak

Keep evidence and gaps lists concise (2–5 items each).
No markdown, no explanation outside the JSON object."""

_RESOLVER_USER = """CAPABILITY QUERY: {query}

CANDIDATE EVIDENCE (retrieved from resume skill analysis):
{evidence_block}

Assess the capability and return the JSON object."""


# ── Core function ─────────────────────────────────────────────────────────────

async def resolve_capability(candidate_id: str, query: str) -> ResolverResult:
    """
    Answer a natural-language capability query against a candidate's skill profile.
    Retrieves relevant evidence from ChromaDB, then uses Groq to score and explain.
    """
    # 1. Validate candidate exists
    session = get_session()
    try:
        row = session.get(CandidateRow, candidate_id)
        if not row:
            return ResolverResult(
                capability=query,
                score=0,
                verdict="Not Supported",
                evidence=[],
                gaps=["Candidate not found"],
            )
    finally:
        session.close()

    # 2. Embed the query
    loop = asyncio.get_event_loop()
    query_vec = await loop.run_in_executor(None, embed, query)

    # 3. Retrieve top-8 most relevant skills from ChromaDB for this candidate
    collection = get_skills_collection()
    try:
        results = collection.query(
            query_embeddings=[query_vec],
            n_results=8,
            where={"candidate_id": candidate_id},
            include=["documents", "metadatas", "distances"],
        )
        docs = results.get("documents", [[]])[0]   # evidence quotes (stored as document text)
        metas = results.get("metadatas", [[]])[0]  # skill name, category, depth_score
        dists = results.get("distances", [[]])[0]  # cosine distances (0 = identical)
    except Exception as e:
        print(f"[resolver] ChromaDB query failed: {e}")
        docs, metas, dists = [], [], []

    if not docs:
        return ResolverResult(
            capability=query,
            score=0,
            verdict="Not Supported",
            evidence=[],
            gaps=["No skill data found — run skill extraction first"],
        )

    # 4. Build evidence block for the Groq prompt
    evidence_lines = []
    for doc, meta, dist in zip(docs, metas, dists):
        skill = meta.get("skill", "Unknown")
        category = meta.get("category", "")
        depth = float(meta.get("depth_score", 0))
        relevance = round(1.0 - float(dist), 3)  # convert distance → similarity
        evidence_lines.append(
            f"- [{skill} | {category} | depth {depth:.0%} | relevance {relevance:.0%}] {doc}"
        )
    evidence_block = "\n".join(evidence_lines)

    # 5. Call Groq to score the capability
    user_msg = _RESOLVER_USER.format(query=query, evidence_block=evidence_block)
    try:
        raw = await loop.run_in_executor(
            None,
            lambda: groq_chat(
                messages=[
                    {"role": "system", "content": _RESOLVER_SYSTEM},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.1,
                max_tokens=512,
            ),
        )
        raw = raw.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        parsed = json.loads(raw)

        return ResolverResult(
            capability=str(parsed.get("capability", query)),
            score=max(0, min(100, int(parsed.get("score", 0)))),
            verdict=str(parsed.get("verdict", "Not Supported")),
            evidence=[str(e) for e in parsed.get("evidence", [])],
            gaps=[str(g) for g in parsed.get("gaps", [])],
        )
    except Exception as e:
        print(f"[resolver] Groq scoring failed: {e}")
        return ResolverResult(
            capability=query,
            score=0,
            verdict="Not Supported",
            evidence=[],
            gaps=["Resolver scoring failed — check Groq API key"],
        )
