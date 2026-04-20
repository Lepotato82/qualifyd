"""
Auth Router — login, register (candidates only), and /me.
Recruiter account is seeded at startup: username=Admin, password=admin.
"""
import uuid
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from jose import jwt
from passlib.context import CryptContext

from config import get_settings
from db.sqlite import get_session, UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ── Request / Response models ─────────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    username: str
    user_id: str


class MeResponse(BaseModel):
    user_id: str
    username: str
    role: str


# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_token(user: UserRow) -> str:
    settings = get_settings()
    return jwt.encode(
        {"sub": user.id, "role": user.role, "username": user.username},
        settings.jwt_secret,
        algorithm="HS256",
    )


# ── POST /auth/login ──────────────────────────────────────────────────────────

@router.post("/login", response_model=AuthResponse)
async def login(req: LoginRequest):
    """Login for both recruiters and candidates."""
    session = get_session()
    try:
        user = session.query(UserRow).filter(UserRow.username == req.username).first()
        if not user or not _pwd.verify(req.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid username or password")
        return AuthResponse(
            access_token=_make_token(user),
            role=user.role,
            username=user.username,
            user_id=user.id,
        )
    finally:
        session.close()


# ── POST /auth/register ───────────────────────────────────────────────────────

@router.post("/register", response_model=AuthResponse)
async def register(req: RegisterRequest):
    """Self-registration — always creates a candidate account."""
    if not req.username.strip() or len(req.password) < 4:
        raise HTTPException(status_code=422, detail="Username required and password must be at least 4 characters")

    session = get_session()
    try:
        existing = session.query(UserRow).filter(UserRow.username == req.username).first()
        if existing:
            raise HTTPException(status_code=409, detail="Username already taken")

        user = UserRow(
            id=str(uuid.uuid4()),
            username=req.username.strip(),
            password_hash=_pwd.hash(req.password),
            role="candidate",
        )
        session.add(user)
        session.commit()
        session.refresh(user)

        return AuthResponse(
            access_token=_make_token(user),
            role=user.role,
            username=user.username,
            user_id=user.id,
        )
    finally:
        session.close()


# ── GET /auth/me ──────────────────────────────────────────────────────────────

@router.get("/me", response_model=MeResponse)
async def me(current_user: UserRow = Depends(get_current_user)):
    return MeResponse(
        user_id=current_user.id,
        username=current_user.username,
        role=current_user.role,
    )


# ── Startup seeder (called from main.py) ──────────────────────────────────────

def seed_admin():
    """Create the hard-coded recruiter account if it doesn't exist."""
    session = get_session()
    try:
        existing = session.query(UserRow).filter(UserRow.username == "Admin").first()
        if not existing:
            admin = UserRow(
                id=str(uuid.uuid4()),
                username="Admin",
                password_hash=_pwd.hash("admin"),
                role="recruiter",
            )
            session.add(admin)
            session.commit()
            print("✓ Recruiter account seeded: Admin / admin")
        else:
            print("✓ Recruiter account already exists")
    finally:
        session.close()
