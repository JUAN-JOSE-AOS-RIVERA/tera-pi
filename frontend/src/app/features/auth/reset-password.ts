import { DOCUMENT } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService, extractApiError } from '../../core/services/auth.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

const MIN_PASSWORD_LENGTH = 15;

/**
 * Password reset completion view (ADR-004 Rule 8).
 * Reads `#token=...` from the URL fragment and calls `POST /api/auth/restablecer-contrasena`.
 */
@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [FormsModule, RouterLink, SanctuaryBadge, SanctuaryButton, SanctuaryText],
  template: `
    <div
      class="min-h-dvh bg-background text-on-background flex items-center justify-center px-page-margin py-gutter-xl"
    >
      <div class="w-full max-w-[400px] space-y-gutter-lg animate-surface-enter">
        <header class="text-center space-y-gutter-xs">
          <div class="font-display text-[32px] font-medium tracking-[-0.25px] text-primary">
            Epictenes
          </div>
          <app-sanctuary-text variant="display">Choose new password</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            Use at least 15 characters for your new password.
          </app-sanctuary-text>
        </header>

        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
        >
          @if (completed()) {
            <div class="space-y-gutter-md text-center">
              <app-sanctuary-badge variant="status">Password updated</app-sanctuary-badge>
              <app-sanctuary-text variant="body-lg">
                {{ successMessage() }}
              </app-sanctuary-text>
              <app-sanctuary-button variant="primary" routerLink="/login" [fullWidth]="true">
                Sign in with new password
              </app-sanctuary-button>
            </div>
          } @else if (!token()) {
            <div
              role="alert"
              class="p-gutter-md rounded-md bg-error-container text-on-error-container text-body-md"
            >
              This reset link is missing or invalid. Please request a new one.
            </div>
            <app-sanctuary-button variant="secondary" routerLink="/forgot-password" [fullWidth]="true">
              Request new link
            </app-sanctuary-button>
          } @else {
            <form (ngSubmit)="onSubmit()" class="space-y-gutter-md" novalidate>
              @if (errorMessage()) {
                <div
                  role="alert"
                  class="p-gutter-md rounded-md bg-error-container text-on-error-container text-body-md"
                >
                  {{ errorMessage() }}
                </div>
              }
              <div class="space-y-gutter-xs">
                <div class="flex items-center justify-between">
                  <label for="new-password" class="block text-label-md text-on-surface">
                    New password
                  </label>
                  <span
                    class="text-mono-md text-[12px]"
                    [class]="
                      passwordLength() >= minLength ? 'text-primary' : 'text-on-surface-variant'
                    "
                  >
                    {{ passwordLength() }}/{{ minLength }}+
                  </span>
                </div>
                <div class="relative">
                  <input
                    id="new-password"
                    name="password"
                    [type]="showPassword() ? 'text' : 'password'"
                    autocomplete="new-password"
                    required
                    [ngModel]="password()"
                    (ngModelChange)="password.set($event)"
                    placeholder="e.g. lluvia tranquila en el puerto"
                    class="w-full rounded-DEFAULT bg-surface-container-low border border-outline-variant pl-gutter-md pr-12 py-3 text-body-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary transition-colors"
                  />
                  <button
                    type="button"
                    [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                    (click)="showPassword.set(!showPassword())"
                    class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
                  >
                    <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {{ showPassword() ? 'visibility_off' : 'visibility' }}
                    </span>
                  </button>
                </div>
                <p class="text-label-sm text-on-surface-variant">
                  Use at least 15 characters (ADR-004).
                </p>
              </div>
              <app-sanctuary-button
                variant="primary"
                type="submit"
                [fullWidth]="true"
                [disabled]="submitting()"
              >
                {{ submitting() ? 'Updating…' : 'Update password' }}
              </app-sanctuary-button>
            </form>
          }
        </div>

        <p class="text-center text-body-md text-on-surface-variant">
          <a routerLink="/login" class="text-primary font-bold hover:underline">Back to sign in</a>
        </p>
      </div>
    </div>
  `,
})
export class ResetPasswordPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);

  protected readonly minLength = MIN_PASSWORD_LENGTH;
  protected readonly token = signal<string>('');
  protected readonly password = signal<string>('');
  protected readonly passwordLength = computed(() => [...this.password().normalize('NFC')].length);
  protected readonly showPassword = signal<boolean>(false);
  protected readonly submitting = signal<boolean>(false);
  protected readonly completed = signal<boolean>(false);
  protected readonly errorMessage = signal<string>('');
  protected readonly successMessage = signal<string>('Password updated. You can now sign in.');

  ngOnInit(): void {
    const hash = this.document.defaultView?.location.hash ?? '';
    if (hash) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const hashToken = params.get('token');
      if (hashToken) {
        this.token.set(hashToken);
        return;
      }
    }
    const queryToken = this.route.snapshot.queryParamMap.get('token');
    if (queryToken) {
      this.token.set(queryToken);
    }
  }

  protected onSubmit(): void {
    if (this.passwordLength() < MIN_PASSWORD_LENGTH) {
      this.errorMessage.set(
        `Please choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
      );
      return;
    }
    if (this.submitting()) {
      return;
    }
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.resetPassword(this.token(), this.password()).subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.detail) {
          this.successMessage.set(res.detail);
        }
        this.completed.set(true);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.errorMessage.set(
          extractApiError(err, 'Could not reset password. The link may have expired.'),
        );
      },
    });
  }
}
