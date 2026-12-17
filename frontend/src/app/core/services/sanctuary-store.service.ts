import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, of, shareReplay, tap } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

export type GuidelineStatus = 'pending' | 'done' | 'partial' | 'dropped';
export type SessionLifecycleStatus = 'created' | 'completed' | 'abandoned';

export interface SessionGuideline {
  readonly id: string;
  readonly text: string;
  readonly status: GuidelineStatus;
}

export interface SuggestedMeditation {
  readonly title: string;
  readonly durationLabel: string;
  readonly kind: string;
  readonly youtubeUrl?: string;
}

export interface SessionRecord {
  readonly id: string;
  readonly status: SessionLifecycleStatus;
  readonly startedAtIso: string;
  readonly timestampLabel: string;
  readonly durationLabel: string;
  readonly durationSeconds: number;
  readonly thisWeek: boolean;
  readonly saved: boolean;
  readonly title: string;
  readonly summary: string;
  readonly reflectionNote: string;
  readonly moodStart: number | null;
  readonly moodEnd: number | null;
  readonly riskFlag: boolean;
  readonly stoicTakeaway: string;
  readonly audioAvailable: boolean;
  readonly audioRetentionDays: number;
  readonly guidelines: readonly SessionGuideline[];
  readonly suggestedMeditation?: SuggestedMeditation;
}

export interface MemoryItem {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
}

export interface UserProfile {
  readonly displayName: string;
  readonly email: string;
  readonly memberSince: string;
  readonly personalIntention: string;
}

export interface ApiSessionSummary {
  readonly id: string;
  readonly status: string;
  readonly started_at: string;
  readonly ended_at: string | null;
  readonly mood_start: number | null;
  readonly mood_end: number | null;
  readonly summary: string | null;
  readonly risk_flag: boolean;
  readonly audio_available?: boolean;
  readonly elevenlabs_conversation_id?: string | null;
}

export interface TranscriptTurn {
  readonly role: 'agent' | 'user';
  readonly message: string;
  readonly time_in_call_secs: number | null;
}

export interface SessionTranscriptResponse {
  readonly session_id: string;
  readonly available: boolean;
  readonly redacted_for_safety: boolean;
  readonly has_audio: boolean | null;
  readonly turns: readonly TranscriptTurn[];
}

export interface ApiGuideline {
  readonly id: number;
  readonly session_id: string;
  readonly text: string;
  readonly status: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ApiProgressResponse {
  readonly mood_history: readonly {
    readonly session_id: string;
    readonly started_at: string;
    readonly mood_start: number | null;
    readonly mood_end: number | null;
    readonly delta: number | null;
  }[];
  readonly scale_results: readonly {
    readonly id: number;
    readonly scale: string;
    readonly total_score: number;
    readonly max_score: number;
    readonly completed_at: string;
  }[];
  readonly due_scales: readonly string[];
  readonly professional_help_recommended: boolean;
  readonly total_completed_sessions: number;
  readonly pending_guidelines_count: number;
}

export const DAILY_GROUNDING_PROMPTS: readonly string[] = [
  'Separate what is in your hands from what is merely passing by.',
  'Pause for one slow exhale before answering the next demand on your attention.',
  'You do not have to resolve the whole week today — only the quiet step right in front of you.',
  'Notice what feels steady in this room before judging how the day is going.',
];

const ANNOTATIONS_STORAGE_KEY = 'epictenes.session_annotations.v1';
const PROFILE_STORAGE_KEY = 'epictenes.profile_prefs.v1';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface SessionAnnotation {
  readonly saved?: boolean;
  readonly reflectionNote?: string;
}

interface PersistedProfilePrefs {
  readonly personalIntention?: string;
  readonly memories?: readonly MemoryItem[];
}

function parseBackendUtcDate(iso: string): Date {
  const trimmed = iso.trim();
  const hasZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed);
  return new Date(hasZone ? trimmed : `${trimmed}Z`);
}

function formatDurationLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTimestampLabel(date: Date, now = new Date()): string {
  if (Number.isNaN(date.getTime())) {
    return 'Recent session';
  }
  const timeStr = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) {
    return `Today · ${timeStr}`;
  }
  if (diffDays === 1) {
    return `Yesterday · ${timeStr}`;
  }
  const dayStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${dayStr} · ${timeStr}`;
}

function deriveSessionTitle(item: ApiSessionSummary, startedAt: Date): string {
  if (item.risk_flag) {
    return 'Safety & support check-in';
  }
  if (item.status === 'created') {
    return 'Voice session in progress';
  }
  if (item.status === 'abandoned') {
    return 'Brief voice check-in';
  }
  const hour = Number.isNaN(startedAt.getTime()) ? 12 : startedAt.getHours();
  if (hour < 12) {
    return 'Morning voice check-in';
  }
  if (hour < 18) {
    return 'Afternoon voice reflection';
  }
  return 'Evening voice reflection';
}

function deriveSessionSummary(item: ApiSessionSummary): string {
  const clean = item.summary?.trim();
  if (clean) {
    return clean;
  }
  if (item.status === 'created') {
    return 'Summary is still being prepared or the session ended before post-call analysis completed.';
  }
  if (item.status === 'abandoned') {
    return 'Ended early before completing the check-in. No written summary was stored.';
  }
  return 'No written summary was stored for this session.';
}

function normalizeGuidelineStatus(raw: string): GuidelineStatus {
  if (raw === 'done' || raw === 'partial' || raw === 'dropped' || raw === 'pending') {
    return raw;
  }
  return 'pending';
}

function normalizeLifecycleStatus(raw: string): SessionLifecycleStatus {
  if (raw === 'completed' || raw === 'abandoned' || raw === 'created') {
    return raw;
  }
  return 'created';
}

/**
 * Sanctuary state store backed by the FastAPI `/api/sesiones`, `/api/pautas`, and `/api/progreso` endpoints (SSA-61).
 * Keeps client-side bookmarks (`saved`) and personal reflection notes in localStorage keyed by real `session.id`.
 */
@Injectable({ providedIn: 'root' })
export class SanctuaryStoreService {
  private readonly document = inject(DOCUMENT);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  private readonly rawSessions = signal<readonly ApiSessionSummary[]>([]);
  private readonly rawGuidelines = signal<readonly ApiGuideline[]>([]);
  private readonly annotations = signal<Record<string, SessionAnnotation>>({});
  private readonly personalIntention = signal<string>(
    'Practicing calm presence before reacting to daily stress.',
  );

  readonly memories = signal<readonly MemoryItem[]>([]);
  readonly progress = signal<ApiProgressResponse | null>(null);
  readonly loading = signal<boolean>(false);
  readonly loaded = signal<boolean>(false);
  readonly loadError = signal<string>('');
  readonly groundingIndex = signal<number>(0);

  private inFlightRefresh$: Observable<void> | null = null;

  constructor() {
    this.restoreLocalState();
    effect(() => {
      this.persistAnnotations(this.annotations());
    });
    effect(() => {
      this.persistProfilePrefs({
        personalIntention: this.personalIntention(),
        memories: this.memories(),
      });
    });
  }

  readonly profile = computed<UserProfile>(() => {
    const authUser = this.auth.currentUser();
    return {
      displayName: authUser?.nombre?.trim() || 'Sanctuary member',
      email: authUser?.email?.trim() || '',
      memberSince: 'Active sanctuary',
      personalIntention: this.personalIntention(),
    };
  });

  readonly sessions = computed<readonly SessionRecord[]>(() => {
    const items = this.rawSessions();
    const guidelinesList = this.rawGuidelines();
    const notesMap = this.annotations();
    const now = new Date();
    const nowMs = now.getTime();

    const guidelinesBySession = new Map<string, SessionGuideline[]>();
    for (const g of guidelinesList) {
      const bucket = guidelinesBySession.get(g.session_id) ?? [];
      bucket.push({
        id: String(g.id),
        text: g.text,
        status: normalizeGuidelineStatus(g.status),
      });
      guidelinesBySession.set(g.session_id, bucket);
    }

    return items.map((item) => {
      const startedAt = parseBackendUtcDate(item.started_at);
      const endedAt = item.ended_at ? parseBackendUtcDate(item.ended_at) : null;
      const startMs = startedAt.getTime();
      const endMs = endedAt?.getTime() ?? Number.NaN;
      const hasValidDuration =
        !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs;
      const durationSeconds = hasValidDuration ? Math.round((endMs - startMs) / 1000) : 0;
      const status = normalizeLifecycleStatus(item.status);
      const durationLabel = hasValidDuration
        ? formatDurationLabel(durationSeconds)
        : status === 'created'
          ? 'In progress'
          : '—';
      const thisWeek = !Number.isNaN(startMs) && nowMs - startMs <= SEVEN_DAYS_MS;
      const annotation = notesMap[item.id];
      const audioAvailable = Boolean(item.audio_available ?? item.elevenlabs_conversation_id);

      return {
        id: item.id,
        status,
        startedAtIso: item.started_at,
        timestampLabel: formatTimestampLabel(startedAt, now),
        durationLabel,
        durationSeconds,
        thisWeek,
        saved: Boolean(annotation?.saved),
        title: deriveSessionTitle(item, startedAt),
        summary: deriveSessionSummary(item),
        reflectionNote: annotation?.reflectionNote ?? '',
        moodStart: item.mood_start,
        moodEnd: item.mood_end,
        riskFlag: item.risk_flag,
        stoicTakeaway: '',
        audioAvailable,
        audioRetentionDays: 30,
        guidelines: guidelinesBySession.get(item.id) ?? [],
      };
    });
  });

  readonly weeklySessionsCount = computed(
    () => this.sessions().filter((session) => session.thisWeek).length,
  );

  readonly weeklyMinutesTotal = computed(() =>
    Math.round(
      this.sessions()
        .filter((session) => session.thisWeek)
        .reduce((acc, session) => acc + session.durationSeconds, 0) / 60,
    ),
  );

  readonly quietStreakDays = computed(() => {
    const uniqueDays = new Set<string>();
    for (const session of this.sessions()) {
      const date = parseBackendUtcDate(session.startedAtIso);
      if (!Number.isNaN(date.getTime())) {
        uniqueDays.add(`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`);
      }
    }
    return uniqueDays.size;
  });

  readonly completedSessionsCount = computed(
    () =>
      this.progress()?.total_completed_sessions ??
      this.sessions().filter((s) => s.status === 'completed').length,
  );

  readonly totalDurationLabel = computed(() => {
    const totalSeconds = this.sessions().reduce((acc, session) => acc + session.durationSeconds, 0);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    return hours > 0 ? `${hours}h ${mins}m total` : `${mins}m total`;
  });

  readonly latestSession = computed<SessionRecord | null>(() => this.sessions()[0] ?? null);

  readonly currentGroundingPrompt = computed(
    () => DAILY_GROUNDING_PROMPTS[this.groundingIndex() % DAILY_GROUNDING_PROMPTS.length],
  );

  readonly initials = computed(() => {
    const parts = this.profile().displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'EP';
    }
    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  });

  ensureLoaded(): void {
    if (!this.loaded() && !this.loading()) {
      this.refreshAll().subscribe();
    }
  }

  refreshAll(): Observable<void> {
    if (this.inFlightRefresh$) {
      return this.inFlightRefresh$;
    }
    this.loading.set(true);
    this.loadError.set('');

    let hadSessionsError = false;
    const sessions$ = this.api.get<ApiSessionSummary[]>('/api/sesiones').pipe(
      catchError(() => {
        hadSessionsError = true;
        return of(null);
      }),
    );
    const guidelines$ = this.api
      .get<ApiGuideline[]>('/api/pautas')
      .pipe(catchError(() => of(null)));
    const progress$ = this.api
      .get<ApiProgressResponse>('/api/progreso')
      .pipe(catchError(() => of(null)));

    this.inFlightRefresh$ = forkJoin({
      sessions: sessions$,
      guidelines: guidelines$,
      progress: progress$,
    }).pipe(
      tap(({ sessions, guidelines, progress }) => {
        if (sessions !== null) {
          this.rawSessions.set(sessions);
          this.loaded.set(true);
        } else if (hadSessionsError) {
          this.loadError.set('Could not load your past sessions right now.');
        }
        if (guidelines !== null) {
          this.rawGuidelines.set(guidelines);
        }
        if (progress !== null) {
          this.progress.set(progress);
        }
      }),
      map(() => void 0),
      finalize(() => {
        this.loading.set(false);
        this.inFlightRefresh$ = null;
      }),
      shareReplay(1),
    );

    return this.inFlightRefresh$;
  }

  loadSessionDetail(sessionId: string): Observable<SessionRecord | null> {
    if (!sessionId) {
      return of(null);
    }
    const detail$ = this.api
      .get<ApiSessionSummary>(`/api/sesiones/${encodeURIComponent(sessionId)}`)
      .pipe(catchError(() => of(null)));
    const guidelines$ = this.loaded()
      ? of(null)
      : this.api.get<ApiGuideline[]>('/api/pautas').pipe(catchError(() => of(null)));

    return forkJoin({ detail: detail$, guidelines: guidelines$ }).pipe(
      tap(({ detail, guidelines }) => {
        if (guidelines !== null) {
          this.rawGuidelines.set(guidelines);
        }
        if (detail !== null) {
          this.upsertRawSession(detail);
        }
      }),
      map(() => this.getSessionById(sessionId) ?? null),
    );
  }

  loadSessionTranscript(sessionId: string): Observable<SessionTranscriptResponse> {
    return this.api
      .get<SessionTranscriptResponse>(
        `/api/sesiones/${encodeURIComponent(sessionId)}/transcripcion`,
      )
      .pipe(
        tap((res) => {
          if (typeof res.has_audio === 'boolean') {
            this.rawSessions.update((list) =>
              list.map((item) =>
                item.id === sessionId ? { ...item, audio_available: res.has_audio ?? false } : item,
              ),
            );
          }
        }),
      );
  }

  linkConversation(sessionId: string, conversationId: string): Observable<void> {
    if (!sessionId || !conversationId) {
      return of(void 0);
    }
    return this.api
      .post<ApiSessionSummary>(`/api/sesiones/${encodeURIComponent(sessionId)}/conversacion`, {
        conversation_id: conversationId,
      })
      .pipe(
        tap((updated) => {
          this.upsertRawSession(updated);
        }),
        map(() => void 0),
        catchError(() => of(void 0)),
      );
  }

  getSessionById(sessionId: string): SessionRecord | undefined {
    return this.sessions().find((item) => item.id === sessionId);
  }

  nextGroundingPrompt(): void {
    this.groundingIndex.update((index) => (index + 1) % DAILY_GROUNDING_PROMPTS.length);
  }

  toggleSaved(sessionId: string): void {
    this.annotations.update((current) => {
      const existing = current[sessionId] ?? {};
      return {
        ...current,
        [sessionId]: { ...existing, saved: !existing.saved },
      };
    });
  }

  updateReflectionNote(sessionId: string, reflectionNote: string): void {
    const trimmed = reflectionNote.trim();
    this.annotations.update((current) => {
      const existing = current[sessionId] ?? {};
      return {
        ...current,
        [sessionId]: { ...existing, reflectionNote: trimmed },
      };
    });
  }

  setGuidelineStatus(sessionId: string, guidelineId: string, status: GuidelineStatus): void {
    const previous = this.rawGuidelines();
    this.rawGuidelines.update((list) =>
      list.map((g) =>
        g.session_id === sessionId && String(g.id) === guidelineId ? { ...g, status } : g,
      ),
    );

    const numericId = Number(guidelineId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return;
    }
    this.api.patch<ApiGuideline>(`/api/pautas/${numericId}`, { status }).subscribe({
      next: (updated) => {
        this.rawGuidelines.update((list) =>
          list.map((g) => (g.id === updated.id ? updated : g)),
        );
      },
      error: () => {
        this.rawGuidelines.set(previous);
      },
    });
  }

  updatePersonalIntention(personalIntention: string): void {
    const trimmed = personalIntention.trim();
    if (!trimmed) {
      return;
    }
    this.personalIntention.set(trimmed);
  }

  deleteMemory(memoryId: string): void {
    this.memories.update((list) => list.filter((item) => item.id !== memoryId));
  }

  markSessionAudioRemoved(sessionId: string): void {
    this.rawSessions.update((list) =>
      list.map((item) =>
        item.id === sessionId
          ? { ...item, audio_available: false, elevenlabs_conversation_id: null }
          : item,
      ),
    );
  }

  deleteSessionAudio(sessionId: string): Observable<void> {
    return this.api.delete<void>(`/api/sesiones/${encodeURIComponent(sessionId)}/audio`).pipe(
      tap(() => {
        this.markSessionAudioRemoved(sessionId);
      }),
    );
  }

  private upsertRawSession(updated: ApiSessionSummary): void {
    this.rawSessions.update((list) => {
      const exists = list.some((item) => item.id === updated.id);
      if (!exists) {
        return [updated, ...list];
      }
      return list.map((item) => (item.id === updated.id ? updated : item));
    });
  }

  private restoreLocalState(): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      const rawNotes = storage.getItem(ANNOTATIONS_STORAGE_KEY);
      if (rawNotes) {
        const parsed = JSON.parse(rawNotes) as Record<string, SessionAnnotation>;
        if (parsed && typeof parsed === 'object') {
          this.annotations.set(parsed);
        }
      }
      const rawPrefs = storage.getItem(PROFILE_STORAGE_KEY);
      if (rawPrefs) {
        const parsedPrefs = JSON.parse(rawPrefs) as PersistedProfilePrefs;
        if (typeof parsedPrefs.personalIntention === 'string' && parsedPrefs.personalIntention.trim()) {
          this.personalIntention.set(parsedPrefs.personalIntention.trim());
        }
        if (Array.isArray(parsedPrefs.memories)) {
          this.memories.set(parsedPrefs.memories);
        }
      }
    } catch {
      // Ignore malformed storage entries and keep defaults.
    }
  }

  private persistAnnotations(notes: Record<string, SessionAnnotation>): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      storage.setItem(ANNOTATIONS_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota or private mode failures.
    }
  }

  private persistProfilePrefs(prefs: PersistedProfilePrefs): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota or private mode failures.
    }
  }
}
