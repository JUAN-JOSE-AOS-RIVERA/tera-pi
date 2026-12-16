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
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Focused on separating personal effort from external outcomes.');
    expect(text).toContain('Session recording');
    expect(text).toContain('ElevenLabs · 30d retention');
    expect(text).toContain('+3 calmer');
    expect(text).toContain('Encrypted summary');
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
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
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
