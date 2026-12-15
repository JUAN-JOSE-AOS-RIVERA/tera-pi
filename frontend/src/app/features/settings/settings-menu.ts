import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SanctuaryText } from '../../shared/ui';

interface SettingsItem {
  readonly label: string;
  readonly description: string;
  readonly icon: string;
  readonly route: string;
}

const SETTINGS_ITEMS: readonly SettingsItem[] = [
  {
    label: 'Profile',
    description: 'Personal intention, session stats and saved memories',
    icon: 'person',
    route: '/settings/profile',
  },
  {
    label: 'Aspect',
    description: 'Sunlit or Evening atmosphere, orb style and motion',
    icon: 'palette',
    route: '/settings/aspect',
  },
  {
    label: 'Configuration',
    description: 'Companion tone, speaking pace and handsfree listening',
    icon: 'tune',
    route: '/settings/configuration',
  },
  {
    label: 'Account',
    description: 'Email, consents, privacy status and data controls',
    icon: 'manage_accounts',
    route: '/settings/account',
  },
];

/**
 * Settings Option Menu (Stitch: Epictenes — Settings Option Menu).
 */
@Component({
  selector: 'app-settings-menu',
  standalone: true,
  imports: [RouterLink, SanctuaryText],
  template: `
    <section class="space-y-gutter-lg animate-surface-enter">
      <header class="space-y-gutter-xs">
        <app-sanctuary-text variant="display">Settings</app-sanctuary-text>
        <app-sanctuary-text variant="body">
          Shape your sanctuary, voice preferences and privacy controls.
        </app-sanctuary-text>
      </header>

      <div class="space-y-gutter-sm">
        @for (item of items; track item.route) {
          <a
            [routerLink]="item.route"
            class="flex items-center justify-between gap-gutter-md p-gutter-md rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/40 transition-colors duration-200"
          >
            <div class="flex items-center gap-gutter-md min-w-0">
              <span
                class="w-11 h-11 rounded-full bg-surface-container-low text-primary flex items-center justify-center shrink-0"
              >
                <span class="material-symbols-outlined text-[22px]" aria-hidden="true">{{
                  item.icon
                }}</span>
              </span>
              <div class="min-w-0">
                <div class="text-label-lg text-on-surface">{{ item.label }}</div>
                <div class="text-body-md text-on-surface-variant truncate">
                  {{ item.description }}
                </div>
              </div>
            </div>
            <span
              class="material-symbols-outlined text-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </a>
        }
      </div>
    </section>
  `,
})
export class SettingsMenuPage {
  protected readonly items = SETTINGS_ITEMS;
}
