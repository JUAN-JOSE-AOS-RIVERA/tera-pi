import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    delete document.documentElement.dataset['theme'];
    delete document.documentElement.dataset['textScale'];
    delete document.documentElement.dataset['breathingMotion'];
    TestBed.configureTestingModule({});
  });

  it('defaults to Evening (dark) mode with concentric orb and breathing motion enabled', () => {
    const service = TestBed.inject(ThemeService);
    TestBed.flushEffects();

    expect(service.themeMode()).toBe('evening');
    expect(service.resolvedTheme()).toBe('dark');
    expect(service.orbStyle()).toBe('concentric');
    expect(service.textScale()).toBe('comfortable');
    expect(service.breathingMotion()).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('switches cleanly between Evening and Sunlit modes and updates DOM attributes', () => {
    const service = TestBed.inject(ThemeService);
    TestBed.flushEffects();

    service.setThemeMode('sunlit');
    service.setTextScale('large');
    service.setBreathingMotion(false);
    service.setOrbStyle('still-halo');
    TestBed.flushEffects();

    expect(service.resolvedTheme()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.dataset['textScale']).toBe('large');
    expect(document.documentElement.dataset['breathingMotion']).toBe('off');
  });
});
