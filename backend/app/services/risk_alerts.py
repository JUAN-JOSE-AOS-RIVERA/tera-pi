"""Aviso al administrador de cada evento de riesgo (SSA-16, docs/protocolo-crisis.md).

El aviso es un email a ADMIN_ALERT_EMAIL con solo tres datos: el id del evento, la fecha y
la fuente. Nada de salud: ni el motivo, ni el usuario, ni la sesión, ni lo que dijo la
persona. Con el id, el administrador revisa el evento en la VPS y lo marca como revisado
(app.tasks.risk_events).

El email se envía en segundo plano (BackgroundTasks), después de responder: si falla, el
agente ya tiene su respuesta y el protocolo de crisis sigue igual. El fallo queda en el log.
"""

import logging
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime

from app.core.config import get_settings
from app.db.models import RiskEvent
from app.services.email import EmailMessage, EmailSender

logger = logging.getLogger(__name__)

SOURCE_LABELS = {
    "tool": "el agente, durante la llamada (registrar-riesgo)",
    "phq9_item9": "el ítem 9 del PHQ-9, durante la llamada",
    "post_call": "el análisis post-llamada de ElevenLabs",
    "gate": "la puerta post-llamada del backend (el agente NO lo marcó)",
}


@dataclass(frozen=True)
class RiskAlert:
    """Lo único que sale del backend en el aviso. Sin datos de salud."""

    event_id: int
    created_at: datetime
    source: str

    @classmethod
    def from_event(cls, event: RiskEvent) -> "RiskAlert":
        return cls(event_id=event.id, created_at=event.created_at, source=event.source)


def alerts_for(events: Iterable[RiskEvent]) -> list[RiskAlert]:
    """Copia los datos del aviso. Se llama después del commit (el id ya existe) y antes de
    responder: la sesión de base de datos se cierra antes de que corra la tarea en segundo
    plano."""
    return [RiskAlert.from_event(e) for e in events]


def message(to: str, alert: RiskAlert) -> EmailMessage:
    when = alert.created_at.strftime("%Y-%m-%d %H:%M UTC")
    source = SOURCE_LABELS.get(alert.source, alert.source)
    return EmailMessage(
        to=to,
        subject=f"Tera-pi: evento de riesgo #{alert.event_id}",
        text=(
            f"Se ha registrado el evento de riesgo #{alert.event_id}.\n\n"
            f"Fecha: {when}\n"
            f"Fuente: {source}\n\n"
            "Revísalo en la VPS según docs/protocolo-crisis.md y márcalo como revisado:\n\n"
            f"  .venv/bin/python -m app.tasks.risk_events revisar {alert.event_id}\n\n"
            "Este email no lleva datos de salud a propósito."
        ),
    )


def send(sender: EmailSender, alerts: list[RiskAlert]) -> None:
    """Envía un email por evento. Nunca lanza: corre después de responder al agente."""
    to = get_settings().admin_alert_email.strip()
    for alert in alerts:
        if not to:
            logger.warning(
                "Evento de riesgo #%d sin aviso: falta ADMIN_ALERT_EMAIL", alert.event_id
            )
            continue
        try:
            sender.send(message(to, alert))
        except Exception:
            # Cualquier fallo (no solo EmailError): el aviso no debe romper nada. Solo el id.
            logger.exception("No se pudo enviar el aviso del evento de riesgo #%d", alert.event_id)
        else:
            logger.info("Aviso enviado del evento de riesgo #%d", alert.event_id)
