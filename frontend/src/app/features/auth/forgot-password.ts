import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, extractApiError } from '../../core/services/auth.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

/**
 * Password reset request view (ADR-004 Rule 8 & SSA-25).
 * Always returns the same neutral confirmation message regardless of whether the email exists.
 */
@Component({
  selector: 'app-forgot-password-page',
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
          <app-sanctuary-text variant="display">Reset password</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            We will send a single-use link valid for 30 minutes.
          </app-sanctuary-text>
        </header>

        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
        >
          @if (submitted()) {
            <div class="space-y-gutter-md text-center">
              <app-sanctuary-badge variant="status">Check your inbox</app-sanctuary-badge>
              <app-sanctuary-text variant="body-lg">
                {{ serverMessage() }}
              </app-sanctuary-text>
              <app-sanctuary-button variant="secondary" routerLink="/login" [fullWidth]="true">
                Return to sign in
              </app-sanctuary-button>
            </div>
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
                <label for="reset-email" class="block text-label-md text-on-surface">
                  Email address
                </label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autocomplete="email"
                  required
                  [(ngModel)]="email"
                  placeholder="clara@example.com"
                  class="w-full rounded-DEFAULT bg-surface-container-low border border-outline-variant px-gutter-md py-3 text-body-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
                />
              </div>
              <app-sanctuary-button
                variant="primary"
                type="submit"
                [fullWidth]="true"
                [disabled]="submitting()"
              >
                {{ submitting() ? 'Sending…' : 'Send reset link' }}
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
export class ForgotPasswordPage {
  private readonly auth = inject(AuthService);

  protected email = '';
  protected readonly submitted = signal<boolean>(false);
  protected readonly submitting = signal<boolean>(false);
  protected readonly errorMessage = signal<string>('');
  protected readonly serverMessage = signal<string>(
    'If an account exists for that email, we have sent a reset link.',
  );

  protected onSubmit(): void {
    const email = this.email.trim();
    if (!email) {
      this.errorMessage.set('Please enter your email address.');
      return;
    }
    if (this.submitting()) {
      return;
    }
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.forgotPassword(email).subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.detail) {
          this.serverMessage.set(res.detail);
        }
        this.submitted.set(true);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.errorMessage.set(extractApiError(err, 'Could not send reset link. Please try again.'));
      },
    });
  }
}
