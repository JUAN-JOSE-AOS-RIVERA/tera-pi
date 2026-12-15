import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { SanctuaryButton, SanctuaryText } from './index';

const PLAYBACK_RATES: readonly number[] = [1, 1.25, 1.5, 0.85];

/**
 * Calm, tactile Epictenes Sanctuary session audio player for `/history/:id`.
 * Streams from `GET /api/sesiones/{id}/audio` with `crossorigin="use-credentials"` (ADR-004),
 * falling back cleanly to interactive preview playback for local demo sessions.
 * Strictly no red anywhere — delete confirmation uses warm ochre (`caution` / `error-container`).
 */
@Component({
  selector: 'app-session-audio-player',
  standalone: true,
  imports: [SanctuaryButton, SanctuaryText],
  template: `
    <div
      class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
    >
      <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div class="flex items-center gap-gutter-sm">
          <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
            headphones
          </span>
          <app-sanctuary-text variant="label">Session recording</app-sanctuary-text>
        </div>

        @if (available()) {
          <span
            class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-label-sm text-on-surface-variant"
          >
            ElevenLabs · {{ retentionDays() }}d retention
          </span>
        } @else {
          <span
            class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-label-sm text-on-surface-variant"
          >
            Audio removed
          </span>
        }
      </div>

      @if (!available()) {
        <app-sanctuary-text variant="body">
          The audio recording for this session is no longer stored. Your encrypted summary,
          reflection note, and guidelines remain available below.
        </app-sanctuary-text>
      } @else {
        <!-- Hidden native audio element wired to authenticated backend proxy -->
        <audio
          #audioEl
          preload="none"
          crossorigin="use-credentials"
          [src]="audioUrl() || null"
          (loadedmetadata)="onMetadataLoaded()"
          (timeupdate)="onTimeUpdate()"
          (ended)="onEnded()"
          (error)="onAudioError()"
        ></audio>

        <!-- Transport + Scrubber -->
        <div class="flex items-center gap-gutter-md">
          <button
            type="button"
            [attr.aria-label]="playing() ? 'Pause session recording' : 'Play session recording'"
            (click)="togglePlay()"
            class="w-12 h-12 rounded-full bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container flex items-center justify-center shrink-0 shadow-sm transition-colors duration-200 active:scale-[0.97] cursor-pointer"
          >
            <span class="material-symbols-outlined text-[26px]" aria-hidden="true">
              {{ playing() ? 'pause' : 'play_arrow' }}
            </span>
          </button>

          <div class="flex-1 min-w-0 space-y-1.5">
            <div class="relative flex items-center">
              <div
                class="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden pointer-events-none"
              >
                <div
                  class="h-full rounded-full bg-primary transition-all duration-150"
                  [style.width.%]="progressPercent()"
                ></div>
              </div>
              <input
                type="range"
                min="0"
                [max]="effectiveDuration()"
                [value]="currentTime()"
                (input)="onSeek($event)"
                aria-label="Seek session audio"
                class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>

            <div class="flex items-center justify-between text-mono-md text-[12px] text-on-surface-variant">
              <span>{{ formatTime(currentTime()) }}</span>
              <span>{{ formatTime(effectiveDuration()) }}</span>
            </div>
          </div>
        </div>

        <!-- Secondary Controls: -15s, +15s, Speed, Delete -->
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-1">
          <div class="flex items-center gap-gutter-xs">
            <button
              type="button"
              aria-label="Rewind 15 seconds"
              (click)="skip(-15)"
              class="px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high text-label-sm font-bold text-on-surface-variant inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">replay_10</span>
              <span>-15s</span>
            </button>
            <button
              type="button"
              aria-label="Forward 15 seconds"
              (click)="skip(15)"
              class="px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high text-label-sm font-bold text-on-surface-variant inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>+15s</span>
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">forward_10</span>
            </button>
            <button
              type="button"
              aria-label="Change playback speed"
              (click)="cycleSpeed()"
              class="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-mono-md text-[12px] transition-colors cursor-pointer"
            >
              {{ playbackRate() }}x
            </button>
          </div>

          @if (!confirmDelete()) {
            <button
              type="button"
              (click)="confirmDelete.set(true)"
              class="text-label-sm font-bold text-error hover:underline cursor-pointer"
            >
              Delete audio
            </button>
          }
        </div>

        @if (previewFallback()) {
          <p class="text-label-sm text-on-surface-variant">
            Preview playback active · live recordings stream privately via
            <span class="font-mono text-[11px]">/api/sesiones/{{ sessionId() }}/audio</span>.
          </p>
        }

        @if (confirmDelete()) {
          <div
            role="alert"
            class="p-gutter-sm rounded-md bg-error-container text-on-error-container space-y-gutter-sm"
          >
            <p class="text-body-md">
              Remove this voice recording from ElevenLabs? Your written summary and notes will stay.
            </p>
            <div class="flex items-center gap-gutter-sm">
              <app-sanctuary-button variant="caution" (pressed)="handleDeleteConfirm()">
                Remove audio
              </app-sanctuary-button>
              <app-sanctuary-button variant="secondary" (pressed)="confirmDelete.set(false)">
                Cancel
              </app-sanctuary-button>
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class SessionAudioPlayer implements OnDestroy {
  readonly sessionId = input<string>('');
  readonly audioUrl = input<string>('');
  readonly durationSeconds = input<number>(0);
  readonly available = input<boolean>(true);
  readonly retentionDays = input<number>(30);
  readonly deleteAudio = output<void>();

  private readonly audioRef = viewChild<ElementRef<HTMLAudioElement>>('audioEl');

  protected readonly playing = signal<boolean>(false);
  protected readonly currentTime = signal<number>(0);
  protected readonly mediaDuration = signal<number>(0);
  protected readonly rateIndex = signal<number>(0);
  protected readonly previewFallback = signal<boolean>(false);
  protected readonly confirmDelete = signal<boolean>(false);

  private previewTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly playbackRate = computed(() => PLAYBACK_RATES[this.rateIndex()]);

  protected readonly effectiveDuration = computed(() =>
    Math.max(1, Math.round(this.mediaDuration() || this.durationSeconds())),
  );

  protected readonly progressPercent = computed(() => {
    const duration = this.effectiveDuration();
    return Math.min(100, Math.max(0, (this.currentTime() / duration) * 100));
  });

  protected togglePlay(): void {
    if (this.playing()) {
      this.pause();
      return;
    }

    const audio = this.audioRef()?.nativeElement;
    if (audio && this.audioUrl() && !this.previewFallback()) {
      audio.playbackRate = this.playbackRate();
      const attempt = audio.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt
          .then(() => this.playing.set(true))
          .catch(() => this.startPreviewPlayback());
      } else {
        this.playing.set(true);
      }
      return;
    }

    this.startPreviewPlayback();
  }

  protected skip(deltaSeconds: number): void {
    const next = Math.min(this.effectiveDuration(), Math.max(0, this.currentTime() + deltaSeconds));
    this.setPosition(next);
  }

  protected onSeek(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isNaN(value)) {
      this.setPosition(value);
    }
  }

  protected cycleSpeed(): void {
    this.rateIndex.update((index) => (index + 1) % PLAYBACK_RATES.length);
    const audio = this.audioRef()?.nativeElement;
    if (audio) {
      audio.playbackRate = this.playbackRate();
    }
  }

  protected onMetadataLoaded(): void {
    const audio = this.audioRef()?.nativeElement;
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      this.mediaDuration.set(audio.duration);
    }
  }

  protected onTimeUpdate(): void {
    const audio = this.audioRef()?.nativeElement;
    if (audio) {
      this.currentTime.set(audio.currentTime);
    }
  }

  protected onEnded(): void {
    this.pause();
    this.currentTime.set(0);
  }

  protected onAudioError(): void {
    if (this.playing()) {
      this.startPreviewPlayback();
    }
  }

  protected handleDeleteConfirm(): void {
    this.pause();
    this.confirmDelete.set(false);
    this.deleteAudio.emit();
  }

  protected formatTime(seconds: number): string {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(safe / 60)).padStart(2, '0');
    const secs = String(safe % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  ngOnDestroy(): void {
    this.pause();
  }

  private pause(): void {
    this.playing.set(false);
    this.clearPreviewTimer();
    const audio = this.audioRef()?.nativeElement;
    if (audio && !audio.paused) {
      audio.pause();
    }
  }

  private setPosition(seconds: number): void {
    this.currentTime.set(seconds);
    const audio = this.audioRef()?.nativeElement;
    if (audio && !this.previewFallback() && audio.readyState > 0) {
      audio.currentTime = seconds;
    }
  }

  private startPreviewPlayback(): void {
    this.previewFallback.set(true);
    this.playing.set(true);
    this.clearPreviewTimer();
    this.previewTimer = setInterval(() => {
      const next = this.currentTime() + 0.5 * this.playbackRate();
      if (next >= this.effectiveDuration()) {
        this.onEnded();
      } else {
        this.currentTime.set(next);
      }
    }, 500);
  }

  private clearPreviewTimer(): void {
    if (this.previewTimer !== null) {
      clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
  }
}
