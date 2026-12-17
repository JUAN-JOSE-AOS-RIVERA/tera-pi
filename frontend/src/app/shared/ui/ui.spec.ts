import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ForgotPasswordPage } from '../../features/auth/forgot-password';
import { ResetPasswordPage } from '../../features/auth/reset-password';
import { VerifyEmailPage } from '../../features/auth/verify-email';
import { AppShell } from '../../layout/shell';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText, VoiceOrb } from './index';

@Component({
  standalone: true,
  imports: [SanctuaryBadge, SanctuaryButton, SanctuaryText, VoiceOrb],
  template: `
    <app-sanctuary-badge variant="status">Ready to listen</app-sanctuary-badge>
    <app-sanctuary-badge variant="numeric">3</app-sanctuary-badge>
    <app-sanctuary-button variant="primary" icon="mic" (pressed)="clicks = clicks + 1">
      Start session
    </app-sanctuary-button>
    <app-sanctuary-button variant="secondary">Pause reflection</app-sanctuary-button>
    <app-sanctuary-button variant="caution">Delete account</app-sanctuary-button>
    <app-sanctuary-text variant="display">Epictenes</app-sanctuary-text>
    <app-voice-orb orbStyle="concentric" [active]="true" />
  `,
})
class TestHost {
  clicks = 0;
}

@Component({
  standalone: true,
  imports: [SanctuaryButton],
  template: `
    <div class="inherited-link-wrapper" style="color: rgb(12, 34, 56)">
      <app-sanctuary-button variant="primary" routerLink="/login">
        Go to sign in
      </app-sanctuary-button>
      <app-sanctuary-button variant="primary" icon="mic" routerLink="/session">
        Begin voice session
      </app-sanctuary-button>
      <app-sanctuary-button variant="secondary" routerLink="/forgot-password">
        Request new link
      </app-sanctuary-button>
      <app-sanctuary-button variant="caution" routerLink="/account">
        Review data removal
      </app-sanctuary-button>
    </div>
  `,
})
class RouterLinkButtonHost {}

