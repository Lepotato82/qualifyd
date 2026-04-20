"""
Feedback & Recommendations Service — Phase 8.
Single Groq call generates: actionable feedback, interview questions, learning paths.
"""
import asyncio
import json
import re

from config import groq_chat


_FEEDBACK_SYSTEM = """You are a professional career development advisor and technical recruiter.

You are given:
1. A job title (the role being applied for)
2. A list of skill gaps the candidate has for this role

Your task: generate a structured JSON response with exactly these fields:

{
  "feedback": "<2-3 sentences of concise, encouraging, actionable advice for the candidate on how to close their gaps and strengthen their profile for this role>",
  "interview_questions": ["<question>", "<question>", "<question>", "<question>", "<question>"],
  "learning_paths": ["<recommendation>", "<recommendation>", "<recommendation>", "<recommendation>"],
  "gap_roadmap": [
    {"gap": "<gap name>", "action": "<1-2 sentences starting with 'To hit 90%+,' — concrete next step to close this specific gap>"},
    ...one entry per gap provided...
  ],
  "resume_suggestions": [
    {"gap": "<gap name>", "phrase": "<a specific bullet point the candidate could add to their resume to better signal this skill — start with an action verb, be concrete, max 2 lines>"},
    ...one entry per gap provided...
  ]
}

RULES:
- feedback: honest but encouraging, specific to the gaps, tells them what to do (not just what is missing)
- interview_questions: mix of behavioral + technical questions that specifically probe the identified gaps
- learning_paths: specific resources — course names, certifications, project ideas — each in one sentence
- gap_roadmap: one entry per gap, action must be concrete and specific (name a course, project, or tool), start with "To hit 90%+,"
- resume_suggestions: one entry per gap — a concrete resume bullet point they could write to better signal the skill. Write it as if it IS their bullet point (not as advice). Start with an action verb.
- If gaps list is empty, return gap_roadmap as [] and resume_suggestions as []
- No markdown, no explanation outside the JSON object"""

_FEEDBACK_USER = """JOB TITLE: {jd_title}

SKILL GAPS TO ADDRESS:
{gaps_block}

Generate the JSON response."""


async def generate_all_feedback(
    gaps: list[str],
    jd_title: str | None = None,
) -> dict:
    """
    Single Groq call that returns feedback, interview_questions, and learning_paths.
    """
    role = jd_title or "this role"

    if not gaps:
        gaps_block = "No significant gaps — candidate is a strong match."
    else:
        gaps_block = "\n".join(f"- {g}" for g in gaps)

    user_msg = _FEEDBACK_USER.format(jd_title=role, gaps_block=gaps_block)

    loop = asyncio.get_event_loop()
    try:
        raw = await loop.run_in_executor(
            None,
            lambda: groq_chat(
                messages=[
                    {"role": "system", "content": _FEEDBACK_SYSTEM},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.4,
                max_tokens=1400,
            ),
        )
        raw = raw.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        parsed = json.loads(raw)
        raw_roadmap = parsed.get("gap_roadmap", [])
        gap_roadmap = [
            {"gap": str(item.get("gap", "")), "action": str(item.get("action", ""))}
            for item in raw_roadmap
            if isinstance(item, dict) and item.get("gap") and item.get("action")
        ]
        raw_suggestions = parsed.get("resume_suggestions", [])
        resume_suggestions = [
            {"gap": str(item.get("gap", "")), "phrase": str(item.get("phrase", ""))}
            for item in raw_suggestions
            if isinstance(item, dict) and item.get("gap") and item.get("phrase")
        ]
        return {
            "feedback": str(parsed.get("feedback", "")),
            "interview_questions": [str(q) for q in parsed.get("interview_questions", [])],
            "learning_paths": [str(p) for p in parsed.get("learning_paths", [])],
            "gap_roadmap": gap_roadmap,
            "resume_suggestions": resume_suggestions,
        }
    except Exception as e:
        print(f"[feedback] Groq call failed: {e}")
        return {
            "feedback": "Unable to generate feedback at this time — check backend connection.",
            "interview_questions": [],
            "learning_paths": [],
            "gap_roadmap": [],
            "resume_suggestions": [],
        }
