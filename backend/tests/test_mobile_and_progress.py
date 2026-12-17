"""Tests de soporte móvil Android (Bearer + WebRTC) y endpoints de progreso/pautas/RGPD."""

from sqlalchemy import select

from app.db.models import (
    AuthSession,
    Guideline,
    GuidelineStatus,
    MeditationVideo,
    MemoryFact,
    ProfessionalHelpFlag,
    ProfessionalHelpReason,
    Scale,
    ScaleResult,
    SessionStatus,
    User,
    VoiceSession,
    utcnow,
)
from app.services import elevenlabs
from app.services.auth_tokens import hash_token
from tests.conftest import FRONTEND_HEADERS
from tests.test_auth import GOOD_PASSWORD, sign_up, token_from, verify

ANDROID_HEADERS = {"X-Client-Platform": "android"}


def _verified_user_and_token(client, outbox, email: str = "laura@example.com") -> str:
    sign_up(client, email=email)
    token = token_from(outbox[-1])
    verify(client, token)
    res = client.post(
        "/api/auth/mobile/login",
        json={"email": email, "password": GOOD_PASSWORD},
        headers=ANDROID_HEADERS,
    )
    assert res.status_code == 200
    return res.json()["token"]


# --- Mobile Auth & CSRF guard ------------------------------------------------


