"""Panel de progreso, pautas, meditaciones y derechos RGPD sobre la cuenta.

Endpoints pensados tanto para la app Android (Epictenes) como para el futuro frontend web:
- GET  /api/progreso        -> evolución del ánimo, escalas validadas y recomendación profesional
- GET  /api/pautas          -> lista de pautas acordadas (opcionalmente filtrada por estado)
- PATCH /api/pautas/{id}    -> actualizar el estado de una pauta del usuario
- GET  /api/meditaciones    -> catálogo revisado de meditaciones guiadas en YouTube
- POST /api/cuenta/exportar -> descargar los datos de la cuenta (exige contraseña, ADR-004 regla 4)
- POST /api/cuenta/eliminar -> borrar cuenta y todo su historial en cascada (ADR-002 regla 5)
"""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession
from app.db.models import (
    Consent,
    Guideline,
    GuidelineStatus,
    MeditationVideo,
    MemoryFact,
    Scale,
    ScaleResult,
    SessionStatus,
    User,
    VoiceSession,
)
from app.services import professional_help, scales
from app.services.auth_tokens import SESSION_COOKIE
from app.services.memory import due_scales
from app.services.passwords import verify_password

router = APIRouter(prefix="/api", tags=["progreso"])


# --- Modelos de respuesta / entrada -------------------------------------------


class MoodPointOut(BaseModel):
    session_id: str
    started_at: datetime
    mood_start: int | None
    mood_end: int | None
    delta: int | None


class ScaleResultOut(BaseModel):
    id: int
    scale: str
    total_score: int
    max_score: int
    completed_at: datetime


class ProgressResponse(BaseModel):
    mood_history: list[MoodPointOut]
    scale_results: list[ScaleResultOut]
    due_scales: list[str]
    professional_help_recommended: bool
    total_completed_sessions: int
    pending_guidelines_count: int


class GuidelineOut(BaseModel):
    id: int
    session_id: str
    text: str
    status: str
    created_at: datetime
    updated_at: datetime


class GuidelineUpdateRequest(BaseModel):
    status: Literal["pending", "done", "partial", "dropped"]


class MeditationOut(BaseModel):
    id: int
    youtube_id: str
    title: str
    duration_seconds: int
    kind: str
    mood_min: int
    mood_max: int


class PasswordConfirmRequest(BaseModel):
    password: str = Field(min_length=1, max_length=1024)


class AccountExportResponse(BaseModel):
    exported_at: datetime
    user: dict[str, str | bool | None]
    consents: list[dict[str, str | None]]
    sessions: list[dict[str, str | int | bool | None]]
    guidelines: list[dict[str, str | int]]
    scale_results: list[dict[str, str | int]]
    memory_facts: list[dict[str, str | bool]]


def _verify_reauth(user: User, password: str) -> None:
    if not user.password_hash or not verify_password(user.password_hash, password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Contraseña incorrecta",
        )


def _scale_max_score(scale_value: str) -> int:
    try:
        spec = scales.SCALES[Scale(scale_value)]
        return spec.items * spec.max_value
    except (KeyError, ValueError):
        return 0


# --- Progreso -----------------------------------------------------------------


@router.get("/progreso", response_model=ProgressResponse)
def get_progress(db: DbSession, user: CurrentUser) -> ProgressResponse:
    completed_sessions = db.scalars(
        select(VoiceSession)
        .where(
            VoiceSession.user_id == user.id,
            VoiceSession.status == SessionStatus.COMPLETED,
        )
        .order_by(VoiceSession.started_at.desc())
        .limit(30)
    ).all()

    mood_history = [
        MoodPointOut(
            session_id=s.id,
            started_at=s.started_at,
            mood_start=s.mood_start,
            mood_end=s.mood_end,
            delta=(
                s.mood_end - s.mood_start
                if s.mood_start is not None and s.mood_end is not None
                else None
            ),
        )
        for s in reversed(completed_sessions)
        if s.mood_start is not None or s.mood_end is not None
    ]

    scale_rows = db.scalars(
        select(ScaleResult)
        .where(ScaleResult.user_id == user.id)
        .order_by(ScaleResult.completed_at.asc(), ScaleResult.id.asc())
    ).all()

    total_completed = db.scalar(
        select(func.count())
        .select_from(VoiceSession)
        .where(
            VoiceSession.user_id == user.id,
            VoiceSession.status == SessionStatus.COMPLETED,
        )
    ) or 0

    pending_guidelines = db.scalar(
        select(func.count())
        .select_from(Guideline)
        .where(
            Guideline.user_id == user.id,
            Guideline.status == GuidelineStatus.PENDING,
        )
    ) or 0

    return ProgressResponse(
        mood_history=mood_history,
        scale_results=[
            ScaleResultOut(
                id=row.id,
                scale=row.scale,
                total_score=row.total_score,
                max_score=_scale_max_score(row.scale),
                completed_at=row.completed_at,
            )
            for row in scale_rows
        ],
        due_scales=due_scales(db, user),
        professional_help_recommended=professional_help.has_flag(db, user.id),
        total_completed_sessions=total_completed,
        pending_guidelines_count=pending_guidelines,
    )


# --- Pautas -------------------------------------------------------------------


