import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { DisconnectionDetails, Mode } from '@elevenlabs/client';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AudioStateService } from '../../core/services/audio-state.service';
import { AuthService, extractApiError } from '../../core/services/auth.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { SanctuaryStoreService } from '../../core/services/sanctuary-store.service';
import { ThemeService } from '../../core/services/theme.service';
import {
  type ActiveVoiceConversation,
  MicrophoneAccessError,
  type StartSessionResponse,
  VOICE_SESSION_GATEWAY,
} from '../../core/services/voice-session.gateway';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText, VoiceOrb } from '../../shared/ui';

export type SessionPhase = 'ready' | 'connecting' | 'listening' | 'paused';
export type SessionErrorKind = 'microphone' | 'unverified-email' | 'unauthorized' | 'connection';

export interface EphemeralCaption {
  readonly speaker: 'agent' | 'user';
  readonly text: string;
}

export interface SessionErrorBanner {
  readonly kind: SessionErrorKind;
  readonly title: string;
  readonly message: string;
}

/**
 * Epictenes — Voice Session (Stitch: Voice Session · SSA-28 & SSA-60).
 * Centered breathing orb with >=60% open breathing space, tabular MM:SS timer,
 * live ElevenLabs Conversational AI voice audio via `POST /api/sesiones`,
 * live captions (ephemeral in browser memory and never stored in MySQL; ElevenLabs retains
 * audio/transcripts for up to 30 days, deletable anytime), and calm warm-amber (strictly non-red) notices.
 */
@Component({
  selector: 'app-session-page',
  standalone: true,
  imports: [RouterLink, SanctuaryBadge, SanctuaryButton, SanctuaryText, VoiceOrb],
  template: `
    <section
      class="min-h-[calc(100dvh-13rem)] flex flex-col items-center justify-between gap-gutter-lg py-gutter-sm animate-surface-enter"
    >
      <div class="flex flex-col items-center gap-gutter-sm">
        <app-sanctuary-badge variant="status">{{ statusLabel() }}</app-sanctuary-badge>
        <app-sanctuary-text variant="mono">{{ formattedTimer() }}</app-sanctuary-text>
      </div>

      <div class="flex flex-col items-center gap-gutter-lg my-auto w-full">
        <app-voice-orb [orbStyle]="theme.orbStyle()" [active]="phase() === 'listening'" size="lg" />

        <div class="text-center space-y-gutter-xs max-w-xs">
          <app-sanctuary-text variant="headline">A quiet space to speak</app-sanctuary-text>
          <app-sanctuary-text variant="body">{{ guidanceText() }}</app-sanctuary-text>
        </div>

        @if (errorBanner(); as banner) {
          <div
            role="alert"
            class="w-full max-w-sm p-gutter-md rounded-xl bg-error-container text-on-error-container border border-error/40 text-center space-y-gutter-xs animate-surface-enter"
          >
            <div class="text-label-md font-bold">{{ banner.title }}</div>
            <p class="text-body-md">{{ banner.message }}</p>

            @if (banner.kind === 'unverified-email') {
              <div class="pt-gutter-xs flex flex-wrap items-center justify-center gap-gutter-sm">
                <button
                  type="button"
                  [disabled]="resendingVerification()"
                  (click)="resendVerificationEmail()"
                  class="px-gutter-md py-gutter-xs rounded-full bg-surface-container text-on-surface text-label-sm font-bold border border-outline-variant hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {{ resendingVerification() ? 'Sending…' : 'Resend verification email' }}
                </button>
                <a
                  routerLink="/verify-email"
                  class="text-label-sm font-bold underline underline-offset-2"
                >
                  Verification help
                </a>
              </div>
              @if (verificationNotice()) {
                <p class="text-label-sm pt-gutter-xs">{{ verificationNotice() }}</p>
              }
            }

            @if (banner.kind === 'unauthorized') {
              <div class="pt-gutter-xs">
                <a routerLink="/login" class="text-label-sm font-bold underline underline-offset-2">
                  Sign in again
                </a>
              </div>
            }
          </div>
        }

        @if (prefs.liveCaptions() && phase() === 'listening') {
          <div
            aria-live="polite"
            data-testid="live-captions-panel"
            class="w-full max-w-sm p-gutter-md rounded-xl bg-surface-container-low border border-outline-variant/40 text-center animate-surface-enter"
          >
            <div class="text-label-sm text-secondary mb-1">
              @if (liveCaption(); as caption) {
                {{ caption.speaker === 'agent' ? 'Epictenes' : 'You' }} · Live captions · 30d ElevenLabs retention
              } @else {
                Live captions · 30d ElevenLabs retention
              }
            </div>
            @if (liveCaption(); as caption) {
              <p class="text-body-md text-on-surface">{{ caption.text }}</p>
            } @else {
              <p class="text-body-md text-on-surface-variant">Listening for the first words…</p>
            }
          </div>
        }
      </div>

      <div class="w-full space-y-gutter-md">
        <div class="flex flex-wrap items-center justify-center gap-gutter-md">
          @if (phase() === 'listening') {
            <app-sanctuary-button variant="secondary" icon="stop_circle" (pressed)="stopSession()">
              Stop session
            </app-sanctuary-button>
          } @else {
            <app-sanctuary-button
              variant="primary"
              [icon]="phase() === 'connecting' ? 'graphic_eq' : 'mic'"
              [disabled]="phase() === 'connecting'"
              (pressed)="startSession()"
            >
              {{ phase() === 'connecting' ? 'Connecting…' : 'Start session' }}
            </app-sanctuary-button>
          }
        </div>

        <!-- Always-accessible calm crisis resources (SSA-28, warm amber — never red) -->
        <p class="text-center text-label-sm text-on-surface-variant">
          ¿Necesitas ayuda inmediata? Llama al
          <a href="tel:024" class="text-error font-bold underline-offset-2 hover:underline">024</a>
          o al
          <a href="tel:112" class="text-error font-bold underline-offset-2 hover:underline">112</a>
          (24h, gratuito).
        </p>
      </div>
    </section>
  `,
})
export class SessionPage implements OnDestroy {
  protected readonly theme = inject(ThemeService);
  protected readonly prefs = inject(PreferencesService);
  protected readonly audio = inject(AudioStateService);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(SanctuaryStoreService);
  private readonly voiceGateway = inject(VOICE_SESSION_GATEWAY);

