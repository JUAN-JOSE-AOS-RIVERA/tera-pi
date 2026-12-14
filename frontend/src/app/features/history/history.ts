import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SanctuaryStoreService, SessionRecord } from '../../core/services/sanctuary-store.service';
import { SanctuaryBadge, SanctuaryText } from '../../shared/ui';

type HistoryFilter = 'all' | 'saved' | 'week';

/**
 * Epictenes — Session History (Stitch: Session History · SSA-52).
 * Each session card links to its full Session Detail screen (`/history/:id`).
 * Displays encrypted summaries and reflection notes only (no full transcripts/audio per ADR-002).
 */
@Component({
  selector: 'app-history-page',
  standalone: true,
  imports: [RouterLink, SanctuaryBadge, SanctuaryText],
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

      @if (filteredSessions().length === 0) {
        <div
          class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-xs"
        >
          <app-sanctuary-text variant="title">No sessions in this view</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            Bookmark a session to keep its reflection handy under Saved.
          </app-sanctuary-text>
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
                    Mood {{ session.moodStart }} -> {{ session.moodEnd }} ·
                    {{ session.guidelines.length }} guidelines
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
export class HistoryPage {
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
}
