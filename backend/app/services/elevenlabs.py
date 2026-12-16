"""Cliente mínimo de la API de ElevenLabs.

La API key solo vive en el backend. El navegador recibe una signed URL de un solo uso
para abrir la conversación con el agente privado, y escucha el audio de sesiones pasadas
a través del proxy autenticado del backend.
"""

from typing import Any

import httpx

from app.core.config import get_settings


class ElevenLabsError(Exception):
    pass


class ElevenLabsNotFoundError(ElevenLabsError):
    pass


def get_signed_url() -> str:
    settings = get_settings()
    try:
        response = httpx.get(
            f"{settings.elevenlabs_api_base}/v1/convai/conversation/get-signed-url",
            params={"agent_id": settings.elevenlabs_agent_id},
            headers={"xi-api-key": settings.elevenlabs_api_key.get_secret_value()},
            timeout=10.0,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise ElevenLabsError(f"No se pudo obtener la signed URL: {exc}") from exc

    signed_url = response.json().get("signed_url")
    if not signed_url:
        raise ElevenLabsError("La respuesta de ElevenLabs no incluye signed_url")
    return signed_url


def get_conversation_token() -> str:
    """Token WebRTC de un solo uso para el SDK nativo de Android (LiveKit/ElevenLabs)."""
    settings = get_settings()
    try:
        response = httpx.get(
            f"{settings.elevenlabs_api_base}/v1/convai/conversation/token",
            params={"agent_id": settings.elevenlabs_agent_id},
            headers={"xi-api-key": settings.elevenlabs_api_key.get_secret_value()},
            timeout=10.0,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise ElevenLabsError(f"No se pudo obtener el token de conversación: {exc}") from exc

    token = response.json().get("token")
    if not token:
        raise ElevenLabsError("La respuesta de ElevenLabs no incluye token")
    return token


def get_conversation(conversation_id: str) -> dict[str, Any]:
    """Obtiene los metadatos y el análisis de una conversación en ElevenLabs."""
    settings = get_settings()
    try:
        response = httpx.get(
            f"{settings.elevenlabs_api_base}/v1/convai/conversations/{conversation_id}",
            headers={"xi-api-key": settings.elevenlabs_api_key.get_secret_value()},
            timeout=15.0,
        )
        if response.status_code == 404:
            raise ElevenLabsNotFoundError("Conversación no encontrada en ElevenLabs")
        response.raise_for_status()
    except ElevenLabsNotFoundError:
        raise
    except httpx.HTTPError as exc:
        raise ElevenLabsError(
            f"No se pudo consultar la conversación en ElevenLabs: {exc}"
        ) from exc

    data = response.json()
    return data if isinstance(data, dict) else {}


def get_conversation_audio(conversation_id: str) -> tuple[bytes, str]:
    """Descarga el audio completo de una conversación en ElevenLabs (proxy server-side)."""
    settings = get_settings()
    try:
        response = httpx.get(
            f"{settings.elevenlabs_api_base}/v1/convai/conversations/{conversation_id}/audio",
            headers={"xi-api-key": settings.elevenlabs_api_key.get_secret_value()},
            timeout=30.0,
        )
        if response.status_code == 404:
            raise ElevenLabsNotFoundError("Audio no encontrado en ElevenLabs")
        response.raise_for_status()
    except ElevenLabsNotFoundError:
        raise
    except httpx.HTTPError as exc:
        raise ElevenLabsError(f"No se pudo obtener el audio de ElevenLabs: {exc}") from exc

    content_type = response.headers.get("content-type", "audio/mpeg").split(";")[0].strip()
    return response.content, content_type or "audio/mpeg"


def delete_conversation(conversation_id: str) -> None:
    """Borra la conversación y su audio en ElevenLabs (idempotente si ya no existe)."""
    settings = get_settings()
    try:
        response = httpx.delete(
            f"{settings.elevenlabs_api_base}/v1/convai/conversations/{conversation_id}",
            headers={"xi-api-key": settings.elevenlabs_api_key.get_secret_value()},
            timeout=15.0,
        )
        if response.status_code == 404:
            return
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise ElevenLabsError(f"No se pudo borrar la conversación en ElevenLabs: {exc}") from exc