describe('Epictenes Sanctuary UI primitives & Shell', () => {
  it('renders canonical Badge, Button, Typography and VoiceOrb components', async () => {
    await TestBed.configureTestingModule({ imports: [TestHost] }).compileComponents();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Ready to listen');
    expect(el.textContent).toContain('3');
    expect(el.textContent).toContain('Start session');
    expect(el.textContent).toContain('Pause reflection');
    expect(el.textContent).toContain('Delete account');
    expect(el.textContent).toContain('Epictenes');

    const primaryBtn = el.querySelector(
      'button[data-component-variant="primary"]',
    ) as HTMLButtonElement;
    expect(primaryBtn.textContent).toContain('Start session');
    primaryBtn.click();
    expect(fixture.componentInstance.clicks).toBe(1);

    const secondaryBtn = el.querySelector(
      'button[data-component-variant="secondary"]',
    ) as HTMLButtonElement;
    expect(secondaryBtn.textContent?.trim()).toBe('Pause reflection');

    // Caution buttons use warm ochre (error-container), never red classes.
    const cautionBtn = el.querySelector(
      'button[data-component-variant="caution"]',
    ) as HTMLButtonElement;
    expect(cautionBtn.textContent?.trim()).toBe('Delete account');
    expect(cautionBtn.className).toContain('bg-error-container');
    expect(cautionBtn.className).not.toContain('red');
  });

  it('projects label text and preserves explicit contrast on <a routerLink> variants in Sunlit and Evening modes (SSA-58)', async () => {
    const styleEl = document.createElement('style');
    styleEl.textContent = `
      :root {
        --sanctuary-on-primary: rgb(255, 255, 255);
        --sanctuary-on-surface: rgb(26, 28, 26);
        --sanctuary-on-error-container: rgb(94, 64, 0);
      }
      .dark {
        --sanctuary-on-primary: rgb(0, 56, 42);
        --sanctuary-on-surface: rgb(226, 227, 223);
        --sanctuary-on-error-container: rgb(255, 222, 166);
      }
      .inherited-link-wrapper a,
      .inherited-link-wrapper a:link,
      .inherited-link-wrapper a:visited {
        color: rgb(12, 34, 56);
        text-decoration: underline;
      }
    `;
    document.head.appendChild(styleEl);

    try {
      await TestBed.configureTestingModule({
        imports: [RouterLinkButtonHost],
        providers: [provideRouter([])],
      }).compileComponents();

      const fixture = TestBed.createComponent(RouterLinkButtonHost);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const anchors = Array.from(el.querySelectorAll('a'));
      expect(anchors.length).toBe(4);
      expect(el.querySelector('a button')).toBeNull();

      const [signInLink, sessionLink, secondaryLink, cautionLink] = anchors;

      // Projected text renders inside each <a> branch instead of an empty <span>
      expect(signInLink.textContent?.trim()).toBe('Go to sign in');
      expect(signInLink.getAttribute('href')).toBe('/login');
      expect(sessionLink.textContent).toContain('mic');
      expect(sessionLink.textContent).toContain('Begin voice session');
      expect(secondaryLink.textContent?.trim()).toBe('Request new link');
      expect(cautionLink.textContent?.trim()).toBe('Review data removal');

      // Explicit contrast & link reset utility classes
      expect(signInLink.className).toContain('text-on-primary');
      expect(signInLink.className).toContain('no-underline');
      expect(secondaryLink.className).toContain('text-on-surface');
      expect(secondaryLink.className).toContain('no-underline');
      expect(cautionLink.className).toContain('text-on-error-container');
      expect(cautionLink.className).toContain('no-underline');
      expect(cautionLink.className).not.toContain('red');

      // Light ("Sunlit") mode contrast cannot be overridden by inherited/link rules
      document.documentElement.classList.remove('dark');
      expect(getComputedStyle(signInLink).color).toBe('rgb(255, 255, 255)');
      expect(getComputedStyle(secondaryLink).color).toBe('rgb(26, 28, 26)');
      expect(getComputedStyle(cautionLink).color).toBe('rgb(94, 64, 0)');
      expect(getComputedStyle(signInLink).textDecorationLine).toBe('none');

      // Dark ("Evening") mode contrast adapts cleanly and resists inherited/link rules
      document.documentElement.classList.add('dark');
      expect(getComputedStyle(signInLink).color).toBe('rgb(0, 56, 42)');
      expect(getComputedStyle(secondaryLink).color).toBe('rgb(226, 227, 223)');
      expect(getComputedStyle(cautionLink).color).toBe('rgb(255, 222, 166)');
    } finally {
      document.documentElement.classList.remove('dark');
      styleEl.remove();
    }
  });

  it('renders visible routerLink CTA labels on Confirm your email and Reset password screens (SSA-58)', async () => {
    await TestBed.configureTestingModule({
      imports: [VerifyEmailPage, ForgotPasswordPage, ResetPasswordPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const verifyFixture = TestBed.createComponent(VerifyEmailPage);
    verifyFixture.detectChanges();
    const verifyLink = (verifyFixture.nativeElement as HTMLElement).querySelector(
      'app-sanctuary-button a[href="/login"]',
    );
    expect(verifyLink?.textContent?.trim()).toBe('Go to sign in');

    const forgotFixture = TestBed.createComponent(ForgotPasswordPage);
    (
      forgotFixture.componentInstance as unknown as { submitted: { set: (v: boolean) => void } }
    ).submitted.set(true);
    forgotFixture.detectChanges();
    const forgotLink = (forgotFixture.nativeElement as HTMLElement).querySelector(
      'app-sanctuary-button a[href="/login"]',
    );
    expect(forgotLink?.textContent?.trim()).toBe('Return to sign in');

    const resetFixture = TestBed.createComponent(ResetPasswordPage);
    resetFixture.detectChanges();
    const resetLink = (resetFixture.nativeElement as HTMLElement).querySelector(
      'app-sanctuary-button a[href="/forgot-password"]',
    );
    expect(resetLink?.textContent?.trim()).toBe('Request new link');
  });

  it('renders AppShell with 4-tab bottom navigation', async () => {
    await TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(AppShell);
    fixture.detectChanges();

    const navLinks = (fixture.nativeElement as HTMLElement).querySelectorAll('nav a');
    expect(navLinks.length).toBe(4);
    expect(Array.from(navLinks).map((a) => a.textContent?.trim())).toEqual([
      'homeHome',
      'graphic_eqSession',
      'historyHistory',
      'settingsSettings',
    ]);
  });
});
