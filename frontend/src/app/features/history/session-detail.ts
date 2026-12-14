import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import {
  GuidelineStatus,
  SanctuaryStoreService,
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

/**
 * Epictenes — Session Detail (`/history/:id` · SSA-52 & SSA-30).
 * Displays mood check-in journey, encrypted summary, editable reflection note,
 * interactive session guidelines, Stoic takeaway, and suggested meditation.
 * Strictly honors ADR-002 (no audio/transcript) and DESIGN.md (strictly no red).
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
    <section class="space-y-gutter-lg animate-surface-enter">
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
            <app-sanctuary-badge variant="status">Completed</app-sanctuary-badge>
            <span class="text-label-sm text-on-surface-variant">{{ current.timestampLabel }}</span>
            <span class="text-on-surface-variant/50" aria-hidden="true">·</span>
            <app-sanctuary-text variant="mono">{{ current.durationLabel }}</app-sanctuary-text>
          </div>
          <app-sanctuary-text variant="display">{{ current.title }}</app-sanctuary-text>
        </header>

        <!-- Session Audio Playback (ElevenLabs via authenticated backend proxy) -->
        <app-session-audio-player
          [sessionId]="current.id"
          [audioUrl]="audioUrl()"
          [durationSeconds]="current.durationSeconds"
          [available]="current.audioAvailable"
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
            <span
              class="px-3 py-1 rounded-full text-label-sm font-bold"
              [class]="moodDeltaClasses()"
            >
              {{ moodDeltaLabel() }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-gutter-md">
            <div class="p-gutter-sm rounded-md bg-surface-container-low space-y-2">
              <div class="flex items-center justify-between text-label-sm text-on-surface-variant">
                <span>Start</span>
                <span class="text-mono-md text-on-surface">{{ current.moodStart }}/10</span>
              </div>
              <div class="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  class="h-full rounded-full bg-secondary transition-all duration-300"
                  [style.width.%]="current.moodStart * 10"
                ></div>
              </div>
            </div>

            <div class="p-gutter-sm rounded-md bg-surface-container-low space-y-2">
              <div class="flex items-center justify-between text-label-sm text-on-surface-variant">
                <span>Close</span>
                <span class="text-mono-md text-on-surface">{{ current.moodEnd }}/10</span>
              </div>
              <div class="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  class="h-full rounded-full bg-primary transition-all duration-300"
                  [style.width.%]="current.moodEnd * 10"
                ></div>
              </div>
            </div>
          </div>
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

  protected readonly session = computed(() => this.store.getSessionById(this.sessionId()));
  protected readonly audioUrl = computed(() => {
    const current = this.session();
    return current ? `${this.api.baseUrl}/api/sesiones/${current.id}/audio` : '';
  });
  protected readonly statuses = GUIDELINE_STATUSES;
  protected readonly editingNote = signal<boolean>(false);
  protected draftNote = '';

  protected readonly moodDelta = computed(() => {
    const current = this.session();
    return current ? current.moodEnd - current.moodStart : 0;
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
    this.store.deleteSessionAudio(sessionId);
    this.api.delete(`/api/sesiones/${sessionId}/audio`).subscribe({
      error: () => {
        // Local state already updated for preview sessions without a live ElevenLabs ID.
      },
    });
  }
}
