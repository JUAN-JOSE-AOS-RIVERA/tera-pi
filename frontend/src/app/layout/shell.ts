import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AudioStateService } from '../core/services/audio-state.service';
import { ThemeService } from '../core/services/theme.service';
import { SanctuaryButton } from '../shared/ui';

interface NavTab {
  readonly label: string;
  readonly icon: string;
  readonly route: string;
}

const NAV_TABS: readonly NavTab[] = [
  { label: 'Home', icon: 'home', route: '/home' },
  { label: 'Session', icon: 'graphic_eq', route: '/session' },
  { label: 'History', icon: 'history', route: '/history' },
  { label: 'Settings', icon: 'settings', route: '/settings' },
];

/**
 * Persistent mobile-first Epictenes Sanctuary shell (Stitch 17396247796266600574).
 * Top bar (brand wordmark + mute output + theme toggle) + 4-tab bottom navigation.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SanctuaryButton],
  template: `
    <div class="min-h-dvh bg-background text-on-background flex flex-col">
      <header
        class="sticky top-0 z-20 bg-surface/90 backdrop-blur border-b border-outline-variant/40"
      >
        <div
          class="max-w-[480px] mx-auto w-full px-page-margin h-16 flex items-center justify-between"
        >
          <a
            routerLink="/home"
            class="font-display text-[26px] font-medium tracking-[-0.25px] text-on-surface hover:text-primary transition-colors duration-200"
          >
            Epictenes
          </a>

          <div class="flex items-center gap-gutter-sm">
            <app-sanctuary-button
              variant="icon"
              [icon]="theme.resolvedTheme() === 'dark' ? 'light_mode' : 'dark_mode'"
              [ariaLabel]="
                theme.resolvedTheme() === 'dark' ? 'Switch to Sunlit mode' : 'Switch to Evening mode'
              "
              (pressed)="theme.toggleDarkLight()"
            />
            <app-sanctuary-button
              variant="icon"
              [icon]="audio.muted() ? 'volume_off' : 'volume_up'"
              [ariaLabel]="audio.muted() ? 'Unmute voice output' : 'Mute voice output'"
              (pressed)="audio.toggleMute()"
            />
          </div>
        </div>
      </header>

      <main class="flex-1 max-w-[480px] mx-auto w-full px-page-margin py-gutter-lg pb-28">
        <router-outlet />
      </main>

      <nav
        aria-label="Primary navigation"
        class="fixed bottom-0 inset-x-0 z-30 bg-surface-container-low/95 backdrop-blur border-t border-outline-variant/50"
      >
        <div class="max-w-[480px] mx-auto w-full px-gutter-md h-20 grid grid-cols-4 items-center">
          @for (tab of navTabs; track tab.route) {
            <a
              [routerLink]="tab.route"
              routerLinkActive="text-primary bg-surface-container"
              [routerLinkActiveOptions]="{ exact: false }"
              class="flex flex-col items-center justify-center gap-1 py-2 rounded-full text-on-surface-variant hover:text-on-surface transition-colors duration-200"
            >
              <span class="material-symbols-outlined text-[22px]" aria-hidden="true">{{
                tab.icon
              }}</span>
              <span class="text-label-sm font-bold">{{ tab.label }}</span>
            </a>
          }
        </div>
      </nav>
    </div>
  `,
})
export class AppShell {
  protected readonly theme = inject(ThemeService);
  protected readonly audio = inject(AudioStateService);
  protected readonly navTabs = NAV_TABS;
}
