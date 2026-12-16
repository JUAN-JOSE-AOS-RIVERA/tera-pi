import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SanctuaryStoreService, SessionRecord } from '../../core/services/sanctuary-store.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

type HistoryFilter = 'all' | 'saved' | 'week';

/**
 * Epictenes — Session History (Stitch: Session History · SSA-52 & SSA-61).
 * Loads real authenticated sessions from `GET /api/sesiones` and guidelines from `GET /api/pautas`.
 */
@Component({
  selector: 'app-history-page',
  standalone: true,
  imports: [RouterLink, SanctuaryBadge, SanctuaryButton, SanctuaryText],
  template: `
    <section class="space-y-gutter-lg animate-surface-enter">
      <header class="flex items-center justify-between gap-gutter-sm">
        <app-sanctuary-text variant="display">Past sessions</app-sanctuary-text>
        <app-sanctuary-badge variant="numeric">
          {{ filteredSessions().length }}
        </app-sanctuary-badge>
      </header>

      <div class="flex items-center gap-gutter-sm" role="tablist" aria-label="Session filters">
        @for (item of filters; track item.value) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="filter() === item.value"
            (click)="filter.set(item.value)"
            [class]="
              filter() === item.value
                ? 'px-gutter-md py-gutter-sm rounded-full bg-primary text-on-primary text-label-md transition-colors cursor-pointer'
                : 'px-gutter-md py-gutter-sm rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high text-label-md transition-colors cursor-pointer'
            "
          >
            {{ item.label }}
          </button>
        }
      </div>

      @if (store.loadError()) {
        <div
          role="alert"
          class="p-gutter-md rounded-xl bg-error-container text-on-error-container border border-error/40 flex flex-wrap items-center justify-between gap-gutter-sm"
        >
          <span class="text-body-md">{{ store.loadError() }}</span>
          <app-sanctuary-button variant="secondary" (pressed)="reload()">
            Retry
          </app-sanctuary-button>
        </div>
      }

      @if (store.loading() && !store.loaded()) {
        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-xs"
        >
          <app-sanctuary-text variant="title">Loading your reflections…</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            Gathering your past voice sessions and guidelines.
          </app-sanctuary-text>
        </div>
      } @else if (filteredSessions().length === 0) {
        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-sm"
        >
          @if (filter() === 'all') {
            <app-sanctuary-text variant="title">No past sessions yet</app-sanctuary-text>
            <app-sanctuary-text variant="body">
              Start a handsfree voice check-in whenever you want a quiet moment to reflect.
            </app-sanctuary-text>
            <div class="pt-gutter-xs">
              <app-sanctuary-button variant="primary" icon="mic" routerLink="/session">
                Start session
              </app-sanctuary-button>
            </div>
          } @else {
            <app-sanctuary-text variant="title">No sessions in this view</app-sanctuary-text>
            <app-sanctuary-text variant="body">
              Bookmark a session to keep its reflection handy under Saved.
            </app-sanctuary-text>
          }
        </div>
      } @else {
        <div class="space-y-gutter-md">
          @for (session of filteredSessions(); track session.id) {
            <article
              class="p-gutter-md rounded-xl bg-surface-container hover:bg-surface-container-high/70 border border-outline-variant/40 transition-colors duration-200 space-y-gutter-sm"
            >
              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="text-label-sm text-on-surface-variant">
                  {{ session.timestampLabel }}
                </span>
                <div class="flex items-center gap-gutter-sm">
                  <app-sanctuary-text variant="mono">
                    {{ session.durationLabel }}
                  </app-sanctuary-text>
                  <button
                    type="button"
                    [attr.aria-label]="session.saved ? 'Remove bookmark' : 'Save reflection'"
                    [attr.aria-pressed]="session.saved"
                    (click)="store.toggleSaved(session.id)"
                    [class]="
                      session.saved
                        ? 'w-9 h-9 rounded-full inline-flex items-center justify-center bg-primary-container text-on-primary-container transition-colors cursor-pointer'
                        : 'w-9 h-9 rounded-full inline-flex items-center justify-center bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer'
                    "
                  >
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                      bookmark
                    </span>
                  </button>
                </div>
              </div>

              <a
                [routerLink]="['/history', session.id]"
                class="block space-y-gutter-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-md"
              >
                <div class="space-y-1">
                  <div class="text-title-md text-on-surface">{{ session.title }}</div>
                  <p class="text-body-md text-on-surface-variant">{{ session.summary }}</p>
                </div>

                @if (session.reflectionNote) {
                  <div class="p-gutter-sm rounded-md bg-surface-container-low space-y-0.5">
                    <span class="text-label-sm font-bold text-secondary">Reflection note</span>
                    <p class="text-body-md text-on-surface line-clamp-2">
                      {{ session.reflectionNote }}
                    </p>
                  </div>
                }

                <div class="flex items-center justify-between pt-1 text-label-sm">
                  <span class="text-on-surface-variant">
                    {{ formatMetaLabel(session) }}
                  </span>
                  <span class="inline-flex items-center gap-0.5 text-primary font-bold">
                    <span>View detail</span>
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                      chevron_right
                    </span>
                  </span>
                </div>
              </a>
            </article>
          }
        </div>
      }
    </section>
  `,
})
export class HistoryPage implements OnInit {
  protected readonly store = inject(SanctuaryStoreService);
  protected readonly filter = signal<HistoryFilter>('all');

  protected readonly filters: readonly { value: HistoryFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'saved', label: 'Saved' },
    { value: 'week', label: 'This week' },
  ];

  protected readonly filteredSessions = computed<readonly SessionRecord[]>(() => {
    const current = this.filter();
    const list = this.store.sessions();
    if (current === 'saved') {
      return list.filter((item) => item.saved);
    }
    if (current === 'week') {
      return list.filter((item) => item.thisWeek);
    }
    return list;
  });

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.store.refreshAll().subscribe();
  }

  protected formatMetaLabel(session: SessionRecord): string {
    const guidelinesLabel = `${session.guidelines.length} ${session.guidelines.length === 1 ? 'guideline' : 'guidelines'}`;
    if (session.moodStart !== null && session.moodEnd !== null) {
      return `Mood ${session.moodStart} -> ${session.moodEnd} · ${guidelinesLabel}`;
    }
    if (session.moodStart !== null) {
      return `Mood ${session.moodStart}/10 · ${guidelinesLabel}`;
    }
    if (session.audioAvailable) {
      return `Audio available · ${guidelinesLabel}`;
    }
    return guidelinesLabel;
  }
}
