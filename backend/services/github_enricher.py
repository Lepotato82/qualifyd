"""
GitHub README Enricher — appends verified project context to resume text before extraction.

Handles two URL patterns found on resumes:
  1. github.com/username/repo  → fetch that repo's README directly
  2. github.com/username       → 3-step fallback:
       a) Profile README (username/username special repo)
       b) Top-2 most-recently-updated public repos
       c) Silent fail → score from PDF only

All HTTP calls use a 2-second timeout and are fully wrapped in try/except.
The pipeline NEVER raises from this module.
"""
import re
import json
import base64
import urllib.request

# Matches both:  github.com/user/repo  and  github.com/user
# The repo group is optional.  Trailing punctuation is stripped by the caller.
_GITHUB_RE = re.compile(
    r'github\.com/([A-Za-z0-9_.\-]+)(?:/([A-Za-z0-9_.\-]+))?',
    re.IGNORECASE,
)

TIMEOUT = 2   # seconds — fast fail for demo safety


# ── Low-level HTTP ────────────────────────────────────────────────────────────

def _get(url: str) -> bytes | None:
    """GET with timeout. Returns body bytes or None on any error."""
    try:
        req = urllib.request.Request(
            url,
            headers={
                "Accept": "application/vnd.github+json",
                "User-Agent": "Qualifyd/1.0",
            },
        )
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return resp.read()
    except Exception:
        return None


# ── README fetchers ───────────────────────────────────────────────────────────

def _readme_for_repo(owner: str, repo: str, max_chars: int) -> str | None:
    """Fetch a specific repo's README via the GitHub API. Returns decoded text or None."""
    data = _get(f"https://api.github.com/repos/{owner}/{repo}/readme")
    if not data:
        return None
    try:
        content = base64.b64decode(json.loads(data)["content"]).decode("utf-8", errors="ignore")
        text = content[:max_chars].strip()
        return text or None
    except Exception:
        return None


def _resolve_profile(username: str, max_chars: int) -> str | None:
    """
    Resolve a bare profile URL in three steps:
      1. Profile README repo (username/username)
      2. Top-2 most-recently-updated public repos
      3. Return None (graceful degradation)
    """
    # Step 1 — Profile README (raw content endpoint, no API quota used)
    raw = _get(
        f"https://raw.githubusercontent.com/{username}/{username}/main/README.md"
    )
    if raw and len(raw) > 50:
        print(f"[github_enricher] Profile README found for {username}")
        return raw.decode("utf-8", errors="ignore")[:max_chars].strip()

    # Step 2 — Top repos
    repos_data = _get(
        f"https://api.github.com/users/{username}/repos?sort=updated&per_page=2"
    )
    if not repos_data:
        return None
    try:
        repos = json.loads(repos_data)
        parts: list[str] = []
        for repo in repos:
            name = repo.get("name", "").strip()
            if not name:
                continue
            readme = _readme_for_repo(username, name, max_chars // 2)
            if readme:
                parts.append(f"[GitHub Repo — {username}/{name}]\n{readme}")
                print(f"[github_enricher] Top repo README fetched: {username}/{name}")
        return "\n\n".join(parts) or None
    except Exception:
        return None


# ── Public API ────────────────────────────────────────────────────────────────

def fetch_github_readmes(
    raw_text: str,
    max_repos: int = 3,
    max_chars: int = 1500,
) -> str:
    """
    Scan raw_text for GitHub URLs, fetch README context for each, and return
    an enriched string to prepend to the resume before Groq extraction.

    Returns an empty string if no GitHub URLs are found or all fetches fail.
    Never raises.
    """
    seen: set[str] = set()
    parts: list[str] = []

    for username, repo in _GITHUB_RE.findall(raw_text):
        username = username.strip()
        repo = repo.rstrip(".,;)").strip() if repo else ""

        # Skip common false positives (GitHub sub-pages, not repos)
        if repo.lower() in {"", "blob", "tree", "issues", "pulls", "wiki", "releases"}:
            repo = ""

        key = f"{username}/{repo}".lower() if repo else username.lower()
        if key in seen or len(seen) >= max_repos:
            continue
        seen.add(key)

        if repo:
            text = _readme_for_repo(username, repo, max_chars)
            label = f"GitHub README — {username}/{repo}"
        else:
            text = _resolve_profile(username, max_chars)
            label = f"GitHub Profile — {username}"

        if text:
            parts.append(f"\n[{label}]\n{text}")
            print(f"[github_enricher] Enriched: {label} ({len(text)} chars)")

    if not parts:
        print("[github_enricher] No GitHub context found — scoring from PDF only")

    return "\n".join(parts)
