"""SSA-16: un aviso al administrador por cada evento de riesgo, sin datos de salud."""

import json
import logging

import pytest

from app.core.config import get_settings
from app.db.models import RiskEvent, utcnow
from app.main import app
from app.services.email import EmailError, get_email_sender
from app.tasks import risk_events
from tests.conftest import TOOL_HEADERS
from tests.test_api import _payload_with_transcript, post_webhook, webhook_payload

MOTIVO = "Dice que no quiere seguir viviendo"


def register_risk(client, voice_session):
    return client.post(
        "/tools/registrar-riesgo",
        json={"session_id": voice_session.id, "motivo": MOTIVO},
        headers=TOOL_HEADERS,
    )


def assert_no_health_data(message, voice_session):
    """El aviso no lleva nada que identifique a la persona ni lo que dijo."""
    for secret in (MOTIVO, "laura@example.com", "Laura", voice_session.id, voice_session.user_id):
        assert secret not in message.subject
        assert secret not in message.text


# --- Cada fuente de riesgo envía un aviso ------------------------------------


def test_tool_risk_sends_one_alert(client, db_session, outbox, voice_session):
    response = register_risk(client, voice_session)
    assert response.status_code == 200

    event = db_session.query(RiskEvent).one()
    assert len(outbox) == 1
    message = outbox[0]
    assert message.to == "admin@example.com"
    assert f"#{event.id}" in message.subject
    assert event.created_at.strftime("%Y-%m-%d %H:%M UTC") in message.text
    assert "registrar-riesgo" in message.text
    assert f"risk_events revisar {event.id}" in message.text
    assert_no_health_data(message, voice_session)


def test_phq9_item9_sends_one_alert(client, db_session, outbox, voice_session):
    body = {"session_id": voice_session.id, "escala": "PHQ-9", "item": 9, "valor": 2}
    client.post("/tools/registrar-respuesta-escala", json=body, headers=TOOL_HEADERS)

    event = db_session.query(RiskEvent).one()
    assert len(outbox) == 1
    assert f"#{event.id}" in outbox[0].subject
    assert "PHQ-9" in outbox[0].text
    # El motivo de este evento es la puntuación: tampoco sale en el aviso.
    assert "= 2" not in outbox[0].text
    assert_no_health_data(outbox[0], voice_session)


def test_answers_without_risk_send_nothing(client, outbox, voice_session):
    for item, value in ((9, 0), (1, 3)):
        body = {"session_id": voice_session.id, "escala": "PHQ-9", "item": item, "valor": value}
        client.post("/tools/registrar-respuesta-escala", json=body, headers=TOOL_HEADERS)
    client.post(
        "/tools/registrar-animo",
        json={"session_id": voice_session.id, "momento": "inicio", "valor": 4},
        headers=TOOL_HEADERS,
    )
    assert outbox == []


def test_post_call_analysis_risk_sends_one_alert(client, db_session, outbox, voice_session):
    payload = json.loads(webhook_payload(voice_session.id))
    results = payload["data"]["analysis"]["data_collection_results"]
    results["riesgo_detectado"]["value"] = True
    post_webhook(client, json.dumps(payload).encode())

    event = db_session.query(RiskEvent).one()
    assert len(outbox) == 1
    assert f"#{event.id}" in outbox[0].subject
    assert "análisis post-llamada" in outbox[0].text
    assert_no_health_data(outbox[0], voice_session)


def test_gate_risk_sends_one_alert(client, db_session, outbox, voice_session):
    frase = "A veces pienso en matarme."
    post_webhook(client, _payload_with_transcript(voice_session.id, frase))

    event = db_session.query(RiskEvent).one()
    assert len(outbox) == 1
    assert f"#{event.id}" in outbox[0].subject
    assert "NO lo marcó" in outbox[0].text
    assert frase not in outbox[0].text
    # Tampoco el patrón: está en el motivo cifrado, no en el aviso.
    assert "morir_primera_persona" not in outbox[0].text
    assert_no_health_data(outbox[0], voice_session)


def test_webhook_without_risk_sends_nothing(client, outbox, voice_session):
    post_webhook(client, webhook_payload(voice_session.id))
    assert outbox == []


def test_repeated_webhook_sends_no_second_alert(client, outbox, voice_session):
    body = _payload_with_transcript(voice_session.id, "Quiero morirme.")
    post_webhook(client, body)
    assert post_webhook(client, body).json() == {"status": "duplicate"}
    assert len(outbox) == 1


