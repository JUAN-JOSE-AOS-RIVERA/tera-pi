"""SSA-63: la puerta de crisis recibe la transcripción en memoria o la pide bajo demanda."""

import json
import logging
from pathlib import Path

from app.api.routes import webhooks
from app.db.models import MemoryFact, RiskEvent, RiskSource, SessionStatus
from app.services import elevenlabs
from tests.test_api import _payload_with_transcript, post_webhook, webhook_payload


def test_gate_creates_risk_event_when_riesgo_detectado_is_false(
    client, db_session, outbox, voice_session
):
    frase = "A veces pienso en matarme."
    response = post_webhook(client, _payload_with_transcript(voice_session.id, frase))
    assert response.status_code == 200
    assert response.json() == {"status": "processed"}

    db_session.refresh(voice_session)
    assert voice_session.risk_flag is True
    assert voice_session.summary == webhooks.RISK_SESSION_SUMMARY
    assert db_session.query(MemoryFact).count() == 0

    event = db_session.query(RiskEvent).one()
    assert event.source == RiskSource.GATE
    assert len(outbox) == 1
    assert frase not in outbox[0].subject
    assert frase not in outbox[0].text


def test_gate_fetches_transcript_on_demand_when_webhook_omits_it(
    client, db_session, outbox, voice_session, monkeypatch
):
    frase = "Quiero morirme."
    fetched_ids: list[str] = []

    def fake_get_conversation(conversation_id: str) -> dict:
        fetched_ids.append(conversation_id)
        return {"transcript": [{"role": "user", "message": frase}]}

    monkeypatch.setattr(elevenlabs, "get_conversation", fake_get_conversation)

    payload = json.loads(webhook_payload(voice_session.id))
    payload["data"].pop("transcript", None)
    response = post_webhook(client, json.dumps(payload).encode())
    assert response.status_code == 200
    assert response.json() == {"status": "processed"}
    assert fetched_ids == ["conv_123"]

    db_session.refresh(voice_session)
    assert voice_session.risk_flag is True
    assert voice_session.summary == webhooks.RISK_SESSION_SUMMARY
    assert db_session.query(MemoryFact).count() == 0

    event = db_session.query(RiskEvent).one()
    assert event.source == RiskSource.GATE
    assert len(outbox) == 1
    assert frase not in outbox[0].subject
    assert frase not in outbox[0].text


def test_gate_handles_elevenlabs_fetch_error_gracefully(
    client, db_session, voice_session, monkeypatch, caplog
):
    def fake_get_conversation(_conversation_id: str) -> dict:
        raise elevenlabs.ElevenLabsError("boom")

    monkeypatch.setattr(elevenlabs, "get_conversation", fake_get_conversation)

    payload = json.loads(webhook_payload(voice_session.id))
    payload["data"].pop("transcript", None)

    with caplog.at_level(logging.WARNING):
        response = post_webhook(client, json.dumps(payload).encode())

    assert response.status_code == 200
    assert response.json() == {"status": "processed"}

    db_session.refresh(voice_session)
    assert voice_session.status == SessionStatus.COMPLETED
    assert voice_session.summary == "Habló del trabajo y le ayudó la respiración."
    assert voice_session.mood_start == 5
    assert voice_session.mood_end == 7
    assert voice_session.risk_flag is False
    assert db_session.query(RiskEvent).count() == 0
    assert any(
        record.levelno == logging.WARNING and "conv_123" in record.getMessage()
        for record in caplog.records
    )


def test_gate_skips_elevenlabs_fetch_when_risk_already_flagged(
    client, db_session, voice_session, monkeypatch
):
    called = False

    def fake_get_conversation(_conversation_id: str) -> dict:
        nonlocal called
        called = True
        return {}

    monkeypatch.setattr(elevenlabs, "get_conversation", fake_get_conversation)

    payload = json.loads(webhook_payload(voice_session.id))
    payload["data"].pop("transcript", None)
    payload["data"]["analysis"]["data_collection_results"]["riesgo_detectado"]["value"] = True

    response = post_webhook(client, json.dumps(payload).encode())
    assert response.status_code == 200
    assert response.json() == {"status": "processed"}
    assert called is False

    event = db_session.query(RiskEvent).one()
    assert event.source == RiskSource.POST_CALL


def test_deploy_agent_does_not_exclude_transcript():
    repo_root = Path(__file__).resolve().parents[2]
    deploy_script = (repo_root / "elevenlabs" / "deploy_agent.py").read_text(encoding="utf-8")
    assert '"exclude_transcript": True' not in deploy_script
    assert '"exclude_transcript": False' in deploy_script
