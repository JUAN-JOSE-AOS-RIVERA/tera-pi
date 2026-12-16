import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PreferencesService } from '../../core/services/preferences.service';
import { SanctuaryStoreService } from '../../core/services/sanctuary-store.service';
import { SanctuaryBadge, SanctuaryButton, SanctuaryText } from '../../shared/ui';

/**
 * Epictenes — Profile (Stitch: Profile · SSA-53 + Things to remember SSA-31).
 */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [FormsModule, RouterLink, SanctuaryBadge, SanctuaryButton, SanctuaryText],
  template: `
    <section class="space-y-gutter-lg animate-surface-enter">
      <div class="flex items-center gap-gutter-sm">
        <a
          routerLink="/settings"
          class="inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-primary transition-colors"
        >
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          <span>Settings</span>
        </a>
      </div>

      <header class="flex items-center justify-between gap-gutter-sm">
        <app-sanctuary-text variant="display">Profile</app-sanctuary-text>
        <app-sanctuary-badge variant="status">Sanctuary member</app-sanctuary-badge>
      </header>

      <!-- Member Identity -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 flex items-center gap-gutter-md"
      >
        <div
          class="w-14 h-14 rounded-full bg-primary-container text-on-primary-container font-display text-[24px] font-semibold flex items-center justify-center shrink-0"
        >
          {{ store.initials() }}
        </div>
        <div class="min-w-0">
          <div class="text-title-md text-on-surface truncate">{{ store.profile().displayName }}</div>
          <div class="text-body-md text-on-surface-variant truncate">
            {{ store.profile().email }} · {{ store.profile().memberSince }}
          </div>
        </div>
      </div>

      <!-- Editable Personal Intention -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-sm"
      >
        <div class="flex items-center justify-between">
          <app-sanctuary-text variant="label">Personal intention</app-sanctuary-text>
          @if (!editingIntention()) {
            <button
              type="button"
              aria-label="Switch personal intention"
              (click)="startRefine()"
              class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high text-label-sm font-bold text-primary transition-colors cursor-pointer"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
              <span>Refine</span>
            </button>
          }
        </div>

        @if (editingIntention()) {
          <textarea
            rows="2"
            [(ngModel)]="draftIntention"
            aria-label="Personal intention"
            class="w-full rounded-DEFAULT bg-surface-container-low border border-outline-variant p-gutter-sm text-body-md text-on-surface focus:outline-none focus:border-primary"
          ></textarea>
          <div class="flex items-center gap-gutter-sm">
            <app-sanctuary-button variant="primary" (pressed)="saveRefine()">Save</app-sanctuary-button>
            <app-sanctuary-button variant="secondary" (pressed)="editingIntention.set(false)">
              Cancel
            </app-sanctuary-button>
          </div>
        } @else {
          <p class="font-display text-[21px] leading-[28px] text-on-surface">
            {{ store.profile().personalIntention }}
          </p>
        }
      </div>

      <!-- Lifetime Stats -->
      <div class="grid grid-cols-2 gap-gutter-md">
        <div class="p-gutter-md rounded-xl bg-surface-container-low space-y-1">
          <div class="flex items-center justify-between">
            <app-sanctuary-text variant="label">Completed</app-sanctuary-text>
            <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              self_improvement
            </span>
          </div>
          <div class="text-title-md text-on-surface">
            {{ store.completedSessionsCount() }} sessions
          </div>
          <app-sanctuary-text variant="mono">{{ store.totalDurationLabel() }}</app-sanctuary-text>
        </div>

        <div class="p-gutter-md rounded-xl bg-surface-container-low space-y-1">
          <div class="flex items-center justify-between">
            <app-sanctuary-text variant="label">Session pace</app-sanctuary-text>
            <span class="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
              spa
            </span>
          </div>
          <div class="text-title-md text-on-surface">15 min</div>
          <app-sanctuary-text variant="label-sm">
            {{ prefs.speakingPace() }} voice
          </app-sanctuary-text>
        </div>
      </div>

      <!-- Companion Summary & Quick Preferences -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 divide-y divide-outline-variant/40"
      >
        <div class="pb-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">
              record_voice_over
            </span>
            <span class="text-label-lg text-on-surface">Companion tone</span>
          </div>
          <a
            routerLink="/settings/configuration"
            class="text-body-md text-secondary capitalize hover:underline"
          >
            {{ prefs.companionTone() }}
          </a>
        </div>

        <div class="py-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">schedule</span>
            <span class="text-label-lg text-on-surface">Daily check-in</span>
          </div>
          <input
            type="time"
            aria-label="Daily check-in time"
            [ngModel]="prefs.dailyCheckinTime()"
            (ngModelChange)="prefs.dailyCheckinTime.set($event)"
            class="rounded-full bg-surface-container-low border border-outline-variant px-3 py-1 text-mono-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div class="pt-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-sm">
            <span class="material-symbols-outlined text-primary" aria-hidden="true">subtitles</span>
            <span class="text-label-lg text-on-surface">Live spoken captions</span>
          </div>
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="prefs.liveCaptions()"
            (click)="prefs.liveCaptions.set(!prefs.liveCaptions())"
            [class]="
              prefs.liveCaptions()
                ? 'px-4 py-1.5 rounded-full bg-primary text-on-primary text-label-md cursor-pointer'
                : 'px-4 py-1.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-md cursor-pointer'
            "
          >
            {{ prefs.liveCaptions() ? 'On' : 'Off' }}
          </button>
        </div>
      </div>

      <!-- Things to Remember (memory_facts · SSA-31) -->
      <div
        class="p-gutter-md rounded-xl bg-surface-container border border-outline-variant/40 space-y-gutter-sm"
      >
        <div class="flex items-center justify-between">
          <app-sanctuary-text variant="label">Things to remember</app-sanctuary-text>
          <app-sanctuary-badge variant="numeric">{{ store.memories().length }}</app-sanctuary-badge>
        </div>
        @if (store.memories().length === 0) {
          <app-sanctuary-text variant="body">
            No saved memories yet. You are always in control of what Epictenes remembers.
          </app-sanctuary-text>
        } @else {
          <div class="space-y-gutter-sm">
            @for (memory of store.memories(); track memory.id) {
              <div
                class="p-gutter-sm rounded-md bg-surface-container-low flex items-start justify-between gap-gutter-sm"
              >
                <div class="space-y-0.5">
                  <p class="text-body-md text-on-surface">{{ memory.text }}</p>
                  <span class="text-label-sm text-on-surface-variant">{{ memory.createdAt }}</span>
                </div>
                <button
                  type="button"
                  aria-label="Remove remembered item"
                  (click)="store.deleteMemory(memory.id)"
                  class="px-2.5 py-1 rounded-full bg-error-container text-on-error-container text-label-sm font-bold hover:opacity-90 shrink-0 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class ProfilePage implements OnInit {
  protected readonly store = inject(SanctuaryStoreService);
  protected readonly prefs = inject(PreferencesService);

  protected readonly editingIntention = signal<boolean>(false);
  protected draftIntention = '';

  ngOnInit(): void {
    this.store.ensureLoaded();
  }

  protected startRefine(): void {
    this.draftIntention = this.store.profile().personalIntention;
    this.editingIntention.set(true);
  }

  protected saveRefine(): void {
    this.store.updatePersonalIntention(this.draftIntention);
    this.editingIntention.set(false);
  }
}
