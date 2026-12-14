import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { AudioStateService } from '../../core/services/audio-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { ThemeService } from '../../core/services/theme.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText, VoiceOrb } from '../../shared/ui';

type SessionPhase = 'ready' | 'listening' | 'paused';

/**
 * Epictenes — Voice Session (Stitch: Voice Session · SSA-28).
 * Centered breathing orb with >=60% open breathing space, tabular MM:SS timer,
 * ephemeral live captions, soft wake chime, and calm non-red 024/112 crisis resources.
 */
@Component({
  selector: 'app-session-page',
  standalone: true,
  imports: [SanctuaryBadge, SanctuaryButton, SanctuaryText, VoiceOrb],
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

        @if (prefs.liveCaptions() && phase() === 'listening') {
          <div
            aria-live="polite"
            class="w-full max-w-sm p-gutter-md rounded-xl bg-surface-container-low border border-outline-variant/40 text-center animate-surface-enter"
          >
            <div class="text-label-sm text-secondary mb-1">Live captions · not stored</div>
            <p class="text-body-md text-on-surface">
              Hola. Soy Epictenes. Del uno al diez, ¿cómo te sientes ahora mismo?
            </p>
          </div>
        }
      </div>

      <div class="w-full space-y-gutter-md">
        <div class="flex flex-wrap items-center justify-center gap-gutter-md">
          @if (phase() !== 'listening') {
            <app-sanctuary-button variant="primary" icon="mic" (pressed)="startSession()">
              Start session
            </app-sanctuary-button>
          }
          @if (phase() === 'listening') {
            <app-sanctuary-button variant="secondary" icon="stop_circle" (pressed)="stopSession()">
              Stop session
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

  protected readonly phase = signal<SessionPhase>('ready');
  protected readonly elapsedSeconds = signal<number>(0);

  private timerId: ReturnType<typeof setInterval> | null = null;

  protected readonly statusLabel = computed(() => {
    switch (this.phase()) {
      case 'listening':
        return 'Listening';
      case 'paused':
        return 'Session paused';
      default:
        return 'Ready to listen';
    }
  });

  protected readonly guidanceText = computed(() => {
    switch (this.phase()) {
      case 'listening':
        return 'Take your time. Speak whenever you are ready.';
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
    this.phase.set('listening');
    this.playSoftChime();
    this.clearTimer();
    this.timerId = setInterval(() => {
      this.elapsedSeconds.update((value) => value + 1);
    }, 1000);
  }

  protected stopSession(): void {
    this.clearTimer();
    this.phase.set(this.elapsedSeconds() > 0 ? 'paused' : 'ready');
  }

  ngOnDestroy(): void {
    this.clearTimer();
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
      osc.type = 'sine';
      osc.frequency.setValueAtTime(432, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // Ignore autoplay restrictions before user gesture.
    }
  }
}
