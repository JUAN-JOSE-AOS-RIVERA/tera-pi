"""Sesiones de voz: inicio (WebSocket/WebRTC), historial y proxy de audio de ElevenLabs."""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession, VerifiedUser
from app.api.routes import webhooks
from app.core.config import Settings, get_settings
from app.db.models import SessionStatus, VoiceSession
from app.services import elevenlabs, risk_alerts
from app.services.email import EmailSender, get_email_sender
from app.services.memory import build_dynamic_variables

router = APIRouter(prefix="/api/sesiones", tags=["sesiones"])


class StartSessionRequest(BaseModel):
    transport: Literal["websocket", "webrtc"] = "websocket"


class StartSessionResponse(BaseModel):
    session_id: str
    signed_url: str | None = None
    conversation_token: str | None = None
    dynamic_variables: dict[str, str]


class LinkConversationRequest(BaseModel):
    conversation_id: str = Field(min_length=1, max_length=64)


class SessionSummaryOut(BaseModel):
    id: str
    status: str
    started_at: datetime
    ended_at: datetime | None
    mood_start: int | None
    mood_end: int | None
    summary: str | None
    risk_flag: bool
    audio_available: bool
    elevenlabs_conversation_id: str | None = None


class TranscriptTurnOut(BaseModel):
    role: Literal["agent", "user"]
    message: str
    time_in_call_secs: int | None = None


class SessionTranscriptOut(BaseModel):
    session_id: str
    available: bool
    redacted_for_safety: bool = False
    has_audio: bool | None = None
    turns: list[TranscriptTurnOut]


def _to_summary_out(row: VoiceSession) -> SessionSummaryOut:
    return SessionSummaryOut(
        id=row.id,
        status=row.status,
        started_at=row.started_at,
        ended_at=row.ended_at,
        mood_start=row.mood_start,
        mood_end=row.mood_end,
        summary=row.summary,
        risk_flag=row.risk_flag,
        audio_available=bool(row.elevenlabs_conversation_id),
        elevenlabs_conversation_id=row.elevenlabs_conversation_id,
    )


def _load_owned_session(db: DbSession, user: CurrentUser, session_id: str) -> VoiceSession:
    """Comprueba que la sesión pertenece al usuario autenticado (ADR-004, regla 11)."""
    session = db.get(VoiceSession, session_id)
    if session is None or session.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sesión no encontrada")
    return session


def _maybe_finalize_from_elevenlabs(
    db: DbSession,
    session: VoiceSession,
    conv_data: dict[str, object],
    background: BackgroundTasks,
    sender: EmailSender,
) -> None:
    if conv_data.get("status") != "done":
        return
    _, alerts = webhooks._handle_event(
        db,
        {
            "type": webhooks.POST_CALL_TRANSCRIPTION,
            "data": conv_data,
        },
    )
    if alerts:
        background.add_task(risk_alerts.send, sender, alerts)
    db.refresh(session)


def _extract_transcript_turns(conv_data: dict[str, object]) -> list[TranscriptTurnOut]:
    raw_turns = conv_data.get("transcript")
    if not isinstance(raw_turns, list):
        return []
    turns: list[TranscriptTurnOut] = []
    for item in raw_turns:
        if not isinstance(item, dict) or item.get("ignored_as_backchannel") is True:
            continue
        role = item.get("role")
        if role not in ("agent", "user"):
            continue
        raw_message = item.get("message")
        if not isinstance(raw_message, str) or not raw_message.strip():
            continue
        raw_time = item.get("time_in_call_secs")
        is_valid_time = (
            isinstance(raw_time, int | float) and not isinstance(raw_time, bool) and raw_time >= 0
        )
        time_secs = int(round(raw_time)) if is_valid_time else None
        turns.append(
            TranscriptTurnOut(
                role=role,
                message=raw_message.strip(),
                time_in_call_secs=time_secs,
            )
        )
    return turns


