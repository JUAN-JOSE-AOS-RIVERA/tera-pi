"""Envío de emails (ADR-004, regla 10)."""

import json

import httpx
import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.services import auth_emails
from app.services.email import EmailError, EmailMessage
from app.services.email.brevo import BrevoEmailSender
from app.services.email.console import ConsoleEmailSender

MESSAGE = EmailMessage(to="laura@example.com", subject="Asunto", text="Texto")


def brevo(handler) -> BrevoEmailSender:
    return BrevoEmailSender(
        api_key="xkeysib-secret",
        from_address="no-responder@pygmalion.cloud",
        from_name="Epictenes",
        transport=httpx.MockTransport(handler),
    )


def test_brevo_sends_expected_request():
    requests = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(201, json={"messageId": "<id@brevo>"})

    brevo(handler).send(MESSAGE)

    (request,) = requests
    assert request.method == "POST"
    assert str(request.url) == "https://api.brevo.com/v3/smtp/email"
    assert request.headers["api-key"] == "xkeysib-secret"
    assert json.loads(request.content) == {
        "sender": {"email": "no-responder@pygmalion.cloud", "name": "Epictenes"},
        "to": [{"email": "laura@example.com"}],
        "subject": "Asunto",
        "textContent": "Texto",
    }


def test_brevo_error_raises_email_error_without_details():
    sender = brevo(lambda request: httpx.Response(400, json={"message": "laura@example.com"}))
    with pytest.raises(EmailError) as excinfo:
        sender.send(MESSAGE)
    assert "400" in str(excinfo.value)
    assert "laura@example.com" not in str(excinfo.value)


def test_brevo_network_error_raises_email_error():
    def handler(request):
        raise httpx.ConnectTimeout("timeout")

    with pytest.raises(EmailError):
        brevo(handler).send(MESSAGE)


def test_console_sender_writes_to_log(caplog):
    with caplog.at_level("INFO"):
        ConsoleEmailSender().send(MESSAGE)
    assert "laura@example.com" in caplog.text
    assert "Asunto" in caplog.text


def test_send_quietly_logs_failure_without_address_or_link(caplog):
    class Broken:
        def send(self, message):
            raise EmailError("Brevo respondió 500")

    message = auth_emails.verification("laura@example.com", "Laura", "token-secreto")
    with caplog.at_level("WARNING"):
        auth_emails.send_quietly(Broken(), message, "user-1")

    assert "user-1" in caplog.text
    assert "laura@example.com" not in caplog.text
    assert "token-secreto" not in caplog.text


def test_links_put_token_after_hash():
    message = auth_emails.password_reset("laura@example.com", "Laura", "abc")
    assert "http://localhost:4200/restablecer#token=abc" in message.text


def production_env(monkeypatch, **overrides):
    env = {
        "ENVIRONMENT": "production",
        "ALLOW_DEV_AUTH": "false",
        "EMAIL_BACKEND": "brevo",
        "BREVO_API_KEY": "xkeysib-secret",
        "FRONTEND_BASE_URL": "https://tera-pi.pygmalion.cloud",
    }
    env.update(overrides)
    for key, value in env.items():
        monkeypatch.setenv(key, value)


def test_production_accepts_brevo(monkeypatch):
    production_env(monkeypatch)
    assert Settings(_env_file=None).email_backend == "brevo"


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"EMAIL_BACKEND": "console"}, "EMAIL_BACKEND"),
        ({"BREVO_API_KEY": ""}, "BREVO_API_KEY"),
        ({"FRONTEND_BASE_URL": "http://tera-pi.pygmalion.cloud"}, "FRONTEND_BASE_URL"),
        ({"ADMIN_ALERT_EMAIL": ""}, "ADMIN_ALERT_EMAIL"),
    ],
)
def test_production_rejects_incomplete_email_config(monkeypatch, overrides, message):
    production_env(monkeypatch, **overrides)
    with pytest.raises(ValidationError, match=message):
        Settings(_env_file=None)
