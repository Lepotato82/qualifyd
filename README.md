# Qualifyd

Semantic AI skill-matching platform built at HackXtreme'26 for the Propel Soft problem statement. Qualifyd parses resumes, extracts explicit + latent skills, semantically matches candidates to job descriptions, identifies gaps, and generates actionable feedback with recruiter-facing visualizations.

## What this project does

- Resume ingestion from PDF/DOCX with candidate profile creation.
- Skill extraction engine with explicit and latent skill inference.
- Semantic matching of candidates against JDs with score breakdown:
  - Core strengths
  - Transferable skills
  - Critical gaps
- Explore mode with interactive skill-tree navigation.
- Resolver endpoint for capability-style queries with evidence and gap output.
- Optional anonymization flow for bias mitigation using a local Ollama model.
- AI-generated feedback, interview questions, learning-path suggestions, and PDF export.

## Tech stack

- Frontend: React, TypeScript, Vite, Zustand, D3, Framer Motion, Tailwind CSS.
- Backend: FastAPI, SQLAlchemy, ChromaDB, sentence-transformers.
- LLM providers:
  - Groq (cloud, required for extraction/matching/feedback)
  - Ollama (local, used for anonymization/privacy flow)

## Repository structure

```text
.
├── backend/                  # FastAPI app
│   ├── main.py               # API entrypoint
│   ├── config.py             # environment config + clients
│   ├── routers/              # auth/upload/extract/explore/match/resolve/anonymize/feedback
│   ├── services/             # parser, extractor, matcher, resolver, feedback, anonymizer
│   ├── db/                   # SQLite + Chroma helpers
│   └── requirements.txt
├── frontend/                 # React app
│   ├── src/pages/            # Login, Landing, Explore, Match
│   ├── src/components/       # SkillTree, MatchView, Upload, ResolverTerminal, etc.
│   ├── src/api/              # API client + endpoint wrappers
│   └── package.json
└── testresumes/              # sample resumes for demo/testing
```

## Prerequisites

- Python 3.11+ recommended
- Node.js 20+ and npm
- Optional: [Ollama](https://ollama.com/) running locally for anonymization
- A valid Groq API key

## Local setup

### 1) Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS/Linux
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and set at minimum:

- `GROQ_API_KEY=<your_key>`
- `JWT_SECRET=<replace_demo_secret>`

Optional but recommended:

- `OLLAMA_BASE_URL=http://localhost:11434`
- `OLLAMA_MODEL=llama3.2`

Run backend:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 2) Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` and proxies `/api` to `http://localhost:8000`.

## Auth model (current implementation)

- Recruiter account is auto-seeded at backend startup:
  - Username: `Admin`
  - Password: `admin`
- Candidate accounts can self-register from the UI.

For public deployment, change/remove seeded default credentials.

## API surface (high-level)

- `GET /health`
- Auth: `/auth/login`, `/auth/register`, `/auth/me`
- Upload: `/upload`, candidate listing/deletion endpoints
- Extraction: `/extract`, `/extract/{candidate_id}`, `/extract/batch`
- Explore: `/explore/tree`, domain/subdomain candidate drilldowns
- Match: `/match`, `/match/candidate`
- Resolver: `/resolve`
- Privacy: `/anonymize`
- Feedback + export: `/feedback`, `/feedback/pdf`

## Public repo readiness notes

This repository includes a root `.gitignore` configured to keep local/sensitive assets out of version control, including:

- `backend/.env`
- `PLAN.md`
- `PROPEL SOFT 5 (1).pdf`
- local screenshots and debug notes
- generated folders such as `frontend/node_modules`, `frontend/dist`, and backend runtime data

## Known hackathon constraints / next improvements

- Some polish features are still pending (advanced mode transition animations, heatmap toggle, find-similar UX).
- Default auth seeding and demo-oriented configuration should be hardened for production.
- Add automated tests and CI workflows before broader external contribution.

## License

No license file is currently included. Add a `LICENSE` before publishing publicly.
