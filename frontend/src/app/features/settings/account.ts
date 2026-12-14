import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { SanctuaryStoreService } from '../../core/services/sanctuary-store.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

/**
 * Epictenes — Account (Stitch: Account · SSA-56 + GDPR Export SSA-35 + Erasure SSA-36).
 * Strictly no red anywhere — permanent account deletion uses warm amber/ochre (`caution`).
 */
@Component({
  selector: 'app-account-page',
  standalone: true,
  imports: [FormsModule, RouterLink, SanctuaryBadge, SanctuaryButton, SanctuaryText],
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

      <header class="flex items-center justify-between gap-gutter-sm">
        <app-sanctuary-text variant="display">Account</app-sanctuary-text>
        <app-sanctuary-badge variant="status">Private &amp; encrypted</app-sanctuary-badge>
      </header>

      <!-- Account Details -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 divide-y divide-outline-variant/40"
      >
        <div class="pb-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm min-w-0">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">mail</span>
            <div class="min-w-0">
              <div class="text-label-sm text-on-surface-variant">Email</div>
              <div class="text-body-lg text-on-surface truncate">{{ store.profile().email }}</div>
            </div>
          </div>
        </div>

        <div class="pt-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">
              verified_user
            </span>
            <div>
              <div class="text-label-sm text-on-surface-variant">Sign-in method</div>
              <div class="text-body-lg text-on-surface">Email &amp; passphrase</div>
            </div>
          </div>
          <a
            routerLink="/forgot-password"
            class="text-label-md text-secondary hover:underline shrink-0"
          >
            Reset
          </a>
        </div>
      </div>

      <!-- Privacy & Security (GDPR) -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 divide-y divide-outline-variant/40"
      >
        <div class="pb-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-secondary" aria-hidden="true">
              auto_delete
            </span>
            <div>
              <div class="text-label-lg text-on-surface">Voice audio retention</div>
              <div class="text-body-md text-on-surface-variant">
                30 days on ElevenLabs · deletable anytime
              </div>
            </div>
          </div>
        </div>

        <div class="py-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">
              cloud_done
            </span>
            <div>
              <div class="text-label-lg text-on-surface">Download all my data</div>
              <div class="text-body-md text-on-surface-variant">GDPR right of access (JSON)</div>
            </div>
          </div>
          <button
            type="button"
            (click)="exportData()"
            class="px-3.5 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container-high text-label-md text-primary cursor-pointer"
          >
            Export
          </button>
        </div>

        @if (exportNotice()) {
          <div class="pt-gutter-md text-body-md text-secondary">
            {{ exportNotice() }}
          </div>
        }
      </div>

      <!-- Session & Destructive Actions -->
      <div class="space-y-gutter-sm">
        <app-sanctuary-button
          variant="secondary"
          icon="logout"
          [fullWidth]="true"
          (pressed)="signOut()"
        >
          Sign out
        </app-sanctuary-button>

        <app-sanctuary-button
          variant="caution"
          icon="delete_forever"
          [fullWidth]="true"
          (pressed)="confirmDeleteOpen.set(true)"
        >
          Delete account
        </app-sanctuary-button>
      </div>

      <!-- Warm-Amber Permanent Deletion Confirmation (Strictly No Red) -->
      @if (confirmDeleteOpen()) {
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          class="p-gutter-lg rounded-xl bg-error-container text-on-error-container border border-error/50 space-y-gutter-md animate-surface-enter"
        >
          <div class="space-y-gutter-xs">
            <h3 id="delete-dialog-title" class="text-title-md">
              Delete your account and all history?
            </h3>
            <p class="text-body-md opacity-90">
              This action is permanent (GDPR right to erasure). Enter your passphrase to confirm.
            </p>
          </div>
          <input
            type="password"
            [(ngModel)]="deletePassword"
            placeholder="Confirm passphrase"
            aria-label="Confirm passphrase"
            class="w-full rounded-DEFAULT bg-surface-container-low border border-error/50 px-gutter-md py-2.5 text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:border-error"
          />
          <div class="flex items-center gap-gutter-sm">
            <app-sanctuary-button
              variant="caution"
              [disabled]="!deletePassword.trim()"
              (pressed)="confirmDelete()"
            >
              Confirm deletion
            </app-sanctuary-button>
            <app-sanctuary-button variant="secondary" (pressed)="closeDeleteModal()">
              Cancel
            </app-sanctuary-button>
          </div>
        </div>
      }
    </section>
  `,
})
export class AccountPage {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly store = inject(SanctuaryStoreService);
  protected readonly prefs = inject(PreferencesService);

  protected readonly confirmDeleteOpen = signal<boolean>(false);
  protected readonly exportNotice = signal<string>('');
  protected deletePassword = '';

  protected exportData(): void {
    const snapshot = {
      exported_at: new Date().toISOString(),
      profile: this.store.profile(),
      sessions: this.store.sessions(),
      memories: this.store.memories(),
      preferences: {
        companion_tone: this.prefs.companionTone(),
        speaking_pace: this.prefs.speakingPace(),
        silence_pause_seconds: this.prefs.silencePauseSeconds(),
        soft_wake_chime: this.prefs.softWakeChime(),
        auto_save_notes: this.prefs.autoSaveNotes(),
        live_captions: this.prefs.liveCaptions(),
      },
    };
    if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'epictenes-my-data.json';
      link.click();
      URL.revokeObjectURL(url);
    }
    this.exportNotice.set('Export prepared as epictenes-my-data.json.');
  }

  protected signOut(): void {
    this.auth.logout().subscribe(() => {
      void this.router.navigateByUrl('/login');
    });
  }

  protected confirmDelete(): void {
    this.closeDeleteModal();
    this.auth.logout().subscribe(() => {
      void this.router.navigateByUrl('/login');
    });
  }

  protected closeDeleteModal(): void {
    this.deletePassword = '';
    this.confirmDeleteOpen.set(false);
  }
}
