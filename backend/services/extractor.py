"""
Skill Extraction Engine — Phase 3.

Extracts explicit and latent skills from resume text using Groq Llama 70B.
Scores experience depth using NLP cues, then embeds each skill and stores
vectors in ChromaDB for later semantic retrieval.
"""
import json
import re
import time
import asyncio
from functools import lru_cache

from models.skill_profile import SkillProfile
from services.embeddings import embed, embed_batch
from db.chroma import get_skills_collection
from config import groq_chat

# ── Prompts ───────────────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """You are an expert technical recruiter and skill analyst.
Given a chunk of resume text, extract ALL skills — both explicitly stated and latently implied.

EXPLICIT skills: directly mentioned keywords ("Python", "AWS", "React", "PMP certification").
LATENT skills: inferred from project/task descriptions without being named directly.
  Example: "built a real-time payment processing system on AWS" →
    latent skills: distributed systems, event-driven architecture, fault tolerance, PCI-DSS awareness.

For EACH skill return a JSON object with exactly these fields:
{
  "skill": "skill name (concise, e.g. 'Python', 'Distributed Systems', 'Team Leadership')",
  "category": "one of: Backend | Frontend | Data/AI | DevOps | Cloud | Mobile | Security | Leadership | Management | Domain | Database | Language | Certification | Other",
  "depth_score": <float 0.0-1.0 — see scale below>,
  "depth_reasoning": "1-sentence explanation: the specific phrase that triggered this depth and why (max 80 chars) e.g. 'Led team → advanced; architected = 0.75'",
  "evidence_quote": "exact phrase from the text supporting this skill (max 120 chars)",
  "is_latent": <true if inferred, false if explicitly stated>
}

DEPTH SCORE SCALE (be precise — this is critical):
  0.10–0.20 → "familiar with", "exposure to", "basic knowledge of", "learning"
  0.30–0.45 → "used", "worked with", "experience with", "knowledge of"
  0.50–0.65 → "proficient in", "built with", "developed using", "implemented"
  0.70–0.80 → "strong expertise", "led projects using", "designed systems with", "architected"
  0.85–0.95 → "led teams building", "principal/staff engineer", "7+ years", "expert"
  0.96–1.00 → "10+ years", "industry-recognized expert", "authored/open-sourced major projects"

VERIFIED PROJECT EVIDENCE:
  If the text contains a [GitHub README — owner/repo] or [GitHub Profile — username] section,
  treat it as independently verified project documentation. Skills confirmed in that section
  may be scored 0.05–0.15 higher than resume text alone would suggest, because the candidate
  demonstrably built and published the work.

