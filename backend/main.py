from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from db.sqlite import get_engine
from db.chroma import get_chroma_client, get_skills_collection, get_jd_collection
from services.embeddings import get_embedding_model

from routers import upload, extract, explore, match, resolve, anonymize, feedback, auth
from routers.auth import seed_admin

# ── App ──────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Qualifyd API",
    description="Semantic AI Skill Engine — HackXtreme'26",
    version="1.0.0",
)

settings = get_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ──────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(upload.router)
app.include_router(extract.router)
app.include_router(explore.router)
app.include_router(match.router)
app.include_router(resolve.router)
app.include_router(anonymize.router)
app.include_router(feedback.router)


# ── Startup ──────────────────────────────────────────────────────────────────
@app.on_event("startup")
async def startup():
    # Initialize SQLite tables
    get_engine()
    # Seed the fixed recruiter account (Admin / admin)
    seed_admin()
    # Initialize ChromaDB collections
    get_chroma_client()
    get_skills_collection()
    get_jd_collection()
    # Pre-load embedding model (downloads on first run)
    get_embedding_model()
    print("✓ Qualifyd backend ready")


# ── Health ────────────────────────────────────────────────────────────────────
@app.get("/health", tags=["health"])
async def health():
    return {"status": "ok", "service": "Qualifyd API"}
