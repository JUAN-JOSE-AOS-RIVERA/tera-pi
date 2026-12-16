import { Injectable, computed, signal } from '@angular/core';

/** Global voice-output mute & volume state shared across header controls and voice session. */
@Injectable({ providedIn: 'root' })
export class AudioStateService {
  readonly muted = signal<boolean>(false);
  readonly volume = signal<number>(1);
  readonly effectiveVolume = computed<number>(() => (this.muted() ? 0 : this.volume()));

  toggleMute(): void {
    this.muted.update((current) => !current);
  }

  setMuted(muted: boolean): void {
    this.muted.set(muted);
  }

  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) {
      return;
    }
    this.volume.set(Math.min(1, Math.max(0, volume)));
  }
}
