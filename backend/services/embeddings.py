from functools import lru_cache
from sentence_transformers import SentenceTransformer

from config import get_settings


@lru_cache
def get_embedding_model() -> SentenceTransformer:
    """Load sentence-transformers model once and cache it."""
    settings = get_settings()
    return SentenceTransformer(settings.embedding_model)


def embed(text: str) -> list[float]:
    """Embed a single text string and return the vector as a plain Python list."""
    model = get_embedding_model()
    vector = model.encode(text, normalize_embeddings=True)
    return vector.tolist()


def embed_batch(texts: list[str]) -> list[list[float]]:
    """Embed a list of texts in a single batch pass."""
    model = get_embedding_model()
    vectors = model.encode(texts, normalize_embeddings=True, batch_size=32)
    return [v.tolist() for v in vectors]
