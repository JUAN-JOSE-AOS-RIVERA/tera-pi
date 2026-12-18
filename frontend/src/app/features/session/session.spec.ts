import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Conversation, type PartialOptions } from '@elevenlabs/client';
import { vi } from 'vitest';
import { AudioStateService } from '../../core/services/audio-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import {
  type ActiveVoiceConversation,
  MicrophoneAccessError,
  VOICE_SESSION_GATEWAY,
  type VoiceSessionGateway,
} from '../../core/services/voice-session.gateway';
import { SessionPage } from './session';

interface MockConversationRig {
  conversation: ActiveVoiceConversation;
  setVolumeCalls: number[];
  readonly endSessionCalls: number;
}

function createMockConversationRig(): MockConversationRig {
  const setVolumeCalls: number[] = [];
  let endSessionCalls = 0;
  let open = true;

  const conversation: ActiveVoiceConversation = {
    getId: () => 'conv_test_123',
    isOpen: () => open,
    setVolume: ({ volume }) => {
      setVolumeCalls.push(volume);
    },
    setMicMuted: () => undefined,
    endSession: async () => {
      open = false;
      endSessionCalls += 1;
    },
  };

  return {
    conversation,
    setVolumeCalls,
    get endSessionCalls() {
      return endSessionCalls;
    },
  };
}

