import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';
import { Conversation, type PartialOptions } from '@elevenlabs/client';

/** Response returned by `POST /api/sesiones` (`backend/app/api/routes/sessions.py`). */
export interface StartSessionResponse {
  readonly session_id: string;
  readonly signed_url: string | null;
  readonly conversation_token?: string | null;
  readonly dynamic_variables: Record<string, string>;
}

/** Minimal surface of an active ElevenLabs voice conversation used by `SessionPage`. */
export interface ActiveVoiceConversation {
  getId(): string;
  isOpen(): boolean;
  setVolume(options: { volume: number }): void;
  setMicMuted(isMuted: boolean): void;
  endSession(): Promise<void>;
}

export type MicrophoneIssueKind = 'denied' | 'not-found' | 'busy' | 'unsupported';

export class MicrophoneAccessError extends Error {
  readonly kind: MicrophoneIssueKind;

  constructor(kind: MicrophoneIssueKind, message: string) {
    super(message);
    this.name = 'MicrophoneAccessError';
    this.kind = kind;
  }
}

export interface VoiceSessionGateway {
  requestMicrophonePermission(): Promise<void>;
  startConversation(options: PartialOptions): Promise<ActiveVoiceConversation>;
}

function classifyMicrophoneError(error: unknown): MicrophoneAccessError {
  if (error instanceof MicrophoneAccessError) {
    return error;
  }
  const name =
    typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return new MicrophoneAccessError(
      'denied',
      'Microphone access is turned off. Allow microphone permission in your browser settings, then tap Start session when you are ready.',
    );
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return new MicrophoneAccessError(
      'not-found',
      'No microphone was detected. Connect an audio input device and tap Start session when you are ready.',
    );
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return new MicrophoneAccessError(
      'busy',
      'Your microphone seems to be in use by another app. Close other audio apps and try again when you are ready.',
    );
  }
  return new MicrophoneAccessError(
    'denied',
    'Could not access your microphone. Check your browser audio permissions and try again when you are ready.',
  );
}

/**
 * Default browser gateway connecting WebRTC/MediaDevices microphone permission checks
 * and the official `@elevenlabs/client` Conversational AI SDK (`Conversation.startSession`).
 */
export const VOICE_SESSION_GATEWAY = new InjectionToken<VoiceSessionGateway>(
  'VOICE_SESSION_GATEWAY',
  {
    providedIn: 'root',
    factory: () => {
      const document = inject(DOCUMENT);
      return {
        async requestMicrophonePermission(): Promise<void> {
          const mediaDevices = document.defaultView?.navigator?.mediaDevices;
          if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
            throw new MicrophoneAccessError(
              'unsupported',
              'Microphone streaming requires a secure connection (HTTPS or localhost) in a supported browser.',
            );
          }
          try {
            const probeStream = await mediaDevices.getUserMedia({ audio: true });
            // Release probe tracks immediately so @elevenlabs/client owns the sole live mic stream.
            for (const track of probeStream.getTracks()) {
              track.stop();
            }
          } catch (error: unknown) {
            throw classifyMicrophoneError(error);
          }
        },
        async startConversation(options: PartialOptions): Promise<ActiveVoiceConversation> {
          return Conversation.startSession(options);
        },
      };
    },
  },
);
