import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { extractApiError } from '../../core/services/auth.service';
import {
  GuidelineStatus,
  SanctuaryStoreService,
  SessionTranscriptResponse,
  TranscriptTurn,
} from '../../core/services/sanctuary-store.service';
import {
  SanctuaryBadge,
  SanctuaryButton,
  SanctuaryText,
  SessionAudioPlayer,
} from '../../shared/ui';

const GUIDELINE_STATUSES: readonly { value: GuidelineStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'partial', label: 'Partial' },
  { value: 'done', label: 'Done' },
  { value: 'dropped', label: 'Dropped' },
];

const INITIAL_VISIBLE_TRANSCRIPT_TURNS = 6;

/**
 * Epictenes — Session Detail (`/history/:id` · SSA-52, SSA-30 & SSA-61).
 * Loads real session detail from `GET /api/sesiones/{id}` and guidelines from `GET /api/pautas`,
 * streams real authenticated audio via `SessionAudioPlayer`, and strictly honors DESIGN.md (no red).
 */
@Component({
  selector: 'app-session-detail-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    SanctuaryBadge,
    SanctuaryButton,
    SanctuaryText,
    SessionAudioPlayer,
  ],
  template: `
    <section class="flex flex-col gap-gutter-lg animate-surface-enter">
      <!-- Top Back + Bookmark Bar -->
      <div class="flex items-center justify-between gap-gutter-sm">
        <a
          routerLink="/history"
          class="inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-primary transition-colors"
        >
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          <span>Past sessions</span>
        </a>

        @if (session(); as current) {
          <button
            type="button"
            [attr.aria-pressed]="current.saved"
            [attr.aria-label]="current.saved ? 'Remove bookmark' : 'Save session'"
            (click)="store.toggleSaved(current.id)"
            [class]="
              current.saved
                ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary-container text-on-primary-container text-label-md transition-colors cursor-pointer'
                : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high text-label-md transition-colors cursor-pointer'
            "
          >
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">bookmark</span>
            <span>{{ current.saved ? 'Saved' : 'Save' }}</span>
          </button>
        }
      </div>

      @if (session(); as current) {
        <!-- Editorial Header -->
        <header class="space-y-gutter-sm">
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <app-sanctuary-badge variant="status">{{ statusBadgeLabel() }}</app-sanctuary-badge>
            <span class="text-label-sm text-on-surface-variant">{{ current.timestampLabel }}</span>
            <span class="text-on-surface-variant/50" aria-hidden="true">·</span>
            <app-sanctuary-text variant="mono">{{ current.durationLabel }}</app-sanctuary-text>
          </div>
          <app-sanctuary-text variant="display">{{ current.title }}</app-sanctuary-text>
        </header>

        @if (deleteError()) {
          <div
            role="alert"
            class="p-gutter-md rounded-xl bg-error-container text-on-error-container border border-error/40 text-body-md"
          >
            {{ deleteError() }}
          </div>
        }

        <!-- Session Audio Playback (ElevenLabs via authenticated backend proxy) -->
        <app-session-audio-player
          [sessionId]="current.id"
          [audioUrl]="audioUrl()"
          [durationSeconds]="current.durationSeconds"
          [available]="current.audioAvailable"
          [sessionStatus]="current.status"
          [retentionDays]="current.audioRetentionDays"
          (deleteAudio)="onDeleteAudio(current.id)"
        />

        <!-- Mood Check-in Journey (mood_start -> mood_end) -->
        <div
          class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
        >
          <div class="flex items-center justify-between gap-gutter-sm">
            <div class="flex items-center gap-gutter-sm">
              <span class="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
                self_improvement
              </span>
              <app-sanctuary-text variant="label">Mood check-in</app-sanctuary-text>
            </div>
            @if (hasMoodDelta()) {
              <span
                class="px-3 py-1 rounded-full text-label-sm font-bold"
                [class]="moodDeltaClasses()"
              >
                {{ moodDeltaLabel() }}
              </span>
            }
          </div>

          @if (current.moodStart !== null || current.moodEnd !== null) {
            <div class="grid grid-cols-2 gap-gutter-md">
              <div class="p-gutter-sm rounded-md bg-surface-container-low space-y-2">
                <div class="flex items-center justify-between text-label-sm text-on-surface-variant">
                  <span>Start</span>
                  <span class="text-mono-md text-on-surface">
                    {{ current.moodStart !== null ? current.moodStart + '/10' : '—' }}
                  </span>
                </div>
                <div class="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    class="h-full rounded-full bg-secondary transition-all duration-300"
                    [style.width.%]="(current.moodStart ?? 0) * 10"
                  ></div>
                </div>
              </div>

              <div class="p-gutter-sm rounded-md bg-surface-container-low space-y-2">
                <div class="flex items-center justify-between text-label-sm text-on-surface-variant">
                  <span>Close</span>
                  <span class="text-mono-md text-on-surface">
                    {{ current.moodEnd !== null ? current.moodEnd + '/10' : '—' }}
                  </span>
                </div>
                <div class="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    class="h-full rounded-full bg-primary transition-all duration-300"
                    [style.width.%]="(current.moodEnd ?? 0) * 10"
                  ></div>
                </div>
              </div>
            </div>
          } @else {
            <app-sanctuary-text variant="body">
              No numerical mood score was recorded during this session.
            </app-sanctuary-text>
          }
        </div>

        <!-- Encrypted Session Summary -->
        <div
          class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-sm"
        >
          <app-sanctuary-text variant="label">Session summary</app-sanctuary-text>
          <app-sanctuary-text variant="body-lg">{{ current.summary }}</app-sanctuary-text>
          <div class="pt-gutter-xs flex items-center gap-1.5 text-label-sm text-on-surface-variant">
            <span class="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">
              shield_lock
            </span>
            <span>
              Encrypted summary · Audio retained {{ current.audioRetentionDays }} days on ElevenLabs
              (deletable anytime)
            </span>
          </div>
        </div>

        <!-- Session Transcript (On-demand ElevenLabs proxy · SSA-62) -->
        <div
          data-testid="session-transcript-card"
          class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
        >
          <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div class="flex items-center gap-gutter-sm">
              <span class="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
                forum
              </span>
              <app-sanctuary-text variant="label">Session transcript</app-sanctuary-text>
            </div>

            @if (transcriptTurns().length > 0) {
              <app-sanctuary-badge variant="numeric">
                {{ transcriptTurns().length }}
              </app-sanctuary-badge>
            } @else if (transcriptRedacted() || current.riskFlag) {
              <span
                class="px-2.5 py-0.5 rounded-full bg-surface-container-low text-label-sm text-on-surface-variant"
              >
                Protected
              </span>
            }
          </div>

          @if (loadingTranscript()) {
            <app-sanctuary-text variant="body">Loading conversation turns…</app-sanctuary-text>
          } @else if (transcriptError()) {
            <div
              role="alert"
              class="p-gutter-sm rounded-md bg-error-container text-on-error-container border border-error/40 space-y-gutter-xs"
            >
              <p class="text-body-md">{{ transcriptError() }}</p>
              <button
                type="button"
                (click)="fetchTranscript(current.id)"
                class="text-label-sm font-bold underline underline-offset-2 cursor-pointer"
              >
                Try again
              </button>
            </div>
          } @else if (transcriptRedacted() || current.riskFlag) {
            <div
              class="p-gutter-sm rounded-md bg-surface-container-low flex items-start gap-gutter-sm"
            >
              <span
                class="material-symbols-outlined text-[18px] text-secondary shrink-0 mt-0.5"
                aria-hidden="true"
              >
                shield_lock
              </span>
              <app-sanctuary-text variant="body">
                For your privacy and safety, full conversation text is not displayed when the safety
                protocol is activated.
              </app-sanctuary-text>
            </div>
          } @else if (transcriptTurns().length > 0) {
            <div class="space-y-gutter-sm" role="log" aria-label="Session conversation transcript">
              @for (turn of visibleTranscriptTurns(); track $index) {
                <div
                  data-testid="transcript-turn"
                  [class]="
                    turn.role === 'agent'
                      ? 'p-gutter-sm rounded-xl bg-surface-container-low border-l-2 border-primary space-y-1'
                      : 'p-gutter-sm rounded-xl bg-surface-container-high/60 border-l-2 border-secondary space-y-1'
                  "
                >
                  <div class="flex items-center justify-between gap-gutter-sm">
                    <span
                      [class]="
                        turn.role === 'agent'
                          ? 'text-label-sm font-bold text-primary'
                          : 'text-label-sm font-bold text-secondary'
                      "
                    >
                      {{ turn.role === 'agent' ? 'Epictenes' : 'You' }}
                    </span>
                    @if (turn.time_in_call_secs !== null) {
                      <span class="text-mono-md text-[12px] text-on-surface-variant">
                        {{ formatTurnTime(turn.time_in_call_secs) }}
                      </span>
                    }
                  </div>
                  <p class="text-body-md text-on-surface whitespace-pre-line">{{ turn.message }}</p>
                </div>
              }
            </div>

            @if (hasCollapsedTurns()) {
              <button
                type="button"
                (click)="toggleTranscriptExpanded()"
                class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container-high text-label-sm font-bold text-primary transition-colors cursor-pointer"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {{ transcriptExpanded() ? 'expand_less' : 'expand_more' }}
                </span>
                <span>
                  {{
                    transcriptExpanded()
                      ? 'Show fewer turns'
                      : 'Show all ' + transcriptTurns().length + ' turns'
                  }}
                </span>
              </button>
            }

            <div
              class="pt-gutter-xs flex items-center gap-1.5 text-label-sm text-on-surface-variant"
            >
              <span class="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">
                shield_lock
              </span>
              <span>
                Fetched live from ElevenLabs · Not stored in database · Removed when you delete
                session audio
              </span>
            </div>
          } @else if (current.status === 'created') {
            <app-sanctuary-text variant="body">
              ElevenLabs is still preparing this transcript. Refresh in a moment once the session
              finishes.
            </app-sanctuary-text>
          } @else {
            <app-sanctuary-text variant="body">
              No transcript is available for this session (removed or past the
              {{ current.audioRetentionDays }}-day retention window).
            </app-sanctuary-text>
          }
        </div>

        <!-- Editable Reflection Note -->
        <div
          class="p-gutter-md rounded-xl bg-surface-container-low border border-outline-variant/40 space-y-gutter-sm"
        >
          <div class="flex items-center justify-between gap-gutter-sm">
            <span class="text-label-md text-secondary">Reflection note</span>
            @if (!editingNote()) {
              <button
                type="button"
                (click)="startEdit(current.reflectionNote)"
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-label-sm font-bold text-primary transition-colors cursor-pointer"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
                <span>Edit note</span>
              </button>
            }
          </div>

          @if (editingNote()) {
            <textarea
              rows="3"
              [(ngModel)]="draftNote"
              aria-label="Reflection note"
              class="w-full rounded-DEFAULT bg-surface-container border border-outline-variant p-gutter-sm text-body-md text-on-surface focus:outline-none focus:border-primary"
            ></textarea>
            <div class="flex items-center gap-gutter-sm">
              <app-sanctuary-button variant="primary" (pressed)="saveNote(current.id)">
                Save note
              </app-sanctuary-button>
              <app-sanctuary-button variant="secondary" (pressed)="editingNote.set(false)">
                Cancel
              </app-sanctuary-button>
            </div>
          } @else {
            <p class="text-body-lg text-on-surface">
              {{ current.reflectionNote || 'No reflection note added yet.' }}
            </p>
          }
        </div>

        <!-- Guidelines From This Session -->
        <div
          class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
        >
          <div class="flex items-center justify-between gap-gutter-sm">
            <app-sanctuary-text variant="label">Guidelines for the next days</app-sanctuary-text>
            <app-sanctuary-badge variant="numeric">
              {{ current.guidelines.length }}
            </app-sanctuary-badge>
          </div>

          @if (current.guidelines.length === 0) {
            <app-sanctuary-text variant="body">
              No daily guidelines were recorded for this session.
            </app-sanctuary-text>
          } @else {
            <div class="space-y-gutter-sm">
              @for (guideline of current.guidelines; track guideline.id) {
                <div class="p-gutter-sm rounded-md bg-surface-container-low space-y-gutter-sm">
                  <p class="text-body-md text-on-surface">{{ guideline.text }}</p>
                  <div
                    class="flex flex-wrap items-center gap-1.5"
                    role="group"
                    [attr.aria-label]="'Status for guideline: ' + guideline.text"
                  >
                    @for (opt of statuses; track opt.value) {
                      <button
                        type="button"
                        [attr.aria-pressed]="guideline.status === opt.value"
                        (click)="store.setGuidelineStatus(current.id, guideline.id, opt.value)"
                        [class]="statusPillClasses(guideline.status === opt.value, opt.value)"
                      >
                        {{ opt.label }}
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <!-- Grounding Takeaway -->
        @if (current.stoicTakeaway) {
          <blockquote
            class="p-gutter-md rounded-xl bg-surface-container-low border-l-2 border-primary space-y-gutter-xs"
          >
            <app-sanctuary-text variant="label">Grounding takeaway</app-sanctuary-text>
            <p class="font-display text-[22px] leading-[28px] text-on-surface">
              “{{ current.stoicTakeaway }}”
            </p>
          </blockquote>
        }

        <!-- Optional Suggested Meditation (SSA-32) -->
        @if (current.suggestedMeditation; as meditation) {
          <div
            class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 flex items-center justify-between gap-gutter-md"
          >
            <div class="flex items-center gap-gutter-md min-w-0">
              <span
                class="w-11 h-11 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0"
              >
                <span class="material-symbols-outlined text-[22px]" aria-hidden="true">spa</span>
              </span>
              <div class="min-w-0">
                <div class="text-label-sm text-secondary">
                  Optional meditation · {{ meditation.kind }}
                </div>
                <div class="text-title-md text-on-surface truncate">{{ meditation.title }}</div>
              </div>
            </div>
            <app-sanctuary-text variant="mono" class="shrink-0">
              {{ meditation.durationLabel }}
            </app-sanctuary-text>
          </div>
        }
      } @else if (loadingDetail()) {
        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 text-center space-y-gutter-xs"
        >
          <app-sanctuary-text variant="headline">Loading session…</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            Retrieving your encrypted reflection and session recording status.
          </app-sanctuary-text>
        </div>
      } @else {
        <!-- Graceful Not-Found State -->
        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 text-center space-y-gutter-md"
        >
          <app-sanctuary-text variant="headline">Session not found</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            This reflection may have been removed or the link is no longer available.
          </app-sanctuary-text>
          <app-sanctuary-button variant="primary" routerLink="/history">
            Back to past sessions
          </app-sanctuary-button>
        </div>
      }
    </section>
  `,
})
export class SessionDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  protected readonly store = inject(SanctuaryStoreService);

  private readonly sessionId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  protected readonly loadingDetail = signal<boolean>(false);
  protected readonly loadingTranscript = signal<boolean>(false);
  protected readonly transcriptData = signal<SessionTranscriptResponse | null>(null);
  protected readonly transcriptError = signal<string>('');
  protected readonly transcriptExpanded = signal<boolean>(false);
  protected readonly deleteError = signal<string>('');
  protected readonly session = computed(() => this.store.getSessionById(this.sessionId()));
  protected readonly audioUrl = computed(() => {
    const current = this.session();
    return current ? `${this.api.baseUrl}/api/sesiones/${encodeURIComponent(current.id)}/audio` : '';
  });
  protected readonly transcriptTurns = computed<readonly TranscriptTurn[]>(
    () => this.transcriptData()?.turns ?? [],
  );
  protected readonly transcriptRedacted = computed<boolean>(
    () => this.transcriptData()?.redacted_for_safety ?? false,
  );
  protected readonly hasCollapsedTurns = computed<boolean>(
    () => this.transcriptTurns().length > INITIAL_VISIBLE_TRANSCRIPT_TURNS,
  );
  protected readonly visibleTranscriptTurns = computed<readonly TranscriptTurn[]>(() => {
    const turns = this.transcriptTurns();
    if (this.transcriptExpanded() || turns.length <= INITIAL_VISIBLE_TRANSCRIPT_TURNS) {
      return turns;
    }
    return turns.slice(0, INITIAL_VISIBLE_TRANSCRIPT_TURNS);
  });
  protected readonly statuses = GUIDELINE_STATUSES;
  protected readonly editingNote = signal<boolean>(false);
  protected draftNote = '';

  constructor() {
    effect(() => {
      const id = this.sessionId();
      if (!id) {
        return;
      }
      this.loadingDetail.set(true);
      this.deleteError.set('');
      this.transcriptExpanded.set(false);
      this.transcriptData.set(null);
      this.store.loadSessionDetail(id).subscribe({
        next: (record) => {
          this.loadingDetail.set(false);
          if (record) {
            this.fetchTranscript(id);
          }
        },
        error: () => this.loadingDetail.set(false),
      });
    });
  }

  protected readonly statusBadgeLabel = computed(() => {
    const status = this.session()?.status;
    if (status === 'created') {
      return 'In progress';
    }
    if (status === 'abandoned') {
      return 'Brief check-in';
    }
    return 'Completed';
  });

  protected readonly hasMoodDelta = computed(() => {
    const current = this.session();
    return Boolean(current && current.moodStart !== null && current.moodEnd !== null);
  });

  protected readonly moodDelta = computed(() => {
    const current = this.session();
    if (!current || current.moodStart === null || current.moodEnd === null) {
      return 0;
    }
    return current.moodEnd - current.moodStart;
  });

  protected readonly moodDeltaLabel = computed(() => {
    const delta = this.moodDelta();
    if (delta > 0) {
      return `+${delta} calmer`;
    }
    if (delta === 0) {
      return 'Steady';
    }
    return `${delta} shift`;
  });

  protected readonly moodDeltaClasses = computed(() => {
    const delta = this.moodDelta();
    if (delta > 0) {
      return 'bg-primary-container text-on-primary-container';
    }
    if (delta === 0) {
      return 'bg-secondary-container text-on-secondary-container';
    }
    return 'bg-error-container text-on-error-container';
  });

  protected statusPillClasses(active: boolean, status: GuidelineStatus): string {
    const base = 'px-3 py-1 rounded-full text-label-sm font-bold transition-colors cursor-pointer';
    if (!active) {
      return `${base} bg-surface-container text-on-surface-variant hover:bg-surface-container-high`;
    }
    switch (status) {
      case 'done':
        return `${base} bg-primary text-on-primary`;
      case 'partial':
        return `${base} bg-secondary-container text-on-secondary-container`;
      case 'dropped':
        return `${base} bg-error-container text-on-error-container`;
      case 'pending':
      default:
        return `${base} bg-surface-variant text-on-surface`;
    }
  }

  protected startEdit(currentNote: string): void {
    this.draftNote = currentNote;
    this.editingNote.set(true);
  }

  protected saveNote(sessionId: string): void {
    this.store.updateReflectionNote(sessionId, this.draftNote);
    this.editingNote.set(false);
  }

  protected onDeleteAudio(sessionId: string): void {
    this.deleteError.set('');
    this.store.deleteSessionAudio(sessionId).subscribe({
      next: () => {
        this.transcriptData.set({
          session_id: sessionId,
          available: false,
          redacted_for_safety: false,
          has_audio: false,
          turns: [],
        });
      },
      error: (err: unknown) => {
        this.deleteError.set(
          extractApiError(err, 'Could not remove the session recording right now.'),
        );
      },
    });
  }

  protected fetchTranscript(sessionId: string): void {
    this.loadingTranscript.set(true);
    this.transcriptError.set('');
    this.store.loadSessionTranscript(sessionId).subscribe({
      next: (res) => {
        if (this.sessionId() === sessionId) {
          this.transcriptData.set(res);
          this.loadingTranscript.set(false);
        }
      },
      error: (err: unknown) => {
        if (this.sessionId() === sessionId) {
          this.loadingTranscript.set(false);
          this.transcriptError.set(
            extractApiError(err, 'Could not load the session transcript right now.'),
          );
        }
      },
    });
  }

  protected toggleTranscriptExpanded(): void {
    this.transcriptExpanded.update((open) => !open);
  }

  protected formatTurnTime(seconds: number): string {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(safe / 60)).padStart(2, '0');
    const secs = String(safe % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }
}