describe('Voice Session (/session) · SSA-60', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('default VOICE_SESSION_GATEWAY probes microphone, releases probe tracks, and calls Conversation.startSession', async () => {
    const stopTrack = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: stopTrack }],
    });

    const fakeDoc = {
      defaultView: {
        navigator: {
          mediaDevices: { getUserMedia },
        },
      },
    } as unknown as Document;

    const fakeConv = createMockConversationRig().conversation;
    const startSpy = vi
      .spyOn(Conversation, 'startSession')
      .mockResolvedValue(fakeConv as unknown as Awaited<ReturnType<typeof Conversation.startSession>>);

    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: fakeDoc }],
    });

    const gateway = TestBed.inject(VOICE_SESSION_GATEWAY);
    await gateway.requestMicrophonePermission();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(stopTrack).toHaveBeenCalledTimes(1);

    const options: PartialOptions = {
      signedUrl: 'wss://api.elevenlabs.io/v1/convai/conversation?agent_id=test',
      dynamicVariables: { session_id: 's-1', nombre: 'Clara' },
    };
    const started = await gateway.startConversation(options);
    expect(startSpy).toHaveBeenCalledWith(options);
    expect(started).toBe(fakeConv);
  });

  it('connects POST /api/sesiones and ElevenLabs live audio, syncs mute/volume, renders ephemeral captions, and ends cleanly on Stop', async () => {
    const rig = createMockConversationRig();
    let capturedOptions: PartialOptions | null = null;

    const mockGateway: VoiceSessionGateway = {
      requestMicrophonePermission: vi.fn().mockResolvedValue(undefined),
      startConversation: vi.fn().mockImplementation(async (options: PartialOptions) => {
        capturedOptions = options;
        options.onConversationCreated?.(rig.conversation as never);
        return rig.conversation;
      }),
    };

    await TestBed.configureTestingModule({
      imports: [SessionPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: VOICE_SESSION_GATEWAY, useValue: mockGateway },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SessionPage);
    const httpMock = TestBed.inject(HttpTestingController);
    const audio = TestBed.inject(AudioStateService);
    const prefs = TestBed.inject(PreferencesService);
    prefs.softWakeChime.set(false);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Ready to listen');

    // Start muted to verify initial mute sync reaches the ElevenLabs conversation immediately.
    audio.setMuted(true);

    const startBtn = el.querySelector('button[data-component-variant="primary"]') as HTMLButtonElement;
    startBtn.click();
    await Promise.resolve();
    fixture.detectChanges();

    const req = httpMock.expectOne((r) => r.url.endsWith('/api/sesiones') && r.method === 'POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('Content-Type')).toBe('application/json');
    req.flush({
      session_id: 'sess-live-1',
      signed_url: 'wss://api.elevenlabs.io/v1/convai/conversation?token=signed-123',
      dynamic_variables: {
        session_id: 'sess-live-1',
        nombre: 'Clara',
        riesgo_previo: 'no',
      },
    });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.textContent).toContain('Stop session');
    });

    expect(mockGateway.requestMicrophonePermission).toHaveBeenCalledTimes(1);
    expect(capturedOptions).toBeTruthy();
    expect((capturedOptions as unknown as { signedUrl: string }).signedUrl).toBe(
      'wss://api.elevenlabs.io/v1/convai/conversation?token=signed-123',
    );
    expect((capturedOptions as unknown as { dynamicVariables: Record<string, string> }).dynamicVariables).toEqual({
      session_id: 'sess-live-1',
      nombre: 'Clara',
      riesgo_previo: 'no',
    });

    // Initial muted volume (0) was applied; no static fake greeting caption is shown.
    expect(rig.setVolumeCalls).toContain(0);
    const captionsPanel = el.querySelector('[data-testid="live-captions-panel"]');
    expect(captionsPanel?.textContent).toContain('Listening for the first words…');
    expect(captionsPanel?.textContent).not.toContain('Del uno al diez');

    // Unmuting and adjusting volume syncs immediately with the active ElevenLabs conversation.
    audio.toggleMute();
    TestBed.flushEffects();
    expect(rig.setVolumeCalls.at(-1)).toBe(1);

    audio.setVolume(0.45);
    TestBed.flushEffects();
    expect(rig.setVolumeCalls.at(-1)).toBe(0.45);

    // Mode change updates status pill.
    capturedOptions!.onModeChange?.({ mode: 'speaking' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Epictenes speaking');

    // Real onMessage updates live ephemeral captions without persisting transcripts anywhere.
    capturedOptions!.onMessage?.({
      source: 'ai',
      role: 'agent',
      message: 'Hola Clara, me alegra escucharte hoy.',
      event_id: 1,
    });
    fixture.detectChanges();
    expect(captionsPanel?.textContent).toContain(
      'Epictenes · Live captions · 30d ElevenLabs retention',
    );
    expect(captionsPanel?.textContent).not.toContain('not stored');
    expect(captionsPanel?.textContent).toContain('Hola Clara, me alegra escucharte hoy.');
    expect(JSON.stringify(localStorage)).not.toContain('me alegra escucharte');
    expect(JSON.stringify(sessionStorage)).not.toContain('me alegra escucharte');

    // Turning off liveCaptions hides the panel and purges the ephemeral caption in memory.
    prefs.liveCaptions.set(false);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="live-captions-panel"]')).toBeNull();

    prefs.liveCaptions.set(true);
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="live-captions-panel"]')?.textContent).not.toContain(
      'me alegra escucharte',
    );

    // Stopping the session ends the ElevenLabs conversation cleanly and syncs conversation_id.
    const stopBtn = el.querySelector('button[data-component-variant="secondary"]') as HTMLButtonElement;
    stopBtn.click();
    fixture.detectChanges();
    expect(rig.endSessionCalls).toBe(1);

    await vi.waitFor(() => {
      const linkReq = httpMock.expectOne((r) =>
        r.url.endsWith('/api/sesiones/sess-live-1/conversacion'),
      );
      expect(linkReq.request.body).toEqual({ conversation_id: 'conv_test_123' });
      linkReq.flush({
        id: 'sess-live-1',
        status: 'completed',
        started_at: '2026-12-16T10:00:00Z',
        ended_at: '2026-12-16T10:05:00Z',
        mood_start: 5,
        mood_end: 8,
        summary: 'Synced summary.',
        risk_flag: false,
        audio_available: true,
        elevenlabs_conversation_id: 'conv_test_123',
      });
    });
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones') && r.method === 'GET').flush([]);
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([]);
    httpMock.expectOne((r) => r.url.endsWith('/api/progreso')).flush({
      mood_history: [],
      scale_results: [],
      due_scales: [],
      professional_help_recommended: false,
      total_completed_sessions: 1,
      pending_guidelines_count: 0,
    });
    httpMock.verify();
  });

  it('ends the active ElevenLabs conversation cleanly when SessionPage is destroyed', async () => {
    const rig = createMockConversationRig();
    const mockGateway: VoiceSessionGateway = {
      requestMicrophonePermission: vi.fn().mockResolvedValue(undefined),
      startConversation: vi.fn().mockResolvedValue(rig.conversation),
    };

    await TestBed.configureTestingModule({
      imports: [SessionPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: VOICE_SESSION_GATEWAY, useValue: mockGateway },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SessionPage);
    const httpMock = TestBed.inject(HttpTestingController);
    TestBed.inject(PreferencesService).softWakeChime.set(false);
    fixture.detectChanges();

    const startBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-component-variant="primary"]',
    ) as HTMLButtonElement;
    startBtn.click();
    await Promise.resolve();

    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones')).flush({
      session_id: 'sess-destroy-1',
      signed_url: 'wss://api.elevenlabs.io/v1/convai/conversation?token=destroy',
      dynamic_variables: { session_id: 'sess-destroy-1' },
    });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Stop session');
    });

    fixture.destroy();
    expect(rig.endSessionCalls).toBe(1);

    await vi.waitFor(() => {
      httpMock
        .expectOne((r) => r.url.endsWith('/api/sesiones/sess-destroy-1/conversacion'))
        .flush(
          { detail: 'Not ready' },
          { status: 404, statusText: 'Not Found' },
        );
    });
    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones') && r.method === 'GET').flush([]);
    httpMock.expectOne((r) => r.url.endsWith('/api/pautas')).flush([]);
    httpMock.expectOne((r) => r.url.endsWith('/api/progreso')).flush({
      mood_history: [],
      scale_results: [],
      due_scales: [],
      professional_help_recommended: false,
      total_completed_sessions: 0,
      pending_guidelines_count: 0,
    });
    httpMock.verify();
  });

  it('surfaces a calm warm-amber error without calling POST /api/sesiones when microphone permission is denied', async () => {
    const mockGateway: VoiceSessionGateway = {
      requestMicrophonePermission: vi
        .fn()
        .mockRejectedValue(
          new MicrophoneAccessError(
            'denied',
            'Microphone access is turned off. Allow microphone permission in your browser settings.',
          ),
        ),
      startConversation: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [SessionPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: VOICE_SESSION_GATEWAY, useValue: mockGateway },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SessionPage);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button[data-component-variant="primary"]') as HTMLButtonElement).click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('[role="alert"]')).toBeTruthy();
    });

    httpMock.expectNone((r) => r.url.endsWith('/api/sesiones'));
    expect(mockGateway.startConversation).not.toHaveBeenCalled();

    const alert = el.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Microphone access needed');
    expect(alert.className).toContain('bg-error-container');
    expect(alert.className).not.toContain('red');
    httpMock.verify();
  });

  it('surfaces a calm 403 unverified-email notice with resend verification action and strictly no red', async () => {
    const mockGateway: VoiceSessionGateway = {
      requestMicrophonePermission: vi.fn().mockResolvedValue(undefined),
      startConversation: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [SessionPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: VOICE_SESSION_GATEWAY, useValue: mockGateway },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SessionPage);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button[data-component-variant="primary"]') as HTMLButtonElement).click();
    await Promise.resolve();

    const req = httpMock.expectOne((r) => r.url.endsWith('/api/sesiones'));
    req.flush(
      { detail: 'Verifica tu email para empezar una sesión' },
      { status: 403, statusText: 'Forbidden' },
    );

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('[role="alert"]')).toBeTruthy();
    });

    expect(mockGateway.startConversation).not.toHaveBeenCalled();
    const alert = el.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Verify your email to begin');
    expect(alert.textContent).toContain('Verifica tu email para empezar una sesión');
    expect(alert.className).toContain('bg-error-container');
    expect(alert.className).not.toContain('red');

    const resendBtn = Array.from(alert.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Resend verification email'),
    ) as HTMLButtonElement;
    expect(resendBtn).toBeTruthy();
    resendBtn.click();

    const resendReq = httpMock.expectOne((r) => r.url.endsWith('/api/auth/reenviar-verificacion'));
    resendReq.flush({ detail: 'Hemos enviado un nuevo enlace de verificación.' });
    fixture.detectChanges();
    expect(alert.textContent).toContain('Hemos enviado un nuevo enlace de verificación.');
    httpMock.verify();
  });

  it('surfaces a calm warm-amber error when ElevenLabs connection fails', async () => {
    const mockGateway: VoiceSessionGateway = {
      requestMicrophonePermission: vi.fn().mockResolvedValue(undefined),
      startConversation: vi
        .fn()
        .mockRejectedValue(new Error('Unable to reach ElevenLabs voice gateway.')),
    };

    await TestBed.configureTestingModule({
      imports: [SessionPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: VOICE_SESSION_GATEWAY, useValue: mockGateway },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SessionPage);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button[data-component-variant="primary"]') as HTMLButtonElement).click();
    await Promise.resolve();

    httpMock.expectOne((r) => r.url.endsWith('/api/sesiones')).flush({
      session_id: 'sess-fail-1',
      signed_url: 'wss://api.elevenlabs.io/v1/convai/conversation?token=expired',
      dynamic_variables: { session_id: 'sess-fail-1' },
    });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('[role="alert"]')).toBeTruthy();
    });

    const alert = el.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Voice connection unavailable');
    expect(alert.textContent).toContain('Unable to reach ElevenLabs voice gateway.');
    expect(alert.className).toContain('bg-error-container');
    expect(alert.className).not.toContain('red');
    expect(el.textContent).toContain('Start session');
    httpMock.verify();
  });
});