def test_mobile_login_returns_bearer_token_and_no_cookie(client, db_session, outbox):
    sign_up(client)
    res = client.post(
        "/api/auth/mobile/login",
        json={"email": "laura@example.com", "password": GOOD_PASSWORD},
        headers=ANDROID_HEADERS,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["email"] == "laura@example.com"
    assert body["nombre"] == "Laura"
    assert body["email_verificado"] is False
    assert len(body["token"]) >= 32
    assert "set-cookie" not in res.headers

    session_row = db_session.scalar(select(AuthSession))
    assert session_row is not None
    assert session_row.token_hash == hash_token(body["token"])


def test_mobile_login_rejects_browser_origin(client, outbox):
    sign_up(client)
    res = client.post(
        "/api/auth/mobile/login",
        json={"email": "laura@example.com", "password": GOOD_PASSWORD},
        headers={**FRONTEND_HEADERS, **ANDROID_HEADERS},
    )
    assert res.status_code == 403


def test_origin_null_rejected_even_with_android_header(client):
    res = client.post(
        "/api/auth/mobile/login",
        json={"email": "laura@example.com", "password": GOOD_PASSWORD},
        headers={"Origin": "null", **ANDROID_HEADERS},
    )
    assert res.status_code == 403


def test_android_signup_without_origin_succeeds(client):
    res = client.post(
        "/api/auth/registro",
        json={
            "email": "android@example.com",
            "nombre": "Marcos",
            "password": GOOD_PASSWORD,
            "mayor_de_edad": True,
            "acepta_terminos": True,
            "acepta_privacidad": True,
            "acepta_datos_salud": True,
        },
        headers=ANDROID_HEADERS,
    )
    assert res.status_code == 201


def test_bearer_auth_me_logout_and_logout_all(client, db_session, outbox):
    token1 = _verified_user_and_token(client, outbox)
    auth1 = {"Authorization": f"Bearer {token1}"}

    me_res = client.get("/api/auth/me", headers=auth1)
    assert me_res.status_code == 200
    assert me_res.json()["email_verificado"] is True

    # Segundo inicio de sesión (otro dispositivo)
    res2 = client.post(
        "/api/auth/mobile/login",
        json={"email": "laura@example.com", "password": GOOD_PASSWORD},
        headers=ANDROID_HEADERS,
    )
    token2 = res2.json()["token"]
    auth2 = {"Authorization": f"Bearer {token2}"}

    # Logout individual cierra solo token1
    assert client.post("/api/auth/logout", json={}, headers=auth1).status_code == 204
    assert client.get("/api/auth/me", headers=auth1).status_code == 401
    assert client.get("/api/auth/me", headers=auth2).status_code == 200

    # Logout-all cierra todas las sesiones activas
    assert client.post("/api/auth/logout-all", json={}, headers=auth2).status_code == 204
    assert client.get("/api/auth/me", headers=auth2).status_code == 401
    assert db_session.scalars(select(AuthSession)).all() == []


# --- Voice session WebRTC transport ------------------------------------------


def test_start_session_webrtc_returns_conversation_token(client, outbox, monkeypatch):
    monkeypatch.setattr(elevenlabs, "get_conversation_token", lambda: "conv_webrtc_token_123")
    token = _verified_user_and_token(client, outbox)

    res = client.post(
        "/api/sesiones",
        json={"transport": "webrtc"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["conversation_token"] == "conv_webrtc_token_123"
    assert body["signed_url"] is None
    assert body["dynamic_variables"]["nombre"] == "Laura"


def test_start_session_webrtc_requires_verified_email(client, outbox, monkeypatch):
    monkeypatch.setattr(elevenlabs, "get_conversation_token", lambda: "conv_webrtc_token_123")
    sign_up(client)
    login_res = client.post(
        "/api/auth/mobile/login",
        json={"email": "laura@example.com", "password": GOOD_PASSWORD},
        headers=ANDROID_HEADERS,
    )
    token = login_res.json()["token"]
    res = client.post(
        "/api/sesiones",
        json={"transport": "webrtc"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 403


# --- Progress, sessions, guidelines, meditations -----------------------------


def test_progress_sessions_guidelines_and_meditations(client, db_session, outbox):
    token = _verified_user_and_token(client, outbox)
    auth = {"Authorization": f"Bearer {token}"}
    user = db_session.scalar(select(User).where(User.email == "laura@example.com"))

    s1 = VoiceSession(
        user_id=user.id,
        status=SessionStatus.COMPLETED,
        mood_start=4,
        mood_end=7,
        summary="Sesión centrada en separar lo que depende de ella.",
        started_at=utcnow(),
        ended_at=utcnow(),
    )
    db_session.add(s1)
    db_session.flush()

    g1 = Guideline(
        user_id=user.id,
        session_id=s1.id,
        text="Pasear 15 minutos sin móvil por la tarde",
        status=GuidelineStatus.PENDING,
    )
    db_session.add(g1)
    db_session.add(
        ScaleResult(user_id=user.id, session_id=s1.id, scale=Scale.PHQ9, total_score=9)
    )
    db_session.add(
        ProfessionalHelpFlag(
            user_id=user.id,
            session_id=s1.id,
            scale=Scale.PHQ9,
            reason=ProfessionalHelpReason.HIGH_SCORE,
        )
    )
    db_session.add(
        MeditationVideo(
            youtube_id="abc123XYZ",
            title="Respiración calma 5 min",
            duration_seconds=300,
            kind="respiracion",
            mood_min=1,
            mood_max=6,
            active=True,
        )
    )
    db_session.commit()

    prog = client.get("/api/progreso", headers=auth)
    assert prog.status_code == 200
    pbody = prog.json()
    assert pbody["total_completed_sessions"] == 1
    assert pbody["pending_guidelines_count"] == 1
    assert pbody["professional_help_recommended"] is True
    assert pbody["mood_history"][0]["delta"] == 3
    assert pbody["scale_results"][0]["scale"] == "PHQ-9"
    assert pbody["scale_results"][0]["max_score"] == 27

    sessions_res = client.get("/api/sesiones", headers=auth)
    assert sessions_res.status_code == 200
    assert len(sessions_res.json()) == 1
    assert "separar lo que depende" in sessions_res.json()[0]["summary"]
    assert sessions_res.json()[0]["audio_available"] is False
    assert sessions_res.json()[0]["elevenlabs_conversation_id"] is None

    detail_res = client.get(f"/api/sesiones/{s1.id}", headers=auth)
    assert detail_res.status_code == 200
    assert detail_res.json()["id"] == s1.id
    assert detail_res.json()["audio_available"] is False

    guidelines_res = client.get("/api/pautas?status=pending", headers=auth)
    assert guidelines_res.status_code == 200
    assert len(guidelines_res.json()) == 1
    gid = guidelines_res.json()[0]["id"]

    patch_res = client.patch(f"/api/pautas/{gid}", json={"status": "done"}, headers=auth)
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "done"

    # Otro usuario no puede tocar la pauta de Laura
    other_token = _verified_user_and_token(client, outbox, email="carlos@example.com")
    other_patch = client.patch(
        f"/api/pautas/{gid}",
        json={"status": "dropped"},
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert other_patch.status_code == 404

    meds_res = client.get("/api/meditaciones?mood=4", headers=auth)
    assert meds_res.status_code == 200
    assert meds_res.json()[0]["youtube_id"] == "abc123XYZ"


def test_link_session_conversation_verifies_ownership_and_exposes_audio(
    client, db_session, outbox, monkeypatch
):
    token = _verified_user_and_token(client, outbox, email="sofia@example.com")
    auth = {"Authorization": f"Bearer {token}"}
    user = db_session.scalar(select(User).where(User.email == "sofia@example.com"))

    session = VoiceSession(user_id=user.id)
    db_session.add(session)
    db_session.commit()

    # Mismatched session_id in ElevenLabs conversation metadata must be rejected (403).
    monkeypatch.setattr(
        elevenlabs,
        "get_conversation",
        lambda _cid: {
            "conversation_id": "conv_wrong",
            "status": "done",
            "conversation_initiation_client_data": {
                "dynamic_variables": {"session_id": "other-session-id"},
            },
        },
    )
    bad_link = client.post(
        f"/api/sesiones/{session.id}/conversacion",
        json={"conversation_id": "conv_wrong"},
        headers=auth,
    )
    assert bad_link.status_code == 403

    # Matching session_id links conversation_id, sets audio_available=True, and finalizes summary.
    monkeypatch.setattr(
        elevenlabs,
        "get_conversation",
        lambda _cid: {
            "conversation_id": "conv_sofia_1",
            "status": "done",
            "conversation_initiation_client_data": {
                "dynamic_variables": {"session_id": session.id},
            },
            "analysis": {
                "transcript_summary": "Conversación pausada sobre descanso nocturno.",
                "data_collection_results": {
                    "animo_inicial": {"value": 5},
                    "animo_final": {"value": 8},
                },
            },
        },
    )
    ok_link = client.post(
        f"/api/sesiones/{session.id}/conversacion",
        json={"conversation_id": "conv_sofia_1"},
        headers=auth,
    )
    assert ok_link.status_code == 200
    linked = ok_link.json()
    assert linked["audio_available"] is True
    assert linked["elevenlabs_conversation_id"] == "conv_sofia_1"
    assert linked["status"] == "completed"
    assert linked["mood_start"] == 5
    assert linked["mood_end"] == 8
    assert "descanso nocturno" in linked["summary"]

    # Another user cannot view Sofia's session detail.
    other_token = _verified_user_and_token(client, outbox, email="pedro@example.com")
    other_get = client.get(
        f"/api/sesiones/{session.id}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert other_get.status_code == 404


def test_session_transcript_proxy_filters_turns_enforces_ownership_and_redacts_risk(
    client, db_session, outbox, monkeypatch
):
    token = _verified_user_and_token(client, outbox, email="elena@example.com")
    auth = {"Authorization": f"Bearer {token}"}
    user = db_session.scalar(select(User).where(User.email == "elena@example.com"))

    # 1. Normal linked session: filters empty tool turns/backchannels, sets Cache-Control no-store.
    s_ok = VoiceSession(
        user_id=user.id,
        status=SessionStatus.COMPLETED,
        elevenlabs_conversation_id="conv_elena_ok",
    )
    # 2. Risk-flagged session: never calls ElevenLabs and returns redacted_for_safety=True.
    s_risk = VoiceSession(
        user_id=user.id,
        status=SessionStatus.COMPLETED,
        elevenlabs_conversation_id="conv_elena_risk",
        risk_flag=True,
    )
    # 3. Unlinked / deleted-audio session: returns available=False, has_audio=False.
    s_empty = VoiceSession(user_id=user.id, status=SessionStatus.COMPLETED)
    db_session.add_all([s_ok, s_risk, s_empty])
    db_session.commit()

    def fake_get_conversation(cid: str):
        if cid == "conv_elena_risk":
            raise AssertionError("Should not fetch ElevenLabs transcript for risk-flagged session")
        if cid == "conv_missing":
            raise elevenlabs.ElevenLabsNotFoundError("Gone")
        return {
            "conversation_id": cid,
            "status": "done",
            "has_audio": False,
            "transcript": [
                {
                    "role": "agent",
                    "message": "  Hola, Elena. ¿Qué tal estás hoy?  ",
                    "time_in_call_secs": 1,
                },
                {
                    "role": "user",
                    "message": "Un poco cansada del trabajo, diría un 5.",
                    "time_in_call_secs": 8,
                },
                {
                    "role": "agent",
                    "message": None,
                    "tool_calls": [{"tool_name": "registrar-animo"}],
                    "time_in_call_secs": 10,
                },
                {
                    "role": "user",
                    "message": "ajá",
                    "ignored_as_backchannel": True,
                    "time_in_call_secs": 12,
                },
                {
                    "role": "system",
                    "message": "internal",
                    "time_in_call_secs": 13,
                },
                {
                    "role": "agent",
                    "message": "Gracias por compartirlo. Vamos despacio.",
                    "time_in_call_secs": 14,
                },
            ],
        }

    monkeypatch.setattr(elevenlabs, "get_conversation", fake_get_conversation)

    res_ok = client.get(f"/api/sesiones/{s_ok.id}/transcripcion", headers=auth)
    assert res_ok.status_code == 200
    assert res_ok.headers.get("cache-control") == "private, no-store"
    body_ok = res_ok.json()
    assert body_ok["available"] is True
    assert body_ok["redacted_for_safety"] is False
    assert body_ok["has_audio"] is False
    assert body_ok["turns"] == [
        {"role": "agent", "message": "Hola, Elena. ¿Qué tal estás hoy?", "time_in_call_secs": 1},
        {
            "role": "user",
            "message": "Un poco cansada del trabajo, diría un 5.",
            "time_in_call_secs": 8,
        },
        {
            "role": "agent",
            "message": "Gracias por compartirlo. Vamos despacio.",
            "time_in_call_secs": 14,
        },
    ]

    # Risk session returns redacted_for_safety=True and empty turns.
    res_risk = client.get(f"/api/sesiones/{s_risk.id}/transcripcion", headers=auth)
    assert res_risk.status_code == 200
    body_risk = res_risk.json()
    assert body_risk["available"] is False
    assert body_risk["redacted_for_safety"] is True
    assert body_risk["turns"] == []

    # Unlinked session returns available=False cleanly.
    res_empty = client.get(f"/api/sesiones/{s_empty.id}/transcripcion", headers=auth)
    assert res_empty.status_code == 200
    assert res_empty.json()["available"] is False
    assert res_empty.json()["has_audio"] is False

    # Expired 30-day conversation on ElevenLabs returns available=False cleanly.
    s_ok.elevenlabs_conversation_id = "conv_missing"
    db_session.commit()
    res_missing = client.get(f"/api/sesiones/{s_ok.id}/transcripcion", headers=auth)
    assert res_missing.status_code == 200
    assert res_missing.json()["available"] is False
    assert res_missing.json()["has_audio"] is False

    # Another user gets 404 (ownership check).
    other_token = _verified_user_and_token(client, outbox, email="intruder@example.com")
    res_other = client.get(
        f"/api/sesiones/{s_ok.id}/transcripcion",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert res_other.status_code == 404


# --- GDPR export and account deletion ----------------------------------------


def test_account_export_and_delete_require_password_and_cascade(client, db_session, outbox):
    token = _verified_user_and_token(client, outbox)
    auth = {"Authorization": f"Bearer {token}"}
    user = db_session.scalar(select(User).where(User.email == "laura@example.com"))
    db_session.add(MemoryFact(user_id=user.id, fact="Le ayuda escribir por la noche"))
    db_session.commit()

    # Contraseña incorrecta -> 401
    bad_export = client.post("/api/cuenta/exportar", json={"password": "mal"}, headers=auth)
    assert bad_export.status_code == 401

    good_export = client.post(
        "/api/cuenta/exportar", json={"password": GOOD_PASSWORD}, headers=auth
    )
    assert good_export.status_code == 200
    exported = good_export.json()
    assert exported["user"]["email"] == "laura@example.com"
    assert exported["memory_facts"][0]["fact"] == "Le ayuda escribir por la noche"

    bad_del = client.post("/api/cuenta/eliminar", json={"password": "mal"}, headers=auth)
    assert bad_del.status_code == 401

    good_del = client.post(
        "/api/cuenta/eliminar", json={"password": GOOD_PASSWORD}, headers=auth
    )
    assert good_del.status_code == 204
    assert client.get("/api/auth/me", headers=auth).status_code == 401
    assert db_session.scalar(select(User).where(User.email == "laura@example.com")) is None
    assert db_session.scalars(select(MemoryFact)).all() == []
