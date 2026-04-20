import chromadb
from chromadb.config import Settings as ChromaSettings
from functools import lru_cache

from config import get_settings


@lru_cache
def get_chroma_client() -> chromadb.PersistentClient:
    settings = get_settings()
    client = chromadb.PersistentClient(
        path=settings.chroma_path,
        settings=ChromaSettings(anonymized_telemetry=False),
    )
    return client


def get_skills_collection():
    """Returns the ChromaDB collection used to store skill embeddings."""
    client = get_chroma_client()
    return client.get_or_create_collection(
        name="skill_embeddings",
        metadata={"hnsw:space": "cosine"},
    )


def get_jd_collection():
    """Returns the ChromaDB collection used to store JD embeddings."""
    client = get_chroma_client()
    return client.get_or_create_collection(
        name="jd_embeddings",
        metadata={"hnsw:space": "cosine"},
    )
