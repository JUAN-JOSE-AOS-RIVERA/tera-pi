import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CompanionTone,
  PreferencesService,
  SilencePauseSeconds,
  SpeakingPace,
} from '../../core/services/preferences.service';
import { SanctuaryBadge, SanctuaryText } from '../../shared/ui';

/**
 * Epictenes — Configuration (Stitch: Configuration · SSA-55).
 * Replaces Stitch's inaccurate "On-device audio" label with accurate ADR-001/ADR-002 disclosure.
 */
@Component({
  selector: 'app-configuration-page',
  standalone: true,
  imports: [RouterLink, SanctuaryBadge, SanctuaryText],
  template: `
    <section class="space-y-gutter-lg animate-surface-enter">
      <div class="flex items-center gap-gutter-sm">
        <a
          routerLink="/settings"
          class="inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-primary transition-colors"
        >
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          <span>Settings</span>
        </a>
      </div>

      <header class="space-y-gutter-xs">
        <div class="flex items-center justify-between gap-gutter-sm">
          <app-sanctuary-text variant="display">Configuration</app-sanctuary-text>
          <app-sanctuary-badge variant="status">Handsfree ready</app-sanctuary-badge>
        </div>
        <app-sanctuary-text variant="body">
          Tailor how Epictenes listens, speaks, and holds space.
        </app-sanctuary-text>
      </header>

      <!-- Voice & Pace -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
      >
        <app-sanctuary-text variant="title">Voice &amp; pace</app-sanctuary-text>

        <div class="space-y-gutter-xs">
          <app-sanctuary-text variant="label">Tone</app-sanctuary-text>
          <div class="grid grid-cols-3 gap-gutter-sm">
            @for (tone of tones; track tone.value) {
              <button
                type="button"
                (click)="prefs.companionTone.set(tone.value)"
                [class]="
                  prefs.companionTone() === tone.value
                    ? 'py-2.5 px-3 rounded-full bg-primary text-on-primary text-label-md cursor-pointer'
                    : 'py-2.5 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high text-label-md cursor-pointer'
                "
              >
                {{ tone.label }}
              </button>
            }
          </div>
        </div>

        <div class="space-y-gutter-xs">
          <app-sanctuary-text variant="label">Speaking pace</app-sanctuary-text>
          <div class="grid grid-cols-3 gap-gutter-sm">
            @for (pace of paces; track pace.value) {
              <button
                type="button"
                (click)="prefs.speakingPace.set(pace.value)"
                [class]="
                  prefs.speakingPace() === pace.value
                    ? 'py-2.5 px-3 rounded-full bg-primary text-on-primary text-label-md cursor-pointer'
                    : 'py-2.5 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high text-label-md cursor-pointer'
                "
              >
                {{ pace.label }}
              </button>
            }
          </div>
        </div>
      </div>

      <!-- Handsfree Listening -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 divide-y divide-outline-variant/40"
      >
        <div class="pb-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">
              hourglass_bottom
            </span>
            <span class="text-label-lg text-on-surface">Silence pause</span>
          </div>
          <div class="flex items-center gap-1">
            @for (sec of pauseOptions; track sec) {
              <button
                type="button"
                (click)="prefs.silencePauseSeconds.set(sec)"
                [class]="
                  prefs.silencePauseSeconds() === sec
                    ? 'px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-mono-md text-[12px] cursor-pointer'
                    : 'px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant text-mono-md text-[12px] cursor-pointer'
                "
              >
                {{ sec }}s
              </button>
            }
          </div>
        </div>

        <div class="py-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">
              notifications_none
            </span>
            <span class="text-label-lg text-on-surface">Soft wake chime</span>
          </div>
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="prefs.softWakeChime()"
            (click)="prefs.softWakeChime.set(!prefs.softWakeChime())"
            [class]="
              prefs.softWakeChime()
                ? 'px-4 py-1.5 rounded-full bg-primary text-on-primary text-label-md cursor-pointer'
                : 'px-4 py-1.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-md cursor-pointer'
            "
          >
            {{ prefs.softWakeChime() ? 'On' : 'Off' }}
          </button>
        </div>

        <div class="py-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">notes</span>
            <span class="text-label-lg text-on-surface">Auto-save notes</span>
          </div>
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="prefs.autoSaveNotes()"
            (click)="prefs.autoSaveNotes.set(!prefs.autoSaveNotes())"
            [class]="
              prefs.autoSaveNotes()
                ? 'px-4 py-1.5 rounded-full bg-primary text-on-primary text-label-md cursor-pointer'
                : 'px-4 py-1.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-md cursor-pointer'
            "
          >
            {{ prefs.autoSaveNotes() ? 'On' : 'Off' }}
          </button>
        </div>

        <!-- Accurate GDPR privacy disclosure (replaces inaccurate "On-device audio" mockup) -->
        <div class="pt-gutter-md flex items-start gap-gutter-sm">
          <span class="material-symbols-outlined text-secondary mt-0.5" aria-hidden="true">
            shield_lock
          </span>
          <div class="space-y-0.5">
            <div class="text-label-lg text-on-surface">Voice audio retention · 30 days</div>
            <p class="text-body-md text-on-surface-variant">
              Session recordings are stored securely on ElevenLabs for up to 30 days so you can
              relisten in Session Detail, and can be deleted anytime. Summaries remain encrypted.
            </p>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class ConfigurationPage {
  protected readonly prefs = inject(PreferencesService);

  protected readonly tones: readonly { value: CompanionTone; label: string }[] = [
    { value: 'warm', label: 'Warm' },
    { value: 'grounded', label: 'Grounded' },
    { value: 'gentle', label: 'Gentle' },
  ];

  protected readonly paces: readonly { value: SpeakingPace; label: string }[] = [
    { value: 'unhurried', label: 'Unhurried' },
    { value: 'natural', label: 'Natural' },
    { value: 'brisk', label: 'Brisk' },
  ];

  protected readonly pauseOptions: readonly SilencePauseSeconds[] = [3, 5, 8, 10];
}
