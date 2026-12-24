from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
import models
import schemas
import n8n_service
import logging
from passlib.context import CryptContext
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import requests as http_requests
import jwt
from datetime import datetime, timedelta
import config
from deps import get_current_user, is_doctor_user

logger = logging.getLogger(__name__)

# Reuse a persistent HTTP session for Google OAuth2 public cert verification (caches certs & TLS)
_GOOGLE_HTTP_SESSION = http_requests.Session()
_GOOGLE_REQUEST = google_requests.Request(session=_GOOGLE_HTTP_SESSION)

router = APIRouter(prefix="/auth", tags=["auth"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=config.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, config.JWT_SECRET_KEY, algorithm=config.JWT_ALGORITHM)
    return encoded_jwt

@router.post("/register", response_model=schemas.UserWithToken)
def register_user(user: schemas.UserRegister, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.email == user.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed_pwd = get_password_hash(user.password)
    new_user = models.User(
        email=user.email,
        name=user.name,
        hashed_password=hashed_pwd,
        role="doctor" if user.email.strip().lower() in config.get_doctor_emails() else "patient",
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Trigger welcome email workflow (non-blocking)
    try:
        import asyncio
        asyncio.create_task(n8n_service.trigger_user_registered({
            "id": new_user.id, "name": new_user.name,
            "email": new_user.email, "created_at": new_user.created_at,
            "google_id": new_user.google_id
        }))
    except Exception as e:
        logger.warning(f"[n8n] user-registered webhook skipped: {e}")

    token = create_access_token(data={"sub": new_user.email})
    doctor_flag = is_doctor_user(new_user)
    return schemas.UserWithToken(
        id=new_user.id, email=new_user.email, name=new_user.name,
        role="doctor" if doctor_flag else (new_user.role or "patient"),
        is_doctor=doctor_flag,
        created_at=new_user.created_at, token=token
    )

@router.post("/login", response_model=schemas.UserWithToken)
def login_user(credentials: schemas.UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.email == credentials.email).first()
    if not db_user:
        raise HTTPException(status_code=400, detail="Invalid email or password")
    
    if not db_user.hashed_password:
        raise HTTPException(status_code=400, detail="Please sign in with Google for this account")
        
    if not verify_password(credentials.password, db_user.hashed_password):
        raise HTTPException(status_code=400, detail="Invalid email or password")

    if db_user.email and db_user.email.strip().lower() in config.get_doctor_emails() and db_user.role != "doctor":
        db_user.role = "doctor"
        db.commit()
        db.refresh(db_user)

    token = create_access_token(data={"sub": db_user.email})
    doctor_flag = is_doctor_user(db_user)
    return schemas.UserWithToken(
        id=db_user.id, email=db_user.email, name=db_user.name,
        role="doctor" if doctor_flag else (db_user.role or "patient"),
        is_doctor=doctor_flag,
        created_at=db_user.created_at, token=token
    )

@router.post("/google", response_model=schemas.UserWithToken)
def verify_google_token(auth: schemas.GoogleAuth, db: Session = Depends(get_db)):
    try:
        try:
            idinfo = id_token.verify_oauth2_token(
                auth.token,
                _GOOGLE_REQUEST,
                clock_skew_in_seconds=120,
            )
        except ValueError as e:
            if "Token used too early" in str(e):
                import time
                time.sleep(1)
                idinfo = id_token.verify_oauth2_token(
                    auth.token,
                    _GOOGLE_REQUEST,
                    clock_skew_in_seconds=120,
                )
            else:
                raise e
            
        email = idinfo['email']
        name = idinfo.get('name', 'Patient')
        google_id = idinfo['sub']

        db_user = db.query(models.User).filter(models.User.email == email).first()
        is_doc_email = email.strip().lower() in config.get_doctor_emails()
        if not db_user:
            db_user = models.User(
                email=email,
                name=name,
                google_id=google_id,
                role="doctor" if is_doc_email else "patient",
            )
            db.add(db_user)
            db.commit()
            db.refresh(db_user)
        elif is_doc_email and db_user.role != "doctor":
            db_user.role = "doctor"
            db.commit()
            db.refresh(db_user)
            
        token = create_access_token(data={"sub": db_user.email})
        doctor_flag = is_doctor_user(db_user)
        return schemas.UserWithToken(
            id=db_user.id, email=db_user.email, name=db_user.name,
            role="doctor" if doctor_flag else (db_user.role or "patient"),
            is_doctor=doctor_flag,
            created_at=db_user.created_at, token=token
        )
    except ValueError as e:
        raise HTTPException(status_code=401, detail=f"Invalid Google Token: {str(e)}")


@router.get("/me", response_model=schemas.User)
def get_current_user_profile(current_user: models.User = Depends(get_current_user)):
    """Return current authenticated user profile including role & is_doctor flag."""
    doctor_flag = is_doctor_user(current_user)
    return schemas.User(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        role="doctor" if doctor_flag else (current_user.role or "patient"),
        is_doctor=doctor_flag,
        created_at=current_user.created_at,
    )