@router.get("/pautas", response_model=list[GuidelineOut])
def list_guidelines(
    db: DbSession,
    user: CurrentUser,
    status_filter: Annotated[GuidelineStatus | None, Query(alias="status")] = None,
) -> list[GuidelineOut]:
    query = select(Guideline).where(Guideline.user_id == user.id)
    if status_filter is not None:
        query = query.where(Guideline.status == status_filter)
    rows = db.scalars(query.order_by(Guideline.created_at.desc(), Guideline.id.desc())).all()
    return [
        GuidelineOut(
            id=row.id,
            session_id=row.session_id,
            text=row.text,
            status=row.status,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )
        for row in rows
    ]


@router.patch("/pautas/{pauta_id}", response_model=GuidelineOut)
def update_guideline(
    pauta_id: int,
    body: GuidelineUpdateRequest,
    db: DbSession,
    user: CurrentUser,
) -> GuidelineOut:
    guideline = db.get(Guideline, pauta_id)
    if guideline is None or guideline.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pauta no encontrada")
    guideline.status = GuidelineStatus(body.status)
    db.commit()
    db.refresh(guideline)
    return GuidelineOut(
        id=guideline.id,
        session_id=guideline.session_id,
        text=guideline.text,
        status=guideline.status,
        created_at=guideline.created_at,
        updated_at=guideline.updated_at,
    )


# --- Meditaciones curadas -----------------------------------------------------


@router.get("/meditaciones", response_model=list[MeditationOut])
def list_meditations(
    db: DbSession,
    user: CurrentUser,
    mood: int | None = Query(default=None, ge=1, le=10),
) -> list[MeditationOut]:
    del user  # requiere sesión autenticada
    query = select(MeditationVideo).where(MeditationVideo.active.is_(True))
    if mood is not None:
        query = query.where(MeditationVideo.mood_min <= mood, MeditationVideo.mood_max >= mood)
    rows = db.scalars(query.order_by(MeditationVideo.duration_seconds.asc())).all()
    return [
        MeditationOut(
            id=row.id,
            youtube_id=row.youtube_id,
            title=row.title,
            duration_seconds=row.duration_seconds,
            kind=row.kind,
            mood_min=row.mood_min,
            mood_max=row.mood_max,
        )
        for row in rows
    ]


# --- Derechos RGPD sobre la cuenta -------------------------------------------


@router.post("/cuenta/exportar", response_model=AccountExportResponse)
def export_account_data(
    body: PasswordConfirmRequest,
    db: DbSession,
    user: CurrentUser,
) -> AccountExportResponse:
    _verify_reauth(user, body.password)
    consents = db.scalars(
        select(Consent).where(Consent.user_id == user.id).order_by(Consent.accepted_at.asc())
    ).all()
    sessions = db.scalars(
        select(VoiceSession)
        .where(VoiceSession.user_id == user.id)
        .order_by(VoiceSession.started_at.asc())
    ).all()
    guidelines = db.scalars(
        select(Guideline).where(Guideline.user_id == user.id).order_by(Guideline.created_at.asc())
    ).all()
    scale_rows = db.scalars(
        select(ScaleResult)
        .where(ScaleResult.user_id == user.id)
        .order_by(ScaleResult.completed_at.asc())
    ).all()
    facts = db.scalars(
        select(MemoryFact)
        .where(MemoryFact.user_id == user.id)
        .order_by(MemoryFact.created_at.asc())
    ).all()

    from app.db.models import utcnow

    return AccountExportResponse(
        exported_at=utcnow(),
        user={
            "id": user.id,
            "email": user.email,
            "nombre": user.display_name,
            "mayor_de_edad": user.is_adult_confirmed,
            "created_at": user.created_at.isoformat(),
            "email_verified_at": user.email_verified_at.isoformat()
            if user.email_verified_at
            else None,
        },
        consents=[
            {
                "kind": c.kind,
                "version": c.version,
                "accepted_at": c.accepted_at.isoformat(),
                "revoked_at": c.revoked_at.isoformat() if c.revoked_at else None,
            }
            for c in consents
        ],
        sessions=[
            {
                "id": s.id,
                "status": s.status,
                "started_at": s.started_at.isoformat(),
                "ended_at": s.ended_at.isoformat() if s.ended_at else None,
                "mood_start": s.mood_start,
                "mood_end": s.mood_end,
                "summary": s.summary,
                "risk_flag": s.risk_flag,
            }
            for s in sessions
        ],
        guidelines=[
            {
                "id": g.id,
                "session_id": g.session_id,
                "text": g.text,
                "status": g.status,
                "created_at": g.created_at.isoformat(),
            }
            for g in guidelines
        ],
        scale_results=[
            {
                "scale": r.scale,
                "total_score": r.total_score,
                "completed_at": r.completed_at.isoformat(),
            }
            for r in scale_rows
        ],
        memory_facts=[
            {
                "fact": f.fact,
                "active": f.active,
                "created_at": f.created_at.isoformat(),
            }
            for f in facts
        ],
    )


@router.post("/cuenta/eliminar", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    body: PasswordConfirmRequest,
    response: Response,
    db: DbSession,
    user: CurrentUser,
) -> None:
    """Borra la cuenta del usuario y todos sus datos en cascada (ADR-002 regla 5, ADR-004)."""
    _verify_reauth(user, body.password)
    db.delete(user)
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/", secure=True, httponly=True, samesite="lax")
