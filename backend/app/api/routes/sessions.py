"""Sesiones de voz: inicio (WebSocket o WebRTC para móvil), historial y proxy de audio de ElevenLabs."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession, VerifiedUser
from app.db.models import VoiceSession
from app.services import elevenlabs
from app.services.memory import build_dynamic_variables

router = APIRouter(prefix="/api/sesiones", tags=["sesiones"])


class StartSessionRequest(BaseModel):
    transport: Literal["websocket", "webrtc"] = "websocket"


class StartSessionResponse(BaseModel):
    session_id: str
    signed_url: str | None = None
    conversation_token: str | None = None
    dynamic_variables: dict[str, str]


class SessionSummaryOut(BaseModel):
    id: str
    status: str
    started_at: datetime
    ended_at: datetime | None
    mood_start: int | None
    mood_end: int | None
    summary: str | None
    risk_flag: bool


def _load_owned_session(db: DbSession, user: CurrentUser, session_id: str) -> VoiceSession:
    """Comprueba que la sesión pertenece al usuario autenticado (ADR-004, regla 11)."""
    session = db.get(VoiceSession, session_id)
    if session is None or session.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sesión no encontrada")
    return session


@router.get("", response_model=list[SessionSummaryOut])
def list_sessions(
    db: DbSession,
    user: CurrentUser,
    limit: int = Query(default=30, ge=1, le=100),
) -> list[SessionSummaryOut]:
    rows = db.scalars(
        select(VoiceSession)
        .where(VoiceSession.user_id == user.id)
        .order_by(VoiceSession.started_at.desc())
        .limit(limit)
    ).all()
    return [
        SessionSummaryOut(
            id=row.id,
            status=row.status,
            started_at=row.started_at,
            ended_at=row.ended_at,
            mood_start=row.mood_start,
            mood_end=row.mood_end,
            summary=row.summary,
            risk_flag=row.risk_flag,
        )
        for row in rows
    ]


@router.post("", response_model=StartSessionResponse, status_code=status.HTTP_201_CREATED)
def start_session(
    db: DbSession,
    user: VerifiedUser,
    body: StartSessionRequest | None = None,
) -> StartSessionResponse:
    transport = body.transport if body is not None else "websocket"
    session = VoiceSession(user_id=user.id)
    db.add(session)
    db.flush()  # asigna el id sin confirmar todavía

    signed_url: str | None = None
    conversation_token: str | None = None
    try:
        if transport == "webrtc":
            conversation_token = elevenlabs.get_conversation_token()
        else:
            signed_url = elevenlabs.get_signed_url()
    except elevenlabs.ElevenLabsError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No se pudo iniciar la conversación con el asistente",
        ) from exc

    variables = build_dynamic_variables(db, user, session)
    db.commit()
    return StartSessionResponse(
        session_id=session.id,
        signed_url=signed_url,
        conversation_token=conversation_token,
        dynamic_variables=variables,
    )


@router.get("/{session_id}/audio")
def get_session_audio(session_id: str, db: DbSession, user: CurrentUser) -> Response:
    """Devuelve el audio de la sesión desde ElevenLabs validando propiedad del usuario."""
    session = _load_owned_session(db, user, session_id)
    if not session.elevenlabs_conversation_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Esta sesión no tiene audio disponible",
        )

    try:
        audio_bytes, media_type = elevenlabs.get_conversation_audio(
            session.elevenlabs_conversation_id
        )
    except elevenlabs.ElevenLabsNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El audio de esta sesión ya no está disponible",
        ) from exc
    except elevenlabs.ElevenLabsError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No se pudo recuperar el audio de la sesión",
        ) from exc

    return Response(
        content=audio_bytes,
        media_type=media_type,
        headers={
            "Cache-Control": "private, no-store",
            "Accept-Ranges": "bytes",
        },
    )


@router.delete("/{session_id}/audio", status_code=status.HTTP_204_NO_CONTENT)
def delete_session_audio(session_id: str, db: DbSession, user: CurrentUser) -> Response:
    """Borra la grabación de audio de la sesión en ElevenLabs y desvincula su referencia."""
    session = _load_owned_session(db, user, session_id)
    if session.elevenlabs_conversation_id:
        try:
            elevenlabs.delete_conversation(session.elevenlabs_conversation_id)
        except elevenlabs.ElevenLabsError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="No se pudo borrar el audio de la sesión",
            ) from exc
        session.elevenlabs_conversation_id = None
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
