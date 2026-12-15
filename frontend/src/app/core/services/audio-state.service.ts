import { Injectable, signal } from '@angular/core';

/** Global voice-output mute state shared across header controls and voice session. */
@Injectable({ providedIn: 'root' })
export class AudioStateService {
  readonly muted = signal<boolean>(false);

  toggleMute(): void {
    this.muted.update((current) => !current);
  }
}
