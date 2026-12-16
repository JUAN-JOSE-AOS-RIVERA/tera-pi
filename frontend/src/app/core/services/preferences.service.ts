import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type CompanionTone = 'warm' | 'grounded' | 'gentle';
export type SpeakingPace = 'unhurried' | 'natural' | 'brisk';
export type SilencePauseSeconds = 3 | 5 | 8 | 10;

export interface VoiceConfiguration {
  companionTone: CompanionTone;
  speakingPace: SpeakingPace;
  silencePauseSeconds: SilencePauseSeconds;
  softWakeChime: boolean;
  autoSaveNotes: boolean;
  liveCaptions: boolean;
  dailyCheckinTime: string;
}

const STORAGE_KEY = 'epictenes.configuration.v1';

const DEFAULT_CONFIG: VoiceConfiguration = {
  companionTone: 'warm',
  speakingPace: 'unhurried',
  silencePauseSeconds: 5,
  softWakeChime: true,
  autoSaveNotes: true,
  liveCaptions: true,
  dailyCheckinTime: '08:00',
};

/**
 * Local-first user voice & handsfree preferences (Stitch: Configuration & Profile).
 * Persists in localStorage now and will sync with `GET/PATCH /api/preferencias` (SSA-55).
 */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly document = inject(DOCUMENT);

  readonly companionTone = signal<CompanionTone>(DEFAULT_CONFIG.companionTone);
  readonly speakingPace = signal<SpeakingPace>(DEFAULT_CONFIG.speakingPace);
  readonly silencePauseSeconds = signal<SilencePauseSeconds>(DEFAULT_CONFIG.silencePauseSeconds);
  readonly softWakeChime = signal<boolean>(DEFAULT_CONFIG.softWakeChime);
  readonly autoSaveNotes = signal<boolean>(DEFAULT_CONFIG.autoSaveNotes);
  readonly liveCaptions = signal<boolean>(DEFAULT_CONFIG.liveCaptions);
  readonly dailyCheckinTime = signal<string>(DEFAULT_CONFIG.dailyCheckinTime);

  constructor() {
    this.restore();
    effect(() => {
      this.persist({
        companionTone: this.companionTone(),
        speakingPace: this.speakingPace(),
        silencePauseSeconds: this.silencePauseSeconds(),
        softWakeChime: this.softWakeChime(),
        autoSaveNotes: this.autoSaveNotes(),
        liveCaptions: this.liveCaptions(),
        dailyCheckinTime: this.dailyCheckinTime(),
      });
    });
  }

  private restore(): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<VoiceConfiguration>;
      if (parsed.companionTone === 'warm' || parsed.companionTone === 'grounded' || parsed.companionTone === 'gentle') {
        this.companionTone.set(parsed.companionTone);
      }
      if (parsed.speakingPace === 'unhurried' || parsed.speakingPace === 'natural' || parsed.speakingPace === 'brisk') {
        this.speakingPace.set(parsed.speakingPace);
      }
      if (
        parsed.silencePauseSeconds === 3 ||
        parsed.silencePauseSeconds === 5 ||
        parsed.silencePauseSeconds === 8 ||
        parsed.silencePauseSeconds === 10
      ) {
        this.silencePauseSeconds.set(parsed.silencePauseSeconds);
      }
      if (typeof parsed.softWakeChime === 'boolean') {
        this.softWakeChime.set(parsed.softWakeChime);
      }
      if (typeof parsed.autoSaveNotes === 'boolean') {
        this.autoSaveNotes.set(parsed.autoSaveNotes);
      }
      if (typeof parsed.liveCaptions === 'boolean') {
        this.liveCaptions.set(parsed.liveCaptions);
      }
      if (typeof parsed.dailyCheckinTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.dailyCheckinTime)) {
        this.dailyCheckinTime.set(parsed.dailyCheckinTime);
      }
    } catch {
      // Keep defaults on malformed storage.
    }
  }

  private persist(config: VoiceConfiguration): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }
}
