import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type GuidelineStatus = 'pending' | 'done' | 'partial' | 'dropped';

export interface SessionGuideline {
  readonly id: string;
  readonly text: string;
  readonly status: GuidelineStatus;
}

export interface SuggestedMeditation {
  readonly title: string;
  readonly durationLabel: string;
  readonly kind: string;
}

export interface SessionRecord {
  readonly id: string;
  readonly timestampLabel: string;
  readonly durationLabel: string;
  readonly durationSeconds: number;
  readonly thisWeek: boolean;
  readonly saved: boolean;
  readonly title: string;
  readonly summary: string;
  readonly reflectionNote: string;
  readonly moodStart: number;
  readonly moodEnd: number;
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

const INITIAL_SESSIONS: readonly SessionRecord[] = [
  {
    id: 'sess-1',
    timestampLabel: 'Today · 08:15 AM',
    durationLabel: '14:20',
    durationSeconds: 860,
    thisWeek: true,
    saved: true,
    title: 'Letting go of what I cannot control',
    summary:
      'Focused on separating personal effort from external outcomes before the morning commute, then settled racing thoughts with slow nasal breathing.',
    reflectionNote:
      'Notice the tension in my shoulders when anticipating replies. Return to one small action within reach right now.',
    moodStart: 4,
    moodEnd: 7,
    stoicTakeaway:
      'Spend your calm on the choices that belong to you; release the timetable of everything else.',
    audioAvailable: true,
    audioRetentionDays: 30,
    guidelines: [
      {
        id: 'g-1',
        text: 'Take three slow exhales before opening work messages on the commute.',
        status: 'done',
      },
      {
        id: 'g-2',
        text: 'Write down one concrete task within your control before 10:00 AM.',
        status: 'partial',
      },
      {
        id: 'g-3',
        text: 'Step away from screens for five quiet minutes after lunch.',
        status: 'pending',
      },
    ],
    suggestedMeditation: {
      title: 'Calm exhale for morning transitions',
      durationLabel: '05:00',
      kind: 'Guided breathing',
    },
  },
  {
    id: 'sess-2',
    timestampLabel: 'Yesterday · 09:40 PM',
    durationLabel: '18:05',
    durationSeconds: 1085,
    thisWeek: true,
    saved: false,
    title: 'Unwinding after a demanding week',
    summary:
      'Slowed down end-of-day mental replay with three minutes of paced breathing and named two moments that went well.',
    reflectionNote:
      'Closing the day with gratitude for what went well, rather than replaying unfinished tasks.',
    moodStart: 5,
    moodEnd: 8,
    stoicTakeaway: 'Enough was done today. Rest is part of steady effort, not its opposite.',
    audioAvailable: true,
    audioRetentionDays: 30,
    guidelines: [
      {
        id: 'g-4',
        text: 'Leave the phone outside the bedroom thirty minutes before sleep.',
        status: 'done',
      },
      {
        id: 'g-5',
        text: 'Name two quiet things that went well before turning off the light.',
        status: 'pending',
      },
    ],
    suggestedMeditation: {
      title: 'Evening body scan for deeper rest',
      durationLabel: '08:30',
      kind: 'Body relaxation',
    },
  },
  {
    id: 'sess-3',
    timestampLabel: 'Dec 5 · 07:30 AM',
    durationLabel: '09:45',
    durationSeconds: 585,
    thisWeek: true,
    saved: true,
    title: 'Morning clarity & setting intentions',
    summary:
      'Named one patience practice to carry into afternoon conversations and checked in on sleep quality.',
    reflectionNote: 'Pause for one full breath before responding when feeling rushed.',
    moodStart: 6,
    moodEnd: 8,
    stoicTakeaway: 'A brief pause between impulse and reply protects your peace of mind.',
    audioAvailable: true,
    audioRetentionDays: 30,
    guidelines: [
      {
        id: 'g-6',
        text: 'Pause one full breath before answering unexpected requests.',
        status: 'done',
      },
      {
        id: 'g-7',
        text: 'Take a 10-minute unhurried walk without headphones.',
        status: 'done',
      },
    ],
    suggestedMeditation: {
      title: 'Grounding attention before the day begins',
      durationLabel: '04:15',
      kind: 'Mindful focus',
    },
  },
  {
    id: 'sess-4',
    timestampLabel: 'Dec 2 · 06:50 PM',
    durationLabel: '22:10',
    durationSeconds: 1330,
    thisWeek: false,
    saved: false,
    title: 'Navigating uncertainty with patience',
    summary:
      'Reframed an open decision as room to observe rather than force an immediate answer.',
    reflectionNote: 'Clarity often arrives after rest, not during constant analysis.',
    moodStart: 4,
    moodEnd: 6,
    stoicTakeaway: 'Not every open question requires an answer tonight.',
    audioAvailable: true,
    audioRetentionDays: 30,
    guidelines: [
      {
        id: 'g-8',
        text: 'Set a single 15-minute window tomorrow to review options calmly.',
        status: 'done',
      },
      {
        id: 'g-9',
        text: 'Avoid checking news or email after 9:00 PM.',
        status: 'dropped',
      },
    ],
  },
];

const INITIAL_MEMORIES: readonly MemoryItem[] = [
  {
    id: 'mem-1',
    text: 'Prefers brief 3-minute guided breathing before closing evening sessions.',
    createdAt: 'Dec 5',
  },
  {
    id: 'mem-2',
    text: 'Morning commutes are the most common trigger for rushing thoughts.',
    createdAt: 'Dec 2',
  },
];

export const DAILY_GROUNDING_PROMPTS: readonly string[] = [
  'Separate what is in your hands from what is merely passing by.',
  'Pause for one slow exhale before answering the next demand on your attention.',
  'You do not have to resolve the whole week today — only the quiet step right in front of you.',
  'Notice what feels steady in this room before judging how the day is going.',
];

const STORAGE_KEY = 'epictenes.sanctuary.v3';

interface PersistedSanctuaryState {
  profile: UserProfile;
  sessions: readonly SessionRecord[];
  memories: readonly MemoryItem[];
}

/**
 * Client-side Sanctuary state store powering Home, Session History, Session Detail, Profile, and Account UI.
 * Persists changes in localStorage until backend APIs (`SSA-51`, `SSA-52`, `SSA-53`, `SSA-31`) hydrate it.
 */
@Injectable({ providedIn: 'root' })
export class SanctuaryStoreService {
  private readonly document = inject(DOCUMENT);

