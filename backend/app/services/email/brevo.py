"""Sender de Brevo (antes Sendinblue) Transactional Email, por su API HTTP v3.

POST {api_base}/v3/smtp/email con la API key en la cabecera `api-key`.
Servidores en la UE (ADR-004, regla 10).
"""

import httpx

from app.core.config import Settings
from app.services.email import EmailError, EmailMessage


class BrevoEmailSender:
    def __init__(
        self,
        *,
        api_key: str,
        from_address: str,
        from_name: str,
        api_base: str = "https://api.brevo.com",
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._url = f"{api_base}/v3/smtp/email"
        self._api_key = api_key
        self._sender = {"email": from_address, "name": from_name}
        self._transport = transport

    @classmethod
    def from_settings(cls, settings: Settings) -> "BrevoEmailSender":
        key = settings.brevo_api_key.get_secret_value() if settings.brevo_api_key else ""
        return cls(
            api_key=key,
            from_address=settings.email_from_address,
            from_name=settings.email_from_name,
            api_base=settings.brevo_api_base,
        )

    def send(self, message: EmailMessage) -> None:
        body = {
            "sender": self._sender,
            "to": [{"email": message.to}],
            "subject": message.subject,
            "textContent": message.text,
        }
        headers = {
            "api-key": self._api_key,
            "accept": "application/json",
        }
        try:
            with httpx.Client(transport=self._transport, timeout=10.0) as client:
                response = client.post(self._url, json=body, headers=headers)
                response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            # Solo el código: la respuesta podría repetir la dirección de destino.
            raise EmailError(f"Brevo respondió {exc.response.status_code}") from None
        except httpx.HTTPError as exc:
            raise EmailError(f"Brevo no responde ({type(exc).__name__})") from None
