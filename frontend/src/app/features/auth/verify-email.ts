import { DOCUMENT } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthService, extractApiError } from '../../core/services/auth.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

type VerifyStatus = 'pending' | 'verifying' | 'verified' | 'error';

/**
 * Email verification status screen (ADR-004 Rule 7 & SSA-25).
 * Reads `#token=...` from the URL fragment (as sent by backend emails) and calls `POST /api/auth/verificar-email`.
 */
@Component({
  selector: 'app-verify-email-page',
  standalone: true,
  imports: [SanctuaryBadge, SanctuaryButton, SanctuaryText],
  template: `
    <div
      class="min-h-dvh bg-background text-on-background flex items-center justify-center px-page-margin py-gutter-xl"
    >
      <div
        class="w-full max-w-[400px] p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 text-center space-y-gutter-md animate-surface-enter"
      >
        @switch (status()) {
          @case ('verifying') {
            <div class="flex justify-center">
              <app-sanctuary-badge variant="status">Verifying</app-sanctuary-badge>
            </div>
            <app-sanctuary-text variant="headline">Confirming your email…</app-sanctuary-text>
            <app-sanctuary-text variant="body">
              Please wait a moment while we activate your account.
            </app-sanctuary-text>
          }
          @case ('verified') {
            <div class="flex justify-center">
              <app-sanctuary-badge variant="status">Email verified</app-sanctuary-badge>
            </div>
            <app-sanctuary-text variant="headline">You're all set</app-sanctuary-text>
            <app-sanctuary-text variant="body">
              {{ detailMessage() }}
            </app-sanctuary-text>
            <div class="pt-gutter-sm space-y-gutter-sm">
              @if (auth.isAuthenticated()) {
                <app-sanctuary-button variant="primary" routerLink="/home" [fullWidth]="true">
                  Continue to sanctuary
                </app-sanctuary-button>
              } @else {
                <app-sanctuary-button variant="primary" routerLink="/login" [fullWidth]="true">
                  Sign in
                </app-sanctuary-button>
              }
            </div>
          }
          @case ('error') {
            <div class="flex justify-center">
              <app-sanctuary-badge variant="status">Link invalid or expired</app-sanctuary-badge>
            </div>
            <app-sanctuary-text variant="headline">Could not verify email</app-sanctuary-text>
            <div
              role="alert"
              class="p-gutter-md rounded-md bg-error-container text-on-error-container text-body-md"
            >
              {{ detailMessage() }}
            </div>
            <div class="pt-gutter-sm space-y-gutter-sm">
              @if (auth.isAuthenticated()) {
                <app-sanctuary-button
                  variant="primary"
                  [fullWidth]="true"
                  [disabled]="resending()"
                  (pressed)="resend()"
                >
                  {{ resending() ? 'Sending…' : 'Send a new verification link' }}
                </app-sanctuary-button>
              }
              <app-sanctuary-button variant="secondary" routerLink="/login" [fullWidth]="true">
                Back to sign in
              </app-sanctuary-button>
            </div>
          }
          @default {
            <div class="flex justify-center">
              <app-sanctuary-badge variant="status">Verification sent</app-sanctuary-badge>
            </div>
            <app-sanctuary-text variant="headline">Confirm your email</app-sanctuary-text>
            <app-sanctuary-text variant="body">
              {{ detailMessage() }}
            </app-sanctuary-text>
            @if (resendNotice()) {
              <div class="p-gutter-sm rounded-md bg-surface-container-low text-body-md text-primary">
                {{ resendNotice() }}
              </div>
            }
            <div class="pt-gutter-sm space-y-gutter-sm">
              @if (auth.isAuthenticated()) {
                <app-sanctuary-button
                  variant="secondary"
                  [fullWidth]="true"
                  [disabled]="resending()"
                  (pressed)="resend()"
                >
                  {{ resending() ? 'Sending…' : 'Resend verification email' }}
                </app-sanctuary-button>
              }
              <app-sanctuary-button variant="primary" routerLink="/login" [fullWidth]="true">
                Go to sign in
              </app-sanctuary-button>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class VerifyEmailPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);

  protected readonly status = signal<VerifyStatus>('pending');
  protected readonly detailMessage = signal<string>(
    'Open the link we sent to your inbox (valid for 24 hours) to enable handsfree voice sessions.',
  );
  protected readonly resending = signal<boolean>(false);
  protected readonly resendNotice = signal<string>('');

  ngOnInit(): void {
    const token = this.extractToken();
    if (!token) {
      return;
    }
    this.status.set('verifying');
    this.auth.verifyEmail(token).subscribe({
      next: (res) => {
        this.status.set('verified');
        this.detailMessage.set(res.detail || 'Email verified. You can now sign in.');
      },
      error: (err: unknown) => {
        this.status.set('error');
        this.detailMessage.set(
          extractApiError(err, 'The verification link is invalid or has expired.'),
        );
      },
    });
  }

  protected resend(): void {
    if (this.resending()) {
      return;
    }
    this.resending.set(true);
    this.auth.resendVerification().subscribe({
      next: (res) => {
        this.resending.set(false);
        this.resendNotice.set(res.detail);
      },
      error: (err: unknown) => {
        this.resending.set(false);
        this.resendNotice.set(extractApiError(err, 'Could not resend verification email.'));
      },
    });
  }

  private extractToken(): string | null {
    const hash = this.document.defaultView?.location.hash ?? '';
    if (hash) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const hashToken = params.get('token');
      if (hashToken) {
        return hashToken;
      }
    }
    return this.route.snapshot.queryParamMap.get('token');
  }
}