RULES:
- Return ONLY a valid JSON array. No markdown, no explanation, no ```json fences.
- Extract 5–25 skills per chunk. Quality > quantity.
- If the text is too generic or not resume content, return [].
- Trim evidence_quote to the most relevant part only.
"""

_USER_TEMPLATE = """Resume chunk:
---
{text}
---
Extract all skills as a JSON array:"""


# ── Core extraction ───────────────────────────────────────────────────────────

def _call_groq(text: str, label: str = "") -> list[dict]:
    """Call Groq LLM and parse the JSON array response. Retries on 429 rate limits."""
    prompt = _USER_TEMPLATE.format(text=text[:4000])  # stay within token budget
    tag = f"[{label}] " if label else ""

    for attempt in range(4):
        print(f"{tag}[groq] Sending chunk ({len(text)} chars)… attempt {attempt + 1}/4")
        try:
            raw = groq_chat(
                messages=[
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": prompt},
                ],
                model="meta-llama/llama-4-scout-17b-16e-instruct",
                temperature=0.1,
                max_tokens=2048,
            )
        except Exception as e:
            error_str = str(e)
            if "429" in error_str and attempt < 3:
                # Parse "Please try again in X.XXs" from the error message
                wait_match = re.search(r"try again in (\d+\.?\d*)s", error_str)
                wait = float(wait_match.group(1)) + 1.5 if wait_match else (2 ** attempt * 4)
                print(f"{tag}[groq] Rate limited — waiting {wait:.1f}s before retry…")
                time.sleep(wait)
                continue
            print(f"{tag}[groq] Call failed: {e}")
            return []

        # Strip markdown fences if model adds them despite instructions
        raw = raw.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)

        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                print(f"{tag}[groq] OK — got {len(parsed)} raw skills")
                return parsed
        except json.JSONDecodeError:
            # Try to salvage partial JSON — find the array bounds
            match = re.search(r"\[.*\]", raw, re.DOTALL)
            if match:
                try:
                    salvaged = json.loads(match.group())
                    print(f"{tag}[groq] Salvaged partial JSON — {len(salvaged)} skills")
                    return salvaged
                except Exception:
                    pass
        print(f"{tag}[groq] Could not parse JSON response")
        return []

    print(f"{tag}[groq] All retries exhausted, giving up on this chunk")
    return []


def _validate_skill(raw: dict) -> SkillProfile | None:
    """Validate and coerce a raw dict into a SkillProfile. Returns None if invalid."""
    try:
        skill = str(raw.get("skill", "")).strip()
        category = str(raw.get("category", "Other")).strip()
        depth = float(raw.get("depth_score", 0.5))
        evidence = str(raw.get("evidence_quote", "")).strip()[:200]
        is_latent = bool(raw.get("is_latent", False))

        if not skill or not evidence:
            return None
        depth = max(0.0, min(1.0, depth))
        depth_reasoning = str(raw.get("depth_reasoning", "")).strip()[:120]

        return SkillProfile(
            skill=skill,
            category=category,
            depth_score=round(depth, 3),
            depth_reasoning=depth_reasoning,
            evidence_quote=evidence,
            is_latent=is_latent,
        )
    except Exception:
        return None


def _deduplicate(skills: list[SkillProfile]) -> list[SkillProfile]:
    """
    Merge duplicate skills (same name, case-insensitive).
    Keep the entry with the higher depth_score and prefer explicit over latent.
    """
    seen: dict[str, SkillProfile] = {}
    for s in skills:
        key = s.skill.lower()
        if key not in seen:
            seen[key] = s
        else:
            existing = seen[key]
            # Keep higher depth score; if tied, prefer explicit
            if s.depth_score > existing.depth_score or (
                s.depth_score == existing.depth_score and not s.is_latent
            ):
                seen[key] = s
    return list(seen.values())


# ── ChromaDB storage ──────────────────────────────────────────────────────────

def _store_in_chroma(candidate_id: str, skills: list[SkillProfile]) -> list[SkillProfile]:
    """
    Generate embeddings for each skill and upsert into ChromaDB.
    Embeds: "{skill} {category} — {evidence_quote}" for rich semantic context.
    Returns skills with the embedding field populated.
    """
    if not skills:
        return skills

    collection = get_skills_collection()

    # Build embedding texts
    texts = [
        f"{s.skill} ({s.category}) — {s.evidence_quote}"
        for s in skills
    ]
    vectors = embed_batch(texts)

    ids = [f"{candidate_id}_{i}" for i in range(len(skills))]
    metadatas = [
        {
            "candidate_id": candidate_id,
            "skill": s.skill,
            "category": s.category,
            "depth_score": s.depth_score,
            "is_latent": str(s.is_latent),
        }
        for s in skills
    ]

    # Upsert (safe to call multiple times)
    try:
        collection.upsert(
            ids=ids,
            embeddings=vectors,
            documents=[s.evidence_quote for s in skills],
            metadatas=metadatas,
        )
    except Exception as e:
        print(f"[extractor] ChromaDB upsert failed: {e}")

    # Attach embeddings to skill objects
    return [
        s.model_copy(update={"embedding": vectors[i]})
        for i, s in enumerate(skills)
    ]


# ── Public API ────────────────────────────────────────────────────────────────

async def extract_skills(raw_text: str, candidate_id: str) -> list[SkillProfile]:
    """
    Extract explicit and latent skills from resume text.
    Processes text in section chunks, deduplicates, embeds, and stores in ChromaDB.
    """
    from services.parser import chunk_by_sections

    short_id = candidate_id[:8]
    chunks = chunk_by_sections(raw_text)
    if not chunks:
        chunks = [raw_text[:4000]]

    print(f"[extractor:{short_id}] Starting extraction — {len(chunks)} chunk(s)")

    # Process chunks sequentially to respect Groq TPM rate limits
    all_raw: list[dict] = []
    loop = asyncio.get_event_loop()
    for i, chunk in enumerate(chunks):
        print(f"[extractor:{short_id}] Chunk {i + 1}/{len(chunks)}…")
        result = await loop.run_in_executor(None, _call_groq, chunk, f"extractor:{short_id}")
        if isinstance(result, list):
            all_raw.extend(result)
        # Small pause between chunks to avoid TPM bursts
        if i < len(chunks) - 1:
            await asyncio.sleep(0.8)

    # Validate and deduplicate
    skills = [s for raw in all_raw if (s := _validate_skill(raw)) is not None]
    before_dedup = len(skills)
    skills = _deduplicate(skills)
    print(f"[extractor:{short_id}] {before_dedup} raw → {len(skills)} after dedup")

    # Sort by depth_score descending
    skills.sort(key=lambda s: s.depth_score, reverse=True)

    # Embed and store in ChromaDB
    print(f"[extractor:{short_id}] Embedding {len(skills)} skills → ChromaDB…")
    skills = _store_in_chroma(candidate_id, skills)
    print(f"[extractor:{short_id}] Done. Top skills: {[s.skill for s in skills[:5]]}")

    return skills


def get_candidate_skills_from_chroma(candidate_id: str) -> list[dict]:
    """Retrieve all skill metadata for a candidate from ChromaDB."""
    collection = get_skills_collection()
    try:
        results = collection.get(
            where={"candidate_id": candidate_id},
            include=["metadatas", "documents", "embeddings"],
        )
        skills = []
        for i, meta in enumerate(results["metadatas"] or []):
            skills.append({
                **meta,
                "evidence_quote": (results["documents"] or [])[i] if results["documents"] else "",
                "embedding": (results["embeddings"] or [])[i] if results["embeddings"] else None,
            })
        return skills
    except Exception as e:
        print(f"[extractor] ChromaDB get failed: {e}")
        return []
