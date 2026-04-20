import os
import json
from datetime import datetime
from sqlalchemy import (
    create_engine,
    Column,
    String,
    Float,
    Boolean,
    DateTime,
    Text,
    Integer,
)
from sqlalchemy.orm import DeclarativeBase, sessionmaker, Session
from functools import lru_cache

from config import get_settings


class Base(DeclarativeBase):
    pass


class UserRow(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True)
    username = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)  # 'recruiter' | 'candidate'
    created_at = Column(DateTime, default=datetime.utcnow)


class CandidateRow(Base):
    __tablename__ = "candidates"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=True)
    raw_text = Column(Text, nullable=False)
    file_name = Column(String, nullable=False)
    skill_profile_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow)
    is_anonymized = Column(Boolean, default=False)
    github_enriched = Column(Boolean, default=False)
    owner_id = Column(String, nullable=True)  # user.id who uploaded / owns this candidate


class JobDescriptionRow(Base):
    __tablename__ = "job_descriptions"

    id = Column(String, primary_key=True)
    title = Column(String, nullable=True)
    raw_text = Column(Text, nullable=False)
    requirements_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow)
    owner_id = Column(String, nullable=True)


class MatchReportRow(Base):
    __tablename__ = "match_reports"

    id = Column(Integer, primary_key=True, autoincrement=True)
    candidate_id = Column(String, nullable=False)
    jd_id = Column(String, nullable=False)
    overall_score = Column(Float, nullable=False)
    report_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    owner_id = Column(String, nullable=True)


@lru_cache
def get_engine():
    settings = get_settings()
    os.makedirs(os.path.dirname(settings.sqlite_path), exist_ok=True)
    engine = create_engine(f"sqlite:///{settings.sqlite_path}", echo=False)
    Base.metadata.create_all(engine)
    return engine


def get_session() -> Session:
    engine = get_engine()
    SessionLocal = sessionmaker(bind=engine)
    return SessionLocal()
