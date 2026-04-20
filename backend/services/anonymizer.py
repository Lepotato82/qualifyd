"""
Anonymization Service — Phase 6.
Uses local Ollama Llama 3.2 so sensitive resume data never leaves the machine.
"""
import asyncio
from config import ollama_chat

_ANON_PROMPT = """You are a privacy compliance engine. Rewrite the resume text below with all personally identifiable information (PII) removed or replaced.

REPLACEMENT RULES — apply every one:
- Candidate's full name → [CANDIDATE]
- Any email address → [CONTACT]
- Any phone number → [CONTACT]
- University / college / school names → "Tier-1 University", "Tier-2 University", or "Tier-3 University" (judge tier by global prestige; MIT/Stanford/IIT/Cambridge/Oxford = Tier-1)
- Specific company / employer names → generic label: "Tech Company", "Startup", "Enterprise Corp", "Agency", "Consulting Firm", etc.
- City, state, country of residence or nationality hints → [LOCATION]
- Gender pronouns referring to the candidate (he/she/his/her) → "they/their" or "the candidate"
- Club, society, or organization names that reveal demographic identity (e.g., "Women in Tech Society", "LGBTQ+ Alliance", "South Asian Students Association", "Black Engineers Club") → [ORGANIZATION]
- Any explicit nationality, ethnicity, or religion reference related to the candidate → [DEMOGRAPHIC]
- LinkedIn / GitHub / personal website URLs that reveal identity → [PROFILE]

PRESERVE everything else exactly:
- Job titles, roles, seniority levels
- Years of experience and employment durations
- All technical skills, frameworks, languages, tools, databases
- Project descriptions and achievements (remove company name but keep the work description intact)
- Certifications (keep certification name, remove issuing institution only if it is a university)
- GPA or academic scores (keep the score, replace institution name)
- Open-source project names that are not tied to the candidate's real name

Return ONLY the rewritten resume text. No explanation, no commentary, no markdown headers.

RESUME TEXT:
---
{text}
---"""


async def anonymize_resume(raw_text: str) -> str:
    """
    Strip PII from resume text using the local Ollama model.
    Sensitive data never leaves the machine.

    Raises RuntimeError if Ollama is unavailable.
    """
    prompt = _ANON_PROMPT.format(text=raw_text[:6000])  # cap to avoid context overflow
    loop = asyncio.get_event_loop()
    try:
        result = await loop.run_in_executor(None, ollama_chat, prompt)
        return result.strip() if result.strip() else raw_text
    except Exception as e:
        raise RuntimeError(f"Ollama unavailable — anonymization failed: {e}")