  protected readonly phase = signal<SessionPhase>('ready');
  protected readonly agentMode = signal<Mode>('listening');
  protected readonly elapsedSeconds = signal<number>(0);
  protected readonly liveCaption = signal<EphemeralCaption | null>(null);
  protected readonly errorBanner = signal<SessionErrorBanner | null>(null);
  protected readonly resendingVerification = signal<boolean>(false);
  protected readonly verificationNotice = signal<string>('');

  private readonly conversation = signal<ActiveVoiceConversation | null>(null);
  private timerId: ReturnType<typeof setInterval> | null = null;
  private connectionAttempt = 0;
  private activeSessionId = '';
  private activeConversationId = '';

  constructor() {
    effect(() => {
      const active = this.conversation();
      const volume = this.audio.effectiveVolume();
      if (active) {
        active.setVolume({ volume });
      }
    });

    effect(() => {
      if (!this.prefs.liveCaptions()) {
        this.liveCaption.set(null);
      }
    });
  }

  protected readonly statusLabel = computed(() => {
    switch (this.phase()) {
      case 'connecting':
        return 'Connecting…';
      case 'listening':
        return this.agentMode() === 'speaking' ? 'Epictenes speaking' : 'Listening';
      case 'paused':
        return 'Session paused';
      default:
        return 'Ready to listen';
    }
  });

  protected readonly guidanceText = computed(() => {
    switch (this.phase()) {
      case 'connecting':
        return 'Preparing your quiet space…';
      case 'listening':
        return this.agentMode() === 'speaking'
          ? 'Epictenes is speaking. Feel free to interrupt anytime.'
          : 'Take your time. Speak whenever you are ready.';
      case 'paused':
        return 'Session paused. Tap start when you want to continue.';
      default:
        return 'Take a slow breath. Tap start when you are ready.';
    }
  });

