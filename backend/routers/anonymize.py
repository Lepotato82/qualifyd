from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from services.anonymizer import anonymize_resume
from db.sqlite import get_session, CandidateRow, UserRow
from dependencies import get_current_user

router = APIRouter(prefix="/anonymize", tags=["anonymize"])


class AnonymizeRequest(BaseModel):
    candidate_id: str


class AnonymizeResponse(BaseModel):
    candidate_id: str
    message: str
    privacy_mode: bool = True


@router.post("", response_model=AnonymizeResponse)
async def anonymize_candidate(
    req: AnonymizeRequest,
    current_user: UserRow = Depends(get_current_user),
):
    """
    Anonymize a candidate's resume using the local Ollama model.
    Sensitive data never leaves the machine.
    """
    session = get_session()
    try:
        row = session.get(CandidateRow, req.candidate_id)
        if not row or row.owner_id != current_user.id:
            raise HTTPException(status_code=404, detail="Candidate not found")

        try:
            anonymized = await anonymize_resume(row.raw_text)
        except RuntimeError as e:
            raise HTTPException(status_code=503, detail=str(e))

        row.raw_text = anonymized
        row.name = None
        row.is_anonymized = True
        session.commit()

        return AnonymizeResponse(
            candidate_id=req.candidate_id,
            message="Resume anonymized locally — sensitive data was not transmitted externally.",
        )
    finally:
        session.close()
