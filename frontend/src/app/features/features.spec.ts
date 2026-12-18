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
import { vi } from 'vitest';
import { routes } from '../app.routes';
import { authGuard } from '../core/guards/auth.guard';
import { AuthService } from '../core/services/auth.service';
import { PreferencesService } from '../core/services/preferences.service';
import { SanctuaryStoreService } from '../core/services/sanctuary-store.service';
import { RegisterPage } from './auth/register';
import { ResetPasswordPage } from './auth/reset-password';
import { HistoryPage } from './history/history';
import { SessionDetailPage } from './history/session-detail';
import { HomePage } from './home/home';
import { AccountPage } from './settings/account';
import { ConfigurationPage } from './settings/configuration';

describe('Epictenes Stitch Screens & Real Session History (SSA-61)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads real weekly stats and cycles Daily Grounding prompts on Home Dashboard without nested buttons in links', async () => {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(HomePage);
    const store = TestBed.inject(SanctuaryStoreService);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const nowIso = new Date().toISOString();
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones')).flush([
      {
        id: 'real-sess-1',
        status: 'completed',
        started_at: nowIso,
        ended_at: nowIso,
        mood_start: 5,
        mood_end: 8,
        summary: 'Calm reflection after work.',
        risk_flag: false,
        audio_available: true,
      },
    ]);
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([]);
    httpMock.expectOne((r) => r.url.endsWith('/api/progreso')).flush({
      mood_history: [],
      scale_results: [],
      due_scales: [],
      professional_help_recommended: false,
      total_completed_sessions: 1,
      pending_guidelines_count: 0,
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1 sessions');

    const firstPrompt = store.currentGroundingPrompt();
    const nextBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Show another reflection prompt"]',
    ) as HTMLButtonElement;
    nextBtn.click();
    fixture.detectChanges();

    expect(store.currentGroundingPrompt()).not.toBe(firstPrompt);
    expect((fixture.nativeElement as HTMLElement).querySelector('a button')).toBeNull();
    httpMock.verify();
  });

  it('fetches real sessions on Session History, filters saved bookmarks, and persists reflection notes', async () => {
    await TestBed.configureTestingModule({
      imports: [HistoryPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(HistoryPage);
    const httpMock = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(SanctuaryStoreService);
    fixture.detectChanges();

    const nowIso = new Date().toISOString();
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones')).flush([
      {
        id: 'real-1',
        status: 'completed',
        started_at: nowIso,
        ended_at: nowIso,
        mood_start: 4,
        mood_end: 7,
        summary: 'Real encrypted summary from FastAPI.',
        risk_flag: false,
        audio_available: true,
      },
      {
        id: 'real-2',
        status: 'created',
        started_at: nowIso,
        ended_at: null,
        mood_start: null,
        mood_end: null,
        summary: null,
        risk_flag: false,
        audio_available: false,
      },
    ]);
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([]);
    httpMock.expectOne((r) => r.url.endsWith('/api/progreso')).flush({
      mood_history: [],
      scale_results: [],
      due_scales: [],
      professional_help_recommended: false,
      total_completed_sessions: 1,
      pending_guidelines_count: 0,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Real encrypted summary from FastAPI.');
    expect(el.textContent).not.toContain('Letting go of what I cannot control');
    expect(el.querySelectorAll('article').length).toBe(2);

    store.toggleSaved('real-1');
    store.updateReflectionNote('real-1', 'Persisted reflection note');
    TestBed.flushEffects();

    const tabs = Array.from(el.querySelectorAll('button[role="tab"]')) as HTMLButtonElement[];
    const savedTab = tabs.find((t) => t.textContent?.trim() === 'Saved');
    savedTab?.click();
    fixture.detectChanges();

    expect(el.querySelectorAll('article').length).toBe(1);
    expect(localStorage.getItem('epictenes.session_annotations.v1')).toContain(
      'Persisted reflection note',
    );
    httpMock.verify();
  });

  it('renders Session Detail from backend API, patches guideline status, and shows calm audio error instead of silent fake timer', async () => {
    const paramMap = convertToParamMap({ id: 'real-sess-42' });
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
    const httpMock = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(SanctuaryStoreService);
    fixture.detectChanges();

    const startIso = '2026-12-16T08:00:00Z';
    const endIso = '2026-12-16T08:12:00Z';
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones/real-sess-42')).flush({
      id: 'real-sess-42',
      status: 'completed',
      started_at: startIso,
      ended_at: endIso,
      mood_start: 4,
      mood_end: 7,
      summary: 'Focused on separating personal effort from external outcomes.',
      risk_flag: false,
      audio_available: true,
      elevenlabs_conversation_id: 'conv_real_42',
    });
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([
      {
        id: 101,
        session_id: 'real-sess-42',
        text: 'Step away from screens for five quiet minutes after lunch.',
        status: 'pending',
        created_at: startIso,
        updated_at: startIso,
      },
    ]);
    httpMock
      .expectOne((r) => r.url.endsWith('/api/sesiones/real-sess-42/transcripcion'))
      .flush({
        session_id: 'real-sess-42',
        available: true,
        redacted_for_safety: false,
        has_audio: true,
        turns: [
          { role: 'agent', message: 'Hola. ¿Qué tal estás hoy?', time_in_call_secs: 1 },
          { role: 'user', message: 'Un poco saturado, diría un 4.', time_in_call_secs: 7 },
        ],
      });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Focused on separating personal effort from external outcomes.');
    expect(text).toContain('Session recording');
    expect(text).toContain('ElevenLabs · 30d retention');
    expect(text).toContain('+3 calmer');
    expect(text).toContain('Encrypted summary');
    expect(text).toContain('Session transcript');
    expect(text).toContain('Hola. ¿Qué tal estás hoy?');
    expect(text).toContain('Un poco saturado, diría un 4.');
    expect(text).toContain('00:07');
    expect(text).toContain('Guidelines for the next days');

    // Speed toggle cycles 1x -> 1.25x
    const speedBtn = el.querySelector(
      'button[aria-label="Change playback speed"]',
    ) as HTMLButtonElement;
    expect(speedBtn.textContent?.trim()).toBe('1x');
    speedBtn.click();
    fixture.detectChanges();
    expect(speedBtn.textContent?.trim()).toBe('1.25x');

    // Clicking Play fetches authenticated audio with credentials; on 404 it shows a calm warm-amber message and NEVER runs a silent fake timer.
    const playBtn = el.querySelector(
      'button[aria-label="Play session recording"]',
    ) as HTMLButtonElement;
    playBtn.click();
    fixture.detectChanges();

    const audioReq = httpMock.expectOne(
      (r) => r.url.endsWith('/api/sesiones/real-sess-42/audio') && r.method === 'GET',
    );
    expect(audioReq.request.withCredentials).toBe(true);
    audioReq.flush(new Blob([]), { status: 404, statusText: 'Not Found' });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('[role="alert"]')).toBeTruthy();
    });

    const audioAlert = el.querySelector('[role="alert"]') as HTMLElement;
    expect(audioAlert.textContent).toContain('still being prepared by ElevenLabs');
    expect(audioAlert.className).toContain('bg-error-container');
    expect(audioAlert.className).not.toContain('red');
    expect(el.textContent).not.toContain('Preview playback active');

    // Updating guideline status calls PATCH /api/pautas/{id}
    store.setGuidelineStatus('real-sess-42', '101', 'done');
    const patchReq = httpMock.expectOne(
      (r) => r.url.endsWith('/api/pautas/101') && r.method === 'PATCH',
    );
    expect(patchReq.request.body).toEqual({ status: 'done' });
    patchReq.flush({
      id: 101,
      session_id: 'real-sess-42',
      text: 'Step away from screens for five quiet minutes after lunch.',
      status: 'done',
      created_at: startIso,
      updated_at: endIso,
    });

    const updated = store.getSessionById('real-sess-42')?.guidelines.find((g) => g.id === '101');
    expect(updated?.status).toBe('done');
    httpMock.verify();
  });

  it('expands long transcripts, syncs has_audio=false for legacy sessions, and hides turns on risk sessions (SSA-62)', async () => {
    const paramMap = convertToParamMap({ id: 'legacy-sess-7' });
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
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const startIso = '2026-11-25T10:00:00Z';
    const endIso = '2026-11-25T10:05:00Z';
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones/legacy-sess-7')).flush({
      id: 'legacy-sess-7',
      status: 'completed',
      started_at: startIso,
      ended_at: endIso,
      mood_start: 5,
      mood_end: 6,
      summary: 'Legacy session with transcript but no recorded audio.',
      risk_flag: false,
      audio_available: true,
      elevenlabs_conversation_id: 'conv_legacy_7',
    });
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([]);

    const eightTurns = Array.from({ length: 8 }, (_, idx) => ({
      role: (idx % 2 === 0 ? 'agent' : 'user') as 'agent' | 'user',
      message: `Turn message #${idx + 1}`,
      time_in_call_secs: idx * 10,
    }));
    httpMock
      .expectOne((r) => r.url.endsWith('/api/sesiones/legacy-sess-7/transcripcion'))
      .flush({
        session_id: 'legacy-sess-7',
        available: true,
        redacted_for_safety: false,
        has_audio: false,
        turns: eightTurns,
      });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // has_audio: false flips audio player immediately to "No recording" instead of broken Play button
    expect(el.textContent).toContain('No recording');
    expect(el.querySelector('button[aria-label="Play session recording"]')).toBeNull();

    // Long transcript collapses to 6 turns initially and expands on click
    expect(el.querySelectorAll('[data-testid="transcript-turn"]').length).toBe(6);
    const expandBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Show all 8 turns'),
    ) as HTMLButtonElement;
    expect(expandBtn).toBeTruthy();
    expandBtn.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-testid="transcript-turn"]').length).toBe(8);
    expect(el.textContent).toContain('Turn message #8');
    httpMock.verify();
  });

  it('shows calm safety redaction notice without exposing transcript turns when redacted_for_safety is true (SSA-62)', async () => {
    const paramMap = convertToParamMap({ id: 'risk-sess-9' });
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
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const startIso = '2026-12-17T08:00:00Z';
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones/risk-sess-9')).flush({
      id: 'risk-sess-9',
      status: 'completed',
      started_at: startIso,
      ended_at: startIso,
      mood_start: 2,
      mood_end: null,
      summary: 'Se activó el protocolo de seguridad. No se guardan detalles de esta sesión.',
      risk_flag: true,
      audio_available: false,
      elevenlabs_conversation_id: 'conv_risk_9',
    });
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([]);
    httpMock
      .expectOne((r) => r.url.endsWith('/api/sesiones/risk-sess-9/transcripcion'))
      .flush({
        session_id: 'risk-sess-9',
        available: false,
        redacted_for_safety: true,
        has_audio: null,
        turns: [],
      });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="transcript-turn"]').length).toBe(0);
    expect(el.textContent).toContain('full conversation text is not displayed');
    expect(el.textContent).toContain('Protected');
    httpMock.verify();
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

  it('enforces ADR-004 15-char password and SSA-23 adult + GDPR consents on Register', async () => {
    await TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(RegisterPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Password');
    expect(el.textContent).toContain('Use at least 15 characters');
    expect(el.textContent?.toLowerCase()).not.toContain('passphrase');
    expect(el.textContent).toContain('30 days');
    expect(el.textContent).toContain('deletable anytime');
    expect(el.textContent).not.toContain('no audio is stored');

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('first name and email');

    const nameInput = el.querySelector('#register-name') as HTMLInputElement;
    const emailInput = el.querySelector('#register-email') as HTMLInputElement;
    const passwordInput = el.querySelector('#register-password') as HTMLInputElement;
    nameInput.value = 'Clara';
    nameInput.dispatchEvent(new Event('input'));
    emailInput.value = 'clara@example.com';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'too-short';
    passwordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'password of at least 15 characters',
    );
  });

  it('uses Password terminology and 15-char validation on ResetPasswordPage', async () => {
    const queryParamMap = convertToParamMap({ token: 'reset-tok-1' });
    await TestBed.configureTestingModule({
      imports: [ResetPasswordPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ResetPasswordPage);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Choose new password');
    expect(el.textContent).toContain('New password');
    expect(el.textContent).toContain('Update password');
    expect(el.textContent).toContain('15 characters');
    expect(el.textContent?.toLowerCase()).not.toContain('passphrase');

    const form = el.querySelector('form') as HTMLFormElement;
    const passwordInput = el.querySelector('#new-password') as HTMLInputElement;
    passwordInput.value = 'short';
    passwordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'password of at least 15 characters',
    );

    passwordInput.value = 'lluvia tranquila en el puerto';
    passwordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    const resetReq = httpMock.expectOne((r) => r.url.endsWith('/api/auth/restablecer-contrasena'));
    expect(resetReq.request.method).toBe('POST');
    expect(resetReq.request.body).toEqual({
      token: 'reset-tok-1',
      password: 'lluvia tranquila en el puerto',
    });
    resetReq.flush({ detail: 'Contraseña cambiada. Ya puedes entrar con la nueva.' });
    fixture.detectChanges();

    expect(el.textContent).toContain('Password updated');
    expect(el.textContent).toContain('Sign in with new password');
    expect(el.textContent?.toLowerCase()).not.toContain('passphrase');

    const resetRoute = routes.find((r) => r.path === 'reset-password');
    const restablecerRoute = routes.find((r) => r.path === 'restablecer');
    expect(resetRoute?.title).toBe('Choose new password · Epictenes');
    expect(restablecerRoute?.title).toBe('Choose new password · Epictenes');
    httpMock.verify();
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
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(AccountPage);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Email & password');
    expect(el.textContent?.toLowerCase()).not.toContain('passphrase');

    const deleteBtn = el.querySelector('button[data-component-variant="caution"]') as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.textContent).toContain('Enter your password to confirm.');
    expect(
      dialog?.querySelector('input[placeholder="Confirm password"][aria-label="Confirm password"]'),
    ).toBeTruthy();
    expect(el.textContent?.toLowerCase()).not.toContain('passphrase');
    expect(dialog?.className).toContain('bg-error-container');
    expect(dialog?.className).not.toContain('red');
  });
});