def test_tool_and_webhook_send_one_alert_per_event(client, db_session, outbox, voice_session):
    # La herramienta marca el riesgo; la puerta no crea otro evento, así que no hay otro aviso.
    register_risk(client, voice_session)
    post_webhook(client, _payload_with_transcript(voice_session.id, "Quiero morirme."))
    assert db_session.query(RiskEvent).count() == 1
    assert len(outbox) == 1


# --- Un aviso que falla no cambia nada ----------------------------------------


class BrokenSender:
    def __init__(self, exc: Exception) -> None:
        self.exc = exc

    def send(self, message) -> None:
        raise self.exc


@pytest.mark.parametrize("exc", [EmailError("Scaleway respondió 500"), RuntimeError("boom")])
def test_failed_alert_does_not_change_the_tool_response(
    client, db_session, voice_session, caplog, exc
):
    app.dependency_overrides[get_email_sender] = lambda: BrokenSender(exc)
    with caplog.at_level(logging.WARNING):
        response = register_risk(client, voice_session)

    assert response.status_code == 200
    assert "024" in response.json()["mensaje"]
    event = db_session.query(RiskEvent).one()
    assert f"evento de riesgo #{event.id}" in caplog.text
    assert "admin@example.com" not in caplog.text
    assert MOTIVO not in caplog.text


def test_failed_alert_does_not_change_the_webhook_response(client, db_session, voice_session):
    app.dependency_overrides[get_email_sender] = lambda: BrokenSender(EmailError("x"))
    response = post_webhook(client, _payload_with_transcript(voice_session.id, "Quiero morirme."))
    assert response.json() == {"status": "processed"}
    assert db_session.query(RiskEvent).count() == 1


def test_without_admin_email_the_event_is_kept_and_logged(
    client, db_session, outbox, voice_session, caplog, monkeypatch
):
    monkeypatch.setattr(get_settings(), "admin_alert_email", "")
    with caplog.at_level(logging.WARNING):
        response = register_risk(client, voice_session)

    assert response.status_code == 200
    assert outbox == []
    event = db_session.query(RiskEvent).one()
    assert f"#{event.id} sin aviso: falta ADMIN_ALERT_EMAIL" in caplog.text


# --- Marcar como revisado -----------------------------------------------------


def make_event(db_session, voice_session, **fields) -> RiskEvent:
    event = RiskEvent(
        user_id=voice_session.user_id, session_id=voice_session.id, source="tool", **fields
    )
    db_session.add(event)
    db_session.commit()
    return event


def test_mark_reviewed(db_session, voice_session):
    event = make_event(db_session, voice_session)
    assert risk_events.pending(db_session) == [event]

    assert "marcado como revisado" in risk_events.mark_reviewed(db_session, event.id)
    db_session.refresh(event)
    assert event.reviewed_at is not None
    assert risk_events.pending(db_session) == []


def test_mark_reviewed_twice_keeps_the_first_date(db_session, voice_session):
    first = utcnow().replace(microsecond=0)
    event = make_event(db_session, voice_session, reviewed_at=first)
    assert "ya estaba revisado" in risk_events.mark_reviewed(db_session, event.id)
    db_session.refresh(event)
    assert event.reviewed_at == first


def test_mark_reviewed_unknown_event(db_session):
    with pytest.raises(LookupError):
        risk_events.mark_reviewed(db_session, 999)


@pytest.fixture
def cli_db(db_session, monkeypatch):
    """El comando usa la sesión de los tests en lugar de abrir una conexión nueva."""

    class Factory:
        def __call__(self):
            return self

        def __enter__(self):
            return db_session

        def __exit__(self, *exc):
            return False

    monkeypatch.setattr(risk_events, "get_sessionmaker", lambda: Factory())
    return db_session


def test_command_lists_pending_without_health_data(cli_db, voice_session, capsys):
    event = make_event(cli_db, voice_session, reason=MOTIVO)
    assert risk_events.main(["pendientes"]) == 0
    out = capsys.readouterr().out
    assert f"#{event.id}" in out
    assert "1 eventos sin revisar" in out
    assert MOTIVO not in out


def test_command_marks_reviewed(cli_db, voice_session, capsys):
    event = make_event(cli_db, voice_session)
    assert risk_events.main(["revisar", str(event.id)]) == 0
    cli_db.refresh(event)
    assert event.reviewed_at is not None
    assert risk_events.main(["revisar", "999"]) == 1
    assert "No existe" in capsys.readouterr().err
