from fastapi import APIRouter, Depends
from pydantic import BaseModel

from services.resolver import resolve_capability, ResolverResult
from db.sqlite import UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/resolve", tags=["resolve"])


class ResolveRequest(BaseModel):
    candidate_id: str
    query: str  # e.g. "Does this candidate qualify for Senior-level Distributed Systems?"


@router.post("", response_model=ResolverResult)
async def resolve(
    req: ResolveRequest,
    current_user: UserRow = Depends(get_current_user),
):
    """
    Answer a natural-language capability query for a candidate.
    Phase 7 will implement full evidence retrieval and scoring.
    """
    return await resolve_capability(req.candidate_id, req.query)
