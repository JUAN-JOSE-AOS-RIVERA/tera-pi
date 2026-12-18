import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, extractApiError } from '../../core/services/auth.service';
import { SanctuaryButton, SanctuaryText } from '../../shared/ui';

const MIN_PASSWORD_LENGTH = 15;

/**
 * Epictenes — Create Account (Stitch: Register + ADR-004 15-char password + SSA-23 18+ & 3 GDPR consents).
 */
@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [FormsModule, RouterLink, SanctuaryButton, SanctuaryText],
  template: `
    <div
      class="min-h-dvh bg-background text-on-background flex items-center justify-center px-page-margin py-gutter-xl"
    >
      <div class="w-full max-w-[420px] space-y-gutter-lg animate-surface-enter">
        <header class="text-center space-y-gutter-xs">
          <div class="font-display text-[32px] font-medium tracking-[-0.25px] text-primary">
            Epictenes
          </div>
          <app-sanctuary-text variant="display">Begin your sanctuary</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            A private, handsfree space to think aloud at your own pace.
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
            <label for="register-name" class="block text-label-md text-on-surface">
              First name
            </label>
            <input
              id="register-name"
              name="name"
              type="text"
              autocomplete="given-name"
              required
              [(ngModel)]="name"
              placeholder="Clara"
              class="w-full rounded-DEFAULT bg-surface-container-low border border-outline-variant px-gutter-md py-3 text-body-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          <div class="space-y-gutter-xs">
            <label for="register-email" class="block text-label-md text-on-surface">
              Email address
            </label>
            <input
              id="register-email"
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
              <label for="register-password" class="block text-label-md text-on-surface">
                Password
              </label>
              <span
                class="text-mono-md text-[12px]"
                [class]="passwordLength() >= minLength ? 'text-primary' : 'text-on-surface-variant'"
              >
                {{ passwordLength() }}/{{ minLength }}+
              </span>
            </div>
            <div class="relative">
              <input
                id="register-password"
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
              Use at least 15 characters (ADR-004). Your reflections stay encrypted and private.
            </p>
          </div>

          <!-- Mandatory wellbeing notice & 18+ / GDPR consents (SSA-23) -->
          <div class="p-gutter-md rounded-md bg-surface-container-low space-y-gutter-sm">
            <p class="text-label-sm text-on-surface-variant">
              <strong class="text-on-surface">Wellbeing notice:</strong> Epictenes is an emotional
              wellbeing companion and does not replace a licensed psychologist or medical care.
            </p>

            <label class="flex items-start gap-gutter-sm text-body-md text-on-surface cursor-pointer">
              <input
                type="checkbox"
                name="isAdult"
                [(ngModel)]="isAdult"
                class="mt-1 accent-primary"
              />
              <span>I confirm that I am 18 years old or older.</span>
            </label>

            <label class="flex items-start gap-gutter-sm text-body-md text-on-surface cursor-pointer">
              <input
                type="checkbox"
                name="consentTerms"
                [(ngModel)]="consentTerms"
                class="mt-1 accent-primary"
              />
              <span>I accept the Terms of Use.</span>
            </label>

            <label class="flex items-start gap-gutter-sm text-body-md text-on-surface cursor-pointer">
              <input
                type="checkbox"
                name="consentPrivacy"
                [(ngModel)]="consentPrivacy"
                class="mt-1 accent-primary"
              />
              <span>I accept the Privacy Policy.</span>
            </label>

            <label class="flex items-start gap-gutter-sm text-body-md text-on-surface cursor-pointer">
              <input
                type="checkbox"
                name="consentHealth"
                [(ngModel)]="consentHealth"
                class="mt-1 accent-primary"
              />
              <span>
                I explicitly consent to processing my wellbeing reflections under GDPR Art. 9 (MySQL
                stores only encrypted summaries; ElevenLabs retains session audio and transcripts
                for up to 30 days, deletable anytime).
              </span>
            </label>
          </div>

          <app-sanctuary-button
            variant="primary"
            type="submit"
            [fullWidth]="true"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Creating account...' : 'Create account' }}
          </app-sanctuary-button>
        </form>

        <p class="text-center text-body-md text-on-surface-variant">
          Already have an account?
          <a routerLink="/login" class="text-primary font-bold hover:underline ml-1">Sign in</a>
        </p>
      </div>
    </div>
  `,
})
export class RegisterPage {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly minLength = MIN_PASSWORD_LENGTH;
  protected name = '';
  protected email = '';
  protected readonly password = signal<string>('');
  protected readonly passwordLength = computed(() => [...this.password().normalize('NFC')].length);
  protected isAdult = false;
  protected consentTerms = false;
  protected consentPrivacy = false;
  protected consentHealth = false;
  protected readonly showPassword = signal<boolean>(false);
  protected readonly submitting = signal<boolean>(false);
  protected readonly errorMessage = signal<string>('');

  protected onSubmit(): void {
    const nombre = this.name.trim();
    const email = this.email.trim();
    if (!nombre || !email) {
      this.errorMessage.set('Please enter your first name and email address.');
      return;
    }
    if (this.passwordLength() < MIN_PASSWORD_LENGTH) {
      this.errorMessage.set(
        `Please choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
      );
      return;
    }
    if (!this.isAdult) {
      this.errorMessage.set('Epictenes is only available to adults aged 18 and older.');
      return;
    }
    if (!this.consentTerms || !this.consentPrivacy || !this.consentHealth) {
      this.errorMessage.set('Please review and accept all three consents to create your account.');
      return;
    }
    if (this.submitting()) {
      return;
    }
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth
      .register({
        email,
        nombre,
        password: this.password(),
        mayor_de_edad: true,
        acepta_terminos: true,
        acepta_privacidad: true,
        acepta_datos_salud: true,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          void this.router.navigateByUrl('/verify-email', {
            state: { message: res.detail, email },
          });
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.errorMessage.set(
            extractApiError(err, 'Could not create your account. Please try again.'),
          );
        },
      });
  }
}