@router.get("", response_model=list[SessionSummaryOut])
def list_sessions(
    db: DbSession,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> list[SessionSummaryOut]:
    rows = db.scalars(
        select(VoiceSession)
        .where(VoiceSession.user_id == user.id)
        .order_by(VoiceSession.started_at.desc())
        .limit(limit)
    ).all()
    return [_to_summary_out(row) for row in rows]


@router.get("/{session_id}", response_model=SessionSummaryOut)
def get_session(
    session_id: str,
    db: DbSession,
    user: CurrentUser,
    background: BackgroundTasks,
    sender: Annotated[EmailSender, Depends(get_email_sender)],
) -> SessionSummaryOut:
    """Devuelve el detalle de una sesión del usuario (sincronizando si aún está en curso)."""
    session = _load_owned_session(db, user, session_id)
    if session.status == SessionStatus.CREATED and session.elevenlabs_conversation_id:
        try:
            conv_data = elevenlabs.get_conversation(session.elevenlabs_conversation_id)
            _maybe_finalize_from_elevenlabs(db, session, conv_data, background, sender)
        except elevenlabs.ElevenLabsError:
            pass
    return _to_summary_out(session)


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


@router.post("/{session_id}/conversacion", response_model=SessionSummaryOut)
def link_session_conversation(
    session_id: str,
    body: LinkConversationRequest,
    db: DbSession,
    user: CurrentUser,
    settings: Annotated[Settings, Depends(get_settings)],
    background: BackgroundTasks,
    sender: Annotated[EmailSender, Depends(get_email_sender)],
) -> SessionSummaryOut:
    """Vincula y sincroniza el `conversation_id` de ElevenLabs verificando propiedad."""
    session = _load_owned_session(db, user, session_id)
    try:
        conv_data = elevenlabs.get_conversation(body.conversation_id)
    except elevenlabs.ElevenLabsNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversación no encontrada en ElevenLabs",
        ) from exc
    except elevenlabs.ElevenLabsError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No se pudo verificar la conversación con ElevenLabs",
        ) from exc

    client_data = conv_data.get("conversation_initiation_client_data")
    dyn_vars = client_data.get("dynamic_variables") if isinstance(client_data, dict) else None
    remote_session_id = dyn_vars.get("session_id") if isinstance(dyn_vars, dict) else None
    remote_agent_id = conv_data.get("agent_id")

    if remote_session_id != session.id or (
        remote_agent_id and remote_agent_id != settings.elevenlabs_agent_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La conversación no corresponde a esta sesión",
        )

    if session.elevenlabs_conversation_id is None:
        session.elevenlabs_conversation_id = body.conversation_id
        db.commit()
        db.refresh(session)

    _maybe_finalize_from_elevenlabs(db, session, conv_data, background, sender)
    return _to_summary_out(session)


@router.get("/{session_id}/transcripcion", response_model=SessionTranscriptOut)
def get_session_transcript(
    session_id: str,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    background: BackgroundTasks,
    sender: Annotated[EmailSender, Depends(get_email_sender)],
) -> SessionTranscriptOut:
    """Devuelve la transcripción por turnos desde ElevenLabs sin guardarla en MySQL (SSA-62)."""
    response.headers["Cache-Control"] = "private, no-store"
    session = _load_owned_session(db, user, session_id)

    if session.risk_flag:
        return SessionTranscriptOut(
            session_id=session.id,
            available=False,
            redacted_for_safety=True,
            turns=[],
        )

    if not session.elevenlabs_conversation_id:
        return SessionTranscriptOut(
            session_id=session.id,
            available=False,
            has_audio=False,
            turns=[],
        )

    try:
        conv_data = elevenlabs.get_conversation(session.elevenlabs_conversation_id)
    except elevenlabs.ElevenLabsNotFoundError:
        return SessionTranscriptOut(
            session_id=session.id,
            available=False,
            has_audio=False,
            turns=[],
        )
    except elevenlabs.ElevenLabsError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No se pudo recuperar la transcripción de la sesión",
        ) from exc

    if session.status == SessionStatus.CREATED:
        _maybe_finalize_from_elevenlabs(db, session, conv_data, background, sender)
        if session.risk_flag:
            return SessionTranscriptOut(
                session_id=session.id,
                available=False,
                redacted_for_safety=True,
                turns=[],
            )

    raw_has_audio = conv_data.get("has_audio")
    has_audio = raw_has_audio if isinstance(raw_has_audio, bool) else None
    turns = _extract_transcript_turns(conv_data)
    return SessionTranscriptOut(
        session_id=session.id,
        available=len(turns) > 0,
        has_audio=has_audio,
        turns=turns,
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
