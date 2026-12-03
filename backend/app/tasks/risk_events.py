"""Eventos de riesgo: ver los pendientes y marcarlos como revisados (SSA-16).

Cada evento de riesgo envía un aviso por email al administrador (app.services.risk_alerts).
Después de revisarlo según docs/protocolo-crisis.md, se marca en la VPS:

    .venv/bin/python -m app.tasks.risk_events pendientes
    .venv/bin/python -m app.tasks.risk_events revisar 42

Igual que el aviso, la lista no enseña datos de salud: solo el id, la fecha y la fuente.
"""

import argparse
import sys
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import RiskEvent, utcnow
from app.db.session import get_sessionmaker


def pending(db: Session) -> list[RiskEvent]:
    return list(
        db.scalars(select(RiskEvent).where(RiskEvent.reviewed_at.is_(None)).order_by(RiskEvent.id))
    )


def mark_reviewed(db: Session, event_id: int) -> str:
    """Marca el evento como revisado y devuelve el mensaje para la terminal.

    Lanza LookupError si el evento no existe. Si ya estaba revisado, no cambia la fecha.
    """
    event = db.get(RiskEvent, event_id)
    if event is None:
        raise LookupError(f"No existe el evento de riesgo #{event_id}")
    if event.reviewed_at is not None:
        return f"El evento #{event_id} ya estaba revisado ({event.reviewed_at:%Y-%m-%d %H:%M} UTC)"
    event.reviewed_at = utcnow()
    db.commit()
    return f"Evento #{event_id} marcado como revisado"


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.tasks.risk_events")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("pendientes", help="lista los eventos sin revisar")
    review = commands.add_parser("revisar", help="marca un evento como revisado")
    review.add_argument("event_id", type=int)
    args = parser.parse_args(argv)

    with get_sessionmaker()() as db:
        if args.command == "pendientes":
            events = pending(db)
            for e in events:
                print(f"#{e.id}  {e.created_at:%Y-%m-%d %H:%M} UTC  {e.source}")
            print(f"{len(events)} eventos sin revisar")
            return 0
        try:
            print(mark_reviewed(db, args.event_id))
        except LookupError as exc:
            print(exc, file=sys.stderr)
            return 1
        return 0


if __name__ == "__main__":
    sys.exit(main())
