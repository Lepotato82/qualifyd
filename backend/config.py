import os
from functools import lru_cache
from dotenv import load_dotenv
from groq import Groq
import ollama as ollama_client

load_dotenv()


class Settings:
    groq_api_key: str = os.getenv("GROQ_API_KEY", "")
    ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    ollama_model: str = os.getenv("OLLAMA_MODEL", "llama3.2")
    chroma_path: str = os.getenv("CHROMA_PATH", "./data/chroma")
    sqlite_path: str = os.getenv("SQLITE_PATH", "./data/qualifyd.db")
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
    jwt_secret: str = os.getenv("JWT_SECRET", "qualifyd-hackxtreme-2026-demo-secret")
    cors_origins: list[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
    ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


@lru_cache
def get_groq_client() -> Groq:
    settings = get_settings()
    return Groq(api_key=settings.groq_api_key)


def groq_chat(messages: list[dict], model: str = "llama-3.3-70b-versatile", **kwargs) -> str:
    """Send a chat request to Groq and return the text response."""
    client = get_groq_client()
    response = client.chat.completions.create(
        model=model,
        messages=messages,
        **kwargs,
    )
    return response.choices[0].message.content


def ollama_chat(prompt: str) -> str:
    """Send a prompt to the local Ollama model and return the text response."""
    settings = get_settings()
    response = ollama_client.chat(
        model=settings.ollama_model,
        messages=[{"role": "user", "content": prompt}],
    )
    return response["message"]["content"]
