import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, extractApiError } from '../../core/services/auth.service';
import { SanctuaryButton, SanctuaryText } from '../../shared/ui';

/**
 * Epictenes — Sign In (Stitch: Login + ADR-004 + SSA-25).
 * Strictly no red anywhere: validation and auth messages use warm ochre (`error` / `error-container`).
 */
@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [FormsModule, RouterLink, SanctuaryButton, SanctuaryText],
  template: `
    <div
      class="min-h-dvh bg-background text-on-background flex items-center justify-center px-page-margin py-gutter-xl"
    >
      <div class="w-full max-w-[400px] space-y-gutter-xl animate-surface-enter">
        <header class="text-center space-y-gutter-sm">
          <div class="font-display text-[32px] font-medium tracking-[-0.25px] text-primary">
            Epictenes
          </div>
          <app-sanctuary-text variant="display">Welcome back</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            Return to your quiet space for handsfree reflection.
          </app-sanctuary-text>
        </header>

        <form
          (ngSubmit)="onSubmit()"
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
          novalidate
        >
          @if (errorMessage()) {
            <div
              role="alert"
              class="p-gutter-md rounded-md bg-error-container text-on-error-container text-body-md"
            >
              {{ errorMessage() }}
            </div>
          }

          <div class="space-y-gutter-xs">
            <label for="login-email" class="block text-label-md text-on-surface">
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autocomplete="email"
              required
              [(ngModel)]="email"
              placeholder="clara@example.com"
              class="w-full rounded-DEFAULT bg-surface-container-low border border-outline-variant px-gutter-md py-3 text-body-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          <div class="space-y-gutter-xs">
            <div class="flex items-center justify-between">
              <label for="login-password" class="block text-label-md text-on-surface">
                Password
              </label>
              <a
                routerLink="/forgot-password"
                class="text-label-sm font-bold text-secondary hover:underline"
              >
                Forgot password?
              </a>
            </div>
            <div class="relative">
              <input
                id="login-password"
                name="password"
                [type]="showPassword() ? 'text' : 'password'"
                autocomplete="current-password"
                required
                [(ngModel)]="password"
                placeholder="Enter your password"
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
          </div>

          <app-sanctuary-button
            variant="primary"
            type="submit"
            [fullWidth]="true"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Signing in...' : 'Sign in' }}
          </app-sanctuary-button>
        </form>

        <p class="text-center text-body-md text-on-surface-variant">
          New to Epictenes?
          <a routerLink="/register" class="text-primary font-bold hover:underline ml-1">
            Create an account
          </a>
        </p>
      </div>
    </div>
  `,
})
export class LoginPage {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected email = '';
  protected password = '';
  protected readonly showPassword = signal<boolean>(false);
  protected readonly submitting = signal<boolean>(false);
  protected readonly errorMessage = signal<string>('');

  protected onSubmit(): void {
    const email = this.email.trim();
    if (!email || !this.password) {
      this.errorMessage.set('Please enter your email address and password.');
      return;
    }
    if (this.submitting()) {
      return;
    }
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.login(email, this.password).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigateByUrl('/home');
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.errorMessage.set(extractApiError(err, 'Invalid email or password.'));
      },
    });
  }
}
