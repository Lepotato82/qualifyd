"""
JWT authentication dependency — used by all protected routes.
"""
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt

from config import get_settings
from db.sqlite import get_session, UserRow

_security = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_security),
) -> UserRow:
    """Decode the JWT and return the matching UserRow. Raises 401 on any failure."""
    settings = get_settings()
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        user_id: str | None = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token payload")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token — please log in again")

    session = get_session()
    try:
        user = session.get(UserRow, user_id)
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    finally:
        session.close()