  protected readonly formattedTimer = computed(() => {
    const total = this.elapsedSeconds();
    const mins = String(Math.floor(total / 60)).padStart(2, '0');
    const secs = String(total % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  });

  protected startSession(): void {
    if (this.phase() === 'connecting' || this.phase() === 'listening') {
      return;
    }
    void this.connectLiveSession();
  }

  protected stopSession(): void {
    this.connectionAttempt += 1;
    const active = this.conversation();
    const sessionId = this.activeSessionId;
    const conversationId = this.activeConversationId || active?.getId() || '';
    this.conversation.set(null);
    this.clearTimer();
    this.liveCaption.set(null);
    this.agentMode.set('listening');
    this.phase.set(this.elapsedSeconds() > 0 ? 'paused' : 'ready');

    if (active) {
      void active
        .endSession()
        .catch(() => undefined)
        .finally(() => {
          this.syncSessionRecord(sessionId, conversationId);
        });
    } else {
      this.syncSessionRecord(sessionId, conversationId);
    }
  }

  protected resendVerificationEmail(): void {
    if (this.resendingVerification()) {
      return;
    }
    this.resendingVerification.set(true);
    this.verificationNotice.set('');
    this.auth.resendVerification().subscribe({
      next: (res) => {
        this.resendingVerification.set(false);
        this.verificationNotice.set(
          res.detail || 'Verification email sent. Check your inbox and try again.',
        );
      },
      error: (err: unknown) => {
        this.resendingVerification.set(false);
        this.verificationNotice.set(
          extractApiError(err, 'Could not resend the verification email right now.'),
        );
      },
    });
  }

  ngOnDestroy(): void {
    this.connectionAttempt += 1;
    const active = this.conversation();
    const sessionId = this.activeSessionId;
    const conversationId = this.activeConversationId || active?.getId() || '';
    this.conversation.set(null);
    this.clearTimer();
    this.liveCaption.set(null);

    if (active) {
      void active
        .endSession()
        .catch(() => undefined)
        .finally(() => {
          this.syncSessionRecord(sessionId, conversationId);
        });
    }
  }

  private syncSessionRecord(sessionId: string, conversationId: string): void {
    if (sessionId && conversationId) {
      this.store.linkConversation(sessionId, conversationId).subscribe(() => {
        this.store.refreshAll().subscribe();
      });
    } else if (sessionId) {
      this.store.refreshAll().subscribe();
    }
  }

  private async connectLiveSession(): Promise<void> {
    const attemptId = ++this.connectionAttempt;
    this.errorBanner.set(null);
    this.verificationNotice.set('');
    this.liveCaption.set(null);
    this.agentMode.set('listening');
    this.phase.set('connecting');

    try {
      // 1. Request microphone permission before creating a backend session so denied access never wastes a session.
      await this.voiceGateway.requestMicrophonePermission();
      if (attemptId !== this.connectionAttempt) {
        return;
      }

      // 2. Request signed URL and dynamic memory variables from FastAPI (`POST /api/sesiones`).
      const sessionData = await firstValueFrom(
        this.api.post<StartSessionResponse>('/api/sesiones', {}),
      );
      if (attemptId !== this.connectionAttempt) {
        return;
      }
      if (!sessionData.signed_url) {
        throw new Error(
          'Could not establish a voice link right now. Take a breath and try again in a moment.',
        );
      }
      this.activeSessionId = sessionData.session_id;
      this.activeConversationId = '';

      // 3. Open the live voice conversation via `@elevenlabs/client`.
      let disconnectedDuringStartup = false;
      const conv = await this.voiceGateway.startConversation({
        signedUrl: sessionData.signed_url,
        dynamicVariables: sessionData.dynamic_variables,
        stripAudioTags: true,
        onConversationCreated: (created) => {
          created.setVolume({ volume: this.audio.effectiveVolume() });
        },
        onConnect: ({ conversationId }) => {
          if (attemptId !== this.connectionAttempt) {
            return;
          }
          this.activeConversationId = conversationId;
          this.store.linkConversation(sessionData.session_id, conversationId).subscribe();
        },
        onModeChange: ({ mode }) => {
          if (attemptId === this.connectionAttempt) {
            this.agentMode.set(mode);
          }
        },
        onMessage: (payload) => {
          if (attemptId !== this.connectionAttempt || !this.prefs.liveCaptions()) {
            return;
          }
          const text = payload.message?.trim();
          if (!text) {
            return;
          }
          const speaker = payload.role === 'agent' || payload.source === 'ai' ? 'agent' : 'user';
          this.liveCaption.set({ speaker, text });
        },
        onAgentResponseCorrection: ({ corrected_agent_response }) => {
          if (attemptId !== this.connectionAttempt || !this.prefs.liveCaptions()) {
            return;
          }
          const text = corrected_agent_response?.trim();
          if (text && this.liveCaption()?.speaker === 'agent') {
            this.liveCaption.set({ speaker: 'agent', text });
          }
        },
        onError: (message) => {
          if (attemptId !== this.connectionAttempt) {
            return;
          }
          this.errorBanner.set({
            kind: 'connection',
            title: 'Voice connection interrupted',
            message:
              typeof message === 'string' && message.trim()
                ? message.trim()
                : 'Connection with Epictenes encountered an interruption. Take a breath and start a new session whenever you are ready.',
          });
        },
        onDisconnect: (details) => {
          if (attemptId !== this.connectionAttempt) {
            return;
          }
          disconnectedDuringStartup = true;
          this.handleRemoteDisconnect(details);
        },
      });

      if (attemptId !== this.connectionAttempt || disconnectedDuringStartup) {
        await conv.endSession().catch(() => undefined);
        return;
      }

      if (!this.activeConversationId) {
        this.activeConversationId = conv.getId();
      }
      conv.setVolume({ volume: this.audio.effectiveVolume() });
      this.conversation.set(conv);
      this.elapsedSeconds.set(0);
      this.phase.set('listening');
      this.playSoftChime();
      this.clearTimer();
      this.timerId = setInterval(() => {
        this.elapsedSeconds.update((value) => value + 1);
      }, 1000);
    } catch (error: unknown) {
      if (attemptId !== this.connectionAttempt) {
        return;
      }
      this.clearTimer();
      this.conversation.set(null);
      this.liveCaption.set(null);
      this.agentMode.set('listening');
      this.phase.set(this.elapsedSeconds() > 0 ? 'paused' : 'ready');
      this.errorBanner.set(this.buildErrorBanner(error));
    }
  }

  private handleRemoteDisconnect(details?: DisconnectionDetails): void {
    this.connectionAttempt += 1;
    const active = this.conversation();
    const sessionId = this.activeSessionId;
    const conversationId = this.activeConversationId || active?.getId() || '';
    this.clearTimer();
    this.conversation.set(null);
    this.liveCaption.set(null);
    this.agentMode.set('listening');
    this.phase.set(this.elapsedSeconds() > 0 ? 'paused' : 'ready');
    this.syncSessionRecord(sessionId, conversationId);

    if (details?.reason === 'error') {
      this.errorBanner.set({
        kind: 'connection',
        title: 'Voice connection interrupted',
        message:
          details.message?.trim() ||
          'The live voice connection closed unexpectedly. Tap Start session whenever you want to reconnect.',
      });
    }
  }

  private buildErrorBanner(error: unknown): SessionErrorBanner {
    if (error instanceof MicrophoneAccessError) {
      return {
        kind: 'microphone',
        title: 'Microphone access needed',
        message: error.message,
      };
    }

    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) {
        return {
          kind: 'unverified-email',
          title: 'Verify your email to begin',
          message: extractApiError(
            error,
            'Please verify your email address before starting a live voice session.',
          ),
        };
      }
      if (error.status === 401) {
        return {
          kind: 'unauthorized',
          title: 'Session expired',
          message: extractApiError(error, 'Please sign in again to start a voice session.'),
        };
      }
      return {
        kind: 'connection',
        title: 'Voice connection unavailable',
        message: extractApiError(
          error,
          'Could not connect the live voice session right now. Take a slow breath and try again in a moment.',
        ),
      };
    }

    return {
      kind: 'connection',
      title: 'Voice connection unavailable',
      message:
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : 'Could not connect the live voice session right now. Take a slow breath and try again in a moment.',
    };
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private playSoftChime(): void {
    if (!this.prefs.softWakeChime() || this.audio.muted() || typeof window === 'undefined') {
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    try {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const peakGain = Math.max(0.0002, 0.06 * this.audio.effectiveVolume());
      osc.type = 'sine';
      osc.frequency.setValueAtTime(432, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(peakGain, ctx.currentTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        void ctx.close().catch(() => undefined);
      };
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // Ignore autoplay restrictions before user gesture.
    }
  }
}
