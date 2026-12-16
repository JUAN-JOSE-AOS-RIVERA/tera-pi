import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'evening' | 'sunlit' | 'auto';
export type OrbStyle = 'concentric' | 'still-halo' | 'sage-core';
export type TextScale = 'compact' | 'comfortable' | 'large';

export interface AspectPreferences {
  themeMode: ThemeMode;
  orbStyle: OrbStyle;
  textScale: TextScale;
  breathingMotion: boolean;
}

const STORAGE_KEY = 'epictenes.aspect.v1';

const DEFAULT_PREFERENCES: AspectPreferences = {
  themeMode: 'evening',
  orbStyle: 'concentric',
  textScale: 'comfortable',
  breathingMotion: true,
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly systemPrefersDark = signal<boolean>(this.readSystemDarkPreference());

  readonly themeMode = signal<ThemeMode>(DEFAULT_PREFERENCES.themeMode);
  readonly orbStyle = signal<OrbStyle>(DEFAULT_PREFERENCES.orbStyle);
  readonly textScale = signal<TextScale>(DEFAULT_PREFERENCES.textScale);
  readonly breathingMotion = signal<boolean>(DEFAULT_PREFERENCES.breathingMotion);

  readonly resolvedTheme = computed<'dark' | 'light'>(() => {
    const mode = this.themeMode();
    if (mode === 'evening') {
      return 'dark';
    }
    if (mode === 'sunlit') {
      return 'light';
    }
    return this.systemPrefersDark() ? 'dark' : 'light';
  });

  constructor() {
    this.restoreFromStorage();
    this.listenToSystemTheme();

    effect(() => {
      const resolved = this.resolvedTheme();
      const root = this.document.documentElement;
      root.classList.toggle('dark', resolved === 'dark');
      root.dataset['theme'] = resolved;
      root.dataset['textScale'] = this.textScale();
      root.dataset['breathingMotion'] = this.breathingMotion() ? 'on' : 'off';

      const metaTheme = this.document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', resolved === 'dark' ? '#111412' : '#F9FAF6');
      }

      this.persistToStorage();
    });
  }

  setThemeMode(mode: ThemeMode): void {
    this.themeMode.set(mode);
  }

  toggleDarkLight(): void {
    this.themeMode.set(this.resolvedTheme() === 'dark' ? 'sunlit' : 'evening');
  }

  setOrbStyle(style: OrbStyle): void {
    this.orbStyle.set(style);
  }

  setTextScale(scale: TextScale): void {
    this.textScale.set(scale);
  }

  setBreathingMotion(enabled: boolean): void {
    this.breathingMotion.set(enabled);
  }

  private readSystemDarkPreference(): boolean {
    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return true;
    }
    return win.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  private listenToSystemTheme(): void {
    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return;
    }
    const query = win.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => this.systemPrefersDark.set(event.matches);
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', handler);
    }
  }

  private restoreFromStorage(): void {
    const win = this.document.defaultView;
    if (!win?.localStorage) {
      return;
    }
    try {
      const raw = win.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<AspectPreferences>;
      if (parsed.themeMode === 'evening' || parsed.themeMode === 'sunlit' || parsed.themeMode === 'auto') {
        this.themeMode.set(parsed.themeMode);
      }
      if (parsed.orbStyle === 'concentric' || parsed.orbStyle === 'still-halo' || parsed.orbStyle === 'sage-core') {
        this.orbStyle.set(parsed.orbStyle);
      }
      if (parsed.textScale === 'compact' || parsed.textScale === 'comfortable' || parsed.textScale === 'large') {
        this.textScale.set(parsed.textScale);
      }
      if (typeof parsed.breathingMotion === 'boolean') {
        this.breathingMotion.set(parsed.breathingMotion);
      }
    } catch {
      // Ignore malformed storage entries and keep defaults.
    }
  }

  private persistToStorage(): void {
    const win = this.document.defaultView;
    if (!win?.localStorage) {
      return;
    }
    try {
      const payload: AspectPreferences = {
        themeMode: this.themeMode(),
        orbStyle: this.orbStyle(),
        textScale: this.textScale(),
        breathingMotion: this.breathingMotion(),
      };
      win.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Storage may be unavailable in private browsing contexts.
    }
  }
}
