"""Envío de emails (ADR-004, regla 10).

El resto del código solo conoce `EmailSender`: cambiar de proveedor es una clase nueva y una
variable de entorno (EMAIL_BACKEND).

- `brevo`: Brevo Transactional Email (servidores en la UE), por su API HTTP v3.
- `console`: solo escribe el email en el log. Para desarrollo local.
- Los tests usan un sender falso (tests/conftest.py).
"""

from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

from app.core.config import get_settings


@dataclass(frozen=True)
class EmailMessage:
    to: str
    subject: str
    text: str


class EmailError(Exception):
    """El proveedor no ha aceptado el email."""


class EmailSender(Protocol):
    def send(self, message: EmailMessage) -> None:
        """Envía el email. Lanza EmailError si no se puede."""
        ...


@lru_cache
def get_email_sender() -> EmailSender:
    settings = get_settings()
    if settings.email_backend == "brevo":
        from app.services.email.brevo import BrevoEmailSender

        return BrevoEmailSender.from_settings(settings)
    from app.services.email.console import ConsoleEmailSender

    return ConsoleEmailSender()