  readonly profile = signal<UserProfile>({
    displayName: 'Clara',
    email: 'clara@example.com',
    memberSince: 'Since Dec 2026',
    personalIntention: 'Practicing calm presence before reacting to daily stress.',
  });

  readonly sessions = signal<readonly SessionRecord[]>(INITIAL_SESSIONS);
  readonly memories = signal<readonly MemoryItem[]>(INITIAL_MEMORIES);
  readonly groundingIndex = signal<number>(0);

  constructor() {
    this.restore();
    effect(() => {
      this.persist({
        profile: this.profile(),
        sessions: this.sessions(),
        memories: this.memories(),
      });
    });
  }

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

  getSessionById(sessionId: string): SessionRecord | undefined {
    return this.sessions().find((item) => item.id === sessionId);
  }

  nextGroundingPrompt(): void {
    this.groundingIndex.update((index) => (index + 1) % DAILY_GROUNDING_PROMPTS.length);
  }

  toggleSaved(sessionId: string): void {
    this.sessions.update((list) =>
      list.map((item) => (item.id === sessionId ? { ...item, saved: !item.saved } : item)),
    );
  }

  updateReflectionNote(sessionId: string, reflectionNote: string): void {
    this.sessions.update((list) =>
      list.map((item) =>
        item.id === sessionId ? { ...item, reflectionNote: reflectionNote.trim() } : item,
      ),
    );
  }

  setGuidelineStatus(sessionId: string, guidelineId: string, status: GuidelineStatus): void {
    this.sessions.update((list) =>
      list.map((session) => {
        if (session.id !== sessionId) {
          return session;
        }
        return {
          ...session,
          guidelines: session.guidelines.map((guideline) =>
            guideline.id === guidelineId ? { ...guideline, status } : guideline,
          ),
        };
      }),
    );
  }

  updatePersonalIntention(personalIntention: string): void {
    const trimmed = personalIntention.trim();
    if (!trimmed) {
      return;
    }
    this.profile.update((current) => ({ ...current, personalIntention: trimmed }));
  }

  deleteMemory(memoryId: string): void {
    this.memories.update((list) => list.filter((item) => item.id !== memoryId));
  }

  deleteSessionAudio(sessionId: string): void {
    this.sessions.update((list) =>
      list.map((item) => (item.id === sessionId ? { ...item, audioAvailable: false } : item)),
    );
  }

  private restore(): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<PersistedSanctuaryState>;
      if (parsed.profile?.displayName && parsed.profile?.email) {
        this.profile.set(parsed.profile);
      }
      if (Array.isArray(parsed.sessions)) {
        this.sessions.set(parsed.sessions);
      }
      if (Array.isArray(parsed.memories)) {
        this.memories.set(parsed.memories);
      }
    } catch {
      // Ignore malformed storage entries and keep defaults.
    }
  }

  private persist(state: PersistedSanctuaryState): void {
    const storage = this.document.defaultView?.localStorage;
    if (!storage) {
      return;
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or private mode failures.
    }
  }
}
