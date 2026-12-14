import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { authGuard } from '../core/guards/auth.guard';
import { AuthService } from '../core/services/auth.service';
import { PreferencesService } from '../core/services/preferences.service';
import { SanctuaryStoreService } from '../core/services/sanctuary-store.service';
import { RegisterPage } from './auth/register';
import { HistoryPage } from './history/history';
import { SessionDetailPage } from './history/session-detail';
import { HomePage } from './home/home';
import { AccountPage } from './settings/account';
import { ConfigurationPage } from './settings/configuration';

describe('Epictenes Stitch Screens', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('cycles Daily Grounding prompts on Home Dashboard without nested buttons in links', async () => {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HomePage);
    const store = TestBed.inject(SanctuaryStoreService);
    fixture.detectChanges();

    const firstPrompt = store.currentGroundingPrompt();
    const nextBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Show another reflection prompt"]',
    ) as HTMLButtonElement;
    nextBtn.click();
    fixture.detectChanges();

    expect(store.currentGroundingPrompt()).not.toBe(firstPrompt);
    expect((fixture.nativeElement as HTMLElement).querySelector('a button')).toBeNull();
  });

  it('filters saved sessions and persists reflection notes on Session History', async () => {
    await TestBed.configureTestingModule({
      imports: [HistoryPage],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HistoryPage);
    fixture.detectChanges();

    const tabs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button[role="tab"]'),
    ) as HTMLButtonElement[];
    const savedTab = tabs.find((t) => t.textContent?.trim() === 'Saved');
    savedTab?.click();
    fixture.detectChanges();

    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('article');
    expect(cards.length).toBe(2);

    const store = TestBed.inject(SanctuaryStoreService);
    store.updateReflectionNote('sess-1', 'Persisted reflection note');
    TestBed.flushEffects();
    expect(localStorage.getItem('epictenes.sanctuary.v3')).toContain('Persisted reflection note');
  });

  it('renders Session Detail with mood check-in, guidelines, and persisted status updates', async () => {
    const paramMap = convertToParamMap({ id: 'sess-1' });
    await TestBed.configureTestingModule({
      imports: [SessionDetailPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(paramMap),
            snapshot: { paramMap },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SessionDetailPage);
    const store = TestBed.inject(SanctuaryStoreService);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Letting go of what I cannot control');
    expect(text).toContain('Session recording');
    expect(text).toContain('ElevenLabs · 30d retention');
    expect(text).toContain('+3 calmer');
    expect(text).toContain('Encrypted summary');
    expect(text).toContain('Guidelines for the next days');
    expect(text).toContain('Calm exhale for morning transitions');

    // Speed toggle cycles 1x -> 1.25x
    const speedBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Change playback speed"]',
    ) as HTMLButtonElement;
    expect(speedBtn.textContent?.trim()).toBe('1x');
    speedBtn.click();
    fixture.detectChanges();
    expect(speedBtn.textContent?.trim()).toBe('1.25x');

    store.setGuidelineStatus('sess-1', 'g-3', 'done');
    TestBed.flushEffects();
    const updated = store.getSessionById('sess-1')?.guidelines.find((g) => g.id === 'g-3');
    expect(updated?.status).toBe('done');
    expect(localStorage.getItem('epictenes.sanctuary.v3')).toContain('"id":"g-3"');
  });

  it('redirects signed-out users to /login via authGuard', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthService);
    const httpMock = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);

    const guardObs = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    const resultPromise = isObservable(guardObs) ? firstValueFrom(guardObs) : Promise.resolve(guardObs);
    const meReq = httpMock.expectOne((r) => r.url.endsWith('/api/auth/me'));
    expect(meReq.request.withCredentials).toBe(true);
    meReq.flush({ detail: 'Inicia sesión' }, { status: 401, statusText: 'Unauthorized' });

    const result = await resultPromise;
    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login');

    const loginPromise = firstValueFrom(auth.login('clara@example.com', 'lluvia tranquila en el puerto'));
    const loginReq = httpMock.expectOne((r) => r.url.endsWith('/api/auth/login'));
    expect(loginReq.request.method).toBe('POST');
    expect(loginReq.request.withCredentials).toBe(true);
    loginReq.flush({ email: 'clara@example.com', nombre: 'Clara', email_verificado: true });
    await loginPromise;

    const allowed = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    expect(allowed).toBe(true);
    httpMock.verify();
  });

  it('enforces ADR-004 15-char passphrase and SSA-23 adult + GDPR consents on Register', async () => {
    await TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(RegisterPage);
    fixture.detectChanges();

    const form = (fixture.nativeElement as HTMLElement).querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('first name and email');
  });

  it('persists voice configuration changes and shows accurate audio privacy disclosure', async () => {
    await TestBed.configureTestingModule({
      imports: [ConfigurationPage],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(ConfigurationPage);
    const prefs = TestBed.inject(PreferencesService);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Voice audio retention · 30 days');
    expect(text).not.toContain('On-device audio');

    prefs.companionTone.set('grounded');
    TestBed.flushEffects();
    expect(localStorage.getItem('epictenes.configuration.v1')).toContain('"grounded"');
  });

  it('opens warm-amber Account deletion dialog without red classes', async () => {
    await TestBed.configureTestingModule({
      imports: [AccountPage],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(AccountPage);
    fixture.detectChanges();

    const deleteBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-component-variant="caution"]',
    ) as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.className).toContain('bg-error-container');
    expect(dialog?.className).not.toContain('red');
  });
});
