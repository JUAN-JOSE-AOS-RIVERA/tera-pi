import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AudioStateService } from '../../core/services/audio-state.service';
import { extractApiError } from '../../core/services/auth.service';
import { SanctuaryButton } from './button';
import { SanctuaryText } from './typography';

const PLAYBACK_RATES: readonly number[] = [1, 1.25, 1.5, 0.85];

/**
 * Calm, tactile Epictenes Sanctuary session audio player for `/history/:id` (SSA-61).
 * Fetches authenticated session audio from `GET /api/sesiones/{id}/audio` (`withCredentials: true`)
 * so seeking, duration, and errors are real and reliable — never falling back to a fake silent timer.
 * Strictly no red anywhere — notices and delete confirmation use warm ochre (`error-container`).
 */
@Component({
  selector: 'app-session-audio-player',
  standalone: true,
  imports: [SanctuaryButton, SanctuaryText],
  host: { class: 'block' },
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
        } @else if (sessionStatus() === 'created') {
          <span
            class="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-label-sm"
          >
            Processing
          </span>
        } @else {
          <span
            class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-label-sm text-on-surface-variant"
          >
            No recording
          </span>
        }
      </div>

      @if (!available()) {
        @if (sessionStatus() === 'created') {
          <app-sanctuary-text variant="body">
            ElevenLabs is still preparing this recording (or the call ended before audio was
            stored). Refresh in a moment to check again.
          </app-sanctuary-text>
        } @else {
          <app-sanctuary-text variant="body">
            No voice recording is stored for this session. Your encrypted summary, reflection note,
            and guidelines remain available below.
          </app-sanctuary-text>
        }
      } @else {
        <!-- Hidden native audio element fed by authenticated Blob URL -->
        <audio
          #audioEl
          preload="none"
          (loadedmetadata)="onMetadataLoaded()"
          (timeupdate)="onTimeUpdate()"
          (ended)="onEnded()"
          (error)="onAudioError()"
        ></audio>

        <!-- Transport + Scrubber -->
        <div class="flex items-center gap-gutter-md">
          <button
            type="button"
            [disabled]="loadingAudio()"
            [attr.aria-label]="
              loadingAudio()
                ? 'Loading session recording'
                : playing()
                  ? 'Pause session recording'
                  : 'Play session recording'
            "
            (click)="togglePlay()"
            class="w-12 h-12 rounded-full bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container disabled:opacity-60 disabled:cursor-wait flex items-center justify-center shrink-0 shadow-sm transition-colors duration-200 active:scale-[0.97] cursor-pointer"
          >
            <span class="material-symbols-outlined text-[26px]" aria-hidden="true">
              {{ loadingAudio() ? 'hourglass_top' : playing() ? 'pause' : 'play_arrow' }}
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
                [disabled]="!hasLoadedSource()"
                (input)="onSeek($event)"
                aria-label="Seek session audio"
                class="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
              />
            </div>

            <div
              class="flex items-center justify-between text-mono-md text-[12px] text-on-surface-variant"
            >
              <span>{{ formatTime(currentTime()) }}</span>
              <span>
                {{
                  loadingAudio()
                    ? 'Loading…'
                    : effectiveDuration() > 0
                      ? formatTime(effectiveDuration())
                      : '--:--'
                }}
              </span>
            </div>
          </div>
        </div>

        <!-- Secondary Controls: -15s, +15s, Speed, Delete -->
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-1">
          <div class="flex items-center gap-gutter-xs">
            <button
              type="button"
              aria-label="Rewind 15 seconds"
              [disabled]="!hasLoadedSource()"
              (click)="skip(-15)"
              class="px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed text-label-sm font-bold text-on-surface-variant inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                replay_10
              </span>
              <span>-15s</span>
            </button>
            <button
              type="button"
              aria-label="Forward 15 seconds"
              [disabled]="!hasLoadedSource()"
              (click)="skip(15)"
              class="px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed text-label-sm font-bold text-on-surface-variant inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>+15s</span>
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                forward_10
              </span>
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

        @if (audioError()) {
          <div
            role="alert"
            class="p-gutter-sm rounded-md bg-error-container text-on-error-container border border-error/40 text-body-md"
          >
            {{ audioError() }}
          </div>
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
  private readonly http = inject(HttpClient);
  private readonly audioState = inject(AudioStateService);

  readonly sessionId = input<string>('');
  readonly audioUrl = input<string>('');
  readonly durationSeconds = input<number>(0);
  readonly available = input<boolean>(false);
  readonly sessionStatus = input<string>('completed');
  readonly retentionDays = input<number>(30);
  readonly deleteAudio = output<void>();

  private readonly audioRef = viewChild<ElementRef<HTMLAudioElement>>('audioEl');

  protected readonly playing = signal<boolean>(false);
  protected readonly loadingAudio = signal<boolean>(false);
  protected readonly currentTime = signal<number>(0);
  protected readonly mediaDuration = signal<number>(0);
  protected readonly rateIndex = signal<number>(0);
  protected readonly audioError = signal<string>('');
  protected readonly confirmDelete = signal<boolean>(false);

  private blobObjectUrl: string | null = null;
  private loadedForUrl = '';
  private fetchGeneration = 0;

  constructor() {
    effect(() => {
      const muted = this.audioState.muted();
      const volume = this.audioState.volume();
      const audio = this.audioRef()?.nativeElement;
      if (audio) {
        audio.muted = muted;
        audio.volume = volume;
      }
    });

    effect(() => {
      const url = this.audioUrl();
      if (url !== this.loadedForUrl) {
        this.resetMedia();
      }
    });
  }

  protected readonly playbackRate = computed(() => PLAYBACK_RATES[this.rateIndex()]);

  protected readonly effectiveDuration = computed(() =>
    Math.max(0, Math.round(this.mediaDuration() || this.durationSeconds())),
  );

  protected readonly progressPercent = computed(() => {
    const duration = this.effectiveDuration();
    if (duration <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (this.currentTime() / duration) * 100));
  });

  protected hasLoadedSource(): boolean {
    return this.blobObjectUrl !== null;
  }

  protected togglePlay(): void {
    if (this.loadingAudio()) {
      return;
    }
    if (this.playing()) {
      this.pause();
      return;
    }
    void this.loadAndPlay();
  }

  protected skip(deltaSeconds: number): void {
    if (!this.blobObjectUrl) {
      return;
    }
    const max = this.effectiveDuration() || Number.MAX_SAFE_INTEGER;
    const next = Math.min(max, Math.max(0, this.currentTime() + deltaSeconds));
    this.setPosition(next);
  }

  protected onSeek(event: Event): void {
    if (!this.blobObjectUrl) {
      return;
    }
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
    if (!this.blobObjectUrl && !this.playing()) {
      return;
    }
    this.pause();
    if (!this.audioError()) {
      this.audioError.set(
        'Could not decode or play this audio recording in your browser. Try again in a moment.',
      );
    }
  }

  protected handleDeleteConfirm(): void {
    this.resetMedia();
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
    this.resetMedia();
  }

  private async loadAndPlay(): Promise<void> {
    const url = this.audioUrl();
    const audio = this.audioRef()?.nativeElement;
    if (!url || !audio) {
      this.audioError.set('Audio recording is not available for this session.');
      return;
    }

    const generation = ++this.fetchGeneration;
    this.audioError.set('');

    try {
      if (!this.blobObjectUrl || this.loadedForUrl !== url) {
        this.loadingAudio.set(true);
        const blob = await firstValueFrom(
          this.http.get(url, {
            responseType: 'blob',
            withCredentials: true,
          }),
        );
        if (generation !== this.fetchGeneration) {
          return;
        }
        if (!blob || blob.size === 0) {
          throw new Error('The session recording is empty or still being prepared by ElevenLabs.');
        }
        this.revokeBlobUrl();
        this.blobObjectUrl = URL.createObjectURL(blob);
        this.loadedForUrl = url;
        audio.src = this.blobObjectUrl;
      }

      audio.playbackRate = this.playbackRate();
      audio.muted = this.audioState.muted();
      audio.volume = this.audioState.volume();
      this.loadingAudio.set(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise;
      }
      if (generation === this.fetchGeneration) {
        this.playing.set(true);
      }
    } catch (error: unknown) {
      if (generation !== this.fetchGeneration) {
        return;
      }
      this.loadingAudio.set(false);
      this.playing.set(false);
      this.audioError.set(this.formatLoadError(error));
    }
  }

  private formatLoadError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 404) {
        return 'This session recording is still being prepared by ElevenLabs or is no longer available.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Your session expired. Please sign in again to listen to this recording.';
      }
      return extractApiError(
        error,
        'Could not load the session recording right now. Please try again in a moment.',
      );
    }
    if (error instanceof Error && error.message.trim()) {
      return error.message.trim();
    }
    return 'Could not play the session recording right now. Please try again in a moment.';
  }

  private pause(): void {
    this.playing.set(false);
    const audio = this.audioRef()?.nativeElement;
    if (audio && !audio.paused) {
      audio.pause();
    }
  }

  private setPosition(seconds: number): void {
    this.currentTime.set(seconds);
    const audio = this.audioRef()?.nativeElement;
    if (audio && this.blobObjectUrl && audio.readyState > 0) {
      audio.currentTime = seconds;
    }
  }

  private resetMedia(): void {
    this.fetchGeneration += 1;
    this.loadingAudio.set(false);
    this.pause();
    this.currentTime.set(0);
    this.mediaDuration.set(0);
    this.audioError.set('');
    this.loadedForUrl = '';
    const audio = this.audioRef()?.nativeElement;
    if (audio) {
      audio.removeAttribute('src');
    }
    this.revokeBlobUrl();
  }

  private revokeBlobUrl(): void {
    if (this.blobObjectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this.blobObjectUrl);
    }
    this.blobObjectUrl = null;
  }
}
