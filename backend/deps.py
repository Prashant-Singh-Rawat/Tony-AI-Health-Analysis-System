from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session
from database import get_db
import models
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from jwt.exceptions import InvalidTokenError
import config

security = HTTPBearer()

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security), db: Session = Depends(get_db)):
    token = credentials.credentials
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, config.JWT_SECRET_KEY, algorithms=[config.JWT_ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except InvalidTokenError:
        raise credentials_exception
        
    db_user = db.query(models.User).filter(models.User.email == email).first()
    if not db_user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found in database")
    return db_user


def is_doctor_user(user: models.User) -> bool:
    """Return True only when user has doctor/admin role or matches configured DOCTOR_EMAIL/DOCTOR_EMAILS."""
    if not user:
        return False
    role = (getattr(user, "role", None) or "patient").strip().lower()
    if role in ("doctor", "admin"):
        return True
    email = (getattr(user, "email", None) or "").strip().lower()
    return bool(email and email in config.get_doctor_emails())


def require_doctor_user(current_user: models.User = Depends(get_current_user)) -> models.User:
    """Dependency enforcing clinic-wide doctor/admin access."""
    if not is_doctor_user(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: clinic-wide patient records are restricted to authorized doctor accounts.",
        )
    return current_user
