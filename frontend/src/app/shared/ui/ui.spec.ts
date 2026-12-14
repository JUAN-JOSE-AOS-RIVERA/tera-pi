import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
    <app-sanctuary-button variant="caution">Delete account</app-sanctuary-button>
    <app-sanctuary-text variant="display">Epictenes</app-sanctuary-text>
    <app-voice-orb orbStyle="concentric" [active]="true" />
  `,
})
class TestHost {
  clicks = 0;
}

describe('Epictenes Sanctuary UI primitives & Shell', () => {
  it('renders canonical Badge, Button, Typography and VoiceOrb components', async () => {
    await TestBed.configureTestingModule({ imports: [TestHost] }).compileComponents();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Ready to listen');
    expect(el.textContent).toContain('3');
    expect(el.textContent).toContain('Start session');
    expect(el.textContent).toContain('Epictenes');

    const primaryBtn = el.querySelector('button[data-component-variant="primary"]') as HTMLButtonElement;
    primaryBtn.click();
    expect(fixture.componentInstance.clicks).toBe(1);

    // Caution buttons use warm ochre (error-container), never red classes.
    const cautionBtn = el.querySelector('button[data-component-variant="caution"]') as HTMLButtonElement;
    expect(cautionBtn.className).toContain('bg-error-container');
    expect(cautionBtn.className).not.toContain('red');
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
