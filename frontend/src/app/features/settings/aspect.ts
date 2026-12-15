import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrbStyle, TextScale, ThemeMode, ThemeService } from '../../core/services/theme.service';
import { SanctuaryBadge, SanctuaryText, VoiceOrb } from '../../shared/ui';

/**
 * Interactive Aspect preview wired to ThemeService (Stitch: Epictenes — Aspect).
 */
@Component({
  selector: 'app-aspect-page',
  standalone: true,
  imports: [RouterLink, SanctuaryText, SanctuaryBadge, VoiceOrb],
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
          <app-sanctuary-text variant="display">Aspect</app-sanctuary-text>
          <app-sanctuary-badge variant="status">
            {{ theme.resolvedTheme() === 'dark' ? 'Evening Charcoal' : 'Sunlit Cream' }}
          </app-sanctuary-badge>
        </div>
        <app-sanctuary-text variant="body">
          Shape the visual calm and orb presence of your sanctuary.
        </app-sanctuary-text>
      </header>

      <!-- Atmosphere -->
      <div class="p-gutter-md rounded-xl bg-surface-container space-y-gutter-sm">
        <app-sanctuary-text variant="label">Atmosphere</app-sanctuary-text>
        <div class="grid grid-cols-3 gap-gutter-sm">
          @for (mode of themeModes; track mode.value) {
            <button
              type="button"
              (click)="theme.setThemeMode(mode.value)"
              [class]="
                theme.themeMode() === mode.value
                  ? 'py-2.5 px-3 rounded-full bg-primary text-on-primary text-label-md transition-colors cursor-pointer'
                  : 'py-2.5 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high text-label-md transition-colors cursor-pointer'
              "
            >
              {{ mode.label }}
            </button>
          }
        </div>
      </div>

      <!-- Voice orb style -->
      <div class="p-gutter-md rounded-xl bg-surface-container space-y-gutter-md">
        <div class="flex items-center justify-between gap-gutter-md">
          <div class="space-y-1">
            <app-sanctuary-text variant="label">Voice orb style</app-sanctuary-text>
            <app-sanctuary-text variant="body">
              Soft layered rings expand gently as you speak.
            </app-sanctuary-text>
          </div>
          <app-voice-orb [orbStyle]="theme.orbStyle()" [active]="true" size="sm" />
        </div>
        <div class="grid grid-cols-3 gap-gutter-sm">
          @for (style of orbStyles; track style.value) {
            <button
              type="button"
              (click)="theme.setOrbStyle(style.value)"
              [class]="
                theme.orbStyle() === style.value
                  ? 'py-2.5 px-2 rounded-full bg-primary text-on-primary text-label-md transition-colors cursor-pointer'
                  : 'py-2.5 px-2 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high text-label-md transition-colors cursor-pointer'
              "
            >
              {{ style.label }}
            </button>
          }
        </div>
      </div>

      <!-- Text scale & Breathing motion -->
      <div class="p-gutter-md rounded-xl bg-surface-container divide-y divide-outline-variant/40">
        <div class="pb-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">
              format_size
            </span>
            <span class="text-label-lg text-on-surface">Text scale</span>
          </div>
          <div class="flex items-center gap-1">
            @for (scale of textScales; track scale.value) {
              <button
                type="button"
                (click)="theme.setTextScale(scale.value)"
                [class]="
                  theme.textScale() === scale.value
                    ? 'px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container text-label-sm font-bold cursor-pointer'
                    : 'px-3 py-1.5 rounded-full bg-surface-container-low text-on-surface-variant text-label-sm cursor-pointer'
                "
              >
                {{ scale.label }}
              </button>
            }
          </div>
        </div>

        <div class="pt-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">air</span>
            <span class="text-label-lg text-on-surface">Breathing motion</span>
          </div>
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="theme.breathingMotion()"
            (click)="theme.setBreathingMotion(!theme.breathingMotion())"
            [class]="
              theme.breathingMotion()
                ? 'px-4 py-1.5 rounded-full bg-primary text-on-primary text-label-md transition-colors cursor-pointer'
                : 'px-4 py-1.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-md transition-colors cursor-pointer'
            "
          >
            {{ theme.breathingMotion() ? 'On' : 'Off' }}
          </button>
        </div>
      </div>
    </section>
  `,
})
export class AspectPage {
  protected readonly theme = inject(ThemeService);

  protected readonly themeModes: readonly { value: ThemeMode; label: string }[] = [
    { value: 'sunlit', label: 'Sunlit' },
    { value: 'evening', label: 'Evening' },
    { value: 'auto', label: 'Auto' },
  ];

  protected readonly orbStyles: readonly { value: OrbStyle; label: string }[] = [
    { value: 'concentric', label: 'Concentric' },
    { value: 'still-halo', label: 'Still halo' },
    { value: 'sage-core', label: 'Sage core' },
  ];

  protected readonly textScales: readonly { value: TextScale; label: string }[] = [
    { value: 'compact', label: 'Compact' },
    { value: 'comfortable', label: 'Comfortable' },
    { value: 'large', label: 'Large' },
  ];
}
