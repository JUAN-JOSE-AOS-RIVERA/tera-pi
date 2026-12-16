import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SanctuaryStoreService } from '../../core/services/sanctuary-store.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

/**
 * Epictenes — Home Dashboard (Stitch: Home Dashboard · SSA-51).
 */
@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink, SanctuaryBadge, SanctuaryButton, SanctuaryText],
  template: `
    <section class="space-y-gutter-lg animate-surface-enter">
      <header class="space-y-gutter-xs">
        <app-sanctuary-text variant="label">{{ sanctuaryMoment() }}</app-sanctuary-text>
        <app-sanctuary-text variant="display">How is your mind today?</app-sanctuary-text>
      </header>

      <!-- Primary Handsfree Voice Check-in Card -->
      <div
        class="p-gutter-lg rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-md"
      >
        <div class="flex items-center justify-between">
          <span
            class="w-11 h-11 rounded-full bg-surface-container-low text-primary inline-flex items-center justify-center"
          >
            <span class="material-symbols-outlined text-[24px]" aria-hidden="true">graphic_eq</span>
          </span>
          <app-sanctuary-badge variant="status">Ready to listen</app-sanctuary-badge>
        </div>
        <div class="space-y-gutter-xs">
          <app-sanctuary-text variant="headline">Handsfree voice check-in</app-sanctuary-text>
          <app-sanctuary-text variant="body">
            Speak freely for a few quiet minutes.
          </app-sanctuary-text>
        </div>
        <app-sanctuary-button variant="primary" icon="mic" routerLink="/session" [fullWidth]="true">
          Start session
        </app-sanctuary-button>
      </div>

      <!-- Weekly Stats & Quiet Streak -->
      <div class="grid grid-cols-2 gap-gutter-md">
        <div
          class="p-gutter-md rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-gutter-xs"
        >
          <div class="flex items-center justify-between">
            <app-sanctuary-text variant="label">This week</app-sanctuary-text>
            <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              self_improvement
            </span>
          </div>
          <div class="text-title-md text-on-surface">
            {{ store.weeklySessionsCount() }} sessions
          </div>
          <app-sanctuary-text variant="mono">
            {{ store.weeklyMinutesTotal() }} min total
          </app-sanctuary-text>
        </div>

        <div
          class="p-gutter-md rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-gutter-xs"
        >
          <div class="flex items-center justify-between">
            <app-sanctuary-text variant="label">Quiet streak</app-sanctuary-text>
            <span class="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
              spa
            </span>
          </div>
          <div class="text-title-md text-on-surface">
            {{ store.quietStreakDays() }} {{ store.quietStreakDays() === 1 ? 'day' : 'days' }}
          </div>
          <app-sanctuary-text variant="label-sm">Active check-in days</app-sanctuary-text>
        </div>
      </div>

      <!-- Interactive Daily Grounding Card -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-sm"
      >
        <div class="flex items-center justify-between gap-gutter-sm">
          <app-sanctuary-text variant="label">Daily grounding</app-sanctuary-text>
          <button
            type="button"
            aria-label="Show another reflection prompt"
            (click)="store.nextGroundingPrompt()"
            class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high text-label-sm font-bold text-primary transition-colors cursor-pointer"
          >
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>
            <span>Next</span>
          </button>
        </div>
        <p class="font-display text-[22px] leading-[28px] font-medium text-on-surface">
          {{ store.currentGroundingPrompt() }}
        </p>
      </div>

      <!-- Latest Reflection Card -->
      @if (store.latestSession(); as latest) {
        <a
          [routerLink]="['/history', latest.id]"
          class="block p-gutter-md rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 transition-colors duration-200 space-y-gutter-xs"
        >
          <div class="flex items-center justify-between">
            <app-sanctuary-text variant="label">Latest reflection</app-sanctuary-text>
            <app-sanctuary-text variant="mono">{{ latest.durationLabel }}</app-sanctuary-text>
          </div>
          <div class="flex items-center justify-between gap-gutter-sm">
            <div class="min-w-0">
              <div class="text-label-sm text-on-surface-variant">{{ latest.timestampLabel }}</div>
              <div class="text-title-md text-on-surface truncate">{{ latest.title }}</div>
            </div>
            <span
              class="material-symbols-outlined text-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </div>
        </a>
      }
    </section>
  `,
})
export class HomePage implements OnInit {
  protected readonly store = inject(SanctuaryStoreService);

  ngOnInit(): void {
    this.store.ensureLoaded();
  }

  protected readonly sanctuaryMoment = computed(() => {
    const now = new Date();
    const day = now.toLocaleDateString('en-US', { weekday: 'long' });
    const hour = now.getHours();
    const period = hour < 12 ? 'Morning sanctuary' : hour < 18 ? 'Afternoon sanctuary' : 'Evening sanctuary';
    return `${day} · ${period}`;
  });
}
